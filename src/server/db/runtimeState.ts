import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { getDatabaseCacheKey, getDb, type DatabaseClient } from './adapter';

const ensuredRuntimeStateByKey = new Map<string, Promise<void>>();

/**
 * Lazily ensure `runtime_state` exists before rate-limit, lease, cooldown, or cache queries.
 * Safe against concurrent serverless cold starts and schema switches in tests.
 */
export async function ensureRuntimeStateTable(db: DatabaseClient = getDb()): Promise<void> {
  const cacheKey = getDatabaseCacheKey();
  const existing = ensuredRuntimeStateByKey.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    try {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS runtime_state (
          scope TEXT NOT NULL,
          entry_key TEXT NOT NULL,
          value TEXT NOT NULL,
          expires_at BIGINT NOT NULL,
          PRIMARY KEY (scope, entry_key)
        );
        CREATE INDEX IF NOT EXISTS idx_runtime_state_expiry ON runtime_state (scope, expires_at);
      `);
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
      // Two lambdas racing CREATE TABLE IF NOT EXISTS on Postgres can raise 23505/42P07; table exists.
      if (code === '23505' || code === '42P07') {
        return;
      }
      ensuredRuntimeStateByKey.delete(cacheKey);
      throw error;
    }
  })();

  ensuredRuntimeStateByKey.set(cacheKey, promise);
  return promise;
}

export function stateKey(parts: string[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

// Each bucket has one lockable row, shared by all application workers.
export async function consumeQuota(key: string, limit: number, windowMs: number, clock = Date.now) {
  const db = getDb();
  await ensureRuntimeStateTable(db);
  return db.transaction(async tx => {
    const start = clock();
    await tx.prepare("DELETE FROM runtime_state WHERE scope = 'quota' AND expires_at <= ?").run(start);
    const row = await tx.prepare(`
      INSERT INTO runtime_state (scope, entry_key, value, expires_at) VALUES ('quota', ?, '[]', ?)
      ON CONFLICT (scope, entry_key) DO UPDATE SET value = runtime_state.value
      RETURNING value
    `).get(key, start + windowMs);
    const now = clock();
    const active = (JSON.parse(row.value) as number[]).filter(t => t > now - windowMs);
    const allowed = active.length < limit;
    if (allowed) {
      active.push(now);
      await tx.prepare("UPDATE runtime_state SET value = ?, expires_at = ? WHERE scope = 'quota' AND entry_key = ?")
        .run(JSON.stringify(active), now + windowMs, key);
    }
    const resetInSeconds = Math.max(1, Math.ceil((active[0] + windowMs - now) / 1000));
    return { allowed, limit, remaining: Math.max(0, limit - active.length), resetInSeconds, retryAfter: allowed ? 0 : resetInSeconds };
  });
}

export async function acquireChatLease(userId: string) {
  const db = getDb();
  await ensureRuntimeStateTable(db);
  const now = Date.now();
  const token = randomUUID();
  const key = stateKey([userId]);
  const changed = await db.prepare(`
    INSERT INTO runtime_state (scope, entry_key, value, expires_at) VALUES ('chat-lease', ?, ?, ?)
    ON CONFLICT (scope, entry_key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at
    WHERE runtime_state.expires_at <= ?
  `).run(key, token, now + 5 * 60_000, now);
  if (!changed.changes) return null;
  // A late completion from an expired lease cannot release its successor.
  return async () => {
    await db.prepare("DELETE FROM runtime_state WHERE scope = 'chat-lease' AND ((entry_key = ? AND value = ?) OR expires_at <= ?)")
      .run(key, token, Date.now());
  };
}

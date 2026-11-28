import { randomUUID } from 'node:crypto';
import type { DatabaseClient } from '../../db/adapter';
import { publishObservation, type ReviewedSource } from './catalog';
import { ProviderFailure, type DiscoveryAdapter, type DiscoveryPage } from './providers';
import { boundedText, officialUrl, parsePolicy, utcInstant } from './sourcePolicy';

type Clock = () => string;
const currentTime: Clock = () => new Date().toISOString();
const after = (now: string, seconds: number) => new Date(Date.parse(now) + seconds * 1000).toISOString();

export async function scheduleDiscovery(db: DatabaseClient, sourceId: string, scheduleKey: string, dueAt: string) {
  const result = await db.prepare(`INSERT INTO learning_discovery_jobs (id,source_id,schedule_key,status,due_at)
    SELECT ?,id,?,'pending',? FROM learning_sources WHERE id=? AND enabled=1 AND approval='approved' AND expires_at>?
    ON CONFLICT DO NOTHING`).run(randomUUID(), boundedText(scheduleKey, 160), utcInstant(dueAt), sourceId, dueAt);
  return result.changes === 1;
}

interface Lease {
  id: string;
  token: string;
  attempts: number;
  pageCount: number;
  source: ReviewedSource;
  entryUrl: string;
  cursor: string | null;
}

async function claim(db: DatabaseClient, sourceId: string, method: string, clock: Clock): Promise<Lease | null> {
  return db.transaction(async tx => {
    const now = clock();
    await tx.prepare(`UPDATE learning_discovery_jobs SET status='failed',lease_token=NULL,lease_until=NULL,
      last_outcome='lease_exhausted' WHERE source_id=? AND status='leased' AND lease_until<=? AND attempts>=3`)
      .run(sourceId, now);
    const source = await tx.prepare(`SELECT s.*,p.name AS provider_name FROM learning_sources s
      JOIN learning_providers p ON p.id=s.provider_id WHERE s.id=? AND s.method=? AND s.enabled=1 AND s.approval='approved'
      AND s.expires_at>? AND (s.next_run_at IS NULL OR s.next_run_at<=?)`).get(sourceId, method, now, now);
    if (!source) return null;
    const policy = parsePolicy(source.policy_json, now);
    const entryUrl = officialUrl(source.entry_url, policy);
    const token = randomUUID();
    const job = await tx.prepare(`UPDATE learning_discovery_jobs SET status='leased',lease_token=?,lease_until=?,
      attempts=attempts+1 WHERE source_id=? AND due_at<=? AND attempts<3 AND
      (status='pending' OR (status='leased' AND lease_until<=?)) RETURNING id,attempts,page_count`)
      .get(token, after(now, 60), sourceId, now, now);
    if (!job) return null;
    // A new live scan revisits the full directory even if the previous job ended midway.
    const cursor = method === 'official_catalog' && !job.page_count ? null : source.cursor_value;
    return { id: job.id, token, attempts: job.attempts, pageCount: job.page_count, entryUrl, cursor,
      source: { id: sourceId, method, providerId: source.provider_id, providerName: source.provider_name,
        version: source.policy_version, policy } };
  });
}

async function readBoundedPage(adapter: DiscoveryAdapter, lease: Lease) {
  const controller = new AbortController();
  const timeoutMs = adapter.pageTimeoutMs ?? 10_000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 45_000) throw new Error('Invalid provider page timeout');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new ProviderFailure('transient'));
      }, timeoutMs);
    });
    return await Promise.race([timeout, adapter.readPage({
      entryUrl: lease.entryUrl, cursor: lease.cursor, signal: controller.signal,
      allowedPaths: lease.source.policy.allowedPaths, intervalSeconds: lease.source.policy.intervalSeconds,
    })]);
  } finally {
    clearTimeout(timer);
  }
}

async function finishPage(db: DatabaseClient, lease: Lease, page: DiscoveryPage, clock: Clock) {
  if (!Array.isArray(page.items) || page.items.length > 100) throw new Error('Invalid course page');
  if (page.nextCursor !== null && (boundedText(page.nextCursor, 512) === lease.cursor || lease.pageCount >= 999)) {
    throw new Error('Non-advancing or excessive course pagination');
  }
  return db.transaction(async tx => {
    const now = clock();
    const source = lease.source;
    // Lock both the job and source before changing any item. A superseded worker cannot publish.
    const job = await tx.prepare(`UPDATE learning_discovery_jobs SET last_outcome='publishing'
      WHERE id=? AND status='leased' AND lease_token=? AND lease_until>?`).run(lease.id, lease.token, now);
    if (!job.changes) return 'lost_lease';
    const sourceUpdate = await tx.prepare(`UPDATE learning_sources SET cursor_value=?,last_success_at=?,next_run_at=?
      WHERE id=? AND policy_version=? AND approval='approved' AND enabled=1 AND expires_at>?`)
      .run(page.nextCursor, now, after(now, source.policy.intervalSeconds), source.id, source.version, now);
    if (!sourceUpdate.changes) throw new Error('Source rights changed');
    if (tx.isPostgres) {
      await tx.prepare('SELECT id FROM learning_providers WHERE id=? FOR UPDATE').get(source.providerId);
    }
    for (const item of page.items) await publishObservation(tx, source, item, now);
    const finishedAt = clock();
    const result = await tx.prepare(`UPDATE learning_discovery_jobs SET status=?,lease_token=NULL,lease_until=NULL,
      page_count=page_count+1,attempts=0,due_at=?,last_outcome='published'
      WHERE id=? AND lease_token=? AND lease_until>? AND EXISTS
      (SELECT 1 FROM learning_sources WHERE id=? AND expires_at>?)`)
      .run(page.nextCursor === null ? 'done' : 'pending', after(finishedAt, source.policy.intervalSeconds),
        lease.id, lease.token, finishedAt, source.id, finishedAt);
    if (!result.changes) throw new Error('Publication window expired');
    return 'published';
  });
}

/** One bounded invocation. Adapters are registered per reviewed source by trusted server code. */
export async function runDiscoveryPage(db: DatabaseClient, sourceId: string, adapters: ReadonlyMap<string, DiscoveryAdapter>,
                                       clock: Clock = currentTime) {
  const adapter = adapters.get(sourceId);
  if (!adapter) return 'unregistered';
  const lease = await claim(db, sourceId, adapter.method, clock);
  if (!lease) return 'idle';
  try {
    const page = await readBoundedPage(adapter, lease);
    return await finishPage(db, lease, page, clock);
  } catch (error) {
    const now = clock();
    const failure = error instanceof ProviderFailure ? error : null;
    const retryAfter = failure?.retryAfterSeconds ?? 0;
    const pause = failure?.reason === 'blocked' || !Number.isSafeInteger(retryAfter) || retryAfter > 31_536_000;
    const retry = !pause && failure?.reason === 'transient' && lease.attempts < 3;
    const delay = Math.max(lease.source.policy.intervalSeconds, 30 * lease.attempts,
      pause ? 0 : retryAfter);
    return db.transaction(async tx => {
      const result = await tx.prepare(`UPDATE learning_discovery_jobs SET status=?,lease_token=NULL,lease_until=NULL,
        due_at=?,last_outcome=? WHERE id=? AND status='leased' AND lease_token=? AND lease_until>?`)
        .run(retry ? 'pending' : 'failed', after(now, delay), failure?.reason ?? 'invalid_page',
          lease.id, lease.token, now);
      if (!result.changes) return 'lost_lease';
      if (pause) {
        await tx.prepare(`UPDATE learning_sources SET enabled=0,approval='paused' WHERE id=? AND policy_version=?`)
          .run(sourceId, lease.source.version);
      } else if (failure?.reason === 'transient') {
        await tx.prepare('UPDATE learning_sources SET next_run_at=? WHERE id=? AND policy_version=?')
          .run(after(now, delay), sourceId, lease.source.version);
      } else if (failure?.reason === 'snapshot_changed') {
        // A new scheduled run must enumerate the replacement snapshot from its first page.
        await tx.prepare('UPDATE learning_sources SET cursor_value=NULL WHERE id=? AND policy_version=?')
          .run(sourceId, lease.source.version);
      }
      return retry ? 'retry' : 'failed';
    });
  }
}

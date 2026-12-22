import { getDb } from '@/server/db/adapter';
import { ensureRuntimeStateTable } from '@/server/db/runtimeState';

export type NaukriUnavailableReason = 'challenge' | 'restricted';

export interface NaukriCooldownStatus {
  reason: NaukriUnavailableReason;
  statusCode: number;
  retryAt: string;
  remainingMs: number;
}

export class NaukriProviderUnavailableError extends Error {
  constructor(
    readonly status: NaukriCooldownStatus,
    readonly isCooldown: boolean
  ) {
    const reason = status.reason === 'challenge'
      ? `Naukri requires CAPTCHA verification (HTTP ${status.statusCode}).`
      : `Naukri access is restricted (HTTP ${status.statusCode}).`;
    super(isCooldown ? `Naukri requests are paused until ${status.retryAt}.` : reason);
    this.name = 'NaukriProviderUnavailableError';
  }
}

const MIN_COOLDOWN_MS = 1_000;
const MAX_COOLDOWN_MS = 10 * 60 * 1_000;
const DEFAULT_COOLDOWN_MS = 5 * 60 * 1_000;

export class NaukriProviderCooldown {
  private readonly cooldownMs: number;

  constructor(
    cooldownMs = DEFAULT_COOLDOWN_MS,
    private readonly now: () => number = Date.now
  ) {
    this.cooldownMs = Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, cooldownMs));
  }

  async block(reason: NaukriUnavailableReason, statusCode: number): Promise<NaukriCooldownStatus> {
    const db = getDb();
    await ensureRuntimeStateTable(db);
    const now = this.now();
    const until = now + this.cooldownMs;
    await db.prepare(`
      INSERT INTO runtime_state (scope, entry_key, value, expires_at) VALUES ('cooldown', 'naukri', ?, ?)
      ON CONFLICT (scope, entry_key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at
      WHERE runtime_state.expires_at <= excluded.expires_at
    `).run(JSON.stringify({ reason, statusCode }), until);
    return { reason, statusCode, remainingMs: this.cooldownMs, retryAt: new Date(until).toISOString() };
  }

  async getStatus(): Promise<NaukriCooldownStatus | null> {
    const db = getDb();
    await ensureRuntimeStateTable(db);
    const now = this.now();
    const row = await db.prepare("SELECT value, expires_at FROM runtime_state WHERE scope = 'cooldown' AND entry_key = 'naukri' AND expires_at > ?").get(now);
    return row ? { ...JSON.parse(row.value), remainingMs: row.expires_at - now, retryAt: new Date(row.expires_at).toISOString() } : null;
  }

  async throwIfBlocked() {
    const status = await this.getStatus();
    if (status) throw new NaukriProviderUnavailableError(status, true);
  }

  async clear() {
    const db = getDb();
    await ensureRuntimeStateTable(db);
    await db.prepare("DELETE FROM runtime_state WHERE scope = 'cooldown' AND entry_key = 'naukri'").run();
  }
}

export const naukriProviderCooldown = new NaukriProviderCooldown();

export function classifyNaukriResponse(
  statusCode: number,
  responseBody: string
): NaukriUnavailableReason | null {
  const body = responseBody.toLocaleLowerCase();
  const challengeDetected = /captcha|recaptcha|automated.{0,30}challenge|security.{0,30}verification|verify.{0,30}human/.test(body);

  if (challengeDetected) return 'challenge';
  if ([401, 403, 406].includes(statusCode)) return 'restricted';
  return null;
}

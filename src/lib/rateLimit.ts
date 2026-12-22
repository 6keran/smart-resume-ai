import { isIP } from 'node:net';
import { consumeQuota, stateKey } from '@/server/db/runtimeState';

export interface RateLimitOptions { limit?: number; windowMs?: number }

export function extractTrustedClientIp(headers: Headers): string {
  const configured = process.env.VERCEL === '1' ? 'x-vercel-forwarded-for' : process.env.TRUSTED_CLIENT_IP_HEADER;
  if (!configured || !['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for', 'cf-connecting-ip'].includes(configured)) return 'unknown';
  const value = headers.get(configured);
  const ip = (configured === 'x-forwarded-for' ? value?.split(',').at(-1) : value)?.trim() || '';
  if (isIP(ip) === 6) return new URL('http://[' + ip + ']').hostname;
  return isIP(ip) === 4 ? ip : 'unknown';
}

export function checkAnonymousAtsRateLimit(req: Request, options: RateLimitOptions = {}) {
  return consumeQuota(stateKey(['anonymous-ats', extractTrustedClientIp(req.headers)]), options.limit ?? 5, options.windowMs ?? 600_000);
}

const authLimits = {
  login: [10, 300_000],
  firebase_login: [10, 300_000],
  admin_login: [5, 300_000],
  register: [5, 900_000],
  forgot_password: [5, 900_000],
  reset_password: [10, 900_000],
};
export function checkAuthRateLimit(req: Request, action: keyof typeof authLimits, options: RateLimitOptions = {}) {
  const [limit, windowMs] = authLimits[action];
  return consumeQuota(stateKey(['auth', action, extractTrustedClientIp(req.headers)]), options.limit ?? limit, options.windowMs ?? windowMs);
}

export function checkEmailAuthRateLimit(action: 'forgot_password' | 'reset_password', email: string, options: RateLimitOptions = {}) {
  const [limit, windowMs] = authLimits[action];
  return consumeQuota(
    stateKey(['auth-email', action, email.trim().toLowerCase()]),
    options.limit ?? limit,
    options.windowMs ?? windowMs,
  );
}

export function checkParseResumeRateLimit(userId: string, req?: Request, options: RateLimitOptions = {}) {
  return consumeQuota(stateKey(['parse', userId || (req && extractTrustedClientIp(req.headers)) || 'unknown']), options.limit ?? 10, options.windowMs ?? 600_000);
}

export async function userAiLimit(userId: string) {
  const limit = await consumeQuota(stateKey(['resume-job-ai', userId]), 20, 600_000);
  return limit.allowed ? null : quotaResponse(limit);
}

export async function jobSearchLimit(req: Request, userId: string) {
  const account = await consumeQuota(stateKey(['job-search', userId]), 30, 60_000);
  if (!account.allowed) return quotaResponse(account);
  const ip = await consumeQuota(stateKey(['job-search-ip', extractTrustedClientIp(req.headers)]), 120, 60_000);
  return ip.allowed ? null : quotaResponse(ip);
}

export function quotaResponse(limit: Awaited<ReturnType<typeof consumeQuota>>) {
  return Response.json({ message: 'Too many requests. Please try again later.', retryAfter: limit.retryAfter }, {
    status: 429,
    headers: {
      'Retry-After': String(limit.retryAfter),
      'X-RateLimit-Limit': String(limit.limit),
      'X-RateLimit-Remaining': '0',
      'X-RateLimit-Reset': String(limit.resetInSeconds),
    },
  });
}

export async function resetRateLimitsForTesting() {
  if (!/^sra_test_[a-f0-9]{32}$/.test(process.env.TEST_DATABASE_SCHEMA || '')) throw new Error('Use an isolated test schema.');
  const { getDb } = await import('@/server/db/adapter');
  await getDb().prepare("DELETE FROM runtime_state WHERE scope = 'quota'").run();
}

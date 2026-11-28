import { isIP } from 'node:net';
import type { DatabaseClient } from '../../db/adapter';
import { notifyCatalogChanged } from './cacheRegistry';

export function boundedText(value: unknown, limit: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit ||
      /[<>]/u.test(value) || Array.from(value).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) {
    throw new Error('Invalid learning metadata');
  }
  return value.trim();
}

export function utcInstant(value: string): string {
  if (new Date(value).toISOString() !== value) throw new Error('Expected canonical UTC timestamp');
  return value;
}

function httpsUrl(input: string) {
  const value = boundedText(input, 2048);
  if (!/^https:\/\//i.test(value) || /\\|%2f|%5c|%25/i.test(value)) throw new Error('Invalid learning URL');
  const url = new URL(value);
  const host = url.hostname;
  if (url.username || url.password || url.port || !host.includes('.') || host.endsWith('.') ||
      isIP(host) || host.startsWith('[') || /\.(?:localhost|local|internal)$/i.test(host)) {
    throw new Error('Invalid learning origin');
  }
  return url;
}

export interface SourcePolicy {
  owner: string;
  termsUrl: string;
  reviewedAt: string;
  attribution: string;
  retention: string;
  allowedPaths: string[];
  trackingParams: string[];
  groups: ('identity' | 'facets' | 'offers' | 'details')[];
  intervalSeconds: number;
}

export function parsePolicy(json: string, now: string): SourcePolicy {
  const p: SourcePolicy = JSON.parse(json);
  boundedText(p.owner, 200);
  boundedText(p.attribution, 300);
  boundedText(p.retention, 300);
  httpsUrl(p.termsUrl);
  if (utcInstant(p.reviewedAt) > now || !Number.isSafeInteger(p.intervalSeconds) ||
      p.intervalSeconds < 1 || p.intervalSeconds > 86400 ||
      !Array.isArray(p.allowedPaths) || !p.allowedPaths.length || p.allowedPaths.length > 32 ||
      !Array.isArray(p.groups) || !p.groups.includes('identity') ||
      !Array.isArray(p.trackingParams) || p.trackingParams.some(k => !/^utm_[a-z_]+$/.test(k))) {
    throw new Error('Incomplete source rights');
  }
  for (const prefix of p.allowedPaths) {
    const rule = httpsUrl(prefix);
    if (rule.search || rule.hash || !rule.pathname.endsWith('/')) throw new Error('Invalid source path rule');
  }
  return p;
}

// Identity normalization only. Network adapters must independently validate DNS and redirects.
export function officialUrl(input: string, policy: SourcePolicy) {
  const url = httpsUrl(input);
  if (!policy.allowedPaths.some(rule => {
    const prefix = new URL(rule);
    return prefix.origin === url.origin && url.pathname.startsWith(prefix.pathname);
  })) throw new Error('URL outside reviewed source paths');
  url.hash = '';
  for (const key of policy.trackingParams) {
    if (url.searchParams.has(key)) url.searchParams.delete(key);
  }
  return url.href;
}

/** Trusted operator entry points. New leads are disabled until a versioned review succeeds. */
export async function registerSource(db: DatabaseClient, id: string, providerId: string, method: string, entryUrl: string) {
  const url = httpsUrl(entryUrl);
  url.hash = '';
  const accessMethod = boundedText(method, 80);
  const provider = boundedText(providerId, 120);
  await db.prepare(`INSERT INTO learning_sources (id,provider_id,method,entry_url,policy_json,policy_version)
    VALUES (?,?,?,?,'{}',1) ON CONFLICT (method,entry_url) DO NOTHING`)
    .run(boundedText(id, 120), provider, accessMethod, url.href);
  const source = await db.prepare('SELECT id,provider_id FROM learning_sources WHERE method=? AND entry_url=?').get(accessMethod, url.href);
  if (source.provider_id !== provider) throw new Error('Conflicting provider for source');
  return source.id as string;
}

export async function approveSource(db: DatabaseClient, id: string, expectedVersion: number, review: SourcePolicy,
                                    expiresAt: string, now = new Date().toISOString()) {
  const policy = parsePolicy(JSON.stringify(review), utcInstant(now));
  if (utcInstant(expiresAt) <= now) throw new Error('Expired source rights');
  const row = await db.prepare('SELECT entry_url FROM learning_sources WHERE id=?').get(id);
  if (!row) throw new Error('Unknown learning source');
  officialUrl(row.entry_url, policy);
  const result = await db.prepare(`UPDATE learning_sources SET approval='approved',enabled=1,policy_version=policy_version+1,
    policy_json=?,expires_at=? WHERE id=? AND policy_version=?`).run(JSON.stringify(policy), expiresAt, id, expectedVersion);
  if (result.changes === 1) notifyCatalogChanged();
  return result.changes === 1;
}

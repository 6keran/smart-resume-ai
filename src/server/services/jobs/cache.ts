import { getDb } from '@/server/db/adapter';
import { ensureRuntimeStateTable, stateKey } from '@/server/db/runtimeState';
import type { NormalizedJob } from './types';

export interface JobSearchCacheEntry {
  jobs: NormalizedJob[];
  cachedAt: string;
}

class JobSearchCache {
  private key(provider: string, keywords: string, location: string, radius: number, page?: number) {
    return stateKey([provider.toLowerCase(), keywords.trim().toLowerCase(), location.trim().toLowerCase(), String(radius), String(page ?? '')]);
  }

  async getEntry(provider: string, keywords = '', location = '', radius = 0, page?: number): Promise<JobSearchCacheEntry | null> {
    const db = getDb();
    await ensureRuntimeStateTable(db);
    const row = await db.prepare("SELECT value FROM runtime_state WHERE scope = 'job-cache' AND entry_key = ? AND expires_at > ?")
      .get(this.key(provider, keywords, location, radius, page), Date.now());
    return row ? JSON.parse(row.value) as JobSearchCacheEntry : null;
  }

  async set(provider: string, jobs: NormalizedJob[], keywords = '', location = '', radius = 0, page?: number) {
    const db = getDb();
    await ensureRuntimeStateTable(db);
    const now = Date.now();
    const key = this.key(provider, keywords, location, radius, page);
    await db.transaction(async tx => {
      if (tx.dialect === 'postgres') await tx.prepare("SELECT pg_advisory_xact_lock(hashtext('sra-job-cache'))").get();
      await tx.prepare(`
        INSERT INTO runtime_state (scope, entry_key, value, expires_at) VALUES ('job-cache', ?, ?, ?)
        ON CONFLICT (scope, entry_key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at
      `).run(key, JSON.stringify({ jobs, cachedAt: new Date(now).toISOString() }), now + 600_000);
      await tx.prepare(`DELETE FROM runtime_state WHERE scope = 'job-cache' AND (expires_at <= ? OR entry_key NOT IN (
        SELECT entry_key FROM runtime_state WHERE scope = 'job-cache' ORDER BY expires_at DESC, entry_key LIMIT 100
      ))`).run(now);
    });
  }

  async clear() {
    const db = getDb();
    await ensureRuntimeStateTable(db);
    await db.prepare("DELETE FROM runtime_state WHERE scope = 'job-cache'").run();
  }
}

export const jobSearchCache = new JobSearchCache();

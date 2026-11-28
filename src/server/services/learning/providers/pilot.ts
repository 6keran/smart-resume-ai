import type { DatabaseClient } from '../../../db/adapter';
import { approveSource, registerSource, type SourcePolicy } from '../sourcePolicy';
import { runDiscoveryPage, scheduleDiscovery } from '../discovery';
import { registerCatalogInvalidator } from '../cacheRegistry';
import { reviewedImport } from './reviewedImport';
import snapshot from './pilot.json';
import credentials from './reviewedCredentials.json';
import { installCatalogSources } from './catalogRegistry';

const sources = [...snapshot.sources.map((s) => ({ ...s, checkedAt: snapshot.checkedAt })), ...credentials];

const pilotReadyCache = new Map<string, { sourceCount: number; dayBucket: string; checkedAtMs: number }>();
const pilotInFlight = new Map<string, Promise<void>>();
const PILOT_CACHE_TTL_MS = 60_000;

registerCatalogInvalidator(() => {
  pilotReadyCache.clear();
});

function pilotScopeKey(db: DatabaseClient): string {
  if (db.isPostgres) {
    return 'pg:' + (process.env.POSTGRES_URL || 'default');
  }
  return 'sq:' + (process.env.PLAYWRIGHT_TEST_DB_PATH || process.env.SQLITE_PATH || 'default');
}

/** Installs the bundled, dated metadata locally in minimal queries. Web requests never contact a publisher. */
export async function importPilot(db: DatabaseClient) {
  const now = new Date().toISOString();
  const dayBucket = now.slice(0, 10);
  const scope = pilotScopeKey(db);

  const countRow = (await db.prepare('SELECT COUNT(*) AS n FROM learning_sources').get()) as { n: number | string } | undefined;
  const sourceCount = Number(countRow?.n ?? 0);
  const cached = pilotReadyCache.get(scope);
  if (
    cached &&
    sourceCount > 0 &&
    cached.sourceCount === sourceCount &&
    cached.dayBucket === dayBucket &&
    Date.now() - cached.checkedAtMs < PILOT_CACHE_TTL_MS
  ) {
    return;
  }

  const pending = pilotInFlight.get(scope);
  if (pending) {
    return pending;
  }

  const work = (async () => {
    const [sourceRows, jobRows] = await Promise.all([
      db.prepare('SELECT id,approval,enabled,policy_version,policy_json FROM learning_sources').all() as Promise<
        { id: string; approval: string; enabled: number; policy_version: number; policy_json: string }[]
      >,
      db.prepare("SELECT source_id,schedule_key,status FROM learning_discovery_jobs WHERE status IN ('done','failed')").all() as Promise<
        { source_id: string; schedule_key: string; status: string }[]
      >,
    ]);
    const bySource = new Map(sourceRows.map((r) => [r.id, r]));
    const doneJobs = new Set(jobRows.map((j) => `${j.source_id}::${j.schedule_key}`));

    for (const provider of sources) {
      const checkedAt = provider.checkedAt;
      const expires = new Date(Date.parse(checkedAt) + 90 * 86400000).toISOString();
      if (now >= expires || now < checkedAt) continue;
      const id = provider.id;
      const existing = bySource.get(id);
      if (existing && (existing.approval !== 'approved' || !existing.enabled)) continue;
      if (existing && JSON.parse(existing.policy_json).reviewedAt > checkedAt) continue;
      const scheduleKey = checkedAt + '-v' + (existing?.policy_version ?? 2);
      if (existing && doneJobs.has(`${id}::${scheduleKey}`)) continue;

      if (!existing) {
        await db.transaction(async (tx) => {
          await tx
            .prepare("INSERT INTO learning_providers (id,name,canonical_domain,organization_role) VALUES (?,?,?,'publisher') ON CONFLICT (id) DO NOTHING")
            .run(id, provider.name, provider.domain);
          await registerSource(tx, id, id, 'reviewed_import', provider.entry);
          const paths =
            id === 'programming-historian'
              ? ['en/lessons/', 'es/lecciones/', 'fr/lecons/', 'pt/licoes/'].map((p) => 'https://programminghistorian.org/' + p)
              : [provider.entry];
          const policy: SourcePolicy = {
            owner: 'Publisher metadata review',
            termsUrl: provider.terms,
            reviewedAt: checkedAt,
            attribution: provider.attribution,
            retention: 'Attributed bibliographic facts and evidence',
            allowedPaths: paths,
            trackingParams: [],
            groups: ['identity', 'details', 'facets', 'offers'],
            intervalSeconds: 1,
          };
          await approveSource(tx, id, 1, policy, expires, now);
        });
      }
      await scheduleDiscovery(db, id, scheduleKey, now);
      await runDiscoveryPage(db, id, new Map([[id, reviewedImport(provider.entry, JSON.stringify(provider.items))]]));
    }
    await installCatalogSources(db, now);

    const afterRow = (await db.prepare('SELECT COUNT(*) AS n FROM learning_sources').get()) as { n: number | string } | undefined;
    pilotReadyCache.set(scope, {
      sourceCount: Number(afterRow?.n ?? 0),
      dayBucket,
      checkedAtMs: Date.now(),
    });
  })();

  pilotInFlight.set(scope, work);
  try {
    await work;
  } finally {
    pilotInFlight.delete(scope);
  }
}

import type { DatabaseClient } from '../../../db/adapter';
import { publishObservation } from '../catalog';
import { approveSource, type SourcePolicy } from '../sourcePolicy';
import type { CourseObservation } from './index';
import sources from './catalogSources.json';
import snapshot from './catalogSnapshot.json';

const catalogMethod = 'official_catalog';
const observations = snapshot as unknown as Record<string, CourseObservation[]>;

/** Only a newly installed source gets its shipped observations. Refresh and review belong to the worker and admin. */
export async function installCatalogSources(db: DatabaseClient, now = new Date().toISOString(), selected?: ReadonlySet<string>) {
  const existingRows = (await db.prepare('SELECT id FROM learning_sources').all()) as { id: string }[];
  const existingIds = new Set(existingRows.map((r) => r.id));

  for (const source of sources) {
    if (selected && !selected.has(source.id)) continue;
    if (now < source.reviewedAt || now >= source.expiresAt) continue;
    if (existingIds.has(source.id)) continue;
    await db.transaction(async (tx) => {
      await tx
        .prepare("INSERT INTO learning_providers (id,name,canonical_domain,organization_role) VALUES (?,?,?,'publisher') ON CONFLICT (id) DO NOTHING")
        .run(source.providerId, source.name, source.domain);
      const created = await tx
        .prepare(
          `INSERT INTO learning_sources (id,provider_id,method,entry_url,policy_json,policy_version)
           VALUES (?,?,?,?,'{}',1) ON CONFLICT DO NOTHING`
        )
        .run(source.id, source.providerId, catalogMethod, source.entry);
      if (!created.changes) return;
      const policy: SourcePolicy = {
        owner: 'R1 publisher access review',
        termsUrl: source.terms,
        reviewedAt: source.reviewedAt,
        attribution: source.attribution,
        retention: 'Attributed offering metadata and verification evidence',
        allowedPaths: source.paths,
        trackingParams: [],
        groups: ['identity', 'details', 'facets', 'offers'],
        intervalSeconds: 2,
      };
      if (!(await approveSource(tx, source.id, 1, policy, source.expiresAt, now))) {
        throw new Error('Catalog review changed during installation');
      }
      const reviewed = { id: source.id, providerId: source.providerId, providerName: source.name, method: catalogMethod, version: 2, policy };
      for (const item of observations[source.id] ?? []) await publishObservation(tx, reviewed, item, now);
    });
  }
}

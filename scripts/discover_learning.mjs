// Operator entry point. Snapshot generation contacts publishers only. Scheduled refresh uses the durable database queue.
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import sources from '../src/server/services/learning/providers/catalogSources.json' with { type: 'json' };
import { liveCatalog } from './learning_catalog_adapters.mjs';
import { boundedText, officialUrl, utcInstant } from '../src/server/services/learning/sourcePolicy.ts';
import { classifyOffer, validateOffer } from '../src/server/services/learning/verification.ts';

const snapshotFile = fileURLToPath(new URL('../src/server/services/learning/providers/catalogSnapshot.json', import.meta.url));
const weeklyKey = (source, now) => 'catalog-' + Math.floor(Date.parse(now) / (source.cadenceDays * 86400000));
const history = (records) => records.map((r) => ({ key: r.providerKey, url: r.url, title: r.title, kind: r.kind }));

export async function writeSnapshot(selected, destination = snapshotFile, adapter = liveCatalog) {
  const lock = await open(destination + '.lock', 'wx');
  const temporary = destination + '.' + randomUUID() + '.tmp';
  try {
    let previous = {};
    try {
      previous = JSON.parse(await readFile(destination, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    for (const source of selected) {
      const now = new Date().toISOString();
      if (now < source.reviewedAt || source.expiresAt <= now) throw new Error('Source review is not current: ' + source.id);
      const old = previous[source.id] ?? [];
      const byKey = new Map(old.map((record) => [record.providerKey, record]));
      const feed = adapter(source, { known: history(old) });
      let cursor = null;
      let pages = 0;
      let observed = 0;
      do {
        const page = await feed.readPage({ entryUrl: source.entry, cursor, signal: AbortSignal.timeout(feed.pageTimeoutMs) });
        for (const record of page.items) {
          byKey.set(record.providerKey, record);
          observed++;
        }
        if (page.nextCursor !== null && (page.nextCursor === cursor || pages >= 999)) {
          throw new Error('Catalog pagination limit reached');
        }
        cursor = page.nextCursor;
        pages++;
      } while (cursor !== null);
      previous[source.id] = [...byKey.values()];
      const dupes = typeof feed.getDuplicateStats === 'function' ? feed.getDuplicateStats().prevented : 0;
      console.log(source.id, observed, 'observations in', pages, 'pages' + (dupes ? ` (${dupes} duplicates skipped)` : ''));
    }
    const verifiedAt = new Date().toISOString();
    for (const source of selected) {
      const urls = new Set();
      for (const item of previous[source.id]) {
        const url = officialUrl(item.url, { allowedPaths: source.paths, trackingParams: [] });
        if (urls.has(url) || utcInstant(item.checkedAt) > verifiedAt) {
          throw new Error('Duplicate URL or future observation in ' + source.id);
        }
        urls.add(url);
        boundedText(item.title, 300);
        boundedText(item.providerKey, 180);
        for (const offer of item.offers ?? []) validateOffer(offer, item.checkedAt);
      }
    }
    await writeFile(temporary, JSON.stringify(previous, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, destination);
  } finally {
    await lock.close();
    await unlink(temporary).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    await unlink(destination + '.lock');
  }
}

/** Schedule one job per reviewed source and calendar window. Existing pending jobs resume with their stored cursor. */
export async function refreshCatalogs(db, selected, { maxPages = 12, clock = () => new Date().toISOString(), makeAdapter = liveCatalog } = {}) {
  const { installCatalogSources } = await import('../src/server/services/learning/providers/catalogRegistry.ts');
  const { scheduleDiscovery, runDiscoveryPage } = await import('../src/server/services/learning/discovery.ts');
  await installCatalogSources(db, clock(), new Set(selected.map((source) => source.id)));
  const adapters = new Map();
  const summary = { published: 0, retry: 0, failed: 0, idle: 0, sources: {} };
  for (const source of selected) {
    const now = clock();
    if (now < source.reviewedAt || source.expiresAt <= now) {
      summary.sources[source.id] = 'review_expired';
      continue;
    }
    const registered = await db
      .prepare('SELECT approval,enabled,expires_at,provider_id,method,entry_url FROM learning_sources WHERE id=?')
      .get(source.id);
    if (
      !registered ||
      !registered.enabled ||
      registered.approval !== 'approved' ||
      registered.expires_at <= now ||
      registered.provider_id !== source.providerId ||
      registered.entry_url !== source.entry ||
      registered.method !== 'official_catalog'
    ) {
      summary.sources[source.id] = 'review_required';
      continue;
    }
    await scheduleDiscovery(db, source.id, weeklyKey(source, now), now);
    const job = await db
      .prepare(
        `SELECT status FROM learning_discovery_jobs WHERE source_id=? AND
      (status IN ('pending','leased') OR schedule_key=?) ORDER BY due_at DESC LIMIT 1`
      )
      .get(source.id, weeklyKey(source, now));
    summary.sources[source.id] = job?.status ?? 'idle';
    if (job?.status === 'done' || job?.status === 'failed') continue;
    const known = await db
      .prepare('SELECT provider_key AS key,canonical_url AS url,title,kind FROM external_learning_items WHERE source_id=?')
      .all(source.id);
    adapters.set(source.id, makeAdapter(source, { known, clock }));
  }
  let processed = 0;
  while (processed < maxPages) {
    let active = false;
    for (const id of adapters.keys()) {
      const outcome = await runDiscoveryPage(db, id, adapters, clock);
      if (outcome === 'idle') {
        summary.idle++;
        continue;
      }
      summary.sources[id] = outcome;
      if (outcome === 'published') summary.published++;
      else if (outcome === 'retry') summary.retry++;
      else if (outcome === 'failed') summary.failed++;
      active = true;
      if (++processed >= maxPages) break;
    }
    if (!active) break;
  }
  return summary;
}

/** Report per-source status, stale/failed/discontinued counts, and verified pricing/certificate breakdowns. */
export async function catalogStatus(db, { now = new Date().toISOString(), market = 'GLOBAL', sourceId } = {}) {
  const { installCatalogSources } = await import('../src/server/services/learning/providers/catalogRegistry.ts');
  await installCatalogSources(db, now);
  const sourceRows = await db
    .prepare(
      `SELECT s.id, s.provider_id, p.name AS provider_name, s.method, s.approval, s.enabled,
              s.expires_at, s.cursor_value, s.last_success_at, s.next_run_at
       FROM learning_sources s
       JOIN learning_providers p ON p.id = s.provider_id
       ${sourceId ? 'WHERE s.id = ?' : ''}
       ORDER BY p.name, s.id`
    )
    .all(...(sourceId ? [sourceId] : []));

  const itemStats = await db
    .prepare(
      `SELECT source_id, state, COUNT(*) AS n
       FROM external_learning_items
       GROUP BY source_id, state`
    )
    .all();

  const statsMap = new Map();
  for (const row of itemStats) {
    const entry = statsMap.get(row.source_id) ?? { verified: 0, unavailable: 0, discontinued: 0, outdated: 0, pending: 0 };
    entry[row.state] = Number(row.n);
    statsMap.set(row.source_id, entry);
  }

  const jobs = await db
    .prepare(
      `SELECT source_id, status, attempts, page_count, last_outcome, due_at
       FROM learning_discovery_jobs
       ORDER BY due_at DESC`
    )
    .all();
  const latestJob = new Map();
  for (const j of jobs) {
    if (!latestJob.has(j.source_id)) latestJob.set(j.source_id, j);
  }

  const offers = await db
    .prepare(
      `SELECT o.item_id, e.facts_json, o.checked_at
       FROM learning_offers o
       JOIN learning_verification_events e ON e.id = o.evidence_id
       JOIN external_learning_items i ON i.id = o.item_id
       WHERE i.state = 'verified'
       ORDER BY o.item_id, o.checked_at DESC`
    )
    .all();

  const byItem = new Map();
  for (const row of offers) {
    let parsed;
    try {
      parsed = JSON.parse(row.facts_json);
    } catch {
      continue;
    }
    const list = byItem.get(row.item_id) ?? [];
    list.push({ ...parsed, outcome: 'verified', locator: 'Catalog evidence', checkedAt: parsed.checkedAt ?? row.checked_at });
    byItem.set(row.item_id, list);
  }
  const classifications = {};
  let freeLearning = 0;
  let freeCertificate = 0;
  for (const list of byItem.values()) {
    const clsList = list.map((o) => {
      try {
        return classifyOffer(o, market, now);
      } catch {
        return 'unknown';
      }
    });
    const best = clsList.find((c) => c !== 'unknown') ?? 'unknown';
    classifications[best] = (classifications[best] ?? 0) + 1;
    if (list.some((o) => o.access === 'free' || o.access === 'audit')) freeLearning++;
    if (clsList.includes('free_with_free_certificate')) freeCertificate++;
  }

  const totalVerified = Number((await db.prepare("SELECT COUNT(*) AS n FROM external_learning_items WHERE state='verified'").get()).n);
  const providersCount = Number(
    (await db.prepare("SELECT COUNT(DISTINCT provider_id) AS n FROM external_learning_items WHERE state='verified'").get()).n
  );

  return {
    checkedAt: now,
    totals: {
      providers: providersCount,
      verifiedItems: totalVerified,
      freeLearning,
      freeCertificate,
      classifications,
    },
    sources: sourceRows.map((s) => {
      const counts = statsMap.get(s.id) ?? { verified: 0, unavailable: 0, discontinued: 0, outdated: 0, pending: 0 };
      const j = latestJob.get(s.id);
      return {
        id: s.id,
        provider: s.provider_name,
        method: s.method,
        approval: s.approval,
        enabled: Boolean(s.enabled),
        expiresAt: s.expires_at,
        lastSuccessAt: s.last_success_at,
        counts,
        latestJob: j ? { status: j.status, attempts: Number(j.attempts), pages: Number(j.page_count), outcome: j.last_outcome } : null,
      };
    }),
  };
}

function options(args) {
  const [action, ...flags] = args;
  if (!['snapshot', 'refresh', 'status'].includes(action)) throw new Error('Use snapshot, refresh, or status.');
  const opts = { action, maxPages: 12 };
  const used = new Set();
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i];
    if (used.has(flag)) throw new Error('Repeated option ' + flag);
    used.add(flag);
    if (flag === '--postgres') {
      opts.postgres = true;
      continue;
    }
    if (!['--source', '--sqlite', '--max-pages', '--out'].includes(flag) || !flags[i + 1] || flags[i + 1].startsWith('--')) {
      throw new Error('Invalid option ' + flag);
    }
    const v = flags[++i];
    if (flag === '--source') opts.source = v;
    if (flag === '--sqlite') opts.sqlite = v;
    if (flag === '--out') opts.output = v;
    if (flag === '--max-pages') opts.maxPages = Number(v);
  }
  if (!Number.isInteger(opts.maxPages) || opts.maxPages < 1 || opts.maxPages > 1000) throw new Error('Use a page budget of 1 to 1000.');
  if (action === 'snapshot' && (opts.sqlite || opts.postgres || used.has('--max-pages'))) {
    throw new Error('Snapshot accepts --source and --out.');
  }
  if (['refresh', 'status'].includes(action) && (Boolean(opts.sqlite) === Boolean(opts.postgres) || opts.output)) {
    throw new Error('Select one explicit database (--sqlite or --postgres).');
  }
  return opts;
}

async function main() {
  const opts = options(process.argv.slice(2));
  const selected = sources.filter((s) => !opts.source || s.id === opts.source);
  if (!selected.length) throw new Error('Unknown catalog source.');
  if (opts.action === 'snapshot') return writeSnapshot(selected, opts.output ? path.resolve(opts.output) : snapshotFile);
  if (opts.sqlite) {
    const file = path.resolve(opts.sqlite);
    if (!(await stat(file)).isFile()) throw new Error('Select an initialized SQLite database file.');
    Object.assign(process.env, { PLAYWRIGHT_TEST: '1', PLAYWRIGHT_TEST_DB_PATH: file, DB_PROVIDER: 'sqlite' });
  } else {
    if (!process.env.POSTGRES_URL) throw new Error('Explicit POSTGRES_URL required.');
    Object.assign(process.env, { PLAYWRIGHT_TEST: '0', DB_PROVIDER: 'postgres' });
  }
  const { getDb } = await import('../src/server/db/adapter.ts');
  const db = getDb();
  try {
    if (opts.action === 'status') {
      const report = await catalogStatus(db, { sourceId: opts.source });
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    const result = await refreshCatalogs(db, selected, opts);
    console.log(JSON.stringify(result));
    if (result.failed || Object.values(result.sources).includes('failed')) process.exitCode = 1;
  } finally {
    await db.close();
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(error.message);
    if (error.retryAfterSeconds > 0) console.error('Retry after at least', error.retryAfterSeconds, 'seconds.');
    process.exitCode = 1;
  });
}

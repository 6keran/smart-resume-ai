import type { DatabaseClient } from '../../db/adapter';
import { getProviderLogoSpec, type ProviderLogoSpec } from '@/lib/learning/providerLogos';
import { registerCatalogInvalidator } from './cacheRegistry';
import { getVerifiedCatalogSnapshot } from './recommendations';

const directoryCache = new Map<string, { builtAtMs: number; entries: ProviderDirectoryEntry[] }>();
const DIRECTORY_CACHE_TTL_MS = 60_000;

registerCatalogInvalidator(() => {
  directoryCache.clear();
});

function directoryScopeKey(db: DatabaseClient): string {
  if (db.isPostgres) {
    return 'pg:' + (process.env.POSTGRES_URL || 'default');
  }
  return 'sq:' + (process.env.PLAYWRIGHT_TEST_DB_PATH || process.env.SQLITE_PATH || 'default');
}

export interface ProviderDirectoryEntry {
  id: string;
  name: string;
  canonicalDomain: string;
  officialUrl: string;
  displayHost: string;
  offeringCount: number;
  categories: string[];
  disciplines: string[];
  brandRelationship: string | null;
  logo: ProviderLogoSpec;
}

const OFFICIAL_PROVIDER_URLS: Record<string, string> = {
  'aicte': 'https://learn.swayam2.ac.in/unique-courses?nc=AICTE',
  'cognitive-class': 'https://cognitiveclass.ai/courses',
  'github-certifications': 'https://learn.microsoft.com/en-us/credentials/certifications/',
  'google-skillshop': 'https://skillshop.exceedlms.com/student/catalog',
  'google-webdev': 'https://web.dev/learn',
  'great-learning': 'https://www.mygreatlearning.com/academy',
  'hugging-face': 'https://huggingface.co/learn',
  'ibm-skillsbuild': 'https://skillsbuild.org/digital-credentials',
  'linux-foundation': 'https://training.linuxfoundation.org/certification/',
  'microsoft-learn': 'https://learn.microsoft.com/en-us/training/',
  'microsoft-open-curricula': 'https://github.com/microsoft/',
  'mit-ocw': 'https://ocw.mit.edu/',
  'nptel': 'https://nptel.ac.in/courses',
  'programming-historian': 'https://programminghistorian.org/en/lessons/',
  'python-software-foundation': 'https://docs.python.org/3/howto/',
  'saylor-academy': 'https://learn.saylor.org/course/index.php',
  'simplilearn': 'https://www.simplilearn.com/',
  'software-carpentry': 'https://swcarpentry.github.io/',
  'swayam': 'https://swayam.gov.in/',
  'university-of-helsinki': 'https://fullstackopen.com/en/',
  'alison': 'https://alison.com/courses/business',
  'aws-training': 'https://aws.amazon.com/certification/',
  'comptia': 'https://www.comptia.org/en-us/certifications/',
  'fao-elearning': 'https://elearning.fao.org/course/index.php',
};

const BRAND_RELATIONSHIPS: Record<string, string> = {
  simplilearn: 'Includes Simplilearn certification programmes & free Simplilearn SkillUp courses',
  aicte: 'AICTE technical curriculum hosted via SWAYAM National Coordinator catalog',
  'google-webdev': 'Google Chrome Developers open web learning series (web.dev)',
};

function safeOfficialUrl(providerId: string, canonicalDomain: string, sourceEntries: string[]): string {
  const mapped = OFFICIAL_PROVIDER_URLS[providerId];
  if (mapped) return mapped;
  const firstEntry = sourceEntries.find((u) => /^https:\/\//i.test(u));
  if (firstEntry) return firstEntry;
  if (/^[a-z0-9.-]+$/i.test(canonicalDomain)) {
    return `https://${canonicalDomain}/`;
  }
  return 'https://smartresume.invalid/';
}

function normalizeDisplayHost(url: string, fallbackDomain: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return fallbackDomain.replace(/^www\./i, '');
  }
}

/**
 * Derives active verified provider summaries from the cached verified catalog snapshot
 * plus learning_providers/learning_sources metadata without re-running discipline regexes
 * on every SSR request. Both SQLite and PostgreSQL compatible.
 */
export async function getCertificationProvidersSummary(
  db: DatabaseClient,
  now = new Date().toISOString()
): Promise<ProviderDirectoryEntry[]> {
  const snapshot = await getVerifiedCatalogSnapshot(db, 'GLOBAL', now);
  const cacheKey = `${directoryScopeKey(db)}|${now.slice(0, 10)}|${snapshot.entries.length}|${snapshot.providers.join(',')}`;
  const existing = directoryCache.get(cacheKey);
  if (snapshot.cacheHit && existing && Date.now() - existing.builtAtMs < DIRECTORY_CACHE_TTL_MS) {
    return existing.entries;
  }

  const [providers, sources] = await Promise.all([
    db
      .prepare('SELECT id, name, canonical_domain FROM learning_providers ORDER BY name ASC')
      .all() as Promise<{ id: string; name: string; canonical_domain: string }[]>,
    db
      .prepare(
        "SELECT id, provider_id, entry_url FROM learning_sources WHERE enabled=1 AND approval='approved' AND expires_at>?"
      )
      .all(now) as Promise<{ id: string; provider_id: string | null; entry_url: string }[]>,
  ]);

  const activeProviderIds = new Set(
    sources.map((s) => s.provider_id).filter((id): id is string => Boolean(id))
  );

  const entryUrlsByProvider = new Map<string, string[]>();
  for (const s of sources) {
    if (!s.provider_id) continue;
    const list = entryUrlsByProvider.get(s.provider_id) ?? [];
    list.push(s.entry_url);
    entryUrlsByProvider.set(s.provider_id, list);
  }

  const itemCountByProviderName = new Map<string, number>();
  const categoryFreqByProviderName = new Map<string, Map<string, number>>();
  const disciplineFreqByProviderName = new Map<string, Map<string, number>>();

  for (const entry of snapshot.entries) {
    itemCountByProviderName.set(entry.provider, (itemCountByProviderName.get(entry.provider) ?? 0) + 1);
    const catFreq = categoryFreqByProviderName.get(entry.provider) ?? new Map<string, number>();
    for (const cat of entry.categories) {
      const label = cat.trim();
      if (label) catFreq.set(label, (catFreq.get(label) ?? 0) + 1);
    }
    categoryFreqByProviderName.set(entry.provider, catFreq);

    const discFreq = disciplineFreqByProviderName.get(entry.provider) ?? new Map<string, number>();
    for (const label of entry.disciplineLabels) {
      discFreq.set(label, (discFreq.get(label) ?? 0) + 1);
    }
    disciplineFreqByProviderName.set(entry.provider, discFreq);
  }

  const directory: ProviderDirectoryEntry[] = [];
  for (const p of providers) {
    const count = itemCountByProviderName.get(p.name) ?? 0;
    if (!activeProviderIds.has(p.id) && count === 0) continue;

    const officialUrl = safeOfficialUrl(p.id, p.canonical_domain, entryUrlsByProvider.get(p.id) ?? []);
    const freq = categoryFreqByProviderName.get(p.name);
    const categories = freq
      ? [...freq.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .slice(0, 3)
          .map(([cat]) => cat.charAt(0).toUpperCase() + cat.slice(1))
      : [];
    const discFreq = disciplineFreqByProviderName.get(p.name);
    const disciplines = discFreq
      ? [...discFreq.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .slice(0, 4)
          .map(([d]) => d)
      : [];

    directory.push({
      id: p.id,
      name: p.name,
      canonicalDomain: p.canonical_domain,
      officialUrl,
      displayHost: normalizeDisplayHost(officialUrl, p.canonical_domain),
      offeringCount: count,
      categories,
      disciplines,
      brandRelationship: BRAND_RELATIONSHIPS[p.id] ?? null,
      logo: getProviderLogoSpec(p.name),
    });
  }

  const sorted = directory.sort((a, b) => b.offeringCount - a.offeringCount || a.name.localeCompare(b.name));
  if (directoryCache.size > 16) directoryCache.clear();
  directoryCache.set(cacheKey, { builtAtMs: Date.now(), entries: sorted });
  return sorted;
}

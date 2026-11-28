import type { DatabaseClient } from '../../db/adapter';
import { getDb } from '../../db';
import { buildUnifiedStudentContext } from '../unifiedStudentContext';
import { readCatalogBatch } from './catalog';
import { importPilot } from './providers/pilot';
import { chooseExplanations } from './explanations';
import { LearningError } from './personal';
import type { OfferObservation } from './verification';
import { registerCatalogInvalidator } from './cacheRegistry';
import {
  classifyCredentialKind,
  classifyOfferingDisciplines,
  inferUserDisciplineSignals,
  type CredentialKindId,
  type OfferClassification,
} from '@/lib/learning/taxonomy';

export function tokens(text: string) {
  return text.toLowerCase().match(/[\p{L}\p{N}+#.]+/gu) ?? [];
}

export function coverage(skills: string[], needs: string[]) {
  const taught = new Set(skills.map((x) => x.toLowerCase()));
  return [...new Set(needs.map((x) => x.toLowerCase()))].filter((x) => taught.has(x));
}

function extractVocabMatches(texts: string[], vocab: string[], exclude = new Set<string>()) {
  const joined = ' ' + tokens(texts.join(' ')).join(' ') + ' ';
  return vocab.filter((term) => joined.includes(' ' + term + ' ') && !exclude.has(term));
}

export function durationBucketOf(durationHours: number | null, durationText: unknown): 'short' | 'medium' | 'long' | null {
  if (durationHours != null && durationHours > 0) {
    if (durationHours <= 5) return 'short';
    if (durationHours <= 20) return 'medium';
    return 'long';
  }
  const weeks = /(\d+)\s*weeks?\b/i.exec(String(durationText ?? ''))?.[1];
  if (weeks) {
    const w = Number(weeks);
    if (w <= 2) return 'short';
    if (w <= 8) return 'medium';
    return 'long';
  }
  return null;
}

export interface VerifiedCatalogEntry {
  id: string;
  title: string;
  kind: string;
  url: string;
  provider: string;
  termsUrl: string;
  attribution: string;
  details: Record<string, string>;
  lastVerifiedAt: string;
  discoveredAt: string;
  offers: (OfferObservation & { classification: string })[];
  skills: string[];
  roles: string[];
  categories: string[];
  activities: string[];
  facets: string[];
  duration: number | null;
  durationBucket: 'short' | 'medium' | 'long' | null;
  primaryDisciplineId: string;
  primaryDisciplineLabel: string;
  disciplineIds: string[];
  disciplineLabels: string[];
  primarySubjectId: string | null;
  primarySubjectLabel: string | null;
  subjectIds: string[];
  subjectLabels: string[];
  credentialKind: { id: CredentialKindId; label: string };
  primaryClassification: OfferClassification;
}

interface CatalogCacheEntry {
  fingerprint: string;
  builtAtMs: number;
  dayBucket: string;
  entries: VerifiedCatalogEntry[];
  providers: string[];
  vocab: string[];
}

const catalogCache = new Map<string, CatalogCacheEntry>();
const CATALOG_CACHE_TTL_MS = 60_000;

export function invalidateCatalogCache(): void {
  catalogCache.clear();
}
registerCatalogInvalidator(invalidateCatalogCache);

function dbScopeKey(db: DatabaseClient): string {
  if (db.isPostgres) {
    return 'pg:' + (process.env.POSTGRES_URL || 'default');
  }
  return 'sq:' + (process.env.PLAYWRIGHT_TEST_DB_PATH || process.env.SQLITE_PATH || 'default');
}

async function computeCatalogFingerprint(db: DatabaseClient, market: string, now: string): Promise<string> {
  const [itemAgg, srcAgg, schemaRow] = await Promise.all([
    db
      .prepare("SELECT COUNT(*) AS n, COALESCE(MAX(last_success_at),'') AS ts FROM external_learning_items WHERE state='verified'")
      .get() as Promise<{ n: number | string; ts: string }>,
    db
      .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(policy_version),0) AS pv FROM learning_sources WHERE enabled=1 AND approval='approved' AND expires_at>?")
      .get(now) as Promise<{ n: number | string; pv: number | string }>,
    db.isPostgres
      ? (db.prepare('SELECT current_schema() AS s').get() as Promise<{ s: string }>)
      : Promise.resolve({ s: 'main' }),
  ]);
  return `${dbScopeKey(db)}|${schemaRow?.s ?? 'main'}|${market}|${itemAgg?.n ?? 0}|${itemAgg?.ts ?? ''}|${srcAgg?.n ?? 0}|${srcAgg?.pv ?? 0}`;
}

/**
 * Loads all currently verified learning items, facets, and market-classified offers
 * using a DB-fingerprinted cache so repeated requests avoid re-parsing 300+ JSON rows.
 */
export async function getVerifiedCatalogSnapshot(
  db: DatabaseClient,
  market = 'GLOBAL',
  now = new Date().toISOString()
): Promise<{ entries: VerifiedCatalogEntry[]; providers: string[]; vocab: string[]; cacheHit: boolean }> {
  await importPilot(db);
  const fingerprint = await computeCatalogFingerprint(db, market, now);
  const dayBucket = now.slice(0, 10);
  const existing = catalogCache.get(fingerprint);
  if (existing && existing.dayBucket === dayBucket && Date.now() - existing.builtAtMs < CATALOG_CACHE_TTL_MS) {
    return {
      entries: existing.entries,
      providers: existing.providers,
      vocab: existing.vocab,
      cacheHit: true,
    };
  }

  const [facets, ids] = await Promise.all([
    db.prepare('SELECT item_id,facet_type,facet_key FROM learning_item_facets ORDER BY facet_key').all() as Promise<
      { item_id: string; facet_type: string; facet_key: string }[]
    >,
    db.prepare("SELECT id,discovered_at FROM external_learning_items WHERE state='verified' ORDER BY id").all() as Promise<
      { id: string; discovered_at: string }[]
    >,
  ]);

  const byId = new Map<string, typeof facets>();
  const vocabSet = new Set<string>();
  for (const f of facets) {
    const group = byId.get(f.item_id) ?? [];
    group.push(f);
    byId.set(f.item_id, group);
    if (f.facet_type === 'skill' || f.facet_type === 'technology') vocabSet.add(f.facet_key);
  }

  const dates = new Map(ids.map((i) => [i.id, i.discovered_at]));
  const entries: VerifiedCatalogEntry[] = [];

  for (let offset = 0; offset < ids.length; offset += 400) {
    for (const item of await readCatalogBatch(
      db,
      ids.slice(offset, offset + 400).map((i) => i.id),
      market,
      now
    )) {
      const f = byId.get(item.id) ?? [];
      const skills = f.filter((v) => ['skill', 'technology'].includes(v.facet_type)).map((v) => v.facet_key);
      const roles = f.filter((v) => v.facet_type === 'role').map((v) => v.facet_key);
      const categories = f.filter((v) => v.facet_type === 'category').map((v) => v.facet_key);
      const activities = f.filter((v) => v.facet_type === 'activity').map((v) => v.facet_key);
      const duration = Number(item.details.learningHours) || null;
      const durationBucket = durationBucketOf(duration, item.details.duration);
      const disc = classifyOfferingDisciplines({
        title: item.title,
        summary: item.details.summary,
        categories,
        skills,
        roles,
        provider: item.provider,
      });
      const primaryClassification =
        (item.offers.find((o) => o.classification !== 'unknown')?.classification as OfferClassification | undefined) ??
        'unknown';
      const credentialKind = classifyCredentialKind({
        kind: item.kind,
        provider: item.provider,
        title: item.title,
        certificateType: item.details.certificateType,
        examRequirements: item.details.examRequirements,
        classification: primaryClassification,
        attribution: item.details.attribution || item.attribution,
      });
      entries.push({
        ...item,
        skills,
        roles,
        categories,
        activities,
        facets: f.map((v) => v.facet_key),
        duration,
        durationBucket,
        discoveredAt: dates.get(item.id)!,
        ...disc,
        credentialKind,
        primaryClassification,
      });
    }
  }

  const providers = [...new Set(entries.map((e) => e.provider))].sort();
  const vocab = [...vocabSet].sort();

  if (catalogCache.size > 24) catalogCache.clear();
  catalogCache.set(fingerprint, {
    fingerprint,
    builtAtMs: Date.now(),
    dayBucket,
    entries,
    providers,
    vocab,
  });

  return { entries, providers, vocab, cacheHit: false };
}

export async function searchLearning(user: string, params: URLSearchParams, personal = false) {
  const db = getDb();
  const now = new Date().toISOString();
  const market = (params.get('market') || 'GLOBAL').toUpperCase();
  if (!/^(GLOBAL|[A-Z]{2})$/.test(market)) throw new LearningError('Invalid market.');
  if (params.has('hours') && !(Number(params.get('hours')) > 0)) throw new LearningError('Enter a positive duration.');
  const currency = (params.get('currency') || 'USD').toUpperCase();
  const basis = params.get('basis') || 'course';
  if (!/^[A-Z]{3}$/.test(currency) || !['course', 'exam', 'certificate', 'subscription'].includes(basis)) {
    throw new LearningError('Choose a valid currency and price basis.');
  }
  const durationBucket = params.get('duration');
  if (durationBucket && !['short', 'medium', 'long'].includes(durationBucket)) {
    throw new LearningError('Choose a valid duration range.');
  }
  const includeCompleted = params.get('includeCompleted') === '1';

  const q = (params.get('q') ?? '').trim().toLowerCase().slice(0, 160);
  const [catalog, states] = await Promise.all([
    getVerifiedCatalogSnapshot(db, market, now),
    db.prepare('SELECT item_id,status,saved FROM user_learning_tracking WHERE user_id=?').all(user) as Promise<
      { item_id: string; status: string | null; saved: number }[]
    >,
  ]);
  const byStatus = new Map<string, string | null>(states.map((t) => [t.item_id, t.status]));

  let needs: string[] = [];
  let reason = 'your selected skills';
  let preferredLevel = '';
  let targetRoleLower = '';
  let userSignals = { disciplineIds: [] as string[], subjectIds: [] as string[], isExplicitlyTechnicalIt: false };
  let jobs: { id: string; title: string }[] = [];

  if (personal) {
    const ctx = await buildUnifiedStudentContext(user);
    const jobId = params.get('job');
    const resumeId = params.get('resume');
    const goal = params.get('skill')?.trim();
    preferredLevel = /student|entry|fresher|beginner/i.test(ctx.careerGoal.experienceLevel) ? 'beginner' : '';
    jobs = ctx.savedJobs.jobs.map((j) => ({ id: j.id, title: j.jobTitle }));
    const vocab = catalog.vocab;
    const known = new Set([...ctx.skills.verified, ...ctx.skills.confirmed].map((s) => s.name.toLowerCase()));
    userSignals = inferUserDisciplineSignals({
      discipline: ctx.studentProfile?.preferences?.discipline,
      degree: ctx.academic?.degree,
      fieldOfStudy: ctx.academic?.fieldOfStudy,
      professionOrIndustry: ctx.studentProfile?.preferences?.professionOrIndustry || ctx.careerGoal.targetIndustry,
      targetRole: ctx.careerGoal.targetRole,
      careerInterests: ctx.careerInterests.primaryInterests,
      skillsToDevelop: ctx.studentProfile?.preferences?.skillsToDevelop,
      coursework: ctx.academic?.coursework,
    });

    if ([goal, jobId, resumeId].filter(Boolean).length > 1) {
      throw new LearningError('Choose one target skill, job, or résumé per search.');
    }

    if (goal) {
      needs = [goal];
    } else if (jobId) {
      const job = ctx.savedJobs.jobs.find((j) => j.id === jobId);
      if (!job) throw new LearningError('Job unavailable.', 404);
      needs = extractVocabMatches([job.jobTitle, job.descriptionSnippet ?? ''], vocab, known);
      reason = 'your selected job';
    } else if (resumeId) {
      const resume = await db.prepare('SELECT resume_data FROM resumes WHERE user_id=? AND id=?').get(user, resumeId);
      if (!resume) throw new LearningError('Résumé unavailable.', 404);
      const analysis = await db
        .prepare('SELECT missing_keywords FROM resume_analyses WHERE user_id=? AND resume_id=? ORDER BY analyzed_at DESC LIMIT 1')
        .get(user, resumeId);
      let keywords: unknown = [];
      try {
        keywords = JSON.parse(analysis?.missing_keywords ?? '[]');
      } catch {
        keywords = [];
      }
      const vocabSet = new Set(vocab);
      needs = Array.isArray(keywords) ? keywords.filter((s): s is string => typeof s === 'string' && vocabSet.has(s.toLowerCase())) : [];
      if (!needs.length && typeof resume.resume_data === 'string') {
        needs = extractVocabMatches([resume.resume_data], vocab, known);
      }
      reason = 'the selected résumé analysis';
    } else {
      const signals: string[] = [];
      const collected = new Set<string>();
      const pushNeed = (items: string[], label?: string) => {
        const before = collected.size;
        for (const item of items) {
          const clean = item.trim().toLowerCase();
          if (clean) collected.add(clean);
        }
        if (label && collected.size > before) signals.push(label);
      };

      if (ctx.careerGoal.goalSet) {
        targetRoleLower = ctx.careerGoal.targetRole?.toLowerCase() ?? '';
        pushNeed([...ctx.skills.missingCritical, ...ctx.skills.missingRecommended], `your ${ctx.careerGoal.targetRole} goal`);
      } else if (ctx.skills.missingCritical.length || ctx.skills.missingRecommended.length) {
        pushNeed([...ctx.skills.missingCritical, ...ctx.skills.missingRecommended], 'your target role skill gaps');
      }

      if (ctx.resume.missingKeywords.length) {
        pushNeed(
          ctx.resume.missingKeywords.filter((k) => vocab.includes(k.toLowerCase())),
          'ATS keyword gaps'
        );
      }

      if (ctx.savedJobs.jobs.length) {
        const jobMatches = extractVocabMatches(
          ctx.savedJobs.jobs.map((j) => `${j.jobTitle} ${j.descriptionSnippet ?? ''}`),
          vocab,
          known
        );
        pushNeed(jobMatches, 'saved job requirements');
      }

      const projectTechs = [
        ...ctx.projects.projects.flatMap((p) => p.techStack ?? []),
        ...(ctx.academic?.documentedProjects ?? []).flatMap((p) => p.techStack ?? []),
      ];
      if (projectTechs.length) {
        pushNeed(extractVocabMatches(projectTechs, vocab, known), 'your project stack');
      }

      if (ctx.academic?.fieldOfStudy || ctx.academic?.coursework?.length) {
        const eduTexts = [ctx.academic.fieldOfStudy ?? '', ...(ctx.academic.coursework ?? [])];
        pushNeed(extractVocabMatches(eduTexts, vocab, known), 'your academic background');
      }

      if (ctx.experience.items.length || ctx.experience.primaryRole) {
        const expTexts = [
          ctx.experience.primaryRole ?? '',
          ...ctx.experience.items.flatMap((e) => [e.position ?? '', e.description ?? '', ...(e.bullets ?? [])]),
        ];
        pushNeed(extractVocabMatches(expTexts, vocab, known), 'your work experience');
      }

      if (!collected.size && ctx.studentProfile?.preferences?.skillsToDevelop?.length) {
        pushNeed(ctx.studentProfile.preferences.skillsToDevelop, 'your target skills');
      }
      if (!collected.size && ctx.careerInterests.primaryInterests.length) {
        pushNeed(extractVocabMatches(ctx.careerInterests.primaryInterests, vocab, known), 'your career interests');
      }

      needs = [...collected];
      if (signals.length === 1) reason = signals[0];
      else if (signals.length > 1) reason = signals.slice(0, 3).join(', ');
    }
  }

  needs = [...new Set(needs.map((n) => n.toLowerCase()))];

  const all = catalog.entries.map((item) => {
    const covered = coverage(item.skills, needs);
    const roleMatch = Boolean(targetRoleLower && item.roles.some((r) => targetRoleLower.includes(r) || r.includes(targetRoleLower)));
    const disciplineMatch = Boolean(
      userSignals.subjectIds.some((s) => item.subjectIds.includes(s)) ||
        userSignals.disciplineIds.some((d) => item.disciplineIds.includes(d))
    );
    const exact = item.offers.find((o) => o.amount && o.amount.currency === currency && o.amount.basis === basis)?.amount;
    const evidence: Record<string, string> = {};
    if (covered.length || disciplineMatch) {
      if (covered.length) evidence.skills = 'Addresses ' + covered.join(', ') + '.';
      if (disciplineMatch) evidence.discipline = `Aligned with ${item.primarySubjectLabel || item.primaryDisciplineLabel}.`;
      if (preferredLevel && String(item.details.level ?? '').toLowerCase() === preferredLevel) {
        evidence.level = 'The provider lists this as a beginner offering.';
      }
      if (item.activities.some((act) => ['project', 'hands-on', 'lab'].includes(act))) {
        evidence.practice = 'The provider documents a practical activity.';
      }
      if (item.offers.some((o) => o.access === 'free')) {
        evidence.free = 'Learning access is free according to the provider.';
      }
      if (roleMatch) {
        evidence.role = 'Aligned with your target role.';
      }
    }
    const matchReason = covered.length
      ? 'Covers ' + covered.length + ' of ' + needs.length + ' skill gaps for ' + reason + ': ' + covered.join(', ')
      : roleMatch
        ? 'Aligned with your target role (' + targetRoleLower + ')'
        : disciplineMatch
          ? `Aligned with your ${item.primarySubjectLabel || item.primaryDisciplineLabel} background`
          : null;

    return {
      ...item,
      evidence,
      roleMatch,
      disciplineMatch,
      cost: exact
        ? exact.minor / 10 ** exact.scale
        : item.offers.some(
              (o) =>
                (basis === 'course' && o.access === 'free') ||
                (basis === 'certificate' && o.classification === 'free_with_free_certificate')
            )
          ? 0
          : null,
      covered,
      reason: matchReason,
      status: byStatus.get(item.id) ?? null,
    };
  });

  const providers = catalog.providers;
  const disciplineFilter = (params.get('discipline') ?? '').trim().toLowerCase();
  const subjectFilter = (params.get('subject') ?? '').trim().toLowerCase();
  const certTypeFilter = (params.get('certType') ?? '').trim().toLowerCase();
  const deliveryFilter = (params.get('delivery') ?? '').trim().toLowerCase();

  const filtered = all.filter((i) => {
    if (personal) {
      if (!includeCompleted && i.status === 'completed') return false;
      if (i.status === 'in_progress') return false;
      if (!i.covered.length && !i.roleMatch && !i.disciplineMatch) return false;
      if (
        userSignals.disciplineIds.length > 0 &&
        !userSignals.isExplicitlyTechnicalIt &&
        !i.covered.length &&
        !i.disciplineMatch &&
        i.primaryDisciplineId === 'engineering' &&
        ['computer-science', 'information-technology'].includes(i.primarySubjectId || '')
      ) {
        return false;
      }
    }
    const words = [
      i.title,
      i.provider,
      i.details.summary,
      i.details.institution,
      i.details.certificateType,
      i.primaryDisciplineLabel,
      ...i.disciplineLabels,
      ...i.subjectLabels,
      i.credentialKind.label,
      ...i.facets,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (q && !tokens(q).every((t) => words.includes(t))) return false;
    if (params.get('provider') && params.get('provider') !== i.provider) return false;
    if (disciplineFilter && !i.disciplineIds.includes(disciplineFilter)) return false;
    if (subjectFilter && !i.subjectIds.includes(subjectFilter)) return false;
    if (certTypeFilter && i.credentialKind.id !== certTypeFilter) return false;
    if (deliveryFilter === 'online') {
      const del = `${i.details.delivery ?? ''} ${i.details.format ?? ''}`.toLowerCase();
      if (!/online|self-paced|mooc|open/i.test(del)) return false;
    }
    if (params.get('category') && !i.categories.includes(params.get('category')!.toLowerCase())) return false;
    for (const key of ['level', 'language', 'format']) {
      if (params.get(key) && String(i.details[key] ?? '').toLowerCase() !== params.get(key)!.toLowerCase()) return false;
    }
    if (params.get('hours') && (i.duration == null || i.duration > Number(params.get('hours')))) return false;
    if (durationBucket && i.durationBucket !== durationBucket) return false;
    if (
      params.get('kind') === 'credential' &&
      !['certification', 'exam'].includes(i.kind) &&
      !i.offers.some((o) => ['certificate', 'exam'].includes(o.credential) && o.terms?.issuer)
    ) {
      return false;
    }
    const price = params.get('price');
    if (price === 'free' && !i.offers.some((o) => ['free', 'audit'].includes(o.access))) return false;
    if (price === 'paid' && !i.offers.some((o) => o.access === 'paid' || o.fee === 'paid')) return false;
    if (price === 'free_certificate' && !i.offers.some((o) => o.classification === 'free_with_free_certificate')) return false;
    if (
      price === 'paid_certificate' &&
      !i.offers.some((o) =>
        ['free_with_paid_certificate', 'audit_with_paid_certificate', 'paid_exam', 'paid_including_certificate', 'paid_with_separate_certificate'].includes(
          o.classification
        )
      )
    ) {
      return false;
    }
    if (
      price &&
      [
        'free_with_free_certificate',
        'free_with_paid_certificate',
        'audit_with_paid_certificate',
        'paid_including_certificate',
        'paid_with_separate_certificate',
        'paid_exam',
        'free_material',
        'unknown',
      ].includes(price) &&
      !i.offers.some((o) => o.classification === price) &&
      !(price === 'unknown' && i.primaryClassification === 'unknown')
    ) {
      return false;
    }
    return true;
  });

  const sort = params.get('sort') ?? 'relevance';
  filtered.sort((a, b) => {
    if (sort === 'title') return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
    if (sort === 'provider') return a.provider.localeCompare(b.provider) || a.title.localeCompare(b.title);
    if (sort === 'verified') return b.lastVerifiedAt.localeCompare(a.lastVerifiedAt) || a.id.localeCompare(b.id);
    if (sort === 'cost' || sort === 'duration') {
      const x = sort === 'cost' ? a.cost : a.duration;
      const y = sort === 'cost' ? b.cost : b.duration;
      if (x !== y) return x == null ? 1 : y == null ? -1 : x - y;
    }
    if (sort === 'relevance' && a.covered.length !== b.covered.length) return b.covered.length - a.covered.length;
    if (sort === 'relevance' && personal) {
      const fit = (v: typeof a) =>
        (v.disciplineMatch ? 2 : 0) +
        Number(!!v.evidence.level) +
        Number(!!v.evidence.practice) +
        Number(v.roleMatch) +
        (v.offers.some((o) => o.classification === 'free_with_free_certificate') ? 1 : 0);
      if (fit(a) !== fit(b)) return fit(b) - fit(a);
      const freeScore = (v: typeof a) => (v.offers.some((o) => o.access === 'free') ? 1 : 0);
      if (freeScore(a) !== freeScore(b)) return freeScore(b) - freeScore(a);
    }
    return b.discoveredAt.localeCompare(a.discoveredAt) || a.id.localeCompare(b.id);
  });

  const cursor = params.get('after');
  const pos = cursor ? filtered.findIndex((i) => i.id === cursor) + 1 : 0;
  if (cursor && !pos) throw new LearningError('Results changed. Restart the search.', 409);
  const items = filtered.slice(pos, pos + 24);
  if (personal && params.get('explain') === '1') {
    const choices = await chooseExplanations(items.map((i, k) => ({ key: String(k), reasons: Object.keys(i.evidence) })));
    items.forEach((item, k) => {
      const code = choices.get(String(k));
      if (code && code !== 'skills' && item.reason) item.reason += ' ' + item.evidence[code];
    });
  }
  const disciplineCounts = new Map<string, { id: string; label: string; count: number }>();
  for (const entry of all) {
    for (let idx = 0; idx < entry.disciplineIds.length; idx++) {
      const id = entry.disciplineIds[idx];
      const label = entry.disciplineLabels[idx] || id;
      const cur = disciplineCounts.get(id) ?? { id, label, count: 0 };
      cur.count++;
      disciplineCounts.set(id, cur);
    }
  }
  return {
    items,
    providers,
    disciplines: [...disciplineCounts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    coverage: { providers: providers.length, items: all.length, disciplines: disciplineCounts.size },
    total: filtered.length,
    jobs,
    next: pos + items.length < filtered.length ? items.at(-1)?.id : null,
  };
}

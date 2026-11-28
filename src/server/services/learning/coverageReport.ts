import type { DatabaseClient } from '../../db/adapter';
import {
  ALL_DISCIPLINES,
  DISCIPLINE_TAXONOMY,
  OFFER_CLASSIFICATION_LABELS,
  type OfferClassification,
} from '@/lib/learning/taxonomy';
import { getVerifiedCatalogSnapshot } from './recommendations';
import { RESTRICTED_EXTERNAL_SOURCES, type RestrictedSourceRecord } from './sourceCompliance';

export interface DisciplineCoverageRow {
  id: string;
  label: string;
  offeringCount: number;
  providerCount: number;
  providers: string[];
  subjectCoverageCount: number;
  totalSubjects: number;
  missingSubjects: string[];
  isUnderrepresented: boolean;
}

export interface LearningCoverageReport {
  generatedAt: string;
  totals: {
    activeProviders: number;
    indexedOfferings: number;
    disciplinesRepresented: number;
    totalTaxonomyDisciplines: number;
    verifiedFreeCourses: number;
    verifiedFreeCertificates: number;
    paidCertificationsOrExams: number;
    unknownCertificateInfo: number;
    lastSuccessfulDiscovery: string | null;
    failedOrPausedSources: number;
    restrictedExternalSources: number;
  };
  classifications: Array<{
    key: OfferClassification;
    label: string;
    count: number;
  }>;
  disciplines: DisciplineCoverageRow[];
  missingOrUnderrepresentedDisciplines: string[];
  sourceHealth: Array<{
    id: string;
    provider: string;
    method: string;
    approval: string;
    enabled: boolean;
    verifiedCount: number;
    unavailableCount: number;
    discontinuedCount: number;
    lastSuccessAt: string | null;
    expiresAt: string | null;
    jobStatus: string | null;
    jobAttempts: number;
    jobPages: number;
    jobOutcome: string | null;
  }>;
  restrictedSources: RestrictedSourceRecord[];
}

export async function buildLearningCoverageReport(
  db: DatabaseClient,
  market = 'GLOBAL',
  now = new Date().toISOString()
): Promise<LearningCoverageReport> {
  const snapshot = await getVerifiedCatalogSnapshot(db, market, now);

  const [sourceRows, itemCounts, jobRows] = await Promise.all([
    db
      .prepare(
        'SELECT s.id, s.provider_id, p.name AS provider_name, s.method, s.approval, s.enabled, s.last_success_at, s.expires_at FROM learning_sources s JOIN learning_providers p ON p.id=s.provider_id ORDER BY p.name, s.id'
      )
      .all() as Promise<
      {
        id: string;
        provider_id: string;
        provider_name: string;
        method: string;
        approval: string;
        enabled: number;
        last_success_at: string | null;
        expires_at: string | null;
      }[]
    >,
    db.prepare('SELECT source_id, state, COUNT(*) AS n FROM external_learning_items GROUP BY source_id, state').all() as Promise<
      { source_id: string; state: string; n: number | string }[]
    >,
    db
      .prepare('SELECT source_id, status, attempts, page_count, last_outcome, due_at FROM learning_discovery_jobs ORDER BY due_at DESC')
      .all() as Promise<
      {
        source_id: string;
        status: string;
        attempts: number | string;
        page_count: number | string;
        last_outcome: string | null;
        due_at: string;
      }[]
    >,
  ]);

  const countsBySource = new Map<string, Record<string, number>>();
  for (const r of itemCounts) {
    const cur = countsBySource.get(r.source_id) ?? {};
    cur[r.state] = Number(r.n);
    countsBySource.set(r.source_id, cur);
  }
  const latestJobBySource = new Map<string, (typeof jobRows)[number]>();
  for (const j of jobRows) {
    if (!latestJobBySource.has(j.source_id)) latestJobBySource.set(j.source_id, j);
  }

  const classCounts = new Map<OfferClassification, number>();
  let verifiedFreeCourses = 0;
  let verifiedFreeCertificates = 0;
  let paidCertificationsOrExams = 0;
  let unknownCertificateInfo = 0;

  const discOfferings = new Map<string, number>();
  const discProviders = new Map<string, Set<string>>();
  const discSubjects = new Map<string, Set<string>>();

  const subjectToDisciplineId = new Map<string, string>();
  for (const d of DISCIPLINE_TAXONOMY) {
    for (const s of d.subjects) {
      subjectToDisciplineId.set(s.id, d.id);
    }
  }

  for (const entry of snapshot.entries) {
    const cls = entry.primaryClassification;
    classCounts.set(cls, (classCounts.get(cls) ?? 0) + 1);
    if (entry.offers.some((o) => o.access === 'free' || o.access === 'audit')) verifiedFreeCourses++;
    if (cls === 'free_with_free_certificate') verifiedFreeCertificates++;
    if (['free_with_paid_certificate', 'audit_with_paid_certificate', 'paid_including_certificate', 'paid_with_separate_certificate', 'paid_exam'].includes(cls)) {
      paidCertificationsOrExams++;
    }
    if (cls === 'unknown') unknownCertificateInfo++;

    for (const discId of entry.disciplineIds) {
      discOfferings.set(discId, (discOfferings.get(discId) ?? 0) + 1);
      const pSet = discProviders.get(discId) ?? new Set<string>();
      pSet.add(entry.provider);
      discProviders.set(discId, pSet);
    }
    for (const subjId of entry.subjectIds) {
      const defId = subjectToDisciplineId.get(subjId);
      if (defId) {
        const sSet = discSubjects.get(defId) ?? new Set<string>();
        sSet.add(subjId);
        discSubjects.set(defId, sSet);
      }
    }
  }

  const disciplines: DisciplineCoverageRow[] = DISCIPLINE_TAXONOMY.map((d) => {
    const offeringCount = discOfferings.get(d.id) ?? 0;
    const providers = [...(discProviders.get(d.id) ?? new Set<string>())].sort();
    const coveredSubj = discSubjects.get(d.id) ?? new Set<string>();
    const missingSubjects = d.subjects.filter((s) => !coveredSubj.has(s.id)).map((s) => s.label);
    return {
      id: d.id,
      label: d.label,
      offeringCount,
      providerCount: providers.length,
      providers,
      subjectCoverageCount: coveredSubj.size,
      totalSubjects: d.subjects.length,
      missingSubjects,
      isUnderrepresented: offeringCount < 5 || providers.length < 2,
    };
  });

  const lastSuccessfulDiscovery =
    sourceRows
      .map((s) => s.last_success_at)
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1) ?? null;

  const sourceHealth = sourceRows.map((s) => {
    const st = countsBySource.get(s.id) ?? {};
    const j = latestJobBySource.get(s.id);
    return {
      id: s.id,
      provider: s.provider_name,
      method: s.method,
      approval: s.approval,
      enabled: Boolean(s.enabled),
      verifiedCount: st.verified ?? 0,
      unavailableCount: st.unavailable ?? 0,
      discontinuedCount: st.discontinued ?? 0,
      lastSuccessAt: s.last_success_at,
      expiresAt: s.expires_at,
      jobStatus: j?.status ?? null,
      jobAttempts: Number(j?.attempts ?? 0),
      jobPages: Number(j?.page_count ?? 0),
      jobOutcome: j?.last_outcome ?? null,
    };
  });

  const failedOrPausedSources = sourceHealth.filter(
    (s) => !s.enabled || s.approval === 'paused' || s.jobStatus === 'failed'
  ).length;

  const classificationOrder: OfferClassification[] = [
    'free_with_free_certificate',
    'free_with_paid_certificate',
    'audit_with_paid_certificate',
    'paid_including_certificate',
    'paid_with_separate_certificate',
    'paid_exam',
    'free_material',
    'unknown',
  ];

  return {
    generatedAt: now,
    totals: {
      activeProviders: snapshot.providers.length,
      indexedOfferings: snapshot.entries.length,
      disciplinesRepresented: disciplines.filter((d) => d.offeringCount > 0).length,
      totalTaxonomyDisciplines: ALL_DISCIPLINES.length,
      verifiedFreeCourses,
      verifiedFreeCertificates,
      paidCertificationsOrExams,
      unknownCertificateInfo,
      lastSuccessfulDiscovery,
      failedOrPausedSources,
      restrictedExternalSources: RESTRICTED_EXTERNAL_SOURCES.length,
    },
    classifications: classificationOrder.map((key) => ({
      key,
      label: OFFER_CLASSIFICATION_LABELS[key],
      count: classCounts.get(key) ?? 0,
    })),
    disciplines,
    missingOrUnderrepresentedDisciplines: disciplines.filter((d) => d.isUnderrepresented).map((d) => d.label),
    sourceHealth,
    restrictedSources: RESTRICTED_EXTERNAL_SOURCES,
  };
}


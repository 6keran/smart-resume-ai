// Universal Multi-Discipline Course & Certification Discovery Regression Suite (R4)
// Exercises all 10 required user profiles, taxonomy, 8 pricing classes, search/filters,
// provider deduplication, coverage report accuracy, and SQLite/PostgreSQL parity.
import assert from 'node:assert/strict';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { mock } from 'node:test';
import snapshot from '../src/server/services/learning/providers/pilot.json' with { type: 'json' };
import catalogSnapshot from '../src/server/services/learning/providers/catalogSnapshot.json' with { type: 'json' };

const { default: reviewed } = await import('../src/server/services/learning/providers/reviewedCredentials.json', { with: { type: 'json' } });
const reviewTime = Math.max(
  ...[...snapshot.sources, ...reviewed].flatMap((s) => s.items).map((i) => Date.parse(i.checkedAt)),
  ...Object.values(catalogSnapshot).flat().filter((i) => i.state === 'verified').map((i) => Date.parse(i.checkedAt))
);
mock.timers.enable({ apis: ['Date'], now: reviewTime + 1000 });

const port = process.argv[2] === '--postgres-port' ? Number(process.argv[3]) : null;
let sandboxDir = null;
if (port !== null) {
  assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
  process.env.POSTGRES_URL = `postgresql://discovery_fixture:synthetic_fixture@127.0.0.1:${port}/discovery_fixture`;
  process.env.DB_PROVIDER = 'postgres';
  process.env.PLAYWRIGHT_TEST = '0';
} else {
  assert.equal(process.argv.length, 2);
  const root = path.resolve('data/test_sandboxes');
  mkdirSync(root, { recursive: true });
  sandboxDir = mkdtempSync(path.join(root, 'r4-universal-'));
  const dbPath = path.join(sandboxDir, 'r4.sqlite');
  Object.assign(process.env, {
    PLAYWRIGHT_TEST: '1',
    DB_PROVIDER: 'sqlite',
    PLAYWRIGHT_TEST_DB_PATH: dbPath,
    SQLITE_PATH: dbPath,
    STAGING_DB_PATH: dbPath,
  });
}

const { getDb, closeDb, upsertStudentProfile } = await import('../src/server/db/index.ts');
const { searchLearning, getVerifiedCatalogSnapshot } = await import('../src/server/services/learning/recommendations.ts');
const { generateCareerLearningPlan } = await import('../src/server/services/learning/careerEngine.ts');
const { getCertificationProvidersSummary } = await import('../src/server/services/learning/providerDirectory.ts');
const { buildLearningCoverageReport } = await import('../src/server/services/learning/coverageReport.ts');
const { classifyOffer } = await import('../src/server/services/learning/verification.ts');
const { changeTracking, recordCredential, personalLibrary } = await import('../src/server/services/learning/personal.ts');
const { DISCIPLINE_TAXONOMY, classifyCredentialKind } = await import('../src/lib/learning/taxonomy.ts');

const db = getDb();
const run = (sql, ...args) => db.prepare(sql).run(...args);
const stamp = new Date().toISOString();
const stampDay = stamp.slice(0, 10);

async function makeUser(label) {
  const id = randomUUID();
  await run(
    'INSERT INTO users (id,name,session_token,created_at,updated_at,last_active_at) VALUES (?,?,?,?,?,?)',
    id,
    label,
    id,
    stamp,
    stamp,
    stamp
  );
  return id;
}

let passed = 0;
async function test(label, fn) {
  await fn();
  console.log('PASS', ++passed, label);
}

try {
  const guestExplorerId = await makeUser('No Profile User');

  await test('taxonomy covers all required disciplines and 8 pricing/credential classes remain distinct', async () => {
    const ids = new Set(DISCIPLINE_TAXONOMY.map((d) => d.id));
    for (const req of ['engineering', 'business', 'science', 'healthcare', 'arts_humanities', 'design', 'education', 'law_compliance', 'agriculture', 'hospitality', 'vocational', 'professional_skills']) {
      assert.ok(ids.has(req), `Missing discipline: ${req}`);
    }
    const base = {
      market: 'GLOBAL',
      tier: 'Test tier',
      locator: 'Test locator',
      checkedAt: stamp,
      expiresAt: new Date(Date.parse(stamp) + 86_400_000).toISOString(),
      outcome: 'verified',
      terms: { accessLocator: 'a', credentialLocator: 'c', issuer: 'Test Issuer' },
    };
    assert.equal(classifyOffer({ ...base, access: 'free', credential: 'certificate', fee: 'free' }, 'GLOBAL', stamp), 'free_with_free_certificate');
    assert.equal(classifyOffer({ ...base, access: 'free', credential: 'certificate', fee: 'paid' }, 'GLOBAL', stamp), 'free_with_paid_certificate');
    assert.equal(classifyOffer({ ...base, access: 'audit', credential: 'certificate', fee: 'paid' }, 'GLOBAL', stamp), 'audit_with_paid_certificate');
    assert.equal(classifyOffer({ ...base, access: 'paid', credential: 'certificate', fee: 'included' }, 'GLOBAL', stamp), 'paid_including_certificate');
    assert.equal(classifyOffer({ ...base, access: 'paid', credential: 'certificate', fee: 'paid' }, 'GLOBAL', stamp), 'paid_with_separate_certificate');
    assert.equal(classifyOffer({ ...base, access: 'unknown', credential: 'exam', fee: 'paid' }, 'GLOBAL', stamp), 'paid_exam');
    assert.equal(classifyOffer({ ...base, access: 'free', credential: 'none', fee: 'none' }, 'GLOBAL', stamp), 'free_material');
    assert.equal(classifyOffer({ ...base, access: 'free', credential: 'unknown', fee: 'unknown' }, 'GLOBAL', stamp), 'unknown');

    const compCert = classifyCredentialKind({ kind: 'course', provider: 'Alison', classification: 'free_with_paid_certificate' });
    assert.equal(compCert.id, 'course_completion_certificate');
    assert.notEqual(compCert.id, 'professional_licence');
  });

  await test('catalog preserves baseline 320+ offerings, has no duplicate providers, and represents multi-discipline sources', async () => {
    const snap = await getVerifiedCatalogSnapshot(db, 'GLOBAL', stamp);
    assert.ok(snap.entries.length >= 320, `Expected >= 320 entries, got ${snap.entries.length}`);

    const providers = await getCertificationProvidersSummary(db, stamp);
    const providerNames = providers.map((p) => p.name.toLowerCase());
    assert.equal(new Set(providerNames).size, providerNames.length, 'Duplicate provider name detected');
    const simplilearns = providers.filter((p) => p.name.toLowerCase().includes('simplilearn'));
    assert.equal(simplilearns.length, 1, 'Simplilearn should not be duplicated');

    const report = await buildLearningCoverageReport(db, 'GLOBAL', stamp);
    assert.equal(report.totals.indexedOfferings, snap.entries.length);
    assert.equal(report.totals.activeProviders, providers.length);
    assert.ok(report.totals.disciplinesRepresented >= 8, `Expected >=8 represented disciplines, got ${report.totals.disciplinesRepresented}`);
    assert.ok(report.restrictedSources.length >= 10);
  });

  await test('multi-discipline search, filtering, sorting, and cursor pagination work across branches', async () => {
    const mech = await searchLearning(guestExplorerId, new URLSearchParams({ subject: 'mechanical-engineering' }));
    assert.ok(mech.total >= 1, 'Expected mechanical engineering offerings');
    assert.ok(mech.items.every((i) => i.subjectIds.includes('mechanical-engineering')));

    const elec = await searchLearning(guestExplorerId, new URLSearchParams({ subject: 'electrical-engineering' }));
    assert.ok(elec.total >= 1, 'Expected electrical engineering offerings');

    const civil = await searchLearning(guestExplorerId, new URLSearchParams({ subject: 'civil-engineering' }));
    assert.ok(civil.total >= 1, 'Expected civil engineering offerings');

    const biz = await searchLearning(guestExplorerId, new URLSearchParams({ discipline: 'business' }));
    assert.ok(biz.total >= 5, 'Expected business & commerce offerings');

    const hc = await searchLearning(guestExplorerId, new URLSearchParams({ discipline: 'healthcare' }));
    assert.ok(hc.total >= 1, 'Expected healthcare offerings');

    const sortedProv = await searchLearning(guestExplorerId, new URLSearchParams({ sort: 'provider' }));
    assert.ok(sortedProv.items.length >= 10);
    for (let i = 1; i < sortedProv.items.length; i++) {
      assert.ok(sortedProv.items[i - 1].provider.localeCompare(sortedProv.items[i].provider) <= 0);
    }

    const page1 = await searchLearning(guestExplorerId, new URLSearchParams());
    if (page1.next) {
      const page2 = await searchLearning(guestExplorerId, new URLSearchParams({ after: page1.next }));
      assert.ok(page2.items.length > 0);
      assert.ok(!page1.items.some((a) => page2.items.some((b) => b.id === a.id)));
    }
  });

  // 10 Required User Profiles
  const profiles = [
    {
      label: '1. Mechanical Engineering student',
      profile: {
        institution: 'NIT Mechanical',
        degree: 'B.Tech',
        fieldOfStudy: 'Mechanical Engineering',
        graduationYear: 2027,
        targetRole: 'Mechanical Engineer',
        preferences: { educationLevel: 'undergraduate', discipline: 'engineering', subject: 'mechanical-engineering', skillsToDevelop: ['Thermodynamics', 'CAD Modeling'] },
      },
      assertPlan: (plan) => {
        const top = plan.categories[0]?.items ?? [];
        assert.ok(top.length > 0);
        assert.ok(top.slice(0, 4).some((c) => c.subjectIds.includes('mechanical-engineering') || c.disciplineIds.includes('engineering')));
        assert.ok(!top.slice(0, 3).every((c) => c.subjectIds.includes('computer-science')), 'Mechanical student should not get CS-only top picks');
      },
    },
    {
      label: '2. Electrical Engineering student',
      profile: {
        institution: 'NIT Electrical',
        degree: 'B.Tech',
        fieldOfStudy: 'Electrical Engineering',
        graduationYear: 2027,
        targetRole: 'Electrical Engineer',
        preferences: { educationLevel: 'undergraduate', discipline: 'engineering', subject: 'electrical-engineering', skillsToDevelop: ['Circuit Analysis'] },
      },
      assertPlan: (plan) => {
        const top = plan.categories[0]?.items ?? [];
        assert.ok(top.length > 0);
        assert.ok(top.slice(0, 5).some((c) => c.subjectIds.includes('electrical-engineering') || c.subjectIds.includes('electronics-communication') || c.disciplineIds.includes('engineering')));
      },
    },
    {
      label: '3. Civil Engineering student',
      profile: {
        institution: 'NIT Civil',
        degree: 'B.Tech',
        fieldOfStudy: 'Civil Engineering',
        graduationYear: 2027,
        targetRole: 'Civil Engineer',
        preferences: { educationLevel: 'undergraduate', discipline: 'engineering', subject: 'civil-engineering', skillsToDevelop: ['Structural Analysis'] },
      },
      assertPlan: (plan) => {
        const top = plan.categories[0]?.items ?? [];
        assert.ok(top.length > 0);
        assert.ok(top.slice(0, 5).some((c) => c.subjectIds.includes('civil-engineering') || c.disciplineIds.includes('engineering')));
      },
    },
    {
      label: '4. Computer Science student',
      profile: {
        institution: 'NIT CS',
        degree: 'B.Tech',
        fieldOfStudy: 'Computer Science',
        graduationYear: 2027,
        targetRole: 'Software Engineer',
        preferences: { educationLevel: 'undergraduate', discipline: 'engineering', subject: 'computer-science', skillsToDevelop: ['Python', 'SQL'] },
      },
      assertPlan: (plan) => {
        const top = plan.categories[0]?.items ?? [];
        assert.ok(top.length > 0);
        assert.ok(top.slice(0, 4).some((c) => c.subjectIds.includes('computer-science') || c.subjectIds.includes('information-technology')));
      },
    },
    {
      label: '5. MBA student',
      profile: {
        institution: 'IIM Fixture',
        degree: 'MBA',
        fieldOfStudy: 'Business Administration',
        graduationYear: 2026,
        targetRole: 'Project Manager',
        preferences: { educationLevel: 'postgraduate', discipline: 'business', subject: 'business-administration', skillsToDevelop: ['Project Management', 'Finance'] },
      },
      assertPlan: (plan) => {
        const top = plan.categories[0]?.items ?? [];
        assert.ok(top.length > 0);
        assert.ok(top.slice(0, 4).some((c) => c.disciplineIds.includes('business')));
      },
    },
    {
      label: '6. Commerce student',
      profile: {
        institution: 'Commerce College',
        degree: 'B.Com',
        fieldOfStudy: 'Commerce & Accounting',
        graduationYear: 2026,
        targetRole: 'Financial Analyst',
        preferences: { educationLevel: 'undergraduate', discipline: 'business', subject: 'accounting', skillsToDevelop: ['Accounting', 'Finance'] },
      },
      assertPlan: (plan) => {
        const top = plan.categories[0]?.items ?? [];
        assert.ok(top.length > 0);
        assert.ok(top.slice(0, 4).some((c) => c.disciplineIds.includes('business')));
      },
    },
    {
      label: '7. Healthcare learner',
      profile: {
        institution: 'Health Sciences Institute',
        degree: 'B.Sc',
        fieldOfStudy: 'Public Health',
        graduationYear: 2026,
        targetRole: 'Healthcare Specialist',
        preferences: { educationLevel: 'undergraduate', discipline: 'healthcare', subject: 'public-health', skillsToDevelop: ['Healthcare & Public Health'] },
      },
      assertPlan: (plan) => {
        const top = plan.categories[0]?.items ?? [];
        assert.ok(top.length > 0);
        assert.ok(top.slice(0, 5).some((c) => c.disciplineIds.includes('healthcare') || c.disciplineIds.includes('science')));
      },
    },
    {
      label: '8. Experienced professional changing careers',
      profile: {
        institution: '',
        degree: '',
        fieldOfStudy: '',
        graduationYear: 0,
        targetRole: 'Digital Marketing Specialist',
        preferences: { educationLevel: 'working_professional', experienceBand: 'experienced', discipline: 'business', subject: 'digital-marketing', professionOrIndustry: 'Marketing', skillsToDevelop: ['Digital Marketing'] },
      },
      assertPlan: (plan) => {
        const top = plan.categories[0]?.items ?? [];
        assert.ok(top.length > 0);
        assert.ok(top.slice(0, 5).some((c) => c.disciplineIds.includes('business')));
      },
    },
    {
      label: '9. User without a degree',
      profile: {
        institution: '',
        degree: '',
        fieldOfStudy: '',
        graduationYear: 0,
        targetRole: '',
        preferences: { educationLevel: 'no_formal_degree', discipline: 'healthcare', skillsToDevelop: ['Healthcare & Public Health', 'Communication'] },
      },
      assertPlan: (plan) => {
        assert.equal(plan.profile.educationLevel, 'no_formal_degree');
        assert.ok((plan.categories[0]?.items ?? []).length > 0);
      },
    },
  ];

  for (const scenario of profiles) {
    await test(`profile scenario: ${scenario.label}`, async () => {
      const uid = await makeUser(scenario.label);
      await upsertStudentProfile(uid, scenario.profile);
      const plan = await generateCareerLearningPlan(uid, { bypassCache: true });
      scenario.assertPlan(plan);
    });
  }

  await test('10. User with no profile information can browse and get balanced starter plan without fake gaps', async () => {
    const plan = await generateCareerLearningPlan(guestExplorerId, { bypassCache: true });
    assert.equal(plan.profile.targetRole, null);
    assert.equal(plan.targetJobs.totalSavedJobs, 0);
    assert.ok(!plan.categories.some((c) => c.id === 'target_jobs'));
    assert.ok(plan.categories.some((c) => c.id === 'recommended_career'));
  });

  await test('existing user learning history and self-reported credentials remain intact', async () => {
    const uid = await makeUser('Learner History Check');
    const dir = await searchLearning(uid, new URLSearchParams());
    const first = dir.items[0];
    await changeTracking(uid, { itemId: first.id, action: 'save' });
    await changeTracking(uid, { itemId: first.id, action: 'start' });
    await changeTracking(uid, { itemId: first.id, action: 'complete', completedOn: stampDay, attested: true, timeZone: 'UTC' });
    await recordCredential(uid, {
      submissionKey: 'r4-' + randomUUID(),
      name: 'External Credential Check',
      issuer: 'External Board',
      completedOn: stampDay,
      attested: true,
      timeZone: 'UTC',
    });
    const lib = await personalLibrary(db, uid);
    assert.equal(lib.tracking.length, 1);
    assert.equal(lib.tracking[0].status, 'completed');
    assert.equal(lib.credentials.length, 1);
  });

  console.log(`${port ? 'PostgreSQL' : 'SQLite'} R4 universal multi-discipline suite: ${passed}/${passed} passed.`);
} finally {
  mock.timers.reset();
  await closeDb();
  if (sandboxDir) rmSync(sandboxDir, { recursive: true, force: true });
}


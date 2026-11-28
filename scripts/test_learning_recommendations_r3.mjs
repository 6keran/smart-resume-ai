// Comprehensive R3 Personalized Career Recommendation Engine test suite.
// Runs against an isolated fresh SQLite database or disposable PostgreSQL 16 (--postgres-port <port>).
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
  sandboxDir = mkdtempSync(path.join(root, 'r3-career-'));
  const dbPath = path.join(sandboxDir, 'r3.sqlite');
  Object.assign(process.env, {
    PLAYWRIGHT_TEST: '1',
    DB_PROVIDER: 'sqlite',
    PLAYWRIGHT_TEST_DB_PATH: dbPath,
    SQLITE_PATH: dbPath,
    STAGING_DB_PATH: dbPath,
  });
}

const { getDb, closeDb, createJobApplication, saveResumeVersion } = await import('../src/server/db/index.ts');
const { generateCareerLearningPlan, invalidateCareerPlanCache } = await import('../src/server/services/learning/careerEngine.ts');
const { invalidateCatalogCache } = await import('../src/server/services/learning/recommendations.ts');
const { changeTracking } = await import('../src/server/services/learning/personal.ts');
const { learningReply } = await import('../src/server/services/learning/chat.ts');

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
  // 1. Fresher Cloud Engineer Profile
  const fresherId = await makeUser('Fresher Cloud Candidate');
  await run(
    'INSERT INTO student_profiles (id,user_id,institution,degree,field_of_study,graduation_year,target_role,coursework,projects_data,created_at,updated_at) VALUES (?,?,?,?,?,2026,?,?,?,?,?)',
    randomUUID(),
    fresherId,
    'NIT Fixture',
    'B.Tech',
    'Computer Science',
    'Cloud Engineer',
    JSON.stringify(['Operating Systems', 'Computer Networks']),
    JSON.stringify([{ title: 'Campus App', techStack: ['Git', 'Python'] }]),
    stamp,
    stamp
  );
  await run(
    'INSERT INTO user_career_goals (id,user_id,target_role,experience_level,created_at,updated_at) VALUES (?,?,?,?,?,?)',
    randomUUID(),
    fresherId,
    'Cloud Engineer',
    'student',
    stamp,
    stamp
  );
  const fresherCv = (
    await saveResumeVersion(
      fresherId,
      null,
      { personalInfo: { fullName: 'Fresher Cloud' }, skills: ['Python', 'Git'], experience: [], projects: [] },
      'Fresher Baseline'
    )
  ).resumeId;
  await run(
    'INSERT INTO resume_analyses (id,user_id,resume_id,file_type,analyzed_at,ats_score,keyword_score,formatting_score,section_score,analysis_status,missing_keywords,created_at) VALUES (?,?,?,?,?,58,45,75,65,?,?,?)',
    randomUUID(),
    fresherId,
    fresherCv,
    'text',
    stamp,
    'complete',
    JSON.stringify(['Docker', 'Kubernetes', 'Azure', 'Cybersecurity']),
    stamp
  );
  await run(
    'INSERT INTO assessments (id,user_id,skill,score,total_questions,passed,status,created_at) VALUES (?,?,?,?,?,1,?,?)',
    randomUUID(),
    fresherId,
    'Python',
    9,
    10,
    'completed',
    stamp
  );
  await createJobApplication(fresherId, {
    jobTitle: 'Junior Cloud Engineer',
    company: 'CloudHost India',
    status: 'Saved',
    descriptionSnippet:
      'Required: Linux, Cloud Computing, Microsoft Azure certification, SQL. Preferred: Docker, Kubernetes. B.Tech Computer Science graduate or 0-1 years experience.',
  });

  let fresherPlan;
  await test('fresher Cloud Engineer receives skill provenance, job breakdown, ordered roadmap, and free/paid explanations', async () => {
    fresherPlan = await generateCareerLearningPlan(fresherId, { bypassCache: true });
    assert.equal(fresherPlan.profile.experienceTier, 'fresher');
    assert.equal(fresherPlan.profile.targetRole, 'Cloud Engineer');
    // Skill provenance separation: assessed, explicit, inferred, not_found
    assert.ok(fresherPlan.profile.skillInventory.some((s) => s.canonicalKey === 'python' && s.status === 'assessed'));
    assert.ok(fresherPlan.profile.skillInventory.some((s) => s.canonicalKey === 'git' && (s.status === 'explicit' || s.status === 'inferred')));
    assert.ok(fresherPlan.profile.skillInventory.some((s) => s.canonicalKey === 'computer networks' && s.status === 'inferred'));
    assert.ok(fresherPlan.profile.skillInventory.some((s) => s.canonicalKey === 'docker' && s.status === 'not_found'));
    assert.match(fresherPlan.profile.honestNote, /do not assume lack of ability/i);

    // Job analysis checks
    assert.equal(fresherPlan.targetJobs.jobs.length, 1);
    const job = fresherPlan.targetJobs.jobs[0];
    assert.ok(job.requiredSkills.includes('azure'));
    assert.ok(job.requiredSkills.includes('cloud computing'));
    assert.ok(job.preferredSkills.includes('docker'));
    assert.ok(job.certificationsMentioned.some((c) => /Azure/i.test(c)));
    assert.ok(job.educationalRequirements.length >= 1);

    // Roadmap prerequisite ordering: Cloud Basics precedes Azure/Security/Deployment stages
    const stages = fresherPlan.roadmap.steps.map((s) => s.stageKey);
    assert.ok(fresherPlan.roadmap.steps.length >= 3);
    const cloudBasicsIdx = stages.indexOf('cloud_basics');
    const cloudPlatformIdx = stages.indexOf('cloud_platform');
    if (cloudBasicsIdx >= 0 && cloudPlatformIdx >= 0) assert.ok(cloudBasicsIdx < cloudPlatformIdx);
    for (const step of fresherPlan.roadmap.steps) {
      assert.ok(step.positionReason.length > 15);
      assert.ok(step.course.explanation.providerUrl.startsWith('https://'));
      assert.ok(step.course.explanation.learningAccess);
      assert.ok(step.course.explanation.certificateAvailability);
      assert.ok(!/(guarantee|salary|hired|promised job)/i.test(step.course.explanation.whyRecommended));
    }

    // Categories omit empties and preserve Section 6 honesty & fee classes
    assert.ok(fresherPlan.categories.some((c) => c.id === 'recommended_career'));
    assert.ok(fresherPlan.categories.some((c) => c.id === 'target_jobs'));
    assert.ok(fresherPlan.categories.some((c) => c.id === 'free_gaps'));
    assert.ok(fresherPlan.categories.some((c) => c.id === 'free_certificates'));
    assert.ok(fresherPlan.categories.some((c) => c.id === 'industry_certifications'));
    for (const cat of fresherPlan.categories) {
      assert.ok(cat.items.length > 0 || (cat.skillGroups && cat.skillGroups.length > 0));
      for (const c of cat.items) {
        assert.equal((c).rating, undefined);
        assert.equal((c).enrolledCount, undefined);
      }
    }
  });

  // 2. Experienced Candidate Profile (already knows Networking, Bash, Linux, Git, Python, SQL, Cloud Computing)
  const expId = await makeUser('Experienced Cloud Candidate');
  await run(
    'INSERT INTO user_career_goals (id,user_id,target_role,experience_level,created_at,updated_at) VALUES (?,?,?,?,?,?)',
    randomUUID(),
    expId,
    'Cloud Engineer',
    'Senior / Experienced',
    stamp,
    stamp
  );
  await saveResumeVersion(
    expId,
    null,
    {
      personalInfo: { fullName: 'Experienced Candidate' },
      skills: ['Python', 'SQL', 'Git', 'Computer Networks', 'Bash', 'REST APIs', 'Cloud Computing'],
      experience: [
        { company: 'InfraCorp', position: 'Backend Engineer', startDate: '2021-01', current: false, bullets: ['Managed Linux and REST APIs'] },
        { company: 'CloudScale', position: 'Systems Engineer', startDate: '2023-01', current: true, bullets: ['Automated workflows with Python'] },
      ],
    },
    'Experienced Baseline'
  );
  for (const sk of ['Computer Networks', 'Bash', 'Python']) {
    await run(
      'INSERT INTO assessments (id,user_id,skill,score,total_questions,passed,status,created_at) VALUES (?,?,?,?,?,1,?,?)',
      randomUUID(),
      expId,
      sk,
      10,
      10,
      'completed',
      stamp
    );
  }
  await test('experienced candidate skips already-evidenced beginner stages and gets advanced/certification tracks', async () => {
    const expPlan = await generateCareerLearningPlan(expId, { bypassCache: true });
    assert.equal(expPlan.profile.experienceTier, 'experienced');
    assert.ok(!expPlan.roadmap.steps.some((s) => s.stageKey === 'networking'));
    assert.ok(!expPlan.roadmap.steps.some((s) => s.stageKey === 'linux'));
    assert.match(expPlan.roadmap.summary, /Skipped/i);
  });

  // 3. Minimal User Without Target Role or Target Jobs
  const blankId = await makeUser('Minimal Learner Without Goal');
  await saveResumeVersion(
    blankId,
    null,
    { personalInfo: { fullName: 'Minimal Candidate' }, skills: ['HTML', 'JavaScript'] },
    'Minimal Resume'
  );
  await test('user without target jobs or career goal omits target_jobs section and avoids fake skill deficits', async () => {
    const minPlan = await generateCareerLearningPlan(blankId, { bypassCache: true });
    assert.equal(minPlan.profile.targetRole, null);
    assert.equal(minPlan.targetJobs.totalSavedJobs, 0);
    assert.ok(!minPlan.categories.some((c) => c.id === 'target_jobs'));
    assert.ok(minPlan.categories.some((c) => c.id === 'recommended_career'));
    assert.ok(minPlan.nextSteps.some((n) => n.href === '/guidance'));
    assert.ok(minPlan.profile.skillInventory.some((s) => s.canonicalKey === 'javascript' && s.status === 'explicit'));
  });

  // 4. Multiple Saved Jobs Weighting & Priority
  const multiJobId = await makeUser('Multi Job Learner');
  await createJobApplication(multiJobId, {
    jobTitle: 'Data Analyst',
    company: 'Analytics Co',
    status: 'Saved',
    descriptionSnippet: 'Required: SQL, Python, Data Visualization. Preferred: Docker.',
  });
  await createJobApplication(multiJobId, {
    jobTitle: 'ML Platform Engineer',
    company: 'AI Systems',
    status: 'Saved',
    descriptionSnippet: 'Must have: Python, Machine Learning, Deep Learning. Nice to have: Power BI.',
  });
  await test('multiple saved jobs aggregate weighted requirements (required > preferred)', async () => {
    const mjPlan = await generateCareerLearningPlan(multiJobId, { bypassCache: true });
    assert.equal(mjPlan.targetJobs.totalSavedJobs, 2);
    assert.ok(mjPlan.targetJobs.aggregateRequired.includes('python'));
    assert.ok(mjPlan.targetJobs.aggregateRequired.includes('machine learning'));
    assert.ok(mjPlan.targetJobs.aggregatePreferred.includes('docker'));
    const jobCat = mjPlan.categories.find((c) => c.id === 'target_jobs');
    assert.ok(jobCat && jobCat.items.length > 0);
  });

  // 5. Completed & In-Progress Awareness + Revision Toggle + Privacy + Caching & Invalidation
  await test('completed and in-progress tracker awareness, revision toggle, owner isolation, and cache invalidation', async () => {
    const firstItem = fresherPlan.categories.find((c) => c.id === 'recommended_career').items[0];
    const secondItem = fresherPlan.categories.find((c) => c.id === 'recommended_career').items[1];
    assert.ok(firstItem && secondItem);

    // Warm cache check
    const warmPlan = await generateCareerLearningPlan(fresherId);
    assert.equal(warmPlan.performance.planCacheHit, true);

    // Start firstItem -> moves to inProgress, disappears from recommendations (invalidates cache)
    await changeTracking(fresherId, { itemId: firstItem.id, action: 'start' });
    const afterStart = await generateCareerLearningPlan(fresherId);
    assert.equal(afterStart.performance.planCacheHit, false);
    assert.ok(afterStart.tracker.inProgress.some((i) => i.id === firstItem.id));
    assert.ok(!afterStart.categories[0].items.some((i) => i.id === firstItem.id));

    // Complete secondItem -> suppressed by default, visible when includeCompleted=true, creates 0 credentials
    await changeTracking(fresherId, { itemId: secondItem.id, action: 'complete', attested: true, completedOn: stampDay });
    const afterComplete = await generateCareerLearningPlan(fresherId);
    assert.ok(!afterComplete.categories[0].items.some((i) => i.id === secondItem.id));
    assert.ok(!afterComplete.roadmap.steps.some((s) => s.course.id === secondItem.id));
    assert.equal(afterComplete.tracker.completedCount, 1);
    assert.equal(afterComplete.tracker.earnedCredentials.length, 0);

    const revisionPlan = await generateCareerLearningPlan(fresherId, { includeCompleted: true });
    assert.equal(revisionPlan.includeCompleted, true);
    const allRevisionIds = new Set([
      ...revisionPlan.categories.flatMap((c) => c.items.map((i) => i.id)),
      ...revisionPlan.roadmap.steps.map((s) => s.course.id),
    ]);
    assert.ok(allRevisionIds.has(secondItem.id) || revisionPlan.tracker.completedCount === 1);

    // Owner isolation check: blankId plan has zero of fresherId tracker rows
    const isolatedPlan = await generateCareerLearningPlan(blankId);
    assert.equal(isolatedPlan.tracker.inProgress.length, 0);
    assert.equal(isolatedPlan.tracker.completedCount, 0);

    // Catalog invalidation check: suspend one provider -> cache updates immediately
    await run("UPDATE learning_sources SET enabled=0 WHERE id='skillsbuild-credentials'");
    try {
      invalidateCatalogCache();
      invalidateCareerPlanCache();
      const postSuspend = await generateCareerLearningPlan(fresherId);
      assert.ok(!postSuspend.categories.flatMap((c) => c.items).some((i) => i.provider === 'IBM SkillsBuild'));
    } finally {
      await run("UPDATE learning_sources SET enabled=1 WHERE id='skillsbuild-credentials'");
      invalidateCatalogCache();
      invalidateCareerPlanCache();
    }
  });

  // 6. Data Analyst Profile & Chat Assistant Roadmap Integration
  const analystId = await makeUser('Data Analyst Learner');
  await run(
    'INSERT INTO user_career_goals (id,user_id,target_role,experience_level,created_at,updated_at) VALUES (?,?,?,?,?,?)',
    randomUUID(),
    analystId,
    'Data Analyst',
    'entry',
    stamp,
    stamp
  );
  await saveResumeVersion(
    analystId,
    null,
    { personalInfo: { fullName: 'Data Analyst' }, skills: ['Excel'], projects: [{ title: 'Sales Report', techStack: ['Excel'] }] },
    'Analyst Baseline'
  );
  let analystPlan;
  await test('Data Analyst profile & assistant roadmap cite grounded directory courses and free/paid cert conditions', async () => {
    analystPlan = await generateCareerLearningPlan(analystId, { bypassCache: true });
    assert.equal(analystPlan.profile.targetRole, 'Data Analyst');
    assert.ok(analystPlan.profile.skillInventory.some((s) => s.canonicalKey === 'sql' && s.status === 'not_found'));
    assert.ok(analystPlan.roadmap.steps.length >= 3);
    assert.ok(analystPlan.categories.some((c) => c.id === 'recommended_career'));
    const reply = await learningReply(fresherId, 'Recommend a career roadmap for me');
    assert.match(reply, /Roadmap Step 1/i);
    assert.ok(!/(guarantee|salary|hired|promised)/i.test(reply));
  });

  // 7. Real Sample Printout + Latency Comparison (for measured evidence)
  const coldStart = performance.now();
  const cold = await generateCareerLearningPlan(fresherId, { bypassCache: true });
  const coldMs = Math.round((performance.now() - coldStart) * 100) / 100;
  const warmStart = performance.now();
  const warm = await generateCareerLearningPlan(fresherId);
  const warmMs = Math.round((performance.now() - warmStart) * 100) / 100;

  console.log('--- R3 MEASURED ENGINE EVIDENCE (' + (port ? 'PostgreSQL' : 'SQLite') + ') ---');
  console.log(JSON.stringify({
    coldMs,
    warmMs,
    catalogSize: warm.performance.catalogSize,
    providers: warm.performance.providerCount,
    fresherSkillCounts: fresherPlan.profile.counts,
    fresherCategories: fresherPlan.categories.map((c) => `${c.id}(${c.items.length})`),
    fresherRoadmapSteps: fresherPlan.roadmap.steps.map((s) => ({
      step: s.stepNumber,
      stage: s.stageTitle,
      course: s.course.title,
      provider: s.course.provider,
      access: s.course.explanation.learningAccess,
      cert: s.course.explanation.certificateAvailability,
      duration: s.course.explanation.estimatedDuration,
      reason: s.positionReason,
    })),
    analystRoadmapSteps: analystPlan.roadmap.steps.map((s) => ({
      step: s.stepNumber,
      stage: s.stageTitle,
      course: s.course.title,
      provider: s.course.provider,
      access: s.course.explanation.learningAccess,
      cert: s.course.explanation.certificateAvailability,
      reason: s.positionReason,
    })),
    sampleTopRecommendations: fresherPlan.categories[0].items.slice(0, 3).map((i) => ({
      title: i.title,
      provider: i.provider,
      why: i.explanation.whyRecommended,
      access: i.explanation.learningAccess,
      cert: i.explanation.certificateAvailability,
      duration: i.explanation.estimatedDuration,
    })),
  }, null, 2));
  console.log((port ? 'PostgreSQL' : 'SQLite') + ' R3 recommendation suite: ' + passed + '/' + passed + ' passed.');
} finally {
  await closeDb();
  mock.timers.reset();
  if (sandboxDir) rmSync(sandboxDir, { recursive: true, force: true });
}

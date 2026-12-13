import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import Module from 'node:module';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { connectLocalSqlite } from '../src/server/db/sqliteDriver.mjs';
import { TABLE_SCHEMAS } from './init_postgres_schema.mjs';

const sandboxRoot = fileURLToPath(new URL('../data/test_sandboxes/', import.meta.url));
let directory, filename, db, api, getOrCreateVisitorId;
const originalLoad = Module._load;

before(async () => {
  mkdirSync(sandboxRoot, { recursive: true });
  directory = mkdtempSync(join(sandboxRoot, 'visitor-attribution-'));
  filename = join(directory, 'fixture.sqlite');
  for (const key of ['VERCEL', 'AWS_LAMBDA_FUNCTION_NAME', 'PLAYWRIGHT_TEST', 'TEST_DATABASE_SCHEMA',
    'TEST_DATABASE_URL', 'POSTGRES_URL', 'DATABASE_URL', 'NEON_DATABASE_URL',
    'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'TURNSTILE_SECRET_KEY', 'NEXT_PUBLIC_TURNSTILE_SITE_KEY']) {
    delete process.env[key];
  }
  Object.assign(process.env, {
    NODE_ENV: 'development', DB_PROVIDER: 'sqlite', SQLITE_PATH: filename,
    ADMIN_SESSION_SECRET: randomBytes(32).toString('hex'), NEXT_PUBLIC_CHECK_BREACHED_PASSWORDS: '0',
  });
  const fixture = connectLocalSqlite(filename);
  try {
    // Create the current column shapes directly in this fresh fixture.
    fixture.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT, password_hash TEXT,
        role TEXT DEFAULT 'USER', is_active INTEGER DEFAULT 1, session_token TEXT UNIQUE NOT NULL,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_login_at TEXT, last_active_at TEXT NOT NULL,
        firebase_uid TEXT UNIQUE, auth_provider TEXT, photo_url TEXT
      );
      CREATE TABLE job_searches (
        id TEXT PRIMARY KEY, visitor_id TEXT, user_id TEXT, query TEXT NOT NULL, location TEXT,
        provider TEXT NOT NULL, results_count INTEGER, searched_at TEXT, created_at TEXT NOT NULL
      );
      CREATE TABLE runtime_state (
        scope TEXT, entry_key TEXT, value TEXT, expires_at INTEGER, PRIMARY KEY(scope, entry_key)
      );
    `);
    // Only these inline schema definitions are used. Migration-backed entries are excluded.
    const inlineTables = new Set([
      'admin_users', 'auth_sessions', 'visitors', 'audit_events', 'resumes', 'resume_analyses',
      'resume_improvements', 'resume_versions', 'job_matches', 'job_applications', 'job_search_results',
      'feedback', 'skills_catalog', 'assessment_configs', 'assessment_questions', 'assessments',
      'assessment_question_snapshots', 'verified_skills', 'proctoring_events', 'live_proctoring_sessions',
      'student_profiles', 'user_skills', 'certificates', 'course_progress', 'courses', 'guided_projects',
      'career_readiness_history', 'user_career_goals', 'user_roadmap_progress', 'user_learning_roadmaps',
      'user_interview_sessions',
    ]);
    for (const { name, sql } of TABLE_SCHEMAS) {
      if (inlineTables.has(name)) fixture.exec(sql);
    }
  } finally {
    fixture.close();
  }
  Module._load = function (id, ...args) {
    return id === 'server-only' ? {} : originalLoad.call(this, id, ...args);
  };
  api = await import('../src/server/db/index.ts');
  ({ getOrCreateVisitorId } = await import('../src/server/auth/visitor.ts'));
  db = api.getDb();
  assert.equal(db.dialect, 'sqlite');
  assert.equal((await db.prepare('PRAGMA database_list').get()).file, filename);
});

after(async () => {
  try {
    await api?.closeDb();
  } finally {
    Module._load = originalLoad;
    if (filename) {
      for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(filename + suffix, { force: true });
    }
    if (directory) rmdirSync(directory);
  }
});

function credentials() {
  return {
    name: 'Fixture User', email: randomUUID() + '@example.invalid',
    password: randomUUID() + 'aA1!', tabId: 't_' + randomBytes(12).toString('hex'),
  };
}

async function visitor() {
  const visitorId = 'anon_' + randomBytes(8).toString('hex');
  await api.trackVisitor(visitorId);
  return visitorId;
}

async function scan(visitorId, userId) {
  const resumeId = await api.recordResumeUpload({ visitorId, userId, filename: 'fixture.txt', fileType: 'text' });
  const analysisId = await api.recordResumeAnalysis({
    visitorId, userId, resumeId, fileType: 'text', atsScore: 50, keywordScore: 50, formattingScore: 50,
    sectionScore: 50, analysisStatus: 'COMPLETED', recommendations: [{ title: 'Fixture recommendation' }],
  });
  return { resumeId, analysisId };
}

test('an anonymous scan after logout stays out of the previous account and its recommendations', async () => {
  const identity = credentials();
  const { user, sessionToken } = await api.registerUser(identity);
  const id = await visitor();
  await db.prepare('UPDATE visitors SET user_id = ? WHERE anonymous_id = ?').run(user.id, id);
  const signedIn = await scan(id, user.id);
  await api.logoutUser(sessionToken, identity.tabId);
  assert.ok(!(await api.getUserBySessionToken(sessionToken, identity.tabId)));
  const guest = await scan(id);
  assert.equal((await db.prepare('SELECT user_id FROM resumes WHERE id = ?').get(guest.resumeId)).user_id, null);
  assert.equal((await db.prepare('SELECT user_id FROM resume_analyses WHERE id = ?').get(guest.analysisId)).user_id, null);
  assert.equal(await api.getUserSingleAnalysis(user.id, guest.analysisId), null);
  assert.ok(await api.getUserSingleAnalysis(user.id, signedIn.analysisId));
  const improvements = db.prepare('SELECT COUNT(*) AS count FROM resume_improvements WHERE resume_id = ?');
  assert.equal((await improvements.get(guest.resumeId)).count, 0);
  assert.equal((await improvements.get(signedIn.resumeId)).count, 1);
});

test('legacy login preserves the original visitor association and leaves guest history alone', async () => {
  const previous = await api.registerUser(credentials());
  const identity = credentials();
  const current = await api.registerUser(identity);
  const id = await visitor();
  const guest = await scan(id);
  await db.prepare('UPDATE visitors SET user_id = ? WHERE anonymous_id = ?').run(previous.user.id, id);
  const login = await api.loginUser({ ...identity, visitorId: id });
  assert.equal(login.user.id, current.user.id);
  assert.equal((await db.prepare('SELECT user_id FROM visitors WHERE anonymous_id = ?').get(id)).user_id, previous.user.id);
  assert.equal((await db.prepare('SELECT user_id FROM resume_analyses WHERE id = ?').get(guest.analysisId)).user_id, null);
});

test('creating a password or Firebase account does not import anonymous scans from the browser', async () => {
  for (const provider of ['password', 'google.com']) {
    const identity = credentials();
    const id = await visitor();
    const guest = await scan(id);
    const { user } = provider === 'password'
      ? await api.registerUser({ ...identity, visitorId: id })
      : await api.loginWithFirebaseIdentity({
        uid: randomUUID(), email: identity.email, name: identity.name, provider, photoUrl: null,
      }, { tabId: identity.tabId, visitorId: id });
    assert.equal(await api.getUserSingleAnalysis(user.id, guest.analysisId), null);
  }
});

test('anonymous tracking writes and job-search deduplication cannot change an account record', async () => {
  const { user } = await api.registerUser(credentials());
  const id = await visitor();
  await db.prepare('UPDATE visitors SET user_id = ? WHERE anonymous_id = ?').run(user.id, id);
  const search = { visitorId: id, query: 'Fixture role', location: 'Fixture location' };
  const ownSearch = await api.recordJobSearchEvent({ ...search, userId: user.id, resultsCount: 3 });
  const guestSearch = await api.recordJobSearchEvent({ ...search, resultsCount: 1 });
  assert.notEqual(ownSearch, guestSearch);
  assert.equal((await db.prepare('SELECT results_count FROM job_searches WHERE id = ?').get(ownSearch)).results_count, 3);
  assert.equal((await db.prepare('SELECT user_id FROM job_searches WHERE id = ?').get(guestSearch)).user_id, null);
  const feedback = await api.recordFeedbackEvent({ visitorId: id, rating: 3, category: 'Fixture', message: 'Sample' });
  const match = await api.recordJobMatchEvent({ visitorId: id, matchScore: 50 });
  assert.equal((await db.prepare('SELECT user_id FROM feedback WHERE id = ?').get(feedback)).user_id, null);
  assert.equal((await db.prepare('SELECT user_id FROM job_matches WHERE id = ?').get(match)).user_id, null);
});

test('legacy visitor-only assessments are inaccessible even when the browser visitor matches', async () => {
  const { user } = await api.registerUser(credentials());
  const id = await visitor();
  const event = { visitorId: id, skill: 'Fixture', score: 1, totalQuestions: 1, passed: true, status: 'completed' };
  const guestAttempt = await api.recordAssessmentEvent(event);
  const ownedAttempt = await api.recordAssessmentEvent({ ...event, userId: user.id });
  const request = { requesterUserId: user.id, requesterVisitorId: id, userAnswers: {} };
  assert.equal((await api.submitAssessmentAttempt({ ...request, attemptId: guestAttempt })).error, 'attempt_not_found');
  assert.equal((await api.submitAssessmentAttempt({ ...request, attemptId: ownedAttempt })).id, ownedAttempt);
});

test('a job match keeps its result and links only a résumé owned by its account', async () => {
  const { user } = await api.registerUser(credentials());
  const other = await api.registerUser(credentials());
  const upload = (userId) => api.recordResumeUpload({ userId, filename: 'fixture.txt', fileType: 'text' });
  const owned = await upload(user.id);
  const foreign = await upload(other.user.id);
  for (const [userId, resumeId, expected] of [
    [user.id, owned, owned], [user.id, foreign, null], [user.id, randomUUID(), null],
    [user.id, undefined, null], [undefined, owned, null],
  ]) {
    const match = await api.recordJobMatchEvent({ userId, resumeId, matchScore: 72 });
    const row = await db.prepare('SELECT resume_id, match_score FROM job_matches WHERE id = ?').get(match);
    assert.equal(row.resume_id, expected);
    assert.equal(row.match_score, 72);
  }
});

test('job history exposes filenames only for owned résumés, including on historical matches', async () => {
  const identity = credentials();
  const { user, sessionToken } = await api.registerUser(identity);
  const other = await api.registerUser(credentials());
  const own = await api.recordResumeUpload({ userId: user.id, filename: 'owned.txt', fileType: 'text' });
  const foreign = await api.recordResumeUpload({ userId: other.user.id, filename: 'other.txt', fileType: 'text' });
  const normal = await api.recordJobMatchEvent({ userId: user.id, resumeId: own, matchScore: 72 });
  const legacy = await api.recordJobMatchEvent({ userId: user.id, matchScore: 48 });
  await db.prepare('UPDATE job_matches SET resume_id = ? WHERE id = ?').run(foreign, legacy);

  const { getUserTabCookieName } = await import('../src/lib/sessionAuth.ts');
  const { GET } = await import('../src/app/api/user/jobs/route.ts');
  const response = await GET(new Request('http://localhost/api/user/jobs', { headers: {
    'X-Tab-Id': identity.tabId, cookie: getUserTabCookieName(identity.tabId) + '=' + sessionToken,
  } }));
  assert.equal(response.status, 200);
  const { matches } = await response.json();
  assert.equal(matches.find(row => row.id === normal).resumeFilename, 'owned.txt');
  assert.equal(matches.find(row => row.id === legacy).resumeFilename, null);
});

test('application changes require an available owned résumé when a link is supplied', async () => {
  const { user } = await api.registerUser(credentials());
  const owned = await api.recordResumeUpload({ userId: user.id, filename: 'owned.txt', fileType: 'text' });
  const input = { jobTitle: 'Fixture role', company: 'Fixture company', resumeId: owned };
  const application = await api.createJobApplication(user.id, input);
  assert.equal(application.resumeId, owned);
  const absent = randomUUID();
  for (const write of [
    () => api.createJobApplication(user.id, { ...input, jobTitle: 'Another role', resumeId: absent }),
    () => api.createJobApplication(user.id, { ...input, resumeId: absent }),
    () => api.updateJobApplication(user.id, application.id, { resumeId: absent }),
    () => api.confirmJobApplication(user.id, application.id, 'Applied', absent),
  ]) await assert.rejects(write, /resume not found/i);
  assert.equal((await api.getJobApplicationById(user.id, application.id)).resumeId, owned);
  assert.equal((await api.getUserJobApplications(user.id)).length, 1);
});

test('application and improvement history omit an unavailable résumé link', async () => {
  const { user } = await api.registerUser(credentials());
  const { user: other } = await api.registerUser(credentials());
  const differentOwner = await api.recordResumeUpload({ userId: other.id, filename: 'fixture.txt', fileType: 'text' });
  const input = { jobTitle: 'Fixture role', company: 'Fixture co' };
  const application = await api.createJobApplication(user.id, input);
  const improvement = await api.recordUserImprovement(user.id, { title: 'Fixture', afterText: 'Edited fixture' });
  await db.prepare('UPDATE job_applications SET resume_id = ? WHERE id = ?').run(differentOwner, application.id);
  await db.prepare('UPDATE resume_improvements SET resume_id = ? WHERE id = ?').run(differentOwner, improvement.id);
  for (const row of [(await api.getUserJobApplications(user.id))[0], await api.getJobApplicationById(user.id, application.id)]) {
    assert.equal(row.resumeId, null);
    assert.equal(row.resume_id, null);
  }
  assert.equal((await api.getUserImprovements(user.id))[0].resumeId, null);
  assert.equal((await api.createJobApplication(user.id, input)).resumeId, null);
  await assert.rejects(() => api.createJobApplication(user.id, { ...input, resumeId: differentOwner }), /resume not found/i);
});

test('a missing improvement résumé has the same unavailable result as any other inaccessible résumé', async () => {
  const { user } = await api.registerUser(credentials());
  await assert.rejects(() => api.recordUserImprovement(user.id, {
    title: 'Fixture', afterText: 'Edited fixture', resumeId: randomUUID(),
  }), /resume not found/i);
  assert.equal((await api.getUserImprovements(user.id)).length, 0);
});

for (const [route, method, loadRoute] of [
  ['assessments/start', 'POST', () => import('../src/app/api/assessments/start/route.ts')],
  ['feedback', 'POST', () => import('../src/app/api/feedback/route.ts')],
  ['career/skill-gap', 'POST', () => import('../src/app/api/career/skill-gap/route.ts')],
  ['user/applications/apply', 'POST', () => import('../src/app/api/user/applications/apply/route.ts')],
  ['user/skills', 'GET', () => import('../src/app/api/user/skills/route.ts')],
]) {
  test('signed-out requests to ' + route + ' return 401 before reading input', async () => {
    const handler = (await loadRoute())[method];
    const request = new Request('http://localhost/api/' + route, {
      method, ...(method === 'POST' ? { body: '{}' } : {}),
    });
    assert.equal((await handler(request)).status, 401);
    assert.equal(request.bodyUsed, false);
  });
}

test('student logout only revokes the credential presented for its own tab', async () => {
  const identity = credentials();
  const { user, sessionToken } = await api.registerUser(identity);
  await api.logoutUser('', identity.tabId);
  assert.ok(await api.getUserBySessionToken(sessionToken, identity.tabId));
  await api.logoutUser(sessionToken, credentials().tabId);
  assert.ok(await api.getUserBySessionToken(sessionToken, identity.tabId));
  await api.logoutUser(sessionToken, identity.tabId);
  assert.equal(await api.getUserBySessionToken(sessionToken, identity.tabId), null);
  assert.ok(user.id);
});

test('administrator logout only revokes the credential presented for its own tab', async () => {
  const { email, tabId } = credentials();
  const id = randomUUID();
  const token = api.createSessionToken({ id, email, role: 'ADMIN' }, { tabId });
  await api.recordAdminLogin(id, token, tabId);
  const active = async () => (await db.prepare('SELECT revoked_at FROM auth_sessions WHERE actor_id = ? AND tab_id = ?').get(id, tabId)).revoked_at === null;
  await api.revokeAdminSession('', undefined, tabId);
  assert.ok(await active());
  await api.revokeAdminSession(id, token, credentials().tabId);
  assert.ok(await active());
  await api.revokeAdminSession(id, token, tabId);
  assert.equal(await active(), false);
});

test('credential endpoints reject a declared body over the byte limit before parsing', async () => {
  const { POST } = await import('../src/app/api/auth/login/route.ts');
  const request = new Request('http://localhost/api/auth/login', {
    method: 'POST', headers: { 'Content-Length': String(256 * 1024 + 1) }, body: '{}',
  });
  assert.equal((await POST(request)).status, 413);
  assert.equal(request.bodyUsed, false);
});

test('JSON route handlers use the shared byte limit before calling a JSON parser', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const routes = new URL('../src/app/api/', import.meta.url);
  const files = await readdir(routes, { recursive: true });
  for (const file of files.filter(name => name.endsWith('route.ts'))) {
    const code = await readFile(join(fileURLToPath(routes), file), 'utf8');
    assert.doesNotMatch(code.match(/(?:req|request)\.json\(\)/)?.[0] || '', /\.json\(/, file);
  }
});

test('job suggestions measure the JSON body in UTF-8 bytes', async () => {
  const identity = credentials();
  const { sessionToken } = await api.registerUser(identity);
  const { getUserTabCookieName } = await import('../src/lib/sessionAuth.ts');
  const { POST } = await import('../src/app/api/jobs/suggestions/route.ts');
  const makeRequest = (note) => new Request('http://localhost/api/jobs/suggestions', {
    method: 'POST', body: JSON.stringify({ field: 'role', query: 'Engineer', note }),
    headers: { 'X-Tab-Id': identity.tabId, cookie: getUserTabCookieName(identity.tabId) + '=' + sessionToken },
  });
  assert.equal((await POST(makeRequest('hello'))).status, 200);
  assert.equal((await POST(makeRequest('界'.repeat(700)))).status, 413);
});

test('chat and both job POST handlers use bounded readers', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const route of ['chat', 'jobs/search', 'jobs/suggestions']) {
    const source = await readFile(new URL('../src/app/api/' + route + '/route.ts', import.meta.url), 'utf8');
    assert.equal(source.includes('await req.text()'), false, route);
  }
});

test('job search enforces both shared quotas on each provider-backed entry point', async () => {
  const { readFile } = await import('node:fs/promises');
  const limits = await import('../src/lib/rateLimit.ts');
  const { stateKey } = await import('../src/server/db/runtimeState.ts');
  const request = new Request('http://localhost/api/jobs');
  const id = randomUUID();
  assert.equal(typeof limits.jobSearchLimit, 'function');
  assert.equal(await limits.jobSearchLimit(request, id), null);
  for (const parts of [['job-search', id], ['job-search-ip', limits.extractTrustedClientIp(request.headers)]]) {
    const row = await db.prepare("SELECT value FROM runtime_state WHERE scope = 'quota' AND entry_key = ?").get(stateKey(parts));
    assert.ok(row && JSON.parse(row.value).length >= 1);
  }
  for (const route of ['jobs', 'jobs/search']) {
    const code = await readFile(new URL('../src/app/api/' + route + '/route.ts', import.meta.url), 'utf8');
    assert.equal(code.split('await jobSearchLimit(req, user.id)').length - 1, route === 'jobs' ? 1 : 2);
    assert.ok(code.includes('validateSearchParams(params)'));
  }
});

test('career tools and builder uploads respect the account’s existing provider budgets', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Offline fixture'); });
  const identity = credentials();
  const { user, sessionToken } = await api.registerUser(identity);
  const { stateKey } = await import('../src/server/db/runtimeState.ts');
  const { getUserTabCookieName } = await import('../src/lib/sessionAuth.ts');
  const headers = { 'X-Tab-Id': identity.tabId, cookie: getUserTabCookieName(identity.tabId) + '=' + sessionToken };
  const now = Date.now();
  for (const [scope, count] of [['resume-job-ai', 20], ['parse', 10]]) {
    await db.prepare("INSERT INTO runtime_state (scope,entry_key,value,expires_at) VALUES ('quota',?,?,?)")
      .run(stateKey([scope, user.id]), JSON.stringify(Array(count).fill(now)), now + 600_000);
  }
  const skillGap = await import('../src/app/api/career/skill-gap/route.ts');
  const projects = await import('../src/app/api/career/projects/recommendations/route.ts');
  const builder = await import('../src/app/api/user/resumes/route.ts');
  const request = (path, init) => new Request('http://localhost/api/' + path, { headers, ...init });
  for (const response of [
    await skillGap.POST(request('career/skill-gap', { method: 'POST', body: JSON.stringify({targetRole: 'Engineer', currentSkills: ['SQL']}) })),
    await projects.GET(request('career/projects/recommendations')),
    await builder.POST(request('user/resumes', { method: 'POST', body: new FormData() })),
  ]) {
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get('Retry-After')) > 0);
  }
});

test('the raw PDF reader enforces a cumulative expansion budget on ordinary text', async () => {
  const { extractPdfRawStreams } = await import('../src/server/services/extractResumeText.ts');
  const content = 'BT (Fixture words) Tj ET';
  const plain = Buffer.from('stream\n' + content + '\nendstream\nstream\n' + content + '\nendstream');
  assert.match(extractPdfRawStreams(plain, 512), /Fixture words/);
  assert.throws(() => extractPdfRawStreams(plain, 32), /expansion limit/i);
});

test('DOCX checks the combined size of ordinary ZIP entries before parsing', async () => {
  const { checkDocxExpansion } = await import('../src/server/services/extractResumeText.ts');
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('word/document.xml', '<document>Fixture</document>');
  zip.file('word/styles.xml', '<styles>Fixture</styles>');
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  assert.equal(typeof checkDocxExpansion, 'function');
  assert.doesNotThrow(() => checkDocxExpansion(buffer, 512));
  assert.throws(() => checkDocxExpansion(buffer, 32), /expansion limit/i);
});

test('project links use HTTP(S) and legacy links are filtered on read', async () => {
  const { user } = await api.registerUser(credentials());
  const invalid = 'mailto:fixture@example.invalid';
  const valid = 'https://example.invalid/demo';
  const project = await api.createGuidedProject(user.id, { title: 'Fixture', githubUrl: valid, liveUrl: invalid });
  assert.equal(project.githubUrl, valid);
  assert.equal(project.liveUrl, null);
  await api.updateGuidedProject(project.id, user.id, { githubUrl: invalid, liveUrl: valid });
  const stored = await db.prepare('SELECT github_url, live_url FROM guided_projects WHERE id = ?').get(project.id);
  assert.equal(stored.github_url, null);
  assert.equal(stored.live_url, valid);
  await db.prepare('UPDATE guided_projects SET github_url = ? WHERE id = ?').run(invalid, project.id);
  assert.equal((await api.getGuidedProjectById(project.id, user.id)).githubUrl, null);
  const profile = await api.upsertStudentProfile(user.id, { projects: [{ id: 'fixture', title: 'Fixture', repoUrl: invalid, liveUrl: valid }] });
  assert.equal(profile.projects[0].repoUrl, undefined);
  assert.equal(profile.projects[0].liveUrl, valid);
});

test('admin pagination accepts normal pages and bounds rows and offsets', async () => {
  const { adminPagination } = await import('../src/lib/adminPagination.ts');
  assert.deepEqual(adminPagination(new URLSearchParams('page=2&limit=15'), 10), { page: 2, limit: 15, offset: 15 });
  assert.deepEqual(adminPagination(new URLSearchParams(), 10), { page: 1, limit: 10, offset: 0 });
  for (const query of ['limit=-1', 'limit=101', 'page=2.5', 'page=1000001', 'limit=NaN']) {
    assert.equal(adminPagination(new URLSearchParams(query), 10).status, 400);
  }
});

test('legacy metadata selection tolerates malformed text without running a migration', async () => {
  const { readFile } = await import('node:fs/promises');
  const root = new URL('./migrations/', import.meta.url);
  const pg = await readFile(new URL('20261211_redact_deleted_accounts.sql', root), 'utf8');
  assert.ok(pg.includes('IS JSON'), 'the PostgreSQL target selector must guard JSON conversion');
  const sqlite = await readFile(new URL('sqlite/20261211_redact_deleted_accounts.sql', root), 'utf8');
  const selector = sqlite.match(/WITH account_changes AS \(([\s\S]*?)\)\s*UPDATE audit_events/)[1];
  const query = db.prepare("WITH audit_events(id, event_type, metadata_json) AS (VALUES ('fixture','ADMIN_USER_UPDATED',?)) " + selector);
  assert.equal((await query.get('incomplete text')).target_user_id, null);
  assert.equal((await query.get(JSON.stringify({userId:'fixture-account'}))).target_user_id, 'fixture-account');
});

test('sign-in, registration and Firebase exchange require an action-bound Turnstile response', async t => {
  process.env.TURNSTILE_SECRET_KEY = randomUUID();
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = randomUUID();
  t.after(() => { delete process.env.TURNSTILE_SECRET_KEY; delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY; });
  let verifiedAction = 'auth_login';
  t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, action: verifiedAction, hostname: 'localhost' }));
  const { POST: login } = await import('../src/app/api/auth/login/route.ts');
  const { POST: register } = await import('../src/app/api/auth/register/route.ts');
  const { POST: exchange } = await import('../src/app/api/auth/firebase/route.ts');
  const make = (path, body, headers = {}) => new Request('http://localhost/api/auth/' + path, {
    method: 'POST', headers, body: JSON.stringify(body),
  });
  assert.equal((await login(make('login', { email: 'fixture@example.invalid', password: randomUUID() }))).status, 403);
  assert.equal((await register(make('register', { intent: 'firebase-registration' }))).status, 403);
  assert.equal((await exchange(make('firebase', {}, { Authorization: 'Bearer ' + randomUUID(), 'X-Tab-Id': credentials().tabId }))).status, 403);
  const { verifyAuthChallenge } = await import('../src/server/auth/atsChallenge.ts');
  const request = make('register', {}, { 'x-auth-verification': randomUUID() });
  assert.equal((await verifyAuthChallenge(request, 'auth_register')).status, 403);
  verifiedAction = 'auth_register';
  assert.equal(await verifyAuthChallenge(request, 'auth_register'), null);
});

test('a fresh SQLite account can load its empty resume list and active resume', async () => {
  const { user } = await api.registerUser(credentials());
  assert.deepEqual(await api.getUserResumes(user.id), []);
  assert.equal(await api.getUserActiveResume(user.id), null);
});

test('legacy admin verification requires a positive database credential match', async t => {
  const id = randomUUID();
  const { email } = credentials();
  const token = api.createSessionToken({ id, email, role: 'ADMIN' });
  const now = new Date().toISOString();
  await db.prepare(`INSERT INTO admin_users (id, email, password_hash, role, created_at, updated_at, session_token)
    VALUES (?, ?, ?, 'ADMIN', ?, ?, ?)`).run(id, email, 'unused', now, now, token);
  assert.equal((await api.verifyAdminTokenAsync(token))?.sub, id);
  await db.prepare('UPDATE admin_users SET session_token = NULL WHERE id = ?').run(id);
  assert.ok((await api.verifyAdminTokenAsync(token)) === null);
  t.mock.method(db, 'prepare', () => { throw new Error('Fixture database unavailable'); });
  assert.ok((await api.verifyAdminTokenAsync(token)) === null);
});

test('the production document restricts image hosts and requires a nonce for inline stylesheets', async t => {
  const previousMode = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  t.after(() => { process.env.NODE_ENV = previousMode; });
  const { NextRequest } = await import('next/server.js');
  const { proxy } = await import('../src/proxy.ts');
  const response = await proxy(new NextRequest('http://localhost/'));
  const directives = new Map(response.headers.get('Content-Security-Policy').split('; ').map(part => {
    const [directive, ...values] = part.split(' ');
    return [directive, values];
  }));
  const images = directives.get('img-src');
  assert.ok(images.includes('blob:') && images.includes('data:') && images.includes("'self'"));
  assert.ok(images.includes('https://*.googleusercontent.com') && !images.includes('https:'));
  const nonce = response.headers.get('x-middleware-request-x-nonce');
  assert.ok(nonce && directives.get('style-src').includes("'nonce-" + nonce + "'"));
  assert.ok(!directives.get('style-src').includes("'unsafe-inline'"));
  assert.deepEqual(directives.get('style-src-attr'), ["'unsafe-inline'"]);
});

test('a cancelled companion frame releases its object URL after image loading settles', async t => {
  const { resolveObjectURL } = await import('node:buffer');
  const { loadCompanionFrame } = await import('../src/components/assistant/companionPixels.ts');
  let image;
  const previousImage = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  globalThis.Image = class { constructor() { image = this; } };
  t.after(() => {
    if (previousImage) Object.defineProperty(globalThis, 'Image', previousImage);
    else delete globalThis.Image;
  });
  const painted = [];
  const cancel = loadCompanionFrame('<svg/>', frame => painted.push(frame));
  cancel();
  assert.ok(resolveObjectURL(image.src), 'the pending image must still be readable');
  image.onload();
  assert.equal(resolveObjectURL(image.src), undefined);
  assert.deepEqual(painted, []);

  loadCompanionFrame('<svg/>', frame => painted.push(frame));
  image.onload();
  assert.equal(painted[0], image);
  assert.equal(resolveObjectURL(image.src), undefined);
  loadCompanionFrame('<svg/>', frame => painted.push(frame));
  image.onerror();
  assert.equal(painted[1], null);
  assert.equal(resolveObjectURL(image.src), undefined);
});

test('starting an assessment without an account owner cannot inherit the historical visitor owner', async () => {
  const { user } = await api.registerUser(credentials());
  const id = await visitor();
  await db.prepare('UPDATE visitors SET user_id = ? WHERE anonymous_id = ?').run(user.id, id);
  const now = new Date().toISOString();
  await db.prepare(`INSERT INTO assessment_questions
    (id, skill_slug, skill_name, question_text, options_json, correct_answer, created_at, updated_at)
    VALUES (?, 'fixture', 'Fixture', 'Fixture question', '["A","B"]', 'A', ?, ?)`).run(randomUUID(), now, now);
  const attempt = await api.startAssessmentAttempt('Fixture', id);
  assert.ok(attempt.success);
  assert.equal((await db.prepare('SELECT user_id FROM assessments WHERE id = ?').get(attempt.attemptId)).user_id, null);
});

test('proctoring reports identify the owner of an assessment independently of historical visitor IDs', async () => {
  const { user: owner } = await api.registerUser(credentials());
  const { user: other } = await api.registerUser(credentials());
  const event = { visitorId: other.id, skill: 'Fixture', score: 0, totalQuestions: 1, passed: false, status: 'completed' };
  const guest = await api.recordAssessmentEvent(event);
  const owned = await api.recordAssessmentEvent({ ...event, userId: owner.id });
  await api.recordProctoringEvent(guest, 'FIXTURE', 'info');
  await api.recordProctoringEvent(owned, 'FIXTURE', 'info');
  const [guestEvent] = await api.getProctoringEvents(1, guest);
  assert.equal(guestEvent.user_email, null);
  const summary = await api.getProctoringSummary();
  assert.equal(summary.recentEvents.find(row => row.assessment_id === owned).user_email, owner.email);
  const sessions = summary.activeOrRecentSessions;
  assert.equal(sessions.find(row => row.id === guest).user_email, 'No email recorded');
  assert.deepEqual(sessions.filter(row => row.id === owned).map(row => row.user_email), [owner.email]);
});

test('the visitor cookie from a historically linked browser is replaced by an anonymous visitor', async () => {
  const { user } = await api.registerUser(credentials());
  const id = await visitor();
  await db.prepare('UPDATE visitors SET user_id = ? WHERE anonymous_id = ?').run(user.id, id);
  const request = (value) => new Request('http://localhost/', { headers: { cookie: 'sra_visitor_id=' + value } });
  const freshId = await getOrCreateVisitorId(request(id));
  assert.ok(freshId !== id);
  assert.equal((await db.prepare('SELECT user_id FROM visitors WHERE anonymous_id = ?').get(freshId)).user_id, null);
  assert.ok((await getOrCreateVisitorId(request(freshId))) === freshId);
});

test('the public analyzer returns the replacement cookie and persists the scan without an account', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected external request in fixture'); });
  const { POST } = await import('../src/app/api/resume/analyze/route.ts');
  const { user } = await api.registerUser(credentials());
  const id = await visitor();
  await db.prepare('UPDATE visitors SET user_id = ? WHERE anonymous_id = ?').run(user.id, id);
  const resumeText = [
    'Fixture Candidate | candidate@example.invalid', 'Software Engineer',
    'Experience', 'Software Engineer, Fixture Company, 2021–2025',
    'Developed reporting tools in Python and SQL. Automated monthly analysis for 12 internal teams.',
    'Tested and maintained data pipelines and reduced validation time by 25 percent.',
    'Education', 'Bachelor of Science in Computer Science, Fixture University, 2021',
    'Skills', 'Python, SQL, TypeScript, Git, data analysis',
    'Projects', 'Created a dashboard that tracks monthly reporting quality and test coverage.',
  ].join('\n');
  const response = await POST(new Request('http://localhost/api/resume/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie: 'sra_visitor_id=' + id },
    body: JSON.stringify({ resumeText, fileName: 'fixture-resume.txt' }),
  }));
  assert.equal(response.status, 200);
  const { resumeId } = await response.json();
  const replacement = response.cookies.get('sra_visitor_id')?.value;
  assert.ok(replacement && replacement !== id);
  const row = await db.prepare('SELECT user_id, visitor_id FROM resumes WHERE id = ?').get(resumeId);
  assert.equal(row.user_id, null);
  assert.ok(row.visitor_id === replacement);
});

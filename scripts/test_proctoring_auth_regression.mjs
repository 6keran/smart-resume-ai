import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Module from 'node:module';
import { setupTestDb } from './testDbIsolation.mjs';

const fixture = await setupTestDb();
const loadModule = Module._load;
Module._load = function (id, ...args) {
  return id === 'server-only' ? {} : loadModule.call(this, id, ...args);
};
const db = await import('../src/server/db/index.ts');
const session = await import('../src/app/api/proctoring/session/route.ts');
const heartbeat = await import('../src/app/api/proctoring/heartbeat/route.ts');
const signaling = await import('../src/app/api/proctoring/signal/route.ts');
const { getUserTabCookieName } = await import('../src/lib/sessionAuth.ts');
const { readJsonBody, readFormBody, textLimitResponse, PayloadTooLargeError } = await import('../src/lib/requestLimits.ts');
const { checkAnonymousAtsRateLimit, extractTrustedClientIp } = await import('../src/lib/rateLimit.ts');
const { verifyAtsChallenge } = await import('../src/server/auth/atsChallenge.ts');
const { getSafeAdminDestination } = await import('../src/lib/userAuthDestination.ts');
const { checkNewPassword } = await import('../src/lib/passwordPolicy.ts');

try {
  const tabId = randomUUID();
  const candidate = await db.registerUser({ name: 'Fixture Candidate', email: 'fixture@example.invalid', password: randomUUID(), tabId });
  const headers = { 'x-tab-id': tabId, cookie: getUserTabCookieName(tabId) + '=' + candidate.sessionToken };
  const id = randomUUID();
  await db.getDb().prepare(`INSERT INTO assessments (id, skill, score, total_questions, passed, status, created_at, user_id)
    VALUES (?, 'Python', 0, 5, 0, 'in_progress', ?, ?)`).run(id, new Date().toISOString(), candidate.user.id);
  const url = 'http://localhost/api/proctoring/session?assessmentId=' + id;
  const read = () => new Request(url, { headers });
  const send = (body) => new Request(url, { method: 'POST', headers, body: JSON.stringify({ assessmentId: id, ...body }) });
  const details = { status: 'in_progress', cameraStatus: 'active', consentGiven: true };
  const signal = { sender: 'candidate', type: 'candidate', data: { candidate: 'fixture' } };
  assert.equal((await session.POST(send(details))).status, 200);
  assert.equal((await session.GET(read())).status, 200);
  const otherTabId = randomUUID();
  const other = await db.registerUser({ name: 'Second Candidate', email: 'second@example.invalid', password: randomUUID(), tabId: otherTabId });
  const otherHeaders = { 'x-tab-id': otherTabId, cookie: getUserTabCookieName(otherTabId) + '=' + other.sessionToken };
  assert.equal((await session.GET(new Request(url, { headers: otherHeaders }))).status, 403);
  assert.equal((await session.POST(new Request(send(details), { headers: otherHeaders }))).status, 403);
  assert.equal((await heartbeat.POST(new Request(send(details), { headers: otherHeaders }))).status, 403);
  assert.equal((await signaling.POST(new Request(send(signal), { headers: otherHeaders }))).status, 403);
  assert.equal((await signaling.GET(new Request(url + '&for=candidate', { headers: otherHeaders }))).status, 403);
  await db.getDb().prepare('UPDATE live_proctoring_sessions SET user_id = NULL WHERE assessment_id = ?').run(id);
  assert.equal((await session.GET(read())).status, 403);
  assert.equal((await session.POST(send(details))).status, 403);
  assert.equal((await heartbeat.POST(send(details))).status, 403);
  assert.equal((await signaling.POST(send(signal))).status, 403);
  assert.equal((await signaling.GET(new Request(url + '&for=candidate', { headers }))).status, 403);
  const adminUpdate = { ...details, assessmentId: id, skill: 'Python', candidateName: 'Fixture Candidate', isAdmin: true };
  await db.upsertLiveProctoringSession(adminUpdate);
  assert.equal((await session.GET(read())).status, 403);
  await db.upsertLiveProctoringSession({ ...adminUpdate, claimOwner: true });
  assert.equal((await session.GET(read())).status, 200);
  assert.equal((await signaling.POST(send(signal))).status, 403);
  assert.equal((await session.POST(send(details))).status, 200);
  const stored = await Promise.all(Array.from({ length: 5 }, (_, n) => db.saveWebRtcSignal(id, 'candidate', 'candidate', { candidate: String(n) }, candidate.user.id)));
  assert.equal(stored.length, 5);
  assert.equal((await db.getWebRtcSignal(id, 'admin')).candidates.length, 5);
  await db.getDb().prepare('UPDATE live_proctoring_sessions SET candidate_ice_candidates = ? WHERE assessment_id = ?')
    .run(JSON.stringify(Array(50).fill({ candidate: 'fixture' })), id);
  assert.equal((await signaling.POST(send(signal))).status, 413);
  await db.endLiveProctoringSession(id, 'completed');
  await assert.rejects(db.getWebRtcSignal(id, 'admin'), db.ProctoringAccessError);
  const ended = await db.getDb().prepare('SELECT candidate_ice_candidates, admin_ice_candidates, signaling_offer, signaling_answer FROM live_proctoring_sessions WHERE assessment_id = ?').get(id);
  assert.deepEqual(ended, { candidate_ice_candidates: '[]', admin_ice_candidates: '[]', signaling_offer: null, signaling_answer: null });
  console.log('PASS proctoring ownership, explicit claim, concurrent signaling, caps and cleanup');

  for (const reader of [readJsonBody, readFormBody]) {
    let canceled = false;
    const request = new Request('http://localhost', { method: 'POST', duplex: 'half', body: new ReadableStream({
      pull(controller) { controller.enqueue(new Uint8Array(8)); },
      cancel() { canceled = true; },
    }) });
    await assert.rejects(reader(request, 12), PayloadTooLargeError);
    assert.ok(canceled);
  }
  const form = new FormData();
  form.append('file', new File(['tiny'], 'test.txt'));
  const parsedForm = await readFormBody(new Request(url, { method: 'POST', body: form }), 2048);
  assert.equal(await parsedForm.get('file').text(), 'tiny');

  // An accented character uses two UTF-8 bytes. Add one ASCII byte to cross each boundary.
  for (const [field, kib] of [['Section content', 20], ['Job description', 30], ['Resume text', 200]]) {
    const exact = '\u00e9'.repeat(kib * 512);
    assert.equal(textLimitResponse(field, exact), null);
    const response = textLimitResponse(field, exact + 'a');
    assert.equal(response.status, 413);
    assert.deepEqual(await response.json(), { message: field + ' exceeds the ' + kib + ' KiB limit.' });
  }
  for (const [route, field, limit] of [
    ['resume/improve', 'originalContent', 20], ['resume/improve', 'jobDescription', 30],
    ['resume/tailor', 'resumeText', 200], ['resume/tailor', 'jobDescription', 30],
    ['job/match', 'jobDescription', 30], ['resume/analyze', 'resumeText', 200],
  ]) {
    const { POST } = await import('../src/app/api/' + route + '/route.ts');
    const response = await POST(new Request('http://localhost/api/' + route, {
      method: 'POST', headers, body: JSON.stringify({ [field]: '\u00e9'.repeat(limit * 512) + 'a' }),
    }));
    assert.equal(response.status, 413, route + ' ' + field);
  }
  const analyze = await import('../src/app/api/resume/analyze/route.ts');
  form.set('jobDescription', '\u00e9'.repeat(30 * 512) + 'a');
  assert.equal((await analyze.POST(new Request(url, { method: 'POST', headers, body: form }))).status, 413);
  console.log('PASS UTF-8 field limits at the boundary and through JSON and multipart handlers');

  delete process.env.TRUSTED_CLIENT_IP_HEADER;
  assert.equal(extractTrustedClientIp(new Headers({ 'x-real-ip': '192.0.2.4' })), 'unknown');
  process.env.TRUSTED_CLIENT_IP_HEADER = 'x-forwarded-for';
  const quota = await Promise.all(['first', 'second', 'third'].map(visitor => checkAnonymousAtsRateLimit(
    new Request(url, { headers: { 'x-forwarded-for': '192.0.2.7', cookie: 'sra_visitor_id=' + visitor } }), { limit: 2 }
  )));
  assert.equal(quota.filter(item => item.allowed).length, 2);
  console.log('PASS bounded streaming and atomic shared quotas');

  const originalFetch = globalThis.fetch;
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'fixture';
  process.env.TURNSTILE_SECRET_KEY = 'fixture';
  process.env.NEXT_PUBLIC_CHECK_BREACHED_PASSWORDS = '1';
  try {
    assert.equal((await verifyAtsChallenge(read())).status, 403);
    const challengeReq = new Request(url, { headers: { 'x-ats-verification': 'fixture' } });
    globalThis.fetch = async () => Response.json({ success: true, hostname: 'localhost', action: 'other' });
    assert.equal((await verifyAtsChallenge(challengeReq)).status, 403);
    globalThis.fetch = async () => Response.json({ success: true, hostname: 'localhost', action: 'ats_scan' });
    assert.equal(await verifyAtsChallenge(challengeReq), null);
    const sample = randomUUID();
    const { createHash } = await import('node:crypto');
    const hash = createHash('sha1').update(sample).digest('hex').toUpperCase();
    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), 'https://api.pwnedpasswords.com/range/' + hash.slice(0, 5));
      assert.equal(init.headers['Add-Padding'], 'true');
      return new Response(hash.slice(5) + ':10');
    };
    await assert.rejects(checkNewPassword(sample), /data breach/);
  } finally { globalThis.fetch = originalFetch; }
  assert.equal(getSafeAdminDestination('/admin/records?view=all'), '/admin/records?view=all');
  assert.equal(getSafeAdminDestination('/admin/login/'), '/admin/dashboard');
  console.log('PASS verification binding, password range screening and login destinations');

  await db.logoutUser(candidate.sessionToken, tabId);
  for (const [route, method] of [
    ['resume/improve','POST'], ['resume/tailor','POST'], ['job/match','POST'], ['jobs/nlp-search','POST'],
    ['jobs','GET'], ['jobs/search','GET'], ['jobs/search','POST'], ['jobs/suggestions','POST'], ['skills','GET'],
  ]) {
    const handler = await import('../src/app/api/' + route + '/route.ts');
    const response = await handler[method](new Request('http://localhost/api/' + route, { method, headers }));
    assert.equal(response.status, 401, route);
  }
  console.log('PASS revoked credentials rejected by all nine protected handlers');
} finally {
  Module._load = loadModule;
  await db.closeDb();
  await fixture.cleanup();
}

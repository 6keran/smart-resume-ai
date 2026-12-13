import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import Module from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { deleteApp, initializeApp } from 'firebase/app';
import { initializeAuth } from 'firebase/auth';
import { deleteApp as deleteAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { setupTestDb } from './testDbIsolation.mjs';

// All identities below are synthetic verified-claim fixtures, with no Firebase account or production connection.
const originalLoad = Module._load;
Module._load = function (id, ...args) {
  return id === 'server-only' ? {} : originalLoad.call(this, id, ...args);
};

const dbModule = await import('../src/server/db/index.ts');
const { getUserAuthDestination } = await import('../src/lib/userAuthDestination.ts');
const {
  closeDb, createAdminUserRecord, createSessionToken, getAdminByEmail, getDb, getUserBySessionToken,
  hashPassword, loginUser, loginWithFirebaseIdentity, logoutUser, recordAdminLogin, registerUser,
  updateUserProfile, verifyAdminTokenAsync, verifyPassword,
} = dbModule;

test('Firebase App and Auth share the same SDK registration', async (t) => {
  const app = initializeApp({ apiKey: 'fixture-key', projectId: 'demo-smart-resume' }, 'test-firebase-registration');
  t.after(() => deleteApp(app));
  assert.equal(initializeAuth(app).app, app);
});

test('Firebase Auth browser entry loads with the installed App SDK', async () => {
  // Node normally selects the server entry, which imports a different set of App exports.
  const fromFirebase = Module.createRequire(import.meta.resolve('firebase/auth'));
  const manifestPath = fromFirebase.resolve('@firebase/auth/package.json');
  const browserEntry = fromFirebase(manifestPath).exports['.'].browser.import;
  const auth = await import(new URL(browserEntry, pathToFileURL(manifestPath)).href);
  assert.equal(typeof auth.initializeAuth, 'function');
});

test('Firebase Admin accepts quoted PEM and Windows newlines and reports invalid keys safely', async (t) => {
  const variables = {
    NODE_ENV: 'development',
    NEXT_PUBLIC_FIREBASE_API_KEY: 'firebase-config-fixture-key',
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'auth-fixture.firebaseapp.com',
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'auth-fixture',
    NEXT_PUBLIC_FIREBASE_APP_ID: 'firebase-config-fixture-app',
    FIREBASE_CLIENT_EMAIL: '"fixture@auth-fixture.iam.gserviceaccount.com"',
    FIREBASE_PRIVATE_KEY: undefined,
    FIREBASE_AUTH_EMULATOR_HOST: undefined,
  };
  const original = Object.fromEntries(Object.keys(variables).map(name => [name, process.env[name]]));
  const apply = (env) => {
    for (const [name, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
  const clearFixtureApp = async () => {
    const app = getAdminApps().find(app => app.options.projectId === variables.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
    if (app) await deleteAdminApp(app);
  };
  t.after(async () => {
    apply(original);
    await clearFixtureApp();
  });
  apply(variables);

  const log = t.mock.method(console, 'error', () => {});
  const { verifyFirebaseIdentity } = await import('../src/server/auth/firebaseIdentity.ts');
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { format: 'pem', type: 'spki' },
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
  });
  const token = 'invalid-firebase-test-token';
  const crlf = privateKey.replaceAll('\n', '\r\n');
  const escaped = privateKey.replaceAll('\n', '\\r\\n');
  for (const pem of [privateKey, '"' + crlf + '"', "'" + escaped + "'"]) {
    process.env.FIREBASE_PRIVATE_KEY = pem;
    await assert.rejects(verifyFirebaseIdentity(token), { status: 401, code: 'invalid-token' });
    await clearFixtureApp();
  }

  const invalidKey = 'firebase-invalid-key-fixture';
  process.env.FIREBASE_PRIVATE_KEY = invalidKey;
  await assert.rejects(verifyFirebaseIdentity(token), {
    status: 503,
    code: 'firebase-unavailable',
    message: 'Firebase sign-in is temporarily unavailable.',
  });
  const output = log.mock.calls.flatMap(call => call.arguments).join(' ');
  assert.match(output, /Admin initialization failed.*Failed to parse private key/);
  assert.ok(!output.includes(invalidKey));
  assert.ok(!output.includes(privateKey));
  assert.ok(!output.includes(token));
});

test('Firebase identities, migration, and sessions on isolated PostgreSQL', async (t) => {
  const fixture = await setupTestDb();
  const db = getDb();
  t.after(async () => {
    await closeDb();
    await fixture.cleanup();
  });

  const password = 'disposable-legacy-fixture';
  const photo = 'https://lh3.googleusercontent.com/fixture';
  const now = new Date().toISOString();
  const google = { uid: 'google-new-fixture', provider: 'google.com', name: 'Google Fixture', email: 'google@example.invalid', photoUrl: photo };

  await t.test('First Google login creates exactly one local USER, even with concurrent sign-ins', async () => {
    const tabId = 't_google_first_fixture';
    const [first, second] = await Promise.all([
      loginWithFirebaseIdentity(google, { tabId }),
      loginWithFirebaseIdentity(google, { tabId: 't_google_other_fixture' }),
    ]);
    assert.equal(Number(first.created) + Number(second.created), 1);
    assert.equal(first.user.id, second.user.id);
    assert.equal(first.user.role, 'USER');
    assert.equal(first.user.photoUrl, photo);
    assert.equal(first.user.hasLocalPassword, false);
    const row = await db.prepare('SELECT password_hash FROM users WHERE id = ?').get(first.user.id);
    assert.ok(row.password_hash, 'Older releases must see a protected Firebase-only account');
    assert.equal(await verifyPassword(password, row.password_hash), false);
    await assert.rejects(registerUser({ name: 'Legacy signup', email: google.email, password }), /already exists/);
    await assert.rejects(loginUser({ email: google.email, password }), /Invalid email or password/);
    assert.equal((await getUserBySessionToken(first.sessionToken, tabId)).id, first.user.id);
    assert.equal(await getUserBySessionToken(first.sessionToken, 't_a_different_tab'), null);
  });

  await t.test('Returning Google sign-in preserves the ID and profile name, updates the photo, and logs out', async () => {
    const tabId = 't_google_return_fixture';
    const first = await loginWithFirebaseIdentity(google, { tabId });
    await updateUserProfile(first.user.id, { name: 'Edited Fixture Name' });
    const avatar = photo + '-updated';
    const returning = await loginWithFirebaseIdentity({ ...google, name: 'Other Name', photoUrl: avatar }, { tabId });
    assert.equal(returning.created, false);
    assert.equal(returning.user.id, first.user.id);
    assert.equal(returning.user.name, 'Edited Fixture Name');
    assert.equal(returning.user.photoUrl, avatar);
    assert.equal(await getUserBySessionToken(first.sessionToken, tabId), null);
    assert.equal((await getUserBySessionToken(returning.sessionToken, tabId)).id, first.user.id);
    await logoutUser(returning.sessionToken, tabId);
    assert.equal(await getUserBySessionToken(returning.sessionToken, tabId), null);
  });

  await t.test('The idempotent migration and first-time link preserve legacy records, credentials and active sessions', async () => {
    const tabId = 't_legacy_existing_fixture';
    const legacy = await registerUser({ name: 'Existing Fixture', email: 'existing@example.invalid', password, tabId });
    const original = await db.prepare('SELECT password_hash, created_at FROM users WHERE id = ?').get(legacy.user.id);
    await db.prepare(`
      INSERT INTO resumes (id, user_id, filename, file_type, uploaded_at, created_at) VALUES (?, ?, ?, 'pdf', ?, ?)
    `).run('resume_firebase_fixture', legacy.user.id, 'fixture.pdf', now, now);
    await db.prepare(`
      INSERT INTO resume_analyses (id, user_id, resume_id, file_type, analyzed_at, ats_score,
        keyword_score, formatting_score, section_score, analysis_status, created_at)
      VALUES ('ats_firebase_fixture', ?, 'resume_firebase_fixture', 'pdf', ?, 82, 80, 85, 81, 'completed', ?)
    `).run(legacy.user.id, now, now);
    await db.prepare(`
      INSERT INTO job_applications (id, user_id, job_title, company, applied_at, resume_id, created_at, updated_at)
      VALUES ('application_firebase_fixture', ?, 'Fixture role', 'Fixture company', ?, 'resume_firebase_fixture', ?, ?)
    `).run(legacy.user.id, now, now, now);
    const migration = await readFile(new URL('./migrations/20261204_firebase_auth.sql', import.meta.url), 'utf8');
    await db.transaction(async tx => {
      await tx.exec(migration);
      await tx.exec(migration);
    });
    const identity = { ...google, uid: 'legacy-google-fixture', email: legacy.user.email };
    const linkedTab = 't_existing_google_fixture';
    await assert.rejects(loginWithFirebaseIdentity(identity, { tabId: linkedTab }), { code: 'link-required' });
    await assert.rejects(loginWithFirebaseIdentity(identity, { tabId: linkedTab, legacyPassword: 'wrong' }), { code: 'invalid-link-password' });
    const linked = await loginWithFirebaseIdentity(identity, { tabId: linkedTab, legacyPassword: password });
    assert.equal(linked.user.id, legacy.user.id);
    assert.equal(linked.user.name, legacy.user.name);
    assert.equal(linked.user.hasLocalPassword, true);
    assert.equal(linked.created, false);
    assert.deepEqual(await db.prepare('SELECT password_hash, created_at FROM users WHERE id = ?').get(legacy.user.id), original);
    assert.equal((await db.prepare('SELECT user_id FROM resumes WHERE id = ?').get('resume_firebase_fixture')).user_id, legacy.user.id);
    assert.equal((await db.prepare("SELECT user_id FROM resume_analyses WHERE id = 'ats_firebase_fixture'").get()).user_id, legacy.user.id);
    assert.equal((await db.prepare("SELECT user_id FROM job_applications WHERE id = 'application_firebase_fixture'").get()).user_id, legacy.user.id);
    assert.equal((await getUserBySessionToken(legacy.sessionToken, tabId)).id, legacy.user.id);
    assert.equal((await loginUser({ email: legacy.user.email, password, tabId })).user.id, legacy.user.id);
    await assert.rejects(updateUserProfile(legacy.user.id, { name: legacy.user.name, email: 'replacement@example.invalid' }), /linked sign-in email/);
  });

  await t.test('Firebase email/password accounts use the same local ID and are protected from conflicting identities', async () => {
    const identity = { ...google, uid: 'email-fixture', email: 'password@example.invalid', provider: 'password', photoUrl: null };
    const tabId = 't_email_firebase_fixture';
    const first = await loginWithFirebaseIdentity(identity, { tabId });
    const repeat = await loginWithFirebaseIdentity(identity, { tabId });
    assert.equal(first.created, true);
    assert.equal(repeat.created, false);
    assert.equal(repeat.user.id, first.user.id);
    assert.equal(repeat.user.authProvider, 'password');
    assert.equal(repeat.user.hasLocalPassword, false);
    for (const conflicting of [
      { ...google, uid: 'conflicting-google-fixture' },
      { ...google, provider: 'password' },
      { ...google, email: 'unexpected@example.invalid' },
    ]) {
      await assert.rejects(loginWithFirebaseIdentity(conflicting, { tabId }), { code: 'account-conflict' });
    }
    await db.prepare('UPDATE users SET is_active = 0 WHERE firebase_uid = ?').run(identity.uid);
    await assert.rejects(loginWithFirebaseIdentity(identity, { tabId }), { code: 'account-disabled' });
    assert.equal(await getUserBySessionToken(repeat.sessionToken, tabId), null);
  });

  await t.test('Admin sign-in and role survive linking, and app sessions have separate administrator authority', async () => {
    const adminProfile = await createAdminUserRecord({
      name: 'Admin Fixture',
      email: 'admin-fixture@example.invalid',
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
      adminActor: { id: 'test_seed', email: 'seed@example.invalid' },
    });
    const admin = await getAdminByEmail(adminProfile.email);
    assert.ok(await verifyPassword(password, admin.password_hash));
    const tabId = 't_admin_firebase_fixture';
    const token = createSessionToken(admin, { tabId });
    await recordAdminLogin(admin.id, token, tabId);

    const linked = await loginWithFirebaseIdentity({ ...google, uid: 'admin-google-fixture', email: adminProfile.email }, { tabId, legacyPassword: password });
    assert.equal(linked.user.id, adminProfile.id);
    assert.equal(linked.user.role, 'ADMIN');
    assert.equal((await verifyAdminTokenAsync(token, tabId)).role, 'ADMIN');
    assert.equal(await verifyAdminTokenAsync(linked.sessionToken, tabId), null);
  });
});

test('Google and email login redirects stay within the student application', () => {
  assert.equal(getUserAuthDestination('/dashboard/certifications?q=cloud'), '/dashboard/certifications?q=cloud');
  assert.equal(getUserAuthDestination('//example.invalid'), '/dashboard');
  assert.equal(getUserAuthDestination('/\\example.invalid'), '/dashboard');
  assert.equal(getUserAuthDestination('/jobs/..//example.invalid'), '/dashboard');
  assert.equal(getUserAuthDestination('/admin/dashboard'), '/dashboard');
  assert.equal(getUserAuthDestination('/login?from=/jobs'), '/dashboard');
});

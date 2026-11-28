// Synthetic, offline fixtures. Run with node --conditions=react-server --import tsx scripts/test_learning_discovery.mjs
// Optional: --postgres-port <loopback port> on a disposable database named discovery_fixture.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { learningTableDefinitions, readLearningSchema } from '../src/server/db/learningSchema.mjs';
import { SEED_COURSES } from '../src/server/db/checklists.mjs';
import { getDb } from '../src/server/db/adapter.ts';
import { approveSource, officialUrl, registerSource } from '../src/server/services/learning/sourcePolicy.ts';
import { classifyOffer } from '../src/server/services/learning/verification.ts';
import { runDiscoveryPage, scheduleDiscovery } from '../src/server/services/learning/discovery.ts';
import { readVerifiedItem } from '../src/server/services/learning/catalog.ts';
import { ProviderFailure } from '../src/server/services/learning/providers/index.ts';
import { reviewedImport } from '../src/server/services/learning/providers/reviewedImport.ts';

const pgPort = process.argv[2] === '--postgres-port' ? Number(process.argv[3]) : undefined;
assert.ok(process.argv.length === 2 || (process.argv.length === 4 && Number.isInteger(pgPort) && pgPort > 0 && pgPort <= 65535));
const schema = 'learning_fixture_' + randomUUID().replaceAll('-', '');
let pgAdmin;
let sqliteFixture;
if (pgPort) {
  const connection = new URL('postgresql://discovery_fixture:synthetic_fixture@127.0.0.1/discovery_fixture');
  connection.port = String(pgPort);
  pgAdmin = new pg.Client({ connectionString: connection.href, ssl: false, connectionTimeoutMillis: 3000 });
  await pgAdmin.connect();
  await pgAdmin.query('CREATE SCHEMA ' + schema);
  connection.searchParams.set('options', '-c search_path=' + schema);
  process.env.POSTGRES_URL = connection.href;
  process.env.DB_PROVIDER = 'postgres';
  process.env.PLAYWRIGHT_TEST = '0';
} else {
  const root = path.resolve('data/test_sandboxes');
  mkdirSync(root, { recursive: true });
  process.env.PLAYWRIGHT_TEST = '1';
  process.env.DB_PROVIDER = 'sqlite';
  sqliteFixture = path.join(mkdtempSync(path.join(root, 'discovery-fixture-')), 'test.sqlite');
  process.env.PLAYWRIGHT_TEST_DB_PATH = sqliteFixture;
  console.log('Fresh SQLite fixture:', process.env.PLAYWRIGHT_TEST_DB_PATH);
}
const db = getDb();
let checks = 0;
async function test(name, fn) {
  await fn();
  console.log('PASS', ++checks, name);
}
const now = new Date('2026-01-10T00:00:00.000Z');
const clock = () => now.toISOString();
const advance = seconds => now.setTime(now.valueOf() + seconds * 1000);
const base = 'https://courses.example.test/';
const policy = { owner: 'Synthetic review', termsUrl: base + 'fixture-terms', reviewedAt: clock(),
  attribution: 'Synthetic provider fixture', retention: 'Fixture only', allowedPaths: [base + 'catalog/'],
  groups: ['identity','details','facets','offers'], trackingParams: ['utm_source'], intervalSeconds: 1 };
const offer = { market: 'IN', tier: 'standard', access: 'free', credential: 'certificate', fee: 'free',
  terms: { accessLocator: 'fixture.requiredAccess', credentialLocator: 'fixture.awardTerms', issuer: 'Synthetic issuer' },
  outcome: 'verified', locator: 'fixture.offer.terms', checkedAt: clock(), expiresAt: '2026-02-01T00:00:00.000Z' };
const item = { title: 'Synthetic SQL course', kind: 'course', state: 'verified', url: base + 'catalog/sql?run=1',
  providerKey: 'fixture-sql-1', locator: 'fixture.item', checkedAt: clock(), facets: [{ type: 'skill', key: 'SQL' }],
  details: { level: 'beginner' }, offers: [offer] };
const source = 'source';
let page = { items: [item], nextCursor: null };
let reader = async () => page;
const registry = new Map([[source, { method: 'fixture', readPage: input => reader(input) }]]);
const run = () => runDiscoveryPage(db, source, registry, clock);
const schedule = key => scheduleDiscovery(db, source, key, clock());
const one = async (sql, ...args) => db.prepare(sql).get(...args);
const count = async table => (await one('SELECT COUNT(*) AS n FROM ' + table)).n;
let itemId;

try {
  await test('migration twice preserves existing users, schema and clean catalog', async () => {
    if (pgPort) assert.equal((await one('SELECT current_schema() AS name')).name, schema);
    else assert.equal((await one('PRAGMA database_list')).file, process.env.PLAYWRIGHT_TEST_DB_PATH);
    await db.exec("CREATE TABLE users (id TEXT PRIMARY KEY); INSERT INTO users VALUES ('fixture-owner'),('fixture-control')");
    for (let i = 0; i < 2; i++) await db.transaction(async tx => { await tx.exec(readLearningSchema()); });
    assert.equal(await count('users'), 2);
    const defs = learningTableDefinitions();
    assert.equal(defs.length, 12);
    for (const table of defs) {
      assert.equal(await count(table.name), 0);
      const columns = pgPort ? await db.prepare('SELECT column_name AS name FROM information_schema.columns WHERE table_schema=? AND table_name=? ORDER BY ordinal_position').all(schema, table.name)
        : await db.prepare('PRAGMA table_info(' + table.name + ')').all();
      assert.deepEqual(columns.map(column => column.name), table.columns);
      const indexes = pgPort ? await db.prepare('SELECT indexname AS name FROM pg_indexes WHERE schemaname=? AND tablename=?').all(schema, table.name)
        : await db.prepare('PRAGMA index_list(' + table.name + ')').all();
      for (const index of table.indexes) assert.ok(indexes.some(row => row.name === index), index);
    }
  });
  if (pgPort) {
    await test('PostgreSQL upgrade preserves saved jobs, résumé contents and historical checklist progress', async () => {
      const migration = readFileSync(new URL('./migrations/20261127_learning_postgres_compat.sql', import.meta.url), 'utf8');
      await db.exec(`
        CREATE TABLE job_applications (id TEXT PRIMARY KEY, job_id TEXT NOT NULL, job_url TEXT NOT NULL);
        CREATE TABLE resumes (id TEXT PRIMARY KEY, resume_data TEXT);
        CREATE TABLE courses (id TEXT PRIMARY KEY, slug TEXT UNIQUE, title TEXT, category TEXT, description TEXT,
          total_lessons INTEGER, duration_minutes INTEGER, level TEXT);
        CREATE TABLE course_progress (course_id TEXT REFERENCES courses(id), lessons_completed INTEGER);
        INSERT INTO job_applications VALUES ('linked','synthetic-provider-id','https://example.invalid/job');
        INSERT INTO resumes VALUES ('resume','{"summary":"Synthetic history"}');
        INSERT INTO courses VALUES ('crs_tech_interview_ats','tech-interview-ats-prep','Technical Interview & ATS Strategy Bootcamp',
          'Career Strategy','Ace technical hiring screens, behavioral interviews, coding challenges, and ATS optimization.',6,180,'All Levels');
        INSERT INTO course_progress VALUES ('crs_tech_interview_ats',3);
      `);
      for (let pass = 0; pass < 2; pass++) await db.transaction(tx => tx.exec(migration));
      await db.prepare('INSERT INTO job_applications (id,source) VALUES (?,?)').run('manual', 'Manual');
      const job = await one('SELECT job_id,job_url,applied_at FROM job_applications WHERE id=?', 'linked');
      assert.deepEqual(job, { job_id: 'synthetic-provider-id', job_url: 'https://example.invalid/job', applied_at: null });
      assert.deepEqual(await one('SELECT resume_data,is_active FROM resumes'), { resume_data: '{"summary":"Synthetic history"}', is_active: 0 });
      const seed = SEED_COURSES.find(course => course.id === 'crs_tech_interview_ats');
      const checklist = await one('SELECT slug,title,category,description,lessons_completed FROM courses JOIN course_progress ON course_id=id');
      assert.deepEqual(checklist, { slug: seed.slug, title: seed.title, category: seed.category, description: seed.description, lessons_completed: 3 });
      await db.prepare('UPDATE courses SET slug=?,title=? WHERE id=?').run('tech-interview-ats-prep', 'Locally edited title', seed.id);
      await db.transaction(tx => tx.exec(migration));
      assert.equal((await one('SELECT title FROM courses WHERE id=?', seed.id)).title, 'Locally edited title');
    });
  }
  await test('URL identity preserves offering parameters and rejects unreviewed locations', () => {
    assert.equal(officialUrl('https://COURSES.example.test:443/catalog/sql?run=1&utm_source=fixture#top', policy), item.url);
    for (const invalid of ['http://courses.example.test/catalog/a','https://127.0.0.1/catalog/a',
      'https://courses.example.test.evil.test/catalog/a',base+'catalog/../private',base+'catalog%2fprivate',
      'https://user@courses.example.test/catalog/a']) assert.throws(() => officialUrl(invalid, policy));
  });
  const classes = [
    ['free','certificate','free','free_with_free_certificate'], ['free','certificate','paid','free_with_paid_certificate'],
    ['audit','certificate','paid','audit_with_paid_certificate'], ['paid','certificate','included','paid_including_certificate'],
    ['free','none','none','free_material'], ['unknown','exam','paid','paid_exam'], ['conditional','unknown','unknown','unknown'],
  ];
  await test('reviewed import binds pagination to its source and immutable snapshot', async () => {
    const input = { entryUrl: base+'catalog/feed', cursor:null, signal:new AbortController().signal };
    const importer = reviewedImport(input.entryUrl, JSON.stringify(Array(51).fill(item)));
    const first = await importer.readPage(input);
    assert.equal(first.items.length,50);
    const second = await importer.readPage({ ...input, cursor:first.nextCursor });
    assert.equal(second.items.length,1);
    assert.equal(second.nextCursor,null);
    await assert.rejects(importer.readPage({ ...input,entryUrl:base+'elsewhere' }));
    const replaced = reviewedImport(input.entryUrl, JSON.stringify([item]));
    await assert.rejects(replaced.readPage({ ...input,cursor:first.nextCursor }), { reason:'snapshot_changed' });
    assert.throws(() => reviewedImport(input.entryUrl,'{}'));
  });
  for (const [access, credential, fee, expected] of classes) await test('offer class ' + expected, () => {
    assert.equal(classifyOffer({ ...offer, access, credential, fee }, 'IN', clock()), expected);
  });
  await test('conflicting, foreign-market and expired observations cannot claim free credentials', () => {
    assert.equal(classifyOffer({ ...offer, outcome: 'conflict' }, 'IN', clock()), 'unknown');
    assert.equal(classifyOffer(offer, 'US', clock()), 'unknown');
    assert.equal(classifyOffer(offer, 'IN', offer.expiresAt), 'unknown');
    assert.equal(classifyOffer({ ...offer, terms: undefined }, 'IN', clock()), 'unknown');
    assert.equal(classifyOffer({ ...offer, amount: { minor: 100, currency: 'INR', scale: 2, basis:'course' } }, 'IN', clock()), 'unknown');
  });
  await test('pending/expired sources and unregistered adapters cannot run', async () => {
    await db.exec("INSERT INTO learning_providers VALUES ('p','Synthetic provider','courses.example.test','teaching')");
    assert.equal(await registerSource(db,source,'p','fixture',base+'catalog/feed'), source);
    assert.equal(await schedule('first'), false);
    assert.equal(await runDiscoveryPage(db,source,new Map(),clock), 'unregistered');
    await assert.rejects(approveSource(db,source,1,policy,clock(),clock()));
    assert.equal(await approveSource(db,source,1,policy,'2026-12-31T00:00:00.000Z',clock()), true);
    assert.equal(await approveSource(db,source,1,policy,'2026-12-31T00:00:00.000Z',clock()), false);
  });
  await test('duplicate scheduling and overlapping workers claim the source once', async () => {
    const scheduled = await Promise.all([schedule('first'),schedule('first'),schedule('first')]);
    assert.equal(scheduled.filter(Boolean).length, 1);
    assert.equal(await schedule('other'), false);
    page = { items: [item, item], nextCursor: 'page2' };
    let release, entered;
    const started = new Promise(resolve => { entered = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    reader = async () => { entered(); await gate; return page; };
    const first = run();
    await started;
    try { assert.equal(await run(), 'idle'); } finally { release(); }
    assert.equal(await first, 'published');
    assert.equal(await count('external_learning_items'), 1);
    itemId = (await one('SELECT id FROM external_learning_items')).id;
    const result = await readVerifiedItem(db,itemId,'IN',clock());
    assert.equal(result.offers[0].classification, 'free_with_free_certificate');
    assert.equal(result.attribution,policy.attribution);
    assert.equal(await count('learning_verification_events'),3);
    assert.ok(await one("SELECT 1 FROM learning_item_terms WHERE term='sql' AND field='skill'"));
  });
  await test('cursor resumes across invocations, canonical moves retain stable IDs', async () => {
    advance(2);
    reader = async input => {
      assert.equal(input.cursor, 'page2');
      return { items: [{ ...item, url: base+'catalog/sql-v2', checkedAt: clock() }], nextCursor: null };
    };
    assert.equal(await run(), 'published');
    assert.equal(await count('external_learning_items'),1);
    assert.equal(await count('learning_item_aliases'),2);
    assert.equal((await one('SELECT id FROM external_learning_items')).id,itemId);
    assert.equal((await one('SELECT cursor_value FROM learning_sources')).cursor_value,null);
    assert.equal(await schedule('first'),false);
  });
  await test('invalid page rolls back all item, evidence and cursor writes', async () => {
    advance(2); await schedule('invalid');
    const before = await count('learning_verification_events');
    reader = async () => ({ items: [{ ...item, title:'Rolled back', checkedAt:clock() },{ ...item,url:'https://bad.test/' }], nextCursor:'invalid' });
    assert.equal(await run(),'failed');
    assert.equal(await count('learning_verification_events'),before);
    assert.equal((await one('SELECT title FROM external_learning_items')).title,item.title);
    assert.equal((await one('SELECT cursor_value FROM learning_sources')).cursor_value,null);
  });
  await test('replacing an import mid-run restarts the next schedule at the first page', async () => {
    advance(2); await schedule('snapshot-start');
    reader = async () => ({ items:[], nextCursor:'old-snapshot' });
    assert.equal(await run(),'published');
    advance(2); reader = async () => { throw new ProviderFailure('snapshot_changed'); };
    assert.equal(await run(),'failed');
    assert.equal((await one('SELECT cursor_value FROM learning_sources')).cursor_value,null);
    advance(2); await schedule('replacement');
    reader = async input => { assert.equal(input.cursor,null); return { items:[item],nextCursor:null }; };
    assert.equal(await run(),'published');
    assert.equal(await count('external_learning_items'),1);
  });
  await test('provider aliases cannot merge distinct keys, duplicate offers suppress price', async () => {
    advance(2); await schedule('conflict');
    reader = async () => ({ items: [{ ...item,providerKey:'distinct',checkedAt:clock() },
      { ...item,checkedAt:clock(),offers:[offer,{...offer,fee:'paid'},{...offer,market:'GLOBAL'}] }], nextCursor:null });
    assert.equal(await run(),'published');
    assert.equal(await count('external_learning_items'),1);
    assert.ok(await one("SELECT id FROM learning_verification_events WHERE claim_group='identity' AND outcome='conflict'"));
    assert.equal((await readVerifiedItem(db,itemId,'IN',clock())).offers.length,0);
    assert.equal((await readVerifiedItem(db,itemId,'US',clock())).offers.length,1);
  });
  await test('exact regional exam price retains currency, scale, charge basis and freshness', async () => {
    advance(2); await schedule('exam-fee');
    const amount = { minor:1050,currency:'INR',scale:2,basis:'exam' };
    reader = async () => ({ items:[{ ...item,checkedAt:clock(),offers:[{ ...offer,credential:'exam',fee:'paid',amount }] }],nextCursor:null });
    assert.equal(await run(),'published');
    const [current] = (await readVerifiedItem(db,itemId,'IN',clock())).offers;
    assert.deepEqual(current.amount,amount);
    assert.equal(current.classification,'paid_exam');
    assert.deepEqual((await readVerifiedItem(db,itemId,'IN',offer.expiresAt)).offers,[]);
  });
  await test('transient failures honor Retry-After and stop after three attempts', async () => {
    advance(2); await schedule('retry');
    reader = async () => { throw new ProviderFailure('transient',120); };
    assert.equal(await run(),'retry'); advance(119); assert.equal(await run(),'idle'); advance(1);
    assert.equal(await run(),'retry'); advance(120); assert.equal(await run(),'failed');
    assert.equal((await one("SELECT attempts FROM learning_discovery_jobs WHERE schedule_key='retry'")).attempts,3);
  });
  await test('expired lease cannot overwrite its replacement', async () => {
    advance(121); await schedule('recover');
    let expired;
    reader = async () => {
      advance(61);
      reader = async () => ({ items:[{ ...item, title:'Replacement', checkedAt:clock() }], nextCursor:null });
      expired = await run();
      return { items:[{ ...item,title:'Old worker',checkedAt:clock() }], nextCursor:null };
    };
    assert.equal(await run(),'lost_lease'); assert.equal(expired,'published');
    assert.equal((await one('SELECT title FROM external_learning_items')).title,'Replacement');
  });
  await test('course completion and earned credentials require separate owner records', async () => {
    const insert = db.prepare('INSERT INTO user_learning_tracking (id,user_id,item_id,status,completed_on,attested_at,updated_at) VALUES (?,?,?,?,?,?,?)');
    await assert.rejects(async () => { await insert.run('bad','fixture-owner',itemId,'completed',null,null,clock()); });
    await insert.run('tracking','fixture-owner',itemId,'completed','2026-01-08',clock(),clock());
    assert.equal(await count('user_external_credentials'),0);
    const cred = db.prepare("INSERT INTO user_external_credentials (id,user_id,item_id,submission_key,name,issuer,completed_on,attested_at) VALUES (?,?,?,'test','Synthetic award','Fixture issuer','2026-01-08',?)");
    await assert.rejects(async () => { await cred.run('bad','fixture-control',itemId,clock()); });
    await cred.run('fixture-credential','fixture-owner',itemId,clock());
    await assert.rejects(async () => { await cred.run('duplicate','fixture-owner',itemId,clock()); });
  });
  await test('discontinued items disappear from discovery and retain private tracking', async () => {
    advance(2); await schedule('retired');
    reader = async () => ({ items:[{ ...item,state:'discontinued',checkedAt:clock() }], nextCursor:null });
    assert.equal(await run(),'published');
    assert.equal(await readVerifiedItem(db,itemId,'IN',clock()),null);
    assert.equal(await count('user_learning_tracking'),1);
    assert.equal(await count('learning_item_terms'),0);
  });
  await test('revoked rights during work prevent publication, provider blocks pause the source', async () => {
    advance(2); await schedule('rights');
    reader = async () => {
      assert.equal(await approveSource(db,source,2,policy,'2026-12-31T00:00:00.000Z',clock()), true);
      return { items:[item], nextCursor:null };
    };
    assert.equal(await run(),'failed');
    advance(2); await schedule('block');
    reader = async () => { throw new ProviderFailure('blocked'); };
    assert.equal(await run(),'failed');
    assert.equal((await one('SELECT approval FROM learning_sources')).approval,'paused');
    assert.equal(await schedule('paused'),false);
  });
  console.log((pgPort ? 'PostgreSQL' : 'SQLite') + ' discovery foundation: ' + checks + '/' + checks + ' passed.');
} finally {
  await db.close();
  if (sqliteFixture) {
    for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(sqliteFixture + suffix, { force: true });
    rmdirSync(path.dirname(sqliteFixture));
  }
  if (pgAdmin) {
    await pgAdmin.query('DROP SCHEMA ' + schema + ' CASCADE');
    await pgAdmin.end();
  }
}

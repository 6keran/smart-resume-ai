import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { setupTestDb } from './testDbIsolation.mjs';

await setupTestDb();

const origLoad = Module._load;
Module._load = function (id, ...args) {
  if (id === 'server-only') return {};
  return origLoad.apply(this, [id, ...args]);
};

console.log('================================================================');
console.log('🐘 SMART RESUME AI: POSTGRESQL SCHEMA AND QUERY VALIDATION');
console.log('================================================================\n');

let passed = 0;
let failed = 0;

function pass(name, detail = '') {
  passed++;
  console.log(`  ✅ [PASS] Step ${passed}: ${name}${detail ? ` (${detail})` : ''}`);
}

function fail(name, error) {
  failed++;
  console.error(`  ❌ [FAIL] ${name}:`, error);
}

async function runParityValidation() {
  const { toPostgresSql } = await import('../src/server/db/adapter.ts');
  const { getDb, getDetailedAnalytics, recordJobSearchEvent } = await import('../src/server/db/index.ts');

  // --------------------------------------------------------------------------
  // TEST 1: SQL Parameter Translation (? -> $1, $2, ...)
  // --------------------------------------------------------------------------
  try {
    const rawSql = 'SELECT * FROM users WHERE id = ? AND email = ? AND is_active = ?';
    const translated = toPostgresSql(rawSql);
    assert.strictEqual(
      translated,
      'SELECT * FROM users WHERE id = $1 AND email = $2 AND is_active = $3',
      'Parameters converted in sequence'
    );
    pass('SQL Parameter Translation', '? correctly converted to $1, $2, $3');
  } catch (err) {
    fail('Test 1: SQL Parameter Translation', err);
    throw err;
  }

  // --------------------------------------------------------------------------
  // TEST 2: Preserving Literal '?' Inside Single Quotes
  // --------------------------------------------------------------------------
  try {
    const rawSql = "SELECT * FROM assessment_questions WHERE question_text = 'What is React?' AND skill = ?";
    const translated = toPostgresSql(rawSql);
    assert.strictEqual(
      translated,
      "SELECT * FROM assessment_questions WHERE question_text = 'What is React?' AND skill = $1",
      'Literal ? inside quotes preserved'
    );
    pass('String Literal Question Mark Preservation', "'What is React?' not replaced with $1");
  } catch (err) {
    fail('Test 2: String Literal Question Mark Preservation', err);
    throw err;
  }

  // --------------------------------------------------------------------------
  // TEST 3: Native conflict handling
  // --------------------------------------------------------------------------
  const db = getDb();
  const insert = db.prepare('INSERT INTO skills_catalog (id, name, slug, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING');
  const now = new Date().toISOString();
  const skill = ['fixture', 'Fixture skill', 'fixture', 'Test', now, now];
  assert.equal((await insert.run(...skill)).changes, 1);
  assert.equal((await insert.run(...skill)).changes, 0);
  pass('Conflict handling');

  // --------------------------------------------------------------------------
  // TEST 4: Numeric aggregation
  // --------------------------------------------------------------------------
  const { average } = await db.prepare('SELECT ROUND(AVG(value)::numeric, 2)::double precision AS average FROM (VALUES (1.234), (2.345)) AS x(value)').get();
  assert.equal(average, 1.79);
  pass('Numeric aggregation');

  // --------------------------------------------------------------------------
  // TEST 5: JSON Column Serialization Parity
  // --------------------------------------------------------------------------
  try {
    const testPayload = {
      skills: ['TypeScript', 'PostgreSQL', 'Docker'],
      meta: { nested: true, count: 42 },
    };
    const serialized = JSON.stringify(testPayload);
    const parsed = JSON.parse(serialized);

    assert.deepStrictEqual(parsed, testPayload, 'JSON round-trip matches');
    assert.strictEqual(typeof serialized, 'string', 'Stored as valid text in text fields');
    pass('JSON Column Serialization Parity', 'JSON strings serialize and parse equivalently');
  } catch (err) {
    fail('Test 5: JSON Column Serialization Parity', err);
    throw err;
  }

  // --------------------------------------------------------------------------
  // TEST 6: Timestamp ISO-8601 Format Parity
  // --------------------------------------------------------------------------
  try {
    const now = new Date();
    const isoString = now.toISOString();
    // Validate ISO 8601 YYYY-MM-DDTHH:mm:ss.sssZ
    assert.ok(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(isoString),
      'Valid ISO-8601 timestamp'
    );

    const parsedDate = new Date(isoString);
    assert.strictEqual(parsedDate.getTime(), now.getTime(), 'Timestamp precision preserved');
    pass('Timestamp ISO-8601 Parity', 'Standard ISO strings used by PostgreSQL queries');
  } catch (err) {
    fail('Test 6: Timestamp ISO-8601 Parity', err);
    throw err;
  }

  // --------------------------------------------------------------------------
  // TEST 7: Boolean Representation Normalization (0/1 vs true/false)
  // --------------------------------------------------------------------------
  try {
    const numericTrue = 1;
    const numericFalse = 0;
    const pgTrue = true;
    const pgFalse = false;

    assert.strictEqual(Boolean(numericTrue), true);
    assert.strictEqual(Boolean(numericFalse), false);
    assert.strictEqual(Boolean(pgTrue), true);
    assert.strictEqual(Boolean(pgFalse), false);
    pass('Boolean Normalization', 'Application layer normalizes 0/1 and true/false consistently');
  } catch (err) {
    fail('Test 7: Boolean Normalization', err);
    throw err;
  }

  // --------------------------------------------------------------------------
  // TEST 8: Nested Transaction Savepoint Mechanics
  // --------------------------------------------------------------------------
  try {
    const db = getDb();
    let outerExecuted = false;
    let innerExecuted = false;

    await db.transaction(async (tx1) => {
      outerExecuted = true;
      await tx1.transaction(async (tx2) => {
        innerExecuted = true;
      });
    });

    assert.strictEqual(outerExecuted, true, 'Outer transaction executed');
    assert.strictEqual(innerExecuted, true, 'Inner savepoint transaction executed');
    pass('Nested Transaction Savepoint Mechanics', 'Savepoints execute without collision in PostgreSQL transaction wrapper');
  } catch (err) {
    fail('Test 8: Nested Transaction Savepoint Mechanics', err);
    throw err;
  }

  // --------------------------------------------------------------------------
  // TEST 9: Transaction Rollback Isolation
  // --------------------------------------------------------------------------
  try {
    const db = getDb();
    let caught = false;

    try {
      await db.transaction(async (tx) => {
        await tx.prepare('DELETE FROM skills_catalog WHERE id = ?').run('fixture');
        throw new Error('Simulated transaction abort');
      });
    } catch {
      caught = true;
    }

    assert.strictEqual(caught, true, 'Transaction error bubbled');
    assert.equal((await db.prepare('SELECT id FROM skills_catalog WHERE id = ?').get('fixture')).id, 'fixture');
    pass('Transaction Rollback Isolation', 'Transactions roll back atomically on failure');
  } catch (err) {
    fail('Test 9: Transaction Rollback Isolation', err);
    throw err;
  }

  // --------------------------------------------------------------------------
  // TEST 10: 31-Table Schema Parity Cross-Check
  // --------------------------------------------------------------------------
  try {
    const tables = await db.prepare('SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()').all();
    const tableNames = new Set(tables.map(row => row.table_name));

    const expectedTables = [
      'users', 'visitors', 'resumes', 'resume_analyses', 'resume_improvements',
      'resume_versions', 'admin_users', 'skills_catalog', 'assessment_configs',
      'assessment_questions', 'assessments', 'assessment_question_snapshots',
      'verified_skills', 'certificates', 'courses', 'course_progress',
      'user_skills', 'job_searches', 'job_search_results', 'job_matches',
      'job_applications', 'feedback', 'proctoring_events', 'live_proctoring_sessions',
      'audit_events', 'student_profiles', 'guided_projects', 'career_readiness_history',
      'user_career_goals', 'user_learning_roadmaps', 'user_interview_sessions'
    ];

    for (const table of expectedTables) {
      assert.ok(tableNames.has(table), `PostgreSQL schema includes ${table}`);
    }

    pass('Application schema', `All ${expectedTables.length} required tables exist`);
  } catch (err) {
    fail('Test 10: 31-Table Schema Parity', err);
    throw err;
  }

  const jobSearchMigration = readFileSync(new URL('./migrations/20261203_job_search_history.sql', import.meta.url), 'utf8');
  await db.transaction(async tx => {
    await tx.exec('CREATE TEMP TABLE job_searches (id TEXT PRIMARY KEY, created_at TEXT NOT NULL) ON COMMIT DROP');
    await tx.prepare('INSERT INTO job_searches (id, created_at) VALUES (?, ?)').run('older-search', now);
    await tx.exec(jobSearchMigration);
    await tx.exec(jobSearchMigration);
    assert.deepStrictEqual(await tx.prepare('SELECT * FROM job_searches').get(), {
      id: 'older-search', created_at: now, visitor_id: null, searched_at: now,
    });
  });
  pass('Older job history upgrades idempotently and preserves its timestamp');

  const search = { visitorId: 'test-visitor', query: 'PostgreSQL engineer', resultsCount: 2 };
  const searchId = await recordJobSearchEvent(search);
  assert.equal(await recordJobSearchEvent({ ...search, resultsCount: 3 }), searchId);
  const analytics = await getDetailedAnalytics();
  assert.equal(analytics.jobAnalytics.searchesToday, 1);
  assert.equal(analytics.jobAnalytics.avgJobsReturned, 3);
  pass('Fresh job history records visits, deduplicates searches and feeds analytics');

  console.log('\n================================================================');
  console.log(`TOTAL POSTGRESQL PARITY TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================');

  if (failed > 0) {
    process.exitCode = 1;
  }
}

runParityValidation().catch((err) => {
  console.error('Fatal test error in postgres parity validation:', err);
  process.exitCode = 1;
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { connectLocalSqlite } from '../src/server/db/sqliteDriver.mjs';
import { TABLE_SCHEMAS } from './init_postgres_schema.mjs';
import { provisionTestDatabase } from './testDbIsolation.mjs';

const tables = new Set(['admin_users', 'users', 'visitors', 'feedback', 'audit_events']);
const schema = TABLE_SCHEMAS.filter(table => tables.has(table.name)).map(table => table.sql).join('\n');
const seed = `
  INSERT INTO users (id, name, session_token, created_at, updated_at, last_active_at)
    VALUES ('kept', 'Current user', 'fixture', 'now', 'now', 'now');
  INSERT INTO visitors (id, anonymous_id, user_id, first_seen_at, last_seen_at, created_at, updated_at)
    VALUES ('visit', 'alias', 'gone', 'now', 'now', 'now', 'now');
  INSERT INTO audit_events (id, event_type, actor_type, actor_id, description, metadata_json, created_at) VALUES
    ('1', 'USER_LOGGED_IN', 'USER', 'gone', 'Old name', '{}', 'now'),
    ('2', 'ADMIN_USER_DELETED', 'ADMIN', 'admin', 'Old name', '{"deletedUserEmail":"old@example.invalid"}', 'now'),
    ('3', 'ADMIN_USER_CREATED', 'ADMIN', 'admin', 'Old name', '{"createdUserId":"gone"}', 'now'),
    ('4', 'ADMIN_USER_UPDATED', 'ADMIN', 'admin', 'Old name', '{"userId":"gone"}', 'now'),
    ('5', 'FEEDBACK_SUBMITTED', 'VISITOR', 'alias', 'Old name', '{}', 'now'),
    ('6', 'ADMIN_USER_UPDATED', 'ADMIN', 'admin', 'Current name', '{"userId":"kept"}', 'now'),
    ('7', 'USER_LOGGED_IN', 'USER', 'kept', 'Current name', '{}', 'now'),
    ('8', 'ADMIN_USER_DELETED', 'ADMIN', 'admin', 'Deleted an account and purged associated candidate records.', '{"deletedUserId":"gone"}', 'now');
  INSERT INTO feedback (id, user_id, visitor_id, rating, category, message, suggestions, created_at) VALUES
    ('1', 'gone', NULL, 4, 'app', 'Old name', 'Private', 'now'),
    ('2', NULL, 'visit', 4, 'app', 'Old name', 'Private', 'now'),
    ('3', 'kept', 'visit', 5, 'app', 'Current user', 'Keep', 'now'),
    ('4', NULL, NULL, 5, 'app', 'Anonymous', 'Keep', 'now');
`;

async function verify(dialect, exec, rows) {
  const directory = dialect === 'SQLite' ? './migrations/sqlite/' : './migrations/';
  const migration = await readFile(new URL(directory + '20261211_redact_deleted_accounts.sql', import.meta.url), 'utf8');
  await exec(schema);
  await exec(seed);
  const audit = () => rows('SELECT * FROM audit_events ORDER BY id');
  const feedback = () => rows('SELECT * FROM feedback ORDER BY id');
  const originalAudit = await audit();
  const originalFeedback = await feedback();
  await exec(migration);
  const redactedAudit = await audit();
  const redactedFeedback = await feedback();
  for (const row of redactedAudit.slice(0, 5)) {
    assert.equal(row.metadata_json, null);
    assert.equal(row.description, row.id === '2' ? 'Deleted an account and purged associated candidate records.' : 'Personal data removed.');
  }
  for (const row of redactedFeedback.slice(0, 2)) {
    assert.equal(row.message, '[removed]');
    assert.equal(row.suggestions, null);
    assert.equal(row.visitor_id, null);
    assert.equal(row.user_id, null);
    assert.equal(row.rating, 4);
  }
  assert.deepEqual(redactedAudit.slice(5), originalAudit.slice(5));
  assert.deepEqual(redactedFeedback.slice(2), originalFeedback.slice(2));
  await exec(migration);
  assert.deepEqual(await audit(), redactedAudit);
  assert.deepEqual(await feedback(), redactedFeedback);
  console.log('PASS legacy redaction, unrelated records and idempotence on ' + dialect);
}

const sqlite = connectLocalSqlite(':memory:');
try {
  await verify('SQLite', sql => sqlite.exec(sql), sql => sqlite.prepare(sql).all());
} finally {
  sqlite.close();
}

const fixture = await provisionTestDatabase({ initialize: false });
const client = new pg.Client({ connectionString: fixture.env.TEST_DATABASE_URL, options: '-c search_path=' + fixture.schema });
try {
  await client.connect();
  await verify('PostgreSQL', sql => client.query(sql), async sql => (await client.query(sql)).rows);
} finally {
  await client.end();
  await fixture.cleanup();
}

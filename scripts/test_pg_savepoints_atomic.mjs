import assert from 'node:assert/strict';
import Module from 'node:module';
import { provisionTestDatabase } from './testDbIsolation.mjs';

const loadModule = Module._load;
Module._load = function (id, ...args) {
  if (id === 'server-only') return {};
  return loadModule.apply(this, [id, ...args]);
};

const { closeDb, getDb } = await import('../src/server/db/adapter.ts');
const fixture = await provisionTestDatabase({ initialize: false });
Object.assign(process.env, fixture.env);

try {
  const db = getDb();
  await db.exec('CREATE TABLE transaction_fixture (id TEXT PRIMARY KEY)');
  const insert = (handle, id) => handle.prepare('INSERT INTO transaction_fixture (id) VALUES (?)').run(id);
  const list = async () => (await db.prepare('SELECT id FROM transaction_fixture ORDER BY id').all()).map(row => row.id);

  assert.equal((await db.prepare("SELECT '?' AS literal, ?::text AS value").get('bound')).value, 'bound');

  await db.transaction(async outer => {
    assert.equal(getDb(), outer);
    await insert(outer, 'outer-first');
    await assert.rejects(outer.transaction(async inner => {
      await insert(inner, 'inner-rollback');
      await insert(getDb(), 'outer-first');
    }), { code: '23505' });
    await outer.transaction(async inner => insert(inner, 'inner-commit'));
    await insert(outer, 'outer-last');
  });
  assert.deepEqual(await list(), ['inner-commit', 'outer-first', 'outer-last']);

  await assert.rejects(db.transaction(async outer => {
    await outer.transaction(async inner => insert(inner, 'committed-savepoint'));
    throw new Error('Abort outer transaction');
  }), /Abort outer transaction/);
  assert.deepEqual(await list(), ['inner-commit', 'outer-first', 'outer-last']);

  await closeDb();
  assert.equal((await getDb().prepare('SELECT COUNT(*) AS count FROM transaction_fixture').get()).count, 3);
  console.log('PostgreSQL parameter binding, nested rollback, outer rollback and pool reuse passed.');
} finally {
  await closeDb();
  await fixture.cleanup();
}

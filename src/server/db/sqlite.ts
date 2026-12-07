import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { DatabaseClient, StatementClient } from './adapter';
import { connectLocalSqlite, type SqliteValue } from './sqliteDriver.mjs';

function createQueue() {
  let pending = Promise.resolve();
  let closed = false;
  return {
    enqueue<T>(work: () => T | Promise<T>): Promise<T> {
      if (closed) return Promise.reject(new Error('The SQLite transaction has ended.'));
      const result = pending.then(work);
      pending = result.then(() => undefined, () => undefined);
      return result;
    },
    finish() {
      closed = true;
      return pending;
    },
  };
}

function bindValues(params: unknown[]): SqliteValue[] {
  return params.map(value => typeof value === 'boolean' ? Number(value) : (value ?? null) as SqliteValue);
}

export function openSqliteDatabase(filename: string) {
  if (!existsSync(filename)) {
    throw new Error('Initialize the local SQLite database with npm run db:init:sqlite before starting the app.');
  }

  const connection = connectLocalSqlite(filename);

  const connectionQueue = createQueue();
  let closePromise: Promise<void> | undefined;
  const transactions = new AsyncLocalStorage<ReturnType<typeof createQueue>>();
  const queue = () => transactions.getStore() ?? connectionQueue;

  const db: DatabaseClient = {
    dialect: 'sqlite',
    async exec(sql: string) {
      await queue().enqueue(() => { connection.exec(sql); });
    },
    prepare(sql: string): StatementClient {
      // BEGIN IMMEDIATE supplies the write lock for queries that lock rows in PostgreSQL.
      const text = sql.replace(/\s+FOR UPDATE(?=\s*;?\s*$)/i, '');
      return {
        all: (...params) => queue().enqueue(() => connection.prepare(text).all(...bindValues(params)).map(row => ({ ...row }))),
        get: (...params) => queue().enqueue(() => {
          const row = connection.prepare(text).get(...bindValues(params));
          return row && { ...row };
        }),
        run: (...params) => queue().enqueue(() => {
          const { changes } = connection.prepare(text).run(...bindValues(params));
          return { changes: Number(changes) };
        }),
      };
    },
    transaction<T>(fn: (tx: DatabaseClient) => Promise<T>): Promise<T> {
      const parent = transactions.getStore();
      return (parent ?? connectionQueue).enqueue(async () => {
        const savepoint = parent ? `sra_sp_${randomUUID().replaceAll('-', '')}` : null;
        connection.exec(savepoint ? `SAVEPOINT ${savepoint}` : 'BEGIN IMMEDIATE');
        const scope = createQueue();
        try {
          const result = await transactions.run(scope, async () => {
            try {
              return await fn(db);
            } finally {
              await scope.finish();
            }
          });
          connection.exec(savepoint ? `RELEASE SAVEPOINT ${savepoint}` : 'COMMIT');
          return result;
        } catch (error) {
          try {
            if (savepoint) {
              connection.exec(`ROLLBACK TO SAVEPOINT ${savepoint}`);
              connection.exec(`RELEASE SAVEPOINT ${savepoint}`);
            } else {
              connection.exec('ROLLBACK');
            }
          } catch (rollbackError) {
            console.error('[Smart Resume AI] SQLite rollback error:', rollbackError);
          }
          throw error;
        }
      });
    },
  };

  return {
    db,
    close() {
      return closePromise ??= connectionQueue.finish().then(() => connection.close());
    },
  };
}

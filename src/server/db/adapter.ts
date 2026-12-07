import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { getDatabaseConnection, getSqlitePath } from './connection.mjs';
import { openSqliteDatabase } from './sqlite';

const { Pool, types } = pg;
types.setTypeParser(20, (value: string) => Number(value)); // COUNT(*) and bigint fields used as numbers

export interface StatementClient {
  all(...params: unknown[]): Promise<any[]>;
  get(...params: unknown[]): Promise<any>;
  run(...params: unknown[]): Promise<{ changes: number }>;
}

export interface DatabaseClient {
  readonly dialect: 'postgres' | 'sqlite';
  exec(sql: string): Promise<void>;
  prepare(sql: string): StatementClient;
  transaction<T>(fn: (tx: DatabaseClient) => Promise<T>): Promise<T>;
}

type PoolState = { pool: pg.Pool; db: DatabaseClient; key: string };
const globalForDb = globalThis as typeof globalThis & {
  __sra_pg_pool_state?: PoolState;
  __sra_pg_transaction?: AsyncLocalStorage<DatabaseClient>;
  __sra_sqlite_state?: ReturnType<typeof openSqliteDatabase> & { filename: string };
};
const activeTransaction = globalForDb.__sra_pg_transaction ??= new AsyncLocalStorage<DatabaseClient>();

/** Bind unquoted question-mark parameters for PostgreSQL. */
export function toPostgresSql(sql: string): string {
  let i = 1;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let output = '';

  for (let idx = 0; idx < sql.length; idx++) {
    const char = sql[idx];

    if (char === "'" && !inDoubleQuote) {
      if (inSingleQuote && sql[idx + 1] === "'") {
        output += "''";
        idx++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      output += char;
    } else if (char === '"' && !inSingleQuote) {
      if (inDoubleQuote && sql[idx + 1] === '"') {
        output += '""';
        idx++;
        continue;
      }
      inDoubleQuote = !inDoubleQuote;
      output += char;
    } else if (char === '?' && !inSingleQuote && !inDoubleQuote) {
      output += `$${i++}`;
    } else {
      output += char;
    }
  }

  return output;
}

function createQueryClient(client: Pick<pg.Pool | pg.PoolClient, 'query'>) {
  return {
    async exec(sql: string) {
      await client.query(sql);
    },
    prepare(sql: string): StatementClient {
      const text = toPostgresSql(sql);
      return {
        async all(...params) {
          return (await client.query(text, params)).rows;
        },
        async get(...params) {
          return (await client.query(text, params)).rows[0];
        },
        async run(...params) {
          const result = await client.query(text, params);
          return { changes: result.rowCount ?? 0 };
        },
      };
    },
  };
}

export function createPgTxClient(client: pg.PoolClient): DatabaseClient {
  return {
    dialect: 'postgres',
    ...createQueryClient(client),
    async transaction<T>(fn: (tx: DatabaseClient) => Promise<T>): Promise<T> {
      const savepoint = `sra_sp_${randomUUID().replaceAll('-', '')}`;
      await client.query(`SAVEPOINT ${savepoint}`);
      try {
        const tx = createPgTxClient(client);
        const result = await activeTransaction.run(tx, () => fn(tx));
        await client.query(`RELEASE SAVEPOINT ${savepoint}`);
        return result;
      } catch (error) {
        try {
          await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
          await client.query(`RELEASE SAVEPOINT ${savepoint}`);
        } catch (rollbackError) {
          console.error('[Smart Resume AI] PostgreSQL savepoint rollback error:', rollbackError);
        }
        throw error;
      }
    },
  };
}

function connectionKey(config: ReturnType<typeof getDatabaseConnection> | { sqlitePath: string }): string {
  return createHash('sha256').update(JSON.stringify(config)).digest('hex');
}

function isLocalSqliteSelected(): boolean {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.TEST_DATABASE_SCHEMA !== undefined || process.env.PLAYWRIGHT_TEST === '1') {
    return false;
  }

  const provider = process.env.DB_PROVIDER?.trim();
  if (provider && provider !== 'sqlite' && provider !== 'postgres') {
    throw new Error('DB_PROVIDER must be sqlite or postgres for local development.');
  }
  return provider !== 'postgres';
}

export function getDatabaseCacheKey(): string {
  if (process.env.NODE_ENV === 'development' && isLocalSqliteSelected()) {
    return connectionKey({ sqlitePath: getSqlitePath() });
  }
  return connectionKey(getDatabaseConnection());
}

export function getDb(): DatabaseClient {
  const active = activeTransaction.getStore();
  if (active) return active;

  if (process.env.NODE_ENV === 'development' && isLocalSqliteSelected()) {
    const filename = getSqlitePath();
    const existing = globalForDb.__sra_sqlite_state;
    if (existing && existing.filename !== filename) {
      throw new Error('Close the SQLite connection before changing database files.');
    }
    const sqlite = globalForDb.__sra_sqlite_state ??= { ...openSqliteDatabase(filename), filename };
    return sqlite.db;
  }

  const existing = globalForDb.__sra_pg_pool_state;
  const config = getDatabaseConnection();
  const key = connectionKey(config);
  if (existing) {
    if (existing.key !== key) throw new Error('Close the PostgreSQL pool before changing database connections.');
    return existing.db;
  }

  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const configuredMax = Number(process.env.PG_MAX_CONNECTIONS);
  const max = Number.isInteger(configuredMax) && configuredMax > 0
    ? Math.min(configuredMax, 20)
    : isServerless ? 5 : 10;
  const pool = new Pool({
    ...config,
    max,
    idleTimeoutMillis: isServerless ? 10_000 : 30_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  });
  pool.on('error', error => console.error('[Smart Resume AI] PostgreSQL pool error:', error.message));

  const db: DatabaseClient = {
    dialect: 'postgres',
    ...createQueryClient(pool),
    async transaction<T>(fn: (tx: DatabaseClient) => Promise<T>): Promise<T> {
      const ambient = activeTransaction.getStore();
      if (ambient) return ambient.transaction(fn);

      const client = await pool.connect();
      let releaseError: Error | undefined;
      try {
        await client.query('BEGIN');
        const tx = createPgTxClient(client);
        const result = await activeTransaction.run(tx, () => fn(tx));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          releaseError = rollbackError instanceof Error ? rollbackError : new Error('PostgreSQL rollback failed');
          console.error('[Smart Resume AI] PostgreSQL rollback error:', releaseError);
        }
        throw error;
      } finally {
        client.release(releaseError);
      }
    },
  };

  globalForDb.__sra_pg_pool_state = { pool, db, key };
  return db;
}

export async function closeDb(): Promise<void> {
  const sqlite = globalForDb.__sra_sqlite_state;
  if (sqlite) {
    await sqlite.close();
    delete globalForDb.__sra_sqlite_state;
  }
  const existing = globalForDb.__sra_pg_pool_state;
  delete globalForDb.__sra_pg_pool_state;
  await existing?.pool.end();
}

import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { getDatabaseConnection, getTestPostgresUrl } from '../src/server/db/connection.mjs';
import { initializePostgresSchema } from './init_postgres_schema.mjs';

export async function provisionTestDatabase({
  initialize = true,
  adminEmail = process.env.ADMIN_EMAIL,
  adminPassword = process.env.ADMIN_PASSWORD,
} = {}) {
  const connectionString = getTestPostgresUrl();
  const schema = `sra_test_${randomUUID().replaceAll('-', '')}`;
  const config = { connectionString, ssl: false, connectionTimeoutMillis: 10_000 };
  const client = new pg.Client(config);
  let created = false;
  try {
    await client.connect();
    await client.query(`CREATE SCHEMA ${schema}`);
    created = true;
    if (initialize) {
      await client.query(`SET search_path TO ${schema}`);
      await initializePostgresSchema(client, { adminEmail, adminPassword });
    }
  } catch (error) {
    if (created) await client.query(`DROP SCHEMA ${schema} CASCADE`);
    throw error;
  } finally {
    await client.end();
  }

  return {
    schema,
    env: { TEST_DATABASE_URL: connectionString, TEST_DATABASE_SCHEMA: schema },
    async cleanup() {
      const cleanupClient = new pg.Client(config);
      try {
        await cleanupClient.connect();
        await cleanupClient.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      } finally {
        await cleanupClient.end();
      }
    },
  };
}

// Child test scripts attached to a runner share its fixture. Standalone suites own theirs.
export async function setupTestDb() {
  if (process.env.TEST_DATABASE_SCHEMA) {
    getDatabaseConnection();
    return { schema: process.env.TEST_DATABASE_SCHEMA, cleanup: async () => {} };
  }

  const fixture = await provisionTestDatabase();
  Object.assign(process.env, fixture.env);

  const cleanup = async () => {
    process.removeListener('beforeExit', onExit);
    await fixture.cleanup();
  };
  const onExit = () => {
    cleanup().catch(error => {
      console.error('Unable to clean up PostgreSQL test schema:', error.message);
      process.exitCode = 1;
    });
  };
  process.once('beforeExit', onExit);
  return { schema: fixture.schema, cleanup };
}

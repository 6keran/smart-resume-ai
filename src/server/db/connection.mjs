import path from 'node:path';

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function getSqlitePath(filename = process.env.SQLITE_PATH) {
  return path.resolve(/* turbopackIgnore: true */ filename?.trim() || 'data/smart_resume.local.db');
}

export function getPostgresUrl() {
  return [process.env.POSTGRES_URL, process.env.DATABASE_URL, process.env.NEON_DATABASE_URL]
    .map(value => value?.trim()).find(Boolean);
}

export function isLoopbackPostgres(connectionString) {
  const url = new URL(connectionString);
  return loopbackHosts.has(url.hostname) && !url.searchParams.has('host');
}

export function getTestPostgresUrl() {
  const connectionString = process.env.TEST_DATABASE_URL?.trim();
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('Set TEST_DATABASE_URL to a PostgreSQL database on localhost.');
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !loopbackHosts.has(url.hostname) ||
      url.pathname.length < 2 || url.search || url.hash) {
    throw new Error('TEST_DATABASE_URL must be a loopback PostgreSQL URL with a database name and no query parameters.');
  }

  return connectionString;
}

export function getDatabaseConnection() {
  const schema = process.env.TEST_DATABASE_SCHEMA;
  if (schema !== undefined || process.env.PLAYWRIGHT_TEST === '1') {
    if (!/^sra_test_[a-f0-9]{32}$/.test(schema ?? '')) {
      throw new Error('Run database tests through the test runner to provision an isolated PostgreSQL schema.');
    }
    return { connectionString: getTestPostgresUrl(), options: `-c search_path=${schema}`, ssl: false };
  }

  const connectionString = getPostgresUrl();
  if (!connectionString) {
    throw new Error('Set POSTGRES_URL, DATABASE_URL, or NEON_DATABASE_URL to connect to PostgreSQL.');
  }

  return { connectionString, ssl: !isLoopbackPostgres(connectionString) };
}

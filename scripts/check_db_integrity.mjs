import pg from 'pg';
import { getDatabaseConnection } from '../src/server/db/connection.mjs';

const db = new pg.Client({ ...getDatabaseConnection(), connectionTimeoutMillis: 10_000 });
try {
  await db.connect();
  const tables = await db.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `);
  console.log('PostgreSQL tables:', tables.rows.map(row => row.table_name));
  const users = await db.query('SELECT count(*) AS count FROM users');
  const admins = await db.query('SELECT count(*) AS count FROM admin_users');
  console.log('Users:', users.rows[0].count);
  console.log('Admin users:', admins.rows[0].count);
} finally {
  await db.end();
}

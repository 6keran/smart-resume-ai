/** @typedef {null | number | bigint | string | ArrayBufferView} SqliteValue */

/**
 * @typedef {{
 *   all(...values: SqliteValue[]): Record<string, SqliteValue>[],
 *   get(...values: SqliteValue[]): Record<string, SqliteValue> | undefined,
 *   run(...values: SqliteValue[]): { changes: number | bigint },
 * }} SqliteStatement
 *
 * @typedef {{
 *   exec(sql: string): void,
 *   prepare(sql: string): SqliteStatement,
 *   close(): void,
 * }} SqliteDatabase
 */

export function connectLocalSqlite(filename) {
  // Resolve the builtin at runtime so production builds can still use Node.js 20.
  const sqlite = /** @type {{ DatabaseSync: new (filename: string) => SqliteDatabase } | undefined} */ (
    process.getBuiltinModule?.('node:sqlite')
  );
  if (!sqlite) throw new Error('Local SQLite requires Node.js 22.13 or newer.');

  const db = new sqlite.DatabaseSync(filename);
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

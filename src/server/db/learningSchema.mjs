import { readFileSync } from 'node:fs';
import path from 'node:path';

export function readLearningSchema() {
  return [
    readFileSync(path.join(process.cwd(), 'scripts/migrations/20261126_external_learning.sql'), 'utf8'),
    readFileSync(path.join(process.cwd(), 'scripts/migrations/20261203_learning_activity.sql'), 'utf8'),
  ].join('\n');
}

// Keep dependency order and use the same DDL for fresh installs, upgrades and transfers.
export function learningTableDefinitions() {
  return readLearningSchema().split(/(?=^CREATE TABLE IF NOT EXISTS )/m).slice(1).map(sql => {
    const name = /^CREATE TABLE IF NOT EXISTS (\w+)/.exec(sql)[1];
    const conflictKey = /^  PRIMARY KEY \(([^)]+)\)/m.exec(sql)?.[1] ?? 'id';
    const columns = [...sql.matchAll(/^  (\w+) (?:TEXT|INTEGER|BIGINT)\b/gm)].map(match => match[1]);
    const indexes = [...sql.matchAll(/^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS (\w+)/gm)].map(match => match[1]);
    return { name, conflictKey, sql, columns, indexes };
  });
}

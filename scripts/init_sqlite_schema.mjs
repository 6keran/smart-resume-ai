import { mkdirSync } from 'node:fs';
import path from 'node:path';
import env from '@next/env';
import { getSqlitePath } from '../src/server/db/connection.mjs';
import { SEED_COURSES } from '../src/server/db/checklists.mjs';
import { SEED_SKILLS, INITIAL_ASSESSMENT_QUESTIONS } from '../src/server/db/seedQuestions.mjs';
import { readLearningSchema } from '../src/server/db/learningSchema.mjs';
import { connectLocalSqlite } from '../src/server/db/sqliteDriver.mjs';
import { skillSlug, TABLE_SCHEMAS } from './init_postgres_schema.mjs';

const requiredColumns = {
  resumes: { is_active: 'INTEGER DEFAULT 0' },
  users: {
    firebase_uid: 'TEXT',
    auth_provider: 'TEXT',
    photo_url: 'TEXT',
  },
  job_searches: {
    visitor_id: 'TEXT',
    searched_at: 'TEXT',
    category: 'TEXT',
    filters_json: 'TEXT',
  },
};

function reconcileColumns(db) {
  for (const [table, columns] of Object.entries(requiredColumns)) {
    const existing = new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map(column => column.name));
    for (const [name, type] of Object.entries(columns)) {
      if (!existing.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
    }
    if (table === 'job_searches' && !existing.has('searched_at')) {
      db.exec('UPDATE job_searches SET searched_at = created_at WHERE searched_at IS NULL');
    }
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid)');
}

function seedCatalogs(db) {
  const now = new Date().toISOString();
  const addSkill = db.prepare(`
    INSERT INTO skills_catalog (id, name, slug, category, description, is_active, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?6) ON CONFLICT DO NOTHING
  `);
  const addConfig = db.prepare(`
    INSERT INTO assessment_configs (id, skill_slug, questions_count, pass_percentage, time_limit_minutes, created_at, updated_at)
    VALUES (?1, ?2, 10, 70, 20, ?3, ?3) ON CONFLICT (skill_slug) DO NOTHING
  `);
  for (const skill of SEED_SKILLS) {
    const slug = skillSlug(skill.name);
    addSkill.run(`skl_${slug}`, skill.name, slug, skill.category, skill.description, now);
    addConfig.run(`cfg_${slug}`, slug, now);
  }

  if (!db.prepare('SELECT 1 FROM assessment_questions LIMIT 1').get()) {
    const addQuestion = db.prepare(`
      INSERT INTO assessment_questions (
        id, skill_slug, skill_name, question_text, question_type, difficulty, options_json,
        correct_answer, explanation, time_limit_seconds, is_active, is_deleted, created_at, updated_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 120, 1, 0, ?10, ?10)
    `);
    for (const [index, question] of INITIAL_ASSESSMENT_QUESTIONS.entries()) {
      const slug = skillSlug(question.skill);
      const answer = `Option ${String.fromCharCode(65 + question.correct_answer_index)}`;
      addQuestion.run(`qst_${slug}_${index + 1}`, slug, question.skill, question.question_text,
        question.question_type, question.difficulty, JSON.stringify(question.options), answer, question.explanation, now);
    }
  }

  const addCourse = db.prepare(`
    INSERT INTO courses (id, slug, title, category, description, total_lessons, duration_minutes, level, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
  `);
  for (const course of SEED_COURSES) {
    addCourse.run(course.id, course.slug, course.title, course.category, course.description,
      course.totalLessons, course.durationMinutes, course.level, now);
  }
}

function main() {
  env.loadEnvConfig(process.cwd(), true);
  const filename = getSqlitePath(process.argv[2]);
  mkdirSync(path.dirname(filename), { recursive: true });
  const db = connectLocalSqlite(filename);
  try {
    db.exec('BEGIN IMMEDIATE');
    const fresh = !db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
    for (const table of TABLE_SCHEMAS) db.exec(table.sql);
    reconcileColumns(db);
    db.exec(readLearningSchema());
    if (fresh) seedCatalogs(db);
    db.exec('COMMIT');
  } finally {
    db.close();
  }
  console.log(`Initialized local SQLite database at ${path.relative(process.cwd(), filename)}`);
}

try {
  main();
} catch (error) {
  console.error('SQLite schema initialization failed:', error.message);
  process.exitCode = 1;
}

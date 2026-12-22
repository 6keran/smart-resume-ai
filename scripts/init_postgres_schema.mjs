/**
 * SMART RESUME AI: IDEMPOTENT POSTGRESQL SCHEMA INITIALIZER
 *
 * This script creates all required PostgreSQL application tables and indexes
 * using IF NOT EXISTS DDL statements.
 *
 * CRITICAL SAFETY RULES:
 * - Completely idempotent: uses CREATE TABLE IF NOT EXISTS and CREATE INDEX IF NOT EXISTS.
 * - Zero data loss: does NOT truncate, drop, delete, or overwrite existing records.
 * - Safe to run against fresh or already-populated databases.
 */

import { SEED_COURSES } from '../src/server/db/checklists.mjs';
import { SEED_SKILLS, INITIAL_ASSESSMENT_QUESTIONS } from '../src/server/db/seedQuestions.mjs';
import { getPostgresUrl } from '../src/server/db/connection.mjs';
import pg from 'pg';
import { learningTableDefinitions } from '../src/server/db/learningSchema.mjs';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { assertStagingTargetSafe, verifyDatabaseIdentity, maskDatabaseUrl } from './dbSecurityGate.mjs';

const { Client } = pg;

function loadEnv() {
  for (const file of ['.env.local', '.env.production', '.env']) {
    const fullPath = path.join(process.cwd(), file);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    }
  }
}


export const TABLE_SCHEMAS = [
  {
    name: 'runtime_state',
    sql: fs.readFileSync(new URL('./migrations/20261211_runtime_state.sql', import.meta.url), 'utf8'),
  },
  {
    name: 'admin_users',
    sql: `
      CREATE TABLE IF NOT EXISTS admin_users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT DEFAULT 'ADMIN',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_login_at TEXT,
        session_token TEXT,
        is_active INTEGER DEFAULT 1
      );
    `,
  },
  {
    name: 'skills_catalog',
    sql: `
      CREATE TABLE IF NOT EXISTS skills_catalog (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        category TEXT NOT NULL,
        description TEXT,
        is_active INTEGER DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_skills_cat_slug ON skills_catalog(slug);
    `,
  },
  {
    name: 'assessment_configs',
    sql: `
      CREATE TABLE IF NOT EXISTS assessment_configs (
        id TEXT PRIMARY KEY,
        skill_slug TEXT UNIQUE NOT NULL,
        questions_count INTEGER DEFAULT 10,
        pass_percentage INTEGER DEFAULT 70,
        time_limit_minutes INTEGER DEFAULT 20,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    name: 'courses',
    sql: `
      CREATE TABLE IF NOT EXISTS courses (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        total_lessons INTEGER NOT NULL,
        duration_minutes INTEGER NOT NULL,
        level TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_courses_slug ON courses(slug);
    `,
  },
  {
    name: 'users',
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT,
        session_token TEXT UNIQUE NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_active_at TEXT NOT NULL,
        password_hash TEXT,
        role TEXT DEFAULT 'USER',
        is_active INTEGER DEFAULT 1,
        last_login_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_users_token ON users(session_token);
      CREATE INDEX IF NOT EXISTS idx_users_name ON users(name);
      CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users(LOWER(email));
    `,
  },
  {
    name: 'visitors',
    sql: `
      CREATE TABLE IF NOT EXISTS visitors (
        id TEXT PRIMARY KEY,
        anonymous_id TEXT UNIQUE NOT NULL,
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        total_sessions INTEGER DEFAULT 1,
        user_agent TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_visitors_anon ON visitors(anonymous_id);
    `,
  },
  {
    name: 'resumes',
    sql: `
      CREATE TABLE IF NOT EXISTS resumes (
        id TEXT PRIMARY KEY,
        visitor_id TEXT,
        filename TEXT NOT NULL,
        file_type TEXT NOT NULL,
        uploaded_at TEXT NOT NULL,
        parsed_successfully INTEGER DEFAULT 1,
        created_at TEXT NOT NULL,
        user_id TEXT,
        resume_data TEXT,
        is_active INTEGER DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_resumes_visitor ON resumes(visitor_id);
    `,
  },
  {
    name: 'resume_analyses',
    sql: `
      CREATE TABLE IF NOT EXISTS resume_analyses (
        id TEXT PRIMARY KEY,
        visitor_id TEXT,
        resume_id TEXT,
        file_type TEXT NOT NULL,
        analyzed_at TEXT NOT NULL,
        ats_score REAL NOT NULL,
        keyword_score REAL NOT NULL,
        formatting_score REAL NOT NULL,
        section_score REAL NOT NULL,
        analysis_status TEXT NOT NULL,
        detected_keywords TEXT,
        missing_keywords TEXT,
        created_at TEXT NOT NULL,
        user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_analyses_date ON resume_analyses(analyzed_at);
    `,
  },
  {
    name: 'resume_improvements',
    sql: `
      CREATE TABLE IF NOT EXISTS resume_improvements (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        resume_id TEXT,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        before_text TEXT NOT NULL,
        after_text TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_improvements_user ON resume_improvements(user_id);
      CREATE INDEX IF NOT EXISTS idx_improvements_resume ON resume_improvements(resume_id);
      CREATE INDEX IF NOT EXISTS idx_improvements_user_created ON resume_improvements(user_id, created_at DESC);
    `,
  },
  {
    name: 'resume_versions',
    sql: `
      CREATE TABLE IF NOT EXISTS resume_versions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        resume_id TEXT,
        version_number INTEGER NOT NULL DEFAULT 1,
        resume_data TEXT NOT NULL,
        change_summary TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_resume_ver_user ON resume_versions(user_id);
      CREATE INDEX IF NOT EXISTS idx_resume_ver_res ON resume_versions(resume_id);
      CREATE INDEX IF NOT EXISTS idx_resume_ver_order ON resume_versions(user_id, resume_id, version_number DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_resume_ver_unique ON resume_versions(user_id, resume_id, version_number);
    `,
  },
  {
    name: 'assessment_questions',
    sql: `
      CREATE TABLE IF NOT EXISTS assessment_questions (
        id TEXT PRIMARY KEY,
        skill_slug TEXT NOT NULL,
        skill_name TEXT NOT NULL,
        question_text TEXT NOT NULL,
        question_type TEXT NOT NULL DEFAULT 'MCQ',
        difficulty TEXT NOT NULL DEFAULT 'Medium',
        options_json TEXT NOT NULL,
        correct_answer TEXT NOT NULL,
        explanation TEXT,
        time_limit_seconds INTEGER DEFAULT 120,
        is_active INTEGER DEFAULT 1,
        is_deleted INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_aq_skill ON assessment_questions(skill_slug);
      CREATE INDEX IF NOT EXISTS idx_aq_status ON assessment_questions(is_active, is_deleted);
    `,
  },
  {
    name: 'assessments',
    sql: `
      CREATE TABLE IF NOT EXISTS assessments (
        id TEXT PRIMARY KEY,
        visitor_id TEXT,
        skill TEXT NOT NULL,
        score INTEGER NOT NULL,
        total_questions INTEGER NOT NULL,
        passed INTEGER NOT NULL,
        status TEXT NOT NULL,
        duration_seconds INTEGER DEFAULT 0,
        started_at TEXT,
        completed_at TEXT,
        proctoring_violation_count INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        user_id TEXT,
        termination_reason TEXT,
        proctoring_events_json TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_assessments_skill ON assessments(skill);
    `,
  },
  {
    name: 'assessment_question_snapshots',
    sql: `
      CREATE TABLE IF NOT EXISTS assessment_question_snapshots (
        id TEXT PRIMARY KEY,
        assessment_id TEXT NOT NULL,
        question_id TEXT NOT NULL,
        question_order INTEGER NOT NULL,
        question_text TEXT NOT NULL,
        question_type TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        options_json TEXT NOT NULL,
        correct_answer TEXT NOT NULL,
        explanation TEXT,
        selected_answer TEXT,
        is_correct INTEGER,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_snap_assessment ON assessment_question_snapshots(assessment_id);
    `,
  },
  {
    name: 'verified_skills',
    sql: `
      CREATE TABLE IF NOT EXISTS verified_skills (
        id TEXT PRIMARY KEY,
        visitor_id TEXT,
        skill_name TEXT NOT NULL,
        status TEXT NOT NULL,
        assessment_id TEXT,
        verified_at TEXT,
        created_at TEXT NOT NULL,
        user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_skills_name ON verified_skills(skill_name);
    `,
  },
  {
    name: 'certificates',
    sql: `
      CREATE TABLE IF NOT EXISTS certificates (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        assessment_id TEXT NOT NULL,
        skill TEXT NOT NULL,
        score INTEGER NOT NULL,
        total_questions INTEGER NOT NULL,
        certificate_code TEXT UNIQUE NOT NULL,
        issue_date TEXT NOT NULL,
        verification_status TEXT DEFAULT 'VERIFIED',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_certificates_user ON certificates(user_id);
      CREATE INDEX IF NOT EXISTS idx_certificates_code ON certificates(certificate_code);
    `,
  },
  {
    name: 'course_progress',
    sql: `
      CREATE TABLE IF NOT EXISTS course_progress (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        course_id TEXT NOT NULL,
        lessons_completed INTEGER DEFAULT 0,
        total_lessons INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'Not Started',
        completion_date TEXT,
        last_accessed_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cp_user ON course_progress(user_id);
      CREATE INDEX IF NOT EXISTS idx_cp_course ON course_progress(course_id);
    `,
  },
  {
    name: 'user_skills',
    sql: `
      CREATE TABLE IF NOT EXISTS user_skills (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        skill_name TEXT NOT NULL,
        category TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'not-verified',
        source TEXT NOT NULL DEFAULT 'user_added',
        confidence DOUBLE PRECISION,
        confirmed_at TEXT,
        resume_id TEXT,
        score INTEGER,
        certificate_id TEXT,
        verified_date TEXT,
        claimed_date TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(user_id, skill_name)
      );
      CREATE INDEX IF NOT EXISTS idx_user_skills_user ON user_skills(user_id);
      CREATE INDEX IF NOT EXISTS idx_user_skills_user_status ON user_skills(user_id, status);
      CREATE INDEX IF NOT EXISTS idx_user_skills_name ON user_skills(skill_name);
    `,
  },
  {
    name: 'job_searches',
    sql: `
      CREATE TABLE IF NOT EXISTS job_searches (
        id TEXT PRIMARY KEY,
        query TEXT NOT NULL,
        location TEXT,
        category TEXT,
        filters_json TEXT,
        results_count INTEGER DEFAULT 0,
        provider TEXT NOT NULL,
        created_at TEXT NOT NULL,
        user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_job_search_date ON job_searches(created_at);
    `,
  },
  {
    name: 'job_search_results',
    sql: `
      CREATE TABLE IF NOT EXISTS job_search_results (
        id TEXT PRIMARY KEY,
        search_id TEXT NOT NULL,
        job_id TEXT NOT NULL,
        title TEXT NOT NULL,
        company TEXT NOT NULL,
        location TEXT,
        salary TEXT,
        description TEXT,
        url TEXT NOT NULL,
        source TEXT NOT NULL,
        posted_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_jsr_search ON job_search_results(search_id);
    `,
  },
  {
    name: 'job_matches',
    sql: `
      CREATE TABLE IF NOT EXISTS job_matches (
        id TEXT PRIMARY KEY,
        visitor_id TEXT,
        resume_id TEXT,
        job_id TEXT,
        job_title TEXT,
        company TEXT,
        match_score REAL NOT NULL,
        matched_skills TEXT,
        partial_skills TEXT,
        missing_skills TEXT,
        created_at TEXT NOT NULL,
        user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_job_matches_resume ON job_matches(resume_id);
      CREATE INDEX IF NOT EXISTS idx_job_matches_user ON job_matches(user_id);
    `,
  },
  {
    name: 'job_applications',
    sql: `
      CREATE TABLE IF NOT EXISTS job_applications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        job_id TEXT,
        job_title TEXT NOT NULL,
        company TEXT NOT NULL,
        location TEXT,
        source TEXT,
        job_url TEXT,
        applied_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Applied',
        notes TEXT,
        resume_id TEXT,
        applied_confirmed_at TEXT,
        description_snippet TEXT,
        salary TEXT,
        cover_letter TEXT,
        tailored_summary TEXT,
        checklist_state TEXT,
        match_analysis TEXT,
        interview_date TEXT,
        outreach_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_job_app_user ON job_applications(user_id);
      CREATE INDEX IF NOT EXISTS idx_job_app_status ON job_applications(status);
    `,
  },
  {
    name: 'feedback',
    sql: `
      CREATE TABLE IF NOT EXISTS feedback (
        id TEXT PRIMARY KEY,
        visitor_id TEXT,
        rating INTEGER NOT NULL,
        category TEXT NOT NULL,
        message TEXT NOT NULL,
        suggestions TEXT,
        status TEXT DEFAULT 'new',
        created_at TEXT NOT NULL,
        user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_feedback_date ON feedback(created_at);
    `,
  },
  {
    name: 'proctoring_events',
    sql: `
      CREATE TABLE IF NOT EXISTS proctoring_events (
        id TEXT PRIMARY KEY,
        assessment_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        severity TEXT NOT NULL,
        details TEXT,
        timestamp TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_proctor_assessment ON proctoring_events(assessment_id);
      CREATE INDEX IF NOT EXISTS idx_proctor_type ON proctoring_events(event_type);
    `,
  },
  {
    name: 'live_proctoring_sessions',
    sql: `
      CREATE TABLE IF NOT EXISTS live_proctoring_sessions (
        id TEXT PRIMARY KEY,
        assessment_id TEXT UNIQUE NOT NULL,
        user_id TEXT,
        candidate_name TEXT NOT NULL,
        candidate_email TEXT,
        skill TEXT NOT NULL,
        status TEXT NOT NULL,
        camera_status TEXT NOT NULL,
        stream_health TEXT NOT NULL DEFAULT 'unknown',
        frame_rate REAL DEFAULT 0,
        resolution TEXT DEFAULT 'unknown',
        consent_given INTEGER DEFAULT 0,
        consent_timestamp TEXT,
        started_at TEXT,
        last_heartbeat_at TEXT NOT NULL,
        completed_at TEXT,
        signaling_offer TEXT,
        signaling_answer TEXT,
        candidate_ice_candidates TEXT,
        admin_ice_candidates TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_lps_assessment ON live_proctoring_sessions(assessment_id);
      CREATE INDEX IF NOT EXISTS idx_lps_status ON live_proctoring_sessions(status);
      CREATE INDEX IF NOT EXISTS idx_lps_last_hb ON live_proctoring_sessions(last_heartbeat_at);
    `,
  },
  {
    name: 'audit_events',
    sql: `
      CREATE TABLE IF NOT EXISTS audit_events (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        actor_type TEXT NOT NULL,
        actor_id TEXT,
        description TEXT NOT NULL,
        metadata_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at);
    `,
  },
  {
    name: 'student_profiles',
    sql: `
      CREATE TABLE IF NOT EXISTS student_profiles (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL UNIQUE,
        institution TEXT NOT NULL,
        degree TEXT NOT NULL,
        field_of_study TEXT NOT NULL,
        graduation_year INTEGER NOT NULL,
        graduation_month TEXT,
        current_semester TEXT,
        cgpa TEXT,
        student_type TEXT DEFAULT 'college_student',
        target_role TEXT NOT NULL DEFAULT '',
        target_work_type TEXT DEFAULT 'both',
        preferred_locations TEXT,
        projects_data TEXT,
        coursework TEXT,
        achievements TEXT,
        onboarding_status TEXT NOT NULL DEFAULT 'not_started',
        onboarding_completed_at TEXT,
        onboarding_skipped_at TEXT,
        preferences_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sp_user ON student_profiles(user_id);
    `,
  },
  {
    name: 'guided_projects',
    sql: `
      CREATE TABLE IF NOT EXISTS guided_projects (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        difficulty TEXT NOT NULL DEFAULT 'Intermediate',
        target_role TEXT NOT NULL DEFAULT '',
        tech_stack TEXT NOT NULL DEFAULT '[]',
        problem_statement TEXT,
        real_world_use_case TEXT,
        architecture_overview TEXT,
        database_design TEXT,
        estimated_complexity TEXT,
        resume_value TEXT,
        specification_json TEXT,
        milestones_json TEXT,
        current_milestone INTEGER DEFAULT 1,
        progress_percent INTEGER DEFAULT 0,
        status TEXT DEFAULT 'in_progress',
        github_url TEXT,
        live_url TEXT,
        resume_bullets_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_guided_proj_user ON guided_projects(user_id);
      CREATE INDEX IF NOT EXISTS idx_guided_proj_status ON guided_projects(status);
    `,
  },
  {
    name: 'career_readiness_history',
    sql: `
      CREATE TABLE IF NOT EXISTS career_readiness_history (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        overall_score INTEGER NOT NULL,
        overall_level TEXT NOT NULL,
        technical_score INTEGER NOT NULL,
        project_score INTEGER NOT NULL,
        resume_score INTEGER NOT NULL,
        interview_score INTEGER NOT NULL,
        trigger_activity TEXT NOT NULL,
        activity_detail TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_crh_user ON career_readiness_history(user_id, created_at DESC);
    `,
  },
  {
    name: 'user_career_goals',
    sql: `
      CREATE TABLE IF NOT EXISTS user_career_goals (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL UNIQUE,
        target_role TEXT NOT NULL,
        target_industry TEXT,
        experience_level TEXT,
        preferred_location TEXT,
        target_salary TEXT,
        skills_summary TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ucg_user ON user_career_goals(user_id);
    `,
  },
  {
    name: 'user_roadmap_progress',
    sql: `
      CREATE TABLE IF NOT EXISTS user_roadmap_progress (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        role_slug TEXT NOT NULL,
        item_type TEXT NOT NULL,
        item_key TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        notes TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(user_id, role_slug, item_type, item_key)
      );
      CREATE INDEX IF NOT EXISTS idx_user_roadmap_user_role ON user_roadmap_progress(user_id, role_slug);
    `,
  },
  {
    name: 'user_learning_roadmaps',
    sql: `
      CREATE TABLE IF NOT EXISTS user_learning_roadmaps (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        target_role TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        roadmap_data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ulr_user ON user_learning_roadmaps(user_id);
    `,
  },
  {
    name: 'user_interview_sessions',
    sql: `
      CREATE TABLE IF NOT EXISTS user_interview_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        target_role TEXT NOT NULL,
        job_title TEXT,
        company TEXT,
        questions_data TEXT NOT NULL,
        answers_data TEXT,
        overall_score INTEGER,
        overall_feedback TEXT,
        status TEXT NOT NULL DEFAULT 'in_progress',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_uis_user ON user_interview_sessions(user_id);
    `,
  },
  {
    name: 'auth_sessions',
    sql: `
      CREATE TABLE IF NOT EXISTS auth_sessions (
        id TEXT PRIMARY KEY,
        actor_type TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        tab_id TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        revoked_at TEXT,
        created_at TEXT NOT NULL,
        last_active_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_auth_sessions_actor ON auth_sessions(actor_type, actor_id);
      CREATE INDEX IF NOT EXISTS idx_auth_sessions_tab ON auth_sessions(actor_type, tab_id);
      CREATE INDEX IF NOT EXISTS idx_auth_sessions_token ON auth_sessions(token_hash);
    `,
  },
  {
    name: 'password_reset_tokens',
    sql: `
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT UNIQUE NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
      CREATE INDEX IF NOT EXISTS idx_password_reset_token ON password_reset_tokens(token_hash);
    `,
  },
  {
    name: 'password_reset_otps',
    sql: `
      CREATE TABLE IF NOT EXISTS password_reset_otps (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        email TEXT NOT NULL,
        otp_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email ON password_reset_otps(email);
      CREATE INDEX IF NOT EXISTS idx_password_reset_otps_expires ON password_reset_otps(expires_at);
      CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email_expires ON password_reset_otps(email, expires_at);
    `,
  },
];

export function skillSlug(name) {
  return name === 'C#' ? 'c-sharp' : name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

export async function initializePostgresSchema(
  client,
  { adminEmail = '', adminPassword, report = () => {} } = {},
) {
  const tables = [...TABLE_SCHEMAS, ...learningTableDefinitions()];
  await client.query('BEGIN');
  try {
    for (const table of tables) {
      await client.query(table.sql);
      report(`Ensured table and indexes: ${table.name}`);
    }

    const columnReconciliations = [
      fs.readFileSync(new URL('./migrations/20261127_learning_postgres_compat.sql', import.meta.url), 'utf8'),
      fs.readFileSync(new URL('./migrations/20261203_job_search_history.sql', import.meta.url), 'utf8'),
      fs.readFileSync(new URL('./migrations/20261204_firebase_auth.sql', import.meta.url), 'utf8'),
      'ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS resume_id TEXT',
      'ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS applied_confirmed_at TEXT',
      'ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS cover_letter TEXT',
      'ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS tailored_summary TEXT',
      'ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS checklist_state TEXT',
      'ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS match_analysis TEXT',
      'ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS interview_date TEXT',
      'ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS outreach_message TEXT',
      'ALTER TABLE resumes ADD COLUMN IF NOT EXISTS resume_data TEXT',
      'ALTER TABLE resume_improvements ADD COLUMN IF NOT EXISTS resume_id TEXT',
      'ALTER TABLE resume_improvements ADD COLUMN IF NOT EXISTS category TEXT',
      'ALTER TABLE resume_improvements ADD COLUMN IF NOT EXISTS before_text TEXT',
      'ALTER TABLE resume_improvements ADD COLUMN IF NOT EXISTS after_text TEXT',
      'ALTER TABLE resume_versions ADD COLUMN IF NOT EXISTS resume_id TEXT',
      'ALTER TABLE resume_versions ADD COLUMN IF NOT EXISTS version_number INTEGER DEFAULT 1',
      'ALTER TABLE resume_versions ADD COLUMN IF NOT EXISTS resume_data TEXT',
      'ALTER TABLE resume_versions ADD COLUMN IF NOT EXISTS change_summary TEXT',
      'ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS session_token TEXT',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT',
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'USER'",
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active INTEGER DEFAULT 1',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TEXT',
      'CREATE INDEX IF NOT EXISTS idx_users_token ON users(session_token)',
      'CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users(LOWER(email))',
      'CREATE INDEX IF NOT EXISTS idx_improvements_resume ON resume_improvements(resume_id)',
      'CREATE INDEX IF NOT EXISTS idx_improvements_user_created ON resume_improvements(user_id, created_at DESC)',
      "ALTER TABLE user_skills ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'user_added'",
      'ALTER TABLE user_skills ADD COLUMN IF NOT EXISTS confidence DOUBLE PRECISION',
      'ALTER TABLE user_skills ADD COLUMN IF NOT EXISTS confirmed_at TEXT',
      'ALTER TABLE user_skills ADD COLUMN IF NOT EXISTS resume_id TEXT',
      "ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS onboarding_status TEXT NOT NULL DEFAULT 'not_started'",
      'ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS onboarding_completed_at TEXT',
      'ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS onboarding_skipped_at TEXT',
      'ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS preferences_json TEXT',
      "ALTER TABLE student_profiles ALTER COLUMN target_role SET DEFAULT ''",
      "ALTER TABLE guided_projects ALTER COLUMN target_role SET DEFAULT ''",
      'CREATE INDEX IF NOT EXISTS idx_user_skills_user_status ON user_skills(user_id, status)',
      'CREATE INDEX IF NOT EXISTS idx_verified_skills_user ON verified_skills(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_user_roadmap_user_role ON user_roadmap_progress(user_id, role_slug)',
    ];

    for (const ddl of columnReconciliations) {
      await client.query(ddl);
    }

    const now = new Date().toISOString();
    for (const skill of SEED_SKILLS) {
      const slug = skillSlug(skill.name);
      await client.query(
        `INSERT INTO skills_catalog (id, name, slug, category, description, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 1, $6, $6) ON CONFLICT DO NOTHING`,
        [`skl_${slug}`, skill.name, slug, skill.category, skill.description, now],
      );
      await client.query(
        `INSERT INTO assessment_configs (id, skill_slug, questions_count, pass_percentage, time_limit_minutes, created_at, updated_at)
         VALUES ($1, $2, 10, 70, 20, $3, $3) ON CONFLICT (skill_slug) DO NOTHING`,
        [`cfg_${slug}`, slug, now],
      );
    }

    const questions = INITIAL_ASSESSMENT_QUESTIONS.map((question, index) => {
      const slug = skillSlug(question.skill);
      return {
        ...question,
        id: `qst_${slug}_${index + 1}`,
        skill_slug: slug,
        options_json: JSON.stringify(question.options),
        correct_answer: `Option ${String.fromCharCode(65 + question.correct_answer_index)}`,
      };
    });
    await client.query(
      `INSERT INTO assessment_questions (
         id, skill_slug, skill_name, question_text, question_type, difficulty, options_json,
         correct_answer, explanation, time_limit_seconds, is_active, is_deleted, created_at, updated_at
       )
       SELECT id, skill_slug, skill, question_text, question_type, difficulty, options_json,
              correct_answer, explanation, 120, 1, 0, $2, $2
       FROM json_to_recordset($1::json) AS q(
         id text, skill_slug text, skill text, question_text text, question_type text,
         difficulty text, options_json text, correct_answer text, explanation text
       )
       WHERE NOT EXISTS (SELECT 1 FROM assessment_questions)
       ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(questions), now],
    );

    for (const c of SEED_COURSES) {
      await client.query(
        `INSERT INTO courses (id, slug, title, category, description, total_lessons, duration_minutes, level, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT DO NOTHING`,
        [c.id, c.slug, c.title, c.category, c.description, c.totalLessons, c.durationMinutes, c.level, now]
      );
    }

    const email = adminEmail.trim().toLowerCase();
    if (email && adminPassword) {
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(adminPassword, salt, 64).toString('hex');
      await client.query(
        `INSERT INTO admin_users (id, email, password_hash, role, created_at, updated_at, is_active)
         SELECT $1, $2, $3, 'ADMIN', $4, $4, 1
         WHERE NOT EXISTS (SELECT 1 FROM admin_users WHERE LOWER(email) = $2)
         ON CONFLICT (email) DO NOTHING`,
        [`adm_${crypto.randomUUID()}`, email, `${salt}:${hash}`, now],
      );
    }

    await client.query('COMMIT');
    return tables.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main() {
  loadEnv();
  const postgresUrl = getPostgresUrl();
  const target = assertStagingTargetSafe(postgresUrl, { actionDescription: 'schema initialization' });
  const client = new Client({
    connectionString: postgresUrl,
    ssl: !target.isLocal,
    connectionTimeoutMillis: 10_000,
  });
  try {
    await client.connect();
    const identity = await verifyDatabaseIdentity(client);
    console.log(`Initializing PostgreSQL database "${identity.database}" at ${target.maskedUrl}`);
    const count = await initializePostgresSchema(client, {
      adminEmail: process.env.ADMIN_EMAIL,
      adminPassword: process.env.ADMIN_PASSWORD,
      report: console.log,
    });
    console.log(`Initialized ${count} PostgreSQL tables and their indexes.`);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => {
    console.error('Schema initialization failed:', error.message);
    process.exitCode = 1;
  });
}

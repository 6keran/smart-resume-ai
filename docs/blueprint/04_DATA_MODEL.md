# 04 — Data Model

**Document Status:** Complete (Batch B2)  
**Scope:** Complete relational data model derived strictly from DDL in `src/server/db/index.ts`, `scripts/init_postgres_schema.mjs`, `scripts/migrations/20261126_external_learning.sql`, and `scripts/migrations/20261127_learning_postgres_compat.sql` (`44` tables total: `32` core + `12` external learning).

---

## 1. Database Engines & Adapter Architecture

- **Local Dev & Test Sandboxes:** SQLite (`node:sqlite` `DatabaseSync`), `PRAGMA foreign_keys = ON`, synchronous execution wrapped behind an async-compatible `DatabaseClient` (`src/server/db/adapter.ts`).
- **Staging & Production:** PostgreSQL (Neon Serverless via `pg.Pool`), async queries, SQLite-to-PostgreSQL dialect translation (`?` → `$1..$n`, `INSERT OR IGNORE` → `ON CONFLICT DO NOTHING`, `ROUND(AVG(...), 2)` numeric casting, `SAVEPOINT` nesting for nested transactions).
- **Important Difference:** Core legacy tables (`1–32`) generally **omit explicit `FOREIGN KEY` constraints** in SQLite/PG DDL (enforced only in application code), whereas the newer External Learning tables (`33–44`) enforce **strict `REFERENCES ...`, `CHECK (...)`, and `UNIQUE (...)` constraints** in both engines.

---

## 2. Conceptual Entity-Relationship Diagram (Text ER)

```text
[users] 1──* [resumes] 1──* [resume_versions]
   │              │
   │              ├──* [resume_analyses]
   │              └──* [resume_improvements]
   │
   ├── 1──1 [student_profiles]
   ├── 1──1 [user_career_goals]
   ├── 1──* [user_skills]
   ├── 1──* [user_learning_roadmaps]
   ├── 1──* [user_roadmap_progress]
   ├── 1──* [guided_projects]
   ├── 1──* [career_readiness_history]
   ├── 1──* [user_interview_sessions]
   ├── 1──* [job_applications]
   ├── 1──* [job_matches]
   ├── 1──* [job_searches] 1──* [job_search_results]
   ├── 1──* [assessments] 1──* [assessment_question_snapshots]
   │              ├── 1──* [proctoring_events]
   │              ├── 1──1 [live_proctoring_sessions]
   │              └── 1──* [verified_skills]
   ├── 1──* [course_progress] *──1 [courses]  (legacy checklists)
   ├── 1──* [certificates]                     (legacy retired issuance table)
   ├── 1──* [user_learning_tracking] *──1 [external_learning_items] *──1 [learning_providers]
   │              │                              │                        │
   │              └─────────* [user_external_credentials]                 *── [learning_sources] 1──* [learning_discovery_jobs]
   │                                             ├──* [learning_item_aliases]
   │                                             ├──* [learning_verification_events]
   │                                             ├──* [learning_item_facets]
   │                                             ├──* [learning_item_terms]
   │                                             ├──* [learning_offers]
   └── 1──* [learning_item_reports] ─────────────┘

[visitors] (anonymous pre-auth link; user_id set NULL on deletion)
[feedback] (ratings/UX text; user_id set NULL on deletion)
[admin_users] (isolated operator identities)
[audit_events] (immutable system & moderation audit log)
[skills_catalog] 1──1 [assessment_configs] / 1──* [assessment_questions]

PLANNED BUT NOT BUILT (Task D3): [chat_sessions] 1──* [chat_messages]
```

---

## 3. Core Tables (`32` Tables in `src/server/db/index.ts` & `init_postgres_schema.mjs`)

### 3.1 Identity, Auth & Visitors

| Table | Key Columns (Types) & Constraints | PII | Lifecycle / Retention |
| :--- | :--- | :--- | :--- |
| **`users`** | `id` TEXT PK, `name` TEXT NOT NULL, `email` TEXT, `session_token` TEXT UNIQUE NOT NULL, `password_hash` TEXT, `role` TEXT DEFAULT `'USER'`, `is_active` INT DEFAULT `1`, `last_login_at` TEXT, `created_at`, `updated_at`, `last_active_at` TEXT NOT NULL. Indexes: `idx_users_token`, `idx_users_name`. | **Yes** (name, email, hash) | Created on register; deleted atomically via `deleteUserAndData`. |
| **`admin_users`** | `id` TEXT PK, `email` TEXT UNIQUE NOT NULL, `password_hash` TEXT NOT NULL, `role` TEXT DEFAULT `'ADMIN'`, `session_token` TEXT, `is_active` INT DEFAULT `1`, `last_login_at` TEXT, `created_at`, `updated_at`. | **Yes** (email, hash) | Bootstrapped from `ADMIN_EMAIL`/`ADMIN_PASSWORD` or admin CRUD; protected against last-admin deletion. |
| **`visitors`** | `id` TEXT PK, `anonymous_id` TEXT UNIQUE NOT NULL, `user_id` TEXT (migrated col), `first_seen_at`, `last_seen_at`, `total_sessions` INT, `user_agent` TEXT, `created_at`, `updated_at`. Index: `idx_visitors_anon`. | Indirect (`user_agent`, `user_id`) | Aggregate traffic tracking; `user_id` anonymized to `NULL` on user deletion. |
| **`audit_events`** | `id` TEXT PK, `event_type` TEXT NOT NULL, `actor_type` TEXT NOT NULL, `actor_id` TEXT, `description` TEXT NOT NULL, `metadata_json` TEXT, `created_at` TEXT NOT NULL. Index: `idx_audit_created`. | **Possible historical PII** in `description` / `metadata_json` | Immutable operational log; `ADMIN_USER_DELETED` events exclude deleted name/email since `2026-11-23`. |

### 3.2 Resumes, ATS & Tailoring

| Table | Key Columns & Constraints | PII | Lifecycle / Retention |
| :--- | :--- | :--- | :--- |
| **`resumes`** | `id` TEXT PK, `visitor_id` TEXT, `user_id` TEXT (migrated), `filename` TEXT NOT NULL, `file_type` TEXT NOT NULL, `uploaded_at` TEXT NOT NULL, `parsed_successfully` INT, `is_active` INT DEFAULT `0`, `resume_data` TEXT (JSON `ResumeData`), `created_at` TEXT NOT NULL. Indexes: `idx_resumes_visitor`, `idx_resumes_user`. | **Yes** (`resume_data`) | Owner-created drafts/uploads; purged on `deleteUserAndData`. |
| **`resume_versions`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `resume_id` TEXT, `version_number` INT NOT NULL DEFAULT `1`, `resume_data` TEXT NOT NULL, `change_summary` TEXT, `created_at` TEXT NOT NULL. Unique: `(user_id, resume_id, version_number)`. | **Yes** (`resume_data`) | Monotonic non-destructive checkpoints; purged on user deletion. |
| **`resume_analyses`** | `id` TEXT PK, `visitor_id` TEXT, `user_id` TEXT (migrated), `resume_id` TEXT, `file_type` TEXT NOT NULL, `analyzed_at` TEXT NOT NULL, `ats_score`, `keyword_score`, `formatting_score`, `section_score` REAL NOT NULL, `analysis_status` TEXT NOT NULL, `detected_keywords` TEXT, `missing_keywords` TEXT, `created_at`. Index: `idx_analyses_date`. | Indirect | Created per ATS scan (guest or user); user rows purged on account deletion. |
| **`resume_improvements`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `resume_id` TEXT, `category` TEXT NOT NULL, `title` TEXT NOT NULL, `before_text` TEXT NOT NULL, `after_text` TEXT NOT NULL, `created_at`. Index: `idx_improvements_user`. | **Yes** (resume bullets) | AI rewrite records; purged on account deletion. |

### 3.3 Career Intelligence, Profile, Projects & Interviews

| Table | Key Columns & Constraints | PII | Lifecycle / Retention |
| :--- | :--- | :--- | :--- |
| **`student_profiles`** | `id` TEXT PK, `user_id` TEXT UNIQUE NOT NULL, `institution`, `degree`, `field_of_study` TEXT NOT NULL, `graduation_year` INT NOT NULL, `graduation_month`, `current_semester`, `cgpa`, `student_type`, `target_role` TEXT NOT NULL DEFAULT `''`, `target_work_type`, `preferred_locations`, `projects_data`, `coursework`, `achievements`, `onboarding_status` DEFAULT `'not_started'`, `onboarding_completed_at`, `onboarding_skipped_at`, `preferences_json`, `created_at`, `updated_at`. | **Yes** (academic profile) | Reset on `clearUserCareerData`; deleted on `deleteUserAndData`. |
| **`user_career_goals`** | `id` TEXT PK, `user_id` TEXT UNIQUE NOT NULL, `target_role` TEXT NOT NULL, `target_industry`, `experience_level`, `preferred_location`, `target_salary`, `skills_summary`, `created_at`, `updated_at`. | **Yes** | Deleted by both `clearUserCareerData` and `deleteUserAndData`. |
| **`user_skills`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `skill_name` TEXT NOT NULL, `category` TEXT NOT NULL, `status` DEFAULT `'not-verified'`, `source` DEFAULT `'user_added'`, `confidence` REAL, `confirmed_at` TEXT, `resume_id` TEXT, `score` INT, `certificate_id` TEXT (legacy nullable), `verified_date`, `claimed_date`, `created_at`, `updated_at`. Unique: `(user_id, skill_name)`. | Low | Preserved on `clearUserCareerData`; purged on `deleteUserAndData`. |
| **`user_learning_roadmaps`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `target_role` TEXT NOT NULL, `status` DEFAULT `'active'`, `roadmap_data` TEXT NOT NULL, `created_at`, `updated_at`. | Low | Deleted by both `clearUserCareerData` and `deleteUserAndData`. |
| **`user_roadmap_progress`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `role_slug` TEXT NOT NULL, `item_type` TEXT NOT NULL, `item_key` TEXT NOT NULL, `status` DEFAULT `'pending'`, `notes` TEXT, `completed_at` TEXT, `created_at`, `updated_at`. Unique: `(user_id, role_slug, item_type, item_key)`. | Low | Deleted by both `clearUserCareerData` and `deleteUserAndData`. |
| **`guided_projects`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `title` TEXT NOT NULL, `difficulty` DEFAULT `'Intermediate'`, `target_role`, `tech_stack` (JSON), `problem_statement`, `real_world_use_case`, `architecture_overview`, `database_design`, `estimated_complexity`, `resume_value`, `specification_json`, `milestones_json`, `current_milestone` INT, `progress_percent` INT, `status` DEFAULT `'in_progress'`, `github_url`, `live_url`, `resume_bullets_json`, `created_at`, `updated_at`. | Low (GitHub/live URLs) | Retained on `clearUserCareerData`; purged on `deleteUserAndData`. |
| **`career_readiness_history`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `overall_score`, `overall_level`, `technical_score`, `project_score`, `resume_score`, `interview_score`, `trigger_activity`, `activity_detail`, `created_at`. Index: `(user_id, created_at DESC)`. | Low | Longitudinal telemetry; purged on `deleteUserAndData`. |
| **`user_interview_sessions`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `target_role` TEXT NOT NULL, `job_title`, `company`, `questions_data` TEXT NOT NULL, `answers_data` TEXT, `overall_score` INT, `overall_feedback` TEXT, `status` DEFAULT `'in_progress'`, `created_at`, `updated_at`. | **Yes** (answers) | Retained on `clearUserCareerData`; purged on `deleteUserAndData`. |

### 3.4 Jobs & Applications

| Table | Key Columns & Constraints | PII | Lifecycle / Retention |
| :--- | :--- | :--- | :--- |
| **`job_searches`** | `id` TEXT PK, `visitor_id` TEXT, `user_id` TEXT (migrated), `query` TEXT NOT NULL, `location` TEXT, `provider` TEXT NOT NULL, `results_count` INT NOT NULL, `searched_at`, `created_at`. | Low | Query audit trail; user rows purged on `deleteUserAndData`. |
| **`job_search_results`** | `id` TEXT PK, `search_id` TEXT NOT NULL, `job_id`, `title`, `company`, `location`, `salary`, `description`, `url`, `source`, `posted_at`, `created_at`. | No | Child of `job_searches`; deleted via `search_id` loop in `deleteUserAndData`. |
| **`job_matches`** | `id` TEXT PK, `visitor_id`, `user_id`, `resume_id`, `job_id`, `job_title`, `company`, `match_score` REAL NOT NULL, `matched_skills`, `partial_skills`, `missing_skills`, `created_at`. | Low | Match history; purged on `deleteUserAndData`. |
| **`job_applications`** | `id` TEXT PK, `user_id` TEXT NOT NULL, `job_id` TEXT *(nullable in PG via 20261127 migration)*, `job_title` TEXT NOT NULL, `company` TEXT NOT NULL, `location`, `source`, `job_url` TEXT *(nullable in PG via 20261127)*, `applied_at` TEXT NOT NULL, `status` DEFAULT `'Applied'`, `notes`, `resume_id`, `applied_confirmed_at`, `description_snippet`, `salary`, `cover_letter`, `tailored_summary`, `checklist_state`, `match_analysis`, `interview_date`, `outreach_message`, `created_at`, `updated_at`. | **Yes** (applications/notes) | Saved jobs & application tracker; purged on `deleteUserAndData`. |
| **`feedback`** | `id` TEXT PK, `visitor_id`, `user_id` (migrated), `rating` INT NOT NULL, `category` TEXT NOT NULL, `message` TEXT NOT NULL, `suggestions`, `status` DEFAULT `'new'`, `created_at`. | **Possible** in free-text `message`/`suggestions` | `user_id` set `NULL` on `deleteUserAndData`; message content retained for aggregate analytics. |

### 3.5 Skills Assessments, Proctoring & Legacy Checklists/Certificates

| Table | Key Columns & Constraints | PII | Lifecycle / Retention |
| :--- | :--- | :--- | :--- |
| **`skills_catalog`** | `id` TEXT PK, `name` UNIQUE NOT NULL, `slug` UNIQUE NOT NULL, `category` NOT NULL, `description`, `is_active` INT, `created_at`, `updated_at`. | No | Seeded `12` skills + admin managed. |
| **`assessment_configs`** | `id` TEXT PK, `skill_slug` UNIQUE NOT NULL, `questions_count` INT (`10`), `pass_percentage` INT (`70`), `time_limit_minutes` INT (`20`), `created_at`, `updated_at`. | No | Per-skill exam config. |
| **`assessment_questions`** | `id` TEXT PK, `skill_slug`, `skill_name`, `question_text`, `question_type`, `difficulty`, `options_json`, `correct_answer`, `explanation`, `time_limit_seconds` (`120`), `is_active`, `is_deleted`, `created_at`, `updated_at`. | No | Seeded `123` MCQs (`seedQuestions.ts`) + admin bank. |
| **`assessments`** | `id` TEXT PK, `visitor_id`, `user_id` (migrated), `skill` TEXT NOT NULL, `score` INT NOT NULL, `total_questions` INT NOT NULL, `passed` INT NOT NULL, `status` TEXT NOT NULL, `duration_seconds` INT, `started_at`, `completed_at`, `proctoring_violation_count`, `termination_reason`, `proctoring_events_json`, `created_at`. | Low | Preserved on skill deletion / career clear; purged on `deleteUserAndData`. |
| **`assessment_question_snapshots`** | `id` TEXT PK, `assessment_id` TEXT NOT NULL, `question_id`, `question_order`, `question_text`, `question_type`, `difficulty`, `options_json`, `correct_answer`, `explanation`, `selected_answer`, `is_correct` INT, `created_at`. | Low | Child of `assessments`; purged via `assessment_id` on `deleteUserAndData`. |
| **`verified_skills`** | `id` TEXT PK, `visitor_id`, `user_id` (migrated), `skill_name`, `status`, `assessment_id`, `verified_at`, `created_at`. | Low | Written on assessment pass; purged on `deleteUserAndData`. |
| **`proctoring_events`** | `id` TEXT PK, `assessment_id`, `event_type`, `severity`, `details`, `timestamp`, `created_at`. | Low | Child of `assessments`; purged via `assessment_id` on `deleteUserAndData`. |
| **`live_proctoring_sessions`** | `id` TEXT PK, `assessment_id` UNIQUE NOT NULL, `user_id`, `candidate_name` NOT NULL, `candidate_email`, `skill`, `status`, `camera_status`, `stream_health`, `frame_rate`, `resolution`, `consent_given`, `consent_timestamp`, `started_at`, `last_heartbeat_at`, `completed_at`, `signaling_offer`, `signaling_answer`, `candidate_ice_candidates`, `admin_ice_candidates`, `created_at`, `updated_at`. | **Yes** (`candidate_name`, `candidate_email`, WebRTC signaling) | Live camera metadata (actual JPEG frames live in in-memory `Map` — defect!). Purged on `deleteUserAndData`. |
| **`courses`** *(Legacy)* | `id` TEXT PK, `slug` UNIQUE NOT NULL, `title`, `category`, `description`, `total_lessons`, `duration_minutes`, `level`, `created_at`. | No | 6 legacy study checklists (`checklists.mjs`). |
| **`course_progress`** *(Legacy)* | `id` TEXT PK, `user_id`, `course_id`, `lessons_completed`, `total_lessons`, `status`, `completion_date`, `last_accessed_at`, `created_at`, `updated_at`. | Low | Missing `UNIQUE(user_id, course_id)`! Purged on `deleteUserAndData`. |
| **`certificates`** *(Legacy / Retired Writer)* | `id` TEXT PK, `user_id`, `assessment_id`, `skill`, `score`, `total_questions`, `certificate_code` UNIQUE NOT NULL, `issue_date`, `verification_status`, `created_at`. | Low | Retained read-only for legacy owner archive/export & deletion cascade (`deleteUserAndData`). **Do not recreate in new project.** |

---

## 4. External Learning & Discovery Tables (`12` Tables in `20261126_external_learning.sql`)

| Table | Key Columns & Strict Constraints | PII | Lifecycle / Retention |
| :--- | :--- | :--- | :--- |
| **`learning_providers`** | `id` TEXT PK, `name`, `canonical_domain`, `organization_role` NOT NULL. | No | Shared publisher registry (`20` providers). |
| **`learning_sources`** | `id` TEXT PK, `provider_id` FK→`learning_providers`, `method`, `entry_url`, `policy_json`, `policy_version > 0`, `approval` IN `('pending','approved','paused')`, `enabled` IN `(0,1)`, `expires_at`, `cursor_value`, `last_success_at`, `next_run_at`. CHECK: `enabled=0` OR (`approved` AND `provider_id` AND `expires_at` present). UNIQUE `(method, entry_url)`. | No | Controls source admission & refresh authorization. |
| **`external_learning_items`** | `id` TEXT PK, `provider_id` FK, `source_id` FK, `verified_policy_version > 0`, `issuer_id` FK, `host_id` FK, `provider_key`, `canonical_url`, `title`, `kind`, `details_json`, `state` IN `('verified','pending','unavailable','discontinued','outdated')`, `discovered_at`, `last_success_at`. UNIQUE `(provider_id, provider_key)` and `(provider_id, canonical_url)`. | No | Indexed public course/cert offerings (`320` currently). |
| **`learning_discovery_jobs`** | `id` TEXT PK, `source_id` FK, `schedule_key`, `status` IN `('pending','leased','done','failed')`, `due_at`, `lease_token`, `lease_until`, `attempts` `0..3`, `page_count >= 0`, `last_outcome`. CHECK lease consistency; partial unique `idx_learning_jobs_active(source_id) WHERE status IN ('pending','leased')`; UNIQUE `(source_id, schedule_key)`. | No | Durable weekly/leased crawler queue. |
| **`learning_item_aliases`** | `(provider_id, alias)` PK, `item_id` FK→`external_learning_items`. | No | Preserves IDs across canonical URL moves/merges. |
| **`learning_verification_events`** | `id` TEXT PK, `source_id` FK, `item_id` FK, `candidate_url`, `claim_group`, `locator`, `method`, `policy_version`, `checked_at`, `outcome` IN `('verified','unknown','conflict','unavailable','discontinued')`, `facts_json`. | No | Immutable claim provenance log per field group. |
| **`learning_item_facets`** | `(item_id, facet_type, facet_key)` PK, `facet_type` IN `('skill','technology','category','role','activity')`, `evidence_id` FK. | No | Powers faceted search, R3 skill matching & category filters. |
| **`learning_item_terms`** | `(term, item_id, field)` PK, `item_id` FK. | No | Normalized search index terms. |
| **`learning_offers`** | `(item_id, market, tier)` PK, `access_model`, `credential`, `fee_model`, `currency` (`length=3`), `amount_minor` (`BIGINT 0..9007199254740991`), `amount_scale` (`0..6`), `amount_basis`, `price_text`, `evidence_id` FK, `checked_at`, `expires_at`. Strict CHECK verifying all-null or complete monetary tuple. | No | Per-market pricing & credential classification. |
| **`user_learning_tracking`** | `id` TEXT PK, `user_id` FK→`users(id) ON DELETE CASCADE`, `item_id` FK, `saved` IN `(0,1)`, `status` IN `('in_progress','completed')` (nullable), `notes`, `started_at`, `completed_on`, `attested_at`, `updated_at`, `revision > 0`. Strict CHECK on state-date invariants; UNIQUE `(user_id, item_id)`. | **Yes** (tracking, notes, dates) | Owner learning state; `ON DELETE CASCADE` on user deletion; retained if catalog item becomes `unavailable`. |
| **`user_external_credentials`** | `id` TEXT PK, `user_id` FK→`users(id) ON DELETE CASCADE`, `item_id` FK, `submission_key`, `name`, `issuer`, `completed_on` (`length=10`), `attested_at`, `source = 'self_reported'`, `credential_id`, `credential_url`, `withdrawn_at`, `revision > 0`. UNIQUE `(user_id, submission_key)`. Composite deferred FK `(user_id, item_id)` → `user_learning_tracking`. | **Yes** (credential ID/URL) | Self-reported external certifications; `ON DELETE CASCADE` on user deletion. |
| **`learning_item_reports`** | `id` TEXT PK, `user_id` FK→`users(id) ON DELETE CASCADE`, `item_id` FK, `reason` IN `('link','price','eligibility','other')`, `note` (`<= 500`), `status` IN `('pending','reviewed','resolved')`, `created_at`, `reviewed_at`. | **Possible** (`note`, `user_id`) | Problem reports; `ON DELETE CASCADE` on user deletion. |

---

## 5. Planned Tables (Not Built)

- **`chat_sessions` & `chat_messages` (`PLANNED BUT NOT BUILT` — Task D3):** Proposed in `MASTER_PROMPT.md` to persist multi-turn AI Assistant history with strict `user_id` ownership, retention limits, export in `My Career Data`, and `"Delete my chat history"`.
- **`rate_limits` (`PLANNED BUT NOT BUILT` — Task C1):** DB-backed rate limit table to replace process-local `Map` stores in `src/lib/rateLimit.ts`, `chatSafety.ts`, and `api/jobs/search/route.ts`.
- **Provider Cooldown & Circuit Breaker Table (`PLANNED BUT NOT BUILT` — Task E1):** Persist `naukriCooldown` and provider health state in DB rather than in-memory variables.

---

## 6. Known Data Model Design Defects & New-Project Recommendations

1. **Missing Foreign Keys on Core 32 Tables:** Legacy tables (`resumes`, `assessments`, `job_applications`, etc.) lack `REFERENCES users(id) ON DELETE CASCADE`, forcing `deleteUserAndData` to manually delete 25+ tables and creating orphan risks whenever new tables are added. **Rule for New Project:** Enforce `FOREIGN KEY ... ON DELETE CASCADE` (or restrict) on **every** user-owned table like `20261126_external_learning.sql` does.
2. **Time-Based String IDs (`Date.now() + Math.random()`):** Legacy core writers synthesize predictable IDs like `vsk_${Date.now()}_xxxx`. Newer code (`personal.ts`, `learning`) correctly uses `crypto.randomUUID()`. **Rule for New Project:** Use `UUIDv4` / `UUIDv7` or `crypto.randomBytes` exclusively for all primary/resource IDs.
3. **Missing `UNIQUE(user_id, course_id)` on `course_progress`:** Concurrent writes can create duplicate progress rows (`LEARNING_PHASE_0_AUDIT.md:106`). Add unique constraint or retire legacy `courses`/`course_progress`.
4. **No `pass_percentage` Snapshot in `assessment_question_snapshots`:** Admin threshold edits affect in-flight attempts (`LEARNING_PHASE_0_AUDIT.md:108`). Store `pass_percentage` on `assessments` at start time.
5. **Dual Schema Drift (`index.ts` vs `init_postgres_schema.mjs`):** Two separate schema definitions led to `job_applications` (`NOT NULL` vs nullable `job_id`/`job_url`) and `courses` seed drift (`20261127_learning_postgres_compat.sql`). **Rule for New Project:** Maintain **one** canonical schema/migration source (e.g., Drizzle/Prisma/unified SQL migrations).
6. **Legacy `certificates` Table & PII in `audit_events`/`feedback`:** Exclude `certificates` completely in the new project; keep PII (`name`, `email`) out of immutable `audit_events` descriptions (store `user_id` only) and clear/redact user-authored `feedback` text upon account deletion.

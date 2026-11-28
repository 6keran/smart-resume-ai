# Smart Resume AI — Complete Product & Engineering Blueprint

**Blueprint Version:** 1.0 (Extraction from `D:\projects\builder-github` on 2026-11-27)  
**Extraction Mode:** Strict Read-Only Code & Documentation Analysis  
**Purpose:** Provide an implementation-agnostic, complete product, business-rule, data, API, AI, UX, architecture, and verification blueprint so a new team or AI agent can rebuild Smart Resume AI cleanly with a different UI and technology stack without reading or copying the legacy codebase.

---

## 1. How to Use This Blueprint

1. **Product & Scope Alignment:** Start with [EXECUTIVE_SUMMARY.md](./EXECUTIVE_SUMMARY.md) and [01_PRODUCT_OVERVIEW.md](./01_PRODUCT_OVERVIEW.md) to align on product purpose, non-goals, priority order, and settled product decisions (such as internal certificate retirement and external-only learning recommendations).
2. **Feature Requirements & Acceptance:** Use [02_FEATURE_CATALOG.md](./02_FEATURE_CATALOG.md) alongside [03_BUSINESS_RULES.md](./03_BUSINESS_RULES.md). Every feature separates **MUST KEEP** (product behavior, invariants, integrity constraints) from **FREE TO CHANGE** (visual style, UI layout, frameworks, libraries).
3. **Data, APIs & AI Architecture:** Design the target persistence, API layer, and LLM integration using [04_DATA_MODEL.md](./04_DATA_MODEL.md), [05_API_CONTRACTS.md](./05_API_CONTRACTS.md), and [06_AI_SPECIFICATION.md](./06_AI_SPECIFICATION.md).
4. **UX & Non-Functional Requirements:** Consult [07_UX_AND_INFORMATION_ARCHITECTURE.md](./07_UX_AND_INFORMATION_ARCHITECTURE.md) and [08_NON_FUNCTIONAL_AND_ARCHITECTURE.md](./08_NON_FUNCTIONAL_AND_ARCHITECTURE.md) for routes, information architecture, states, security invariants, privacy, and operations.
5. **Avoid Past Mistakes:** Review [09_DEFECTS_AND_LESSONS.md](./09_DEFECTS_AND_LESSONS.md) and [11_THIRD_PARTIES_AND_COMPLIANCE.md](./11_THIRD_PARTIES_AND_COMPLIANCE.md) before writing code so historical security, data-integrity, and compliance defects are prevented by design.
6. **Execution & Verification:** Follow [12_BUILD_PLAN_FOR_NEW_PROJECT.md](./12_BUILD_PLAN_FOR_NEW_PROJECT.md), [10_TEST_AND_ACCEPTANCE.md](./10_TEST_AND_ACCEPTANCE.md), [13_TRACEABILITY_MATRIX.md](./13_TRACEABILITY_MATRIX.md), and [feature_matrix.csv](./feature_matrix.csv). Resolve open owner decisions in [14_OPEN_QUESTIONS.md](./14_OPEN_QUESTIONS.md).

---

## 2. Status Labels Legend

Every feature, capability, endpoint, and behavior in this blueprint uses one of the following standardized status labels:

| Label | Definition |
| :--- | :--- |
| **`IMPLEMENTED AND WORKING`** | Verified in source code and supported by passing automated test logs / builds on disk (`AGENT_LOG.md` or report dates cited). |
| **`IMPLEMENTED BUT BUGGY OR PARTIAL`** | Present in code, but has confirmed defects, serverless/multi-instance breakage, schema/seed drift, incomplete flows, or partial legacy coupling. |
| **`PLANNED BUT NOT BUILT`** | Documented in design docs, `MASTER_PROMPT.md`, or audit roadmaps, or partially stubbed, without completed runtime implementation. |
| **`REMOVED`** | Intentionally deleted or retired from active product scope (e.g., Application Assistant removed 2026-11-09; public internal certificate lookups retired to HTTP 410/404). |
| **`NOT VERIFIED`** | Code or behavior exists or is referenced, but runtime verification, remote execution, or third-party validation has not been performed in available logs (`Not verified: <reason>`). |

---

## 3. Deliverable Index & Verification Status (All Batches B0–B6 Complete)

| Document | Focus | Status |
| :--- | :--- | :--- |
| [00_README_AND_STATUS.md](./00_README_AND_STATUS.md) | TOC, usage guide, legend, glossary, full B0 repo inventory | Complete (B0 / B6) |
| [01_PRODUCT_OVERVIEW.md](./01_PRODUCT_OVERVIEW.md) | Vision, personas, principles, scope, non-goals, KPIs | Complete (B1) |
| [02_FEATURE_CATALOG.md](./02_FEATURE_CATALOG.md) | End-to-end specs & Given/When/Then criteria for all 18 feature groups | Complete (B1) |
| [03_BUSINESS_RULES.md](./03_BUSINESS_RULES.md) | Numbered catalog of ATS formulas, scoring, provenance, limits, rules | Complete (B2) |
| [04_DATA_MODEL.md](./04_DATA_MODEL.md) | Conceptual entities, all 44 tables DDL, ER diagram, PII & deletion rules | Complete (B2) |
| [05_API_CONTRACTS.md](./05_API_CONTRACTS.md) | All 74 API endpoints, auth, payloads, status codes, side effects | Complete (B3) |
| [06_AI_SPECIFICATION.md](./06_AI_SPECIFICATION.md) | Gemini usage, guardrails, prompt intents & appendices, fallbacks | Complete (B3) |
| [07_UX_AND_INFORMATION_ARCHITECTURE.md](./07_UX_AND_INFORMATION_ARCHITECTURE.md) | 49 pages, navigation IA, journeys, states, accessibility, copy rules | Complete (B4) |
| [08_NON_FUNCTIONAL_AND_ARCHITECTURE.md](./08_NON_FUNCTIONAL_AND_ARCHITECTURE.md) | Architecture, security, privacy, observability, env names, ops | Complete (B4) |
| [09_DEFECTS_AND_LESSONS.md](./09_DEFECTS_AND_LESSONS.md) | Complete defect register, root causes, and new-project prevention rules | Complete (B5) |
| [10_TEST_AND_ACCEPTANCE.md](./10_TEST_AND_ACCEPTANCE.md) | Existing test inventory, acceptance mapping, synthetic test guidelines | Complete (B5) |
| [11_THIRD_PARTIES_AND_COMPLIANCE.md](./11_THIRD_PARTIES_AND_COMPLIANCE.md) | External APIs, libraries, licenses, scraping limits, brand rules | Complete (B5) |
| [12_BUILD_PLAN_FOR_NEW_PROJECT.md](./12_BUILD_PLAN_FOR_NEW_PROJECT.md) | Vertical build slices, parallel tracks, MVP cut line, effort & 2-week plan | Complete (B6) |
| [13_TRACEABILITY_MATRIX.md](./13_TRACEABILITY_MATRIX.md) | Feature-to-file/table/endpoint/test/doc mapping | Complete (B6) |
| [feature_matrix.csv](./feature_matrix.csv) | Machine-readable feature traceability table | Complete (B6) |
| [14_OPEN_QUESTIONS.md](./14_OPEN_QUESTIONS.md) | Unverified items, doc-vs-code conflicts, assumptions, owner decisions | Complete (B6) |
| [EXECUTIVE_SUMMARY.md](./EXECUTIVE_SUMMARY.md) | Two-page executive overview, top 10 risks, recommended path | Complete (B6) |

---

## 4. Glossary

- **ATS (Applicant Tracking System) Score:** A 0–100 numeric score computed strictly deterministically in `src/server/services/deterministicAtsEngine.ts` across 4 fixed weights: Keywords (35%), Content (25%), Formatting (25%), Sections (15%). Generative AI never computes or adjusts numeric ATS scores.
- **Unified Student Context:** A centralized per-user aggregation (`buildUnifiedStudentContext` in `src/server/services/unifiedStudentContext.ts`) combining student profile, career goal, resume data, ATS analyses, saved jobs, assessed skills, projects, and learning state.
- **Skill Provenance:** Explicit distinction between how a skill is evidenced (`explicit`, `assessed`, `inferred`, `claimed`, `not_found`, or `self_reported`). Self-reported external certifications never count as platform-assessed skills.
- **Role Profiles:** 9 curated target career domain definitions (`src/lib/career/roleProfiles.ts`) providing core/preferred skills, project ideas, and reference resources.
- **Career Readiness Score:** A composite student readiness metric computed deterministically (`careerIntelligenceEngine.ts` / `unifiedStudentContext.ts`) stored over time in `career_readiness_history`.
- **External Learning Directory (R0–R3):** Indexed catalog of verified public external courses and certifications across 20 providers (320 verified offerings at extraction time) stored in the 12 `learning_*` / `user_learning_*` tables.
- **Legacy Internal Certificates:** Deprecated internal platform awards (`certificates` table, `CERT-...` / `SRA-VER-...` codes, `sra_certs` localStorage) superseded by the product rule that Smart Resume AI recommends external opportunities and does not issue/verify internal certificates.
- **Proxy (Edge Middleware):** `src/proxy.ts`, Next.js request gate enforcing route protection, session HMAC verification, origin CSRF checks, and process-local rate limiting.

---

## 5. Batch B0 Baseline Repository Inventory

### 5.1 Scope Confirmation
- **Target Repository:** `D:\projects\builder-github` (read-only analysis; zero edits outside `docs/blueprint/` and `AGENT_LOG.md`).
- **Settled Product Constraints Included:**
  - Application Assistant removed (2026-11-09) — must not be rebuilt.
  - Platform does NOT issue, generate, award, or publicly verify certificates; recommends external courses/certifications only.
  - Users confirm every external course/certification completion (`Self-reported`) and explicitly approve adding completed certifications to a specific resume.
  - Users confirm every job application themselves (no auto-apply).
  - Numeric ATS scores are 100% deterministic; AI provides qualitative explanations/rewrites only and never fabricates candidate facts.
  - All 4 job providers (Adzuna, Jooble, LinkedIn public guest, Naukri) are kept.

### 5.2 Top-Level Folder Map
- `src/app/` — Next.js App Router pages (`49` `page.tsx`), layouts, CSS (`globals.css`, `reference-experience.css`), and API routes (`74` `route.ts`).
- `src/components/` — UI components grouped by domain: `admin/`, `assistant/`, `ats/`, `builder/` (incl. `templates/`), `certificate/` (legacy), `chat/`, `cursor/`, `dashboard/`, `feedback/`, `jobs/`, `landing/` (incl. `sections/`), `layout/`, `resume/`, `theme/`, `ui/`, `user/`.
- `src/context/` — React state providers (`CareerContext.tsx`, `ResumeContext.tsx`, `ThemeContext.tsx`).
- `src/lib/` — Shared client/server utilities, analytics, role profiles, company data, job helpers, learning taxonomy & logos, rate limiter, HMAC session auth, resume templates, mock/sample data.
- `src/prompts/` — Re-exports of centralized prompt builders.
- `src/server/` — Server-only code:
  - `src/server/auth/` — User/admin session readers & visitor ID cookie helper.
  - `src/server/db/` — Dual SQLite/PostgreSQL adapter (`adapter.ts`), monolithic DB operations (`index.ts`), `checklists.mjs`, `learningSchema.mjs`, `seedQuestions.ts`.
  - `src/server/prompts/` — Centralized Gemini prompt builders (9 domain prompt files + shared utils).
  - `src/server/services/` — Core engines: deterministic ATS engine, Gemini wrapper, resume parser/validator/intelligence, unified student context, career action/intelligence engines, project mentor, chat safety, `jobs/` (search, dedupe, ranking, 4 providers), and `learning/` (catalog, discovery, careerEngine, recommendations, personal, providerDirectory, verification, sourcePolicy, sourceCompliance, providers JSON/snapshots).
- `src/types/` — TypeScript domain interfaces (`career.ts`, `dashboard.ts`, `guidance.ts`, `jobs.ts`, `learning.ts`, `resume.ts`, `skills.ts`, `sqlite.d.ts`).
- `scripts/` — DB init/migration/parity/security-gate scripts (`migrations/*.sql`), learning discovery CLI (`discover_learning.mjs`, `learning_catalog_adapters.mjs`, `learning_extractors.mjs`, `learning_public_http.mjs`), link checkers, visual QA scripts, and ~65 standalone test scripts (`test_*.mjs`).
- `e2e/` — `34` Playwright `.spec.ts` files plus `auth-helpers.ts`, `fixtures.ts`, `global-setup.ts`.
- `public/` — Static assets including `logos/providers/` (19 provider brand logo assets) and `hero-landscape.jpg`.
- `docs/` — Product, design, audit, discovery, and ops documentation (`21` files).
- `data/` — Local SQLite runtime directory (`smart_resume.db` untouched; `test_sandboxes/` for isolated tests).
- Root operational/audit docs — `AGENTS.md`, `MASTER_PROMPT.md`, `AGENT_LOG.md`, `AI_MODELS.md`, `DEPLOYMENT.md`, `ROLLBACK_PROCEDURES.md`, `SECURITY.md`, `README.md`, `SMART_RESUME_AI_COMPLETE_PROJECT_AUDIT.md`, staging & cleanup reports.

### 5.3 App Router Page Inventory (`49` Pages + `3` Next Config Rewrites)
- **Public & Marketing (`6`):** `/`, `/faq`, `/privacy`, `/terms`, `/login`, `/register`
- **Public/Hybrid Tools (`3`):** `/ats-score`, `/analyzer` (rewrite alias `/resume-analyzer`), `/skills/certificate/[id]` (retired legacy public certificate route)
- **Onboarding & Authenticated Tools (`8`):** `/onboarding`, `/builder`, `/improver`, `/jobs` (rewrite alias `/job-search`), `/job-match`, `/projects`, `/guidance`, `/interview-prep`, `/feedback` -> *(Note: 9 authenticated workspace routes)*
- **Skills & Assessment Workspace (`2`):** `/skills` (rewrite alias `/skill-verification`), `/skills/assess/[skill]`
- **User Dashboard (`14`):** `/dashboard`, `/dashboard/profile`, `/dashboard/my-data`, `/dashboard/resumes`, `/dashboard/analyses`, `/dashboard/improvements`, `/dashboard/applications`, `/dashboard/jobs`, `/dashboard/skills`, `/dashboard/assessments`, `/dashboard/certificates` (legacy), `/dashboard/courses`, `/dashboard/courses/[id]`, `/dashboard/courses/my-learning`
- **Admin Portal (`14`):** `/admin/login`, `/admin/dashboard`, `/admin/users`, `/admin/users/[id]`, `/admin/resumes`, `/admin/analyses`, `/admin/jobs`, `/admin/job-matches`, `/admin/skills`, `/admin/assessments`, `/admin/proctoring`, `/admin/feedback`, `/admin/learning`, `/admin/settings`
- **Dev Utility (`1`):** `/dev/style-guide` (404 in production)

### 5.4 API Endpoint Inventory (`74` Route Handlers)
- **Auth (`4`):** `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/me`
- **Admin Auth & Ops (`13`):** `/api/admin/auth/{login,logout,me}`, `/api/admin/stats`, `/api/admin/users`, `/api/admin/users/[id]`, `/api/admin/records`, `/api/admin/skills`, `/api/admin/questions`, `/api/admin/assessments/{config,attempts}`, `/api/admin/proctoring`, `/api/admin/feedback`
- **Onboarding (`4`):** `/api/onboarding`, `/api/onboarding/parse-resume`, `/api/onboarding/complete`, `/api/onboarding/skip`
- **Student & Career Intelligence (`15`):** `/api/student/{context,profile,readiness,readiness-history}`, `/api/career/{actions,interview,profile,roadmap,roadmap/progress,skill-gap}`, `/api/career/projects`, `/api/career/projects/recommendations`, `/api/career/projects/[id]`, `/api/career/projects/[id]/{export,mentor}`
- **Resume & ATS (`9`):** `/api/resume/{analyze,improve,tailor}`, `/api/user/resumes`, `/api/user/resumes/versions`, `/api/user/resumes/versions/restore`, `/api/user/analyses`, `/api/user/analyses/[id]`, `/api/user/improvements`
- **Jobs & Applications (`9`):** `/api/jobs`, `/api/jobs/search`, `/api/jobs/nlp-search`, `/api/jobs/suggestions`, `/api/job/match`, `/api/user/jobs`, `/api/user/applications`, `/api/user/applications/{apply,confirm}`
- **Assessments, Proctoring & Skills (`10`):** `/api/skills`, `/api/user/skills`, `/api/user/skills/[id]`, `/api/assessments/{start,submit}`, `/api/user/assessments`, `/api/proctoring/{session,frame,heartbeat,signal}`
- **Learning & Legacy Certificates (`6`):** `/api/learning/items`, `/api/learning/items/[id]`, `/api/user/learning/[...action]`, `/api/user/courses`, `/api/certificates` (legacy public API, returns 410), `/api/user/certificates` (legacy user API)
- **Dashboard, My Data, Chat & Feedback (`4`):** `/api/dashboard`, `/api/user/dashboard`, `/api/user/profile`, `/api/user/my-data`, `/api/user/my-data/export`, `/api/chat`, `/api/feedback` -> *(exact total across all folders: `74` `route.ts` files; details per method in `05_API_CONTRACTS.md`)*

### 5.5 Database Tables Inventory (`44` Tables)
- **Core Application Tables (`32` in `src/server/db/index.ts` & `scripts/init_postgres_schema.mjs`):**
  `admin_users`, `users`, `visitors`, `resumes`, `resume_analyses`, `resume_improvements`, `resume_versions`, `skills_catalog`, `assessment_configs`, `assessment_questions`, `assessments`, `assessment_question_snapshots`, `verified_skills`, `certificates` (legacy), `courses`, `course_progress`, `user_skills`, `proctoring_events`, `live_proctoring_sessions`, `job_searches`, `job_search_results`, `job_matches`, `job_applications`, `feedback`, `audit_events`, `student_profiles`, `user_career_goals`, `user_learning_roadmaps`, `user_roadmap_progress`, `guided_projects`, `career_readiness_history`, `user_interview_sessions`.
- **External Learning & Discovery Tables (`12` in `scripts/migrations/20261126_external_learning.sql` & `learningSchema.mjs`):**
  `learning_providers`, `learning_sources`, `external_learning_items`, `learning_discovery_jobs`, `learning_item_aliases`, `learning_verification_events`, `learning_item_facets`, `learning_item_terms`, `learning_offers`, `user_learning_tracking`, `user_external_credentials`, `learning_item_reports`.

### 5.6 Feature Group List (`18` Feature Areas)
1. Authentication & Sessions (User & Admin)
2. Onboarding Flow
3. Student Dashboard & Career Readiness Score
4. Resume Builder, 17 Templates (12 Core + 5 Supplementary), Versions & A4 PDF Export
5. ATS Checker, Deterministic Scoring Engine & Document Validation
6. Resume AI Improver & Job Tailoring
7. Job Match Scoring & Keyword Alignment
8. Job Discovery, Multi-Source Search & Application Tracker
9. Skills Assessments & Live Proctoring
10. Project Mentor / AI Project Coach
11. Career Roadmap, Guidance & 9 Curated Role Profiles
12. Interview Preparation & Evaluation
13. AI Assistant (Career Copilot) & Pixel Companion
14. Profile, My Career Data, Privacy Export & Account Deletion
15. User Feedback
16. Admin Console & Audit Logging
17. External Course & Certification Discovery, R3 Career Recommendations, My Learning & Provider Directory
18. Legacy, Public Static & Removed Features (Internal Certificate Retirement, Removed Application Assistant, Landing Page, FAQ/Legal, Dev Style Guide)

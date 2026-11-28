# 12 — Build Plan for New Project

**Document Status:** Complete (Batch B6)  
**Purpose:** Sequenced, dependency-ordered slice plan to rebuild Smart Resume AI cleanly with a new UI and modernized backend/database architecture while keeping every verified product invariant.

---

## 1. Recommended Architecture Adjustments Before Slice 0
- **Single Database Engine (PostgreSQL):** Standardize on PostgreSQL + single typed schema/migration runner (`Drizzle` or `Prisma` + SQL migrations) with local Docker PostgreSQL for dev/test. Eliminates SQLite/PG regex translation drift (`adapter.ts`) and ensures native `FOREIGN KEY ... ON DELETE CASCADE` on every user table.
- **Persistent Rate Limiting & Circuit Breakers:** Include a `rate_limits` table (or Redis) and `provider_health` table in Slice 0/1 rather than in-memory `Map` stores.
- **Zero Legacy Cruft:** Omit internal `certificates`, `courses`/`course_progress` legacy checklists, and `Application Assistant` completely.

---

## 2. Sequenced Build Slices (Dependencies & Effort)

| Slice | Name & Features Covered | Depends On | Relative Effort | Priority & Cut Line |
| :--- | :--- | :--- | :---: | :--- |
| **S0** | **Foundation, DB Schema, Auth & Security Core** (`Feature 1` Auth/Sessions, `Feature 14` Deletion Foundation, `Rate Limits`, `CSP`, `Health Check`) | None | **M** | **MVP** |
| **S1** | **Student Profile, Onboarding & My Career Data** (`Feature 2` Onboarding, `Feature 14` Profile, Export, Clear, Self-Delete, `Role Profiles`) | S0 | **M** | **MVP** |
| **S2** | **Resume Core, Templates & A4 PDF Export** (`Feature 4` Builder, Templates, Monotonic Versioning, Print/PDF Export) | S0, S1 | **L** | **MVP** |
| **S3** | **Document Parsing, Validation & Deterministic ATS Engine (B1 Fixed)** (`Feature 5` Parser, `422` Non-Resume Gate, Fixed `35/25/25/15` + B1 Accuracy Upgrades) | S0 | **L** | **MVP** *(Can build in parallel with S1/S2)* |
| **S4** | **AI Abstraction Layer, Guardrails & Persistence** (`Feature 6` Improver/Tailor, `Feature 13` AI Assistant + `chat_sessions`/`chat_messages`, Centralized Prompts + Rule 16) | S0, S3 | **M** | **MVP** |
| **S5** | **Career Intelligence, Roadmap & Dashboard Hub** (`Feature 3` Readiness Score & Dashboard, `Feature 11` Roadmap & Guidance 3-state progress) | S1, S2, S3 | **M** | **MVP** |
| **S6** | **Job Discovery, Match & Manual Application Tracker** (`Feature 7` Job Match, `Feature 8` Multi-Source Search + DB Cooldown + Manual Tracker) | S0, S1, S3, S4 | **L** | **MVP** |
| **S7** | **External Course & Certification Discovery, R3 Engine & My Learning** (`Feature 17` 12 Learning Tables, Compliance Adapters, R3 Matching/Roadmap, Tracking, Self-Reported Credentials, Confirmed Resume Insertion) | S1, S2, S4, S5, S6 | **L** | **MVP** |
| **S8** | **Project Coach & Interview Preparation** (`Feature 10` Project Mentor, `Feature 12` Mock Interviews) | S1, S4, S5 | **M** | **Should** *(Post-MVP or parallel after S4)* |
| **S9** | **Public Landing Page, FAQ & Legal Surfaces** (`Feature 18` Public `/` with live ATS example, `/faq`, `/privacy`, `/terms`) | S3 | **S** | **MVP** *(Can build in parallel once S3 works)* |
| **S10** | **Admin Moderation, Learning Review & Feedback** (`Feature 15` Feedback, `Feature 16` Admin Users/Audit/Learning Review) | S0, S7 | **M** | **Should** *(Learning moderation MVP if live catalog runs)* |
| **S11** | **Skills Assessments & Proctoring** (`Feature 9` Maintenance-mode MCQ exams, no certificates, persistent/WebRTC proctoring) | S0, S1, S10 | **L** | **Could** *(Defer unless business specifically wants internal tests)* |
| **S12** | **End-to-End Hardening, Pen-Test Checks & Launch Readiness** (Full E2E 4-viewport matrix, CSP enforcement, Neon PITR drill, load/link verification) | All Active Slices | **M** | **MVP Gate** |

*Explicitly Excluded from Build Plan (`Feature 18`):* Legacy Internal Certificates (`certificates`, `/api/certificates`, `/skills/certificate/[id]`), Application Assistant (`/apply-assistant`).

---

## 3. Parallel Build Tracks

Once **S0 (Foundation & Auth)** finishes (~Day 3), work splits cleanly across **3 independent parallel tracks**:
- **Track A (Core Data & UI):** `S1` (Onboarding/Profile) → `S2` (Builder/Templates/PDF) → `S5` (Dashboard/Roadmap)
- **Track B (Engines & AI):** `S3` (Parsing + Improved B1 ATS Engine) → `S4` (Gemini Wrapper, Prompts, Chat History) → `S8` (Projects & Interview Coach)
- **Track C (External Ecosystem):** `S6` (Jobs & Tracker) and `S9` (Landing/FAQ/Legal) → converge into `S7` (External Learning Discovery & R3) + `S10` (Admin/Feedback).

---

## 4. MVP Cut Line

**Minimum Viable Product (MVP) = Slices `S0 + S1 + S2 + S3 + S4 + S5 + S6 + S7 + S9 + S10 (Learning Admin + User Delete) + S12`:**
- Delivers the full core career loop (`Profile → Skill Gap → Course/Cert Discovery → Resume Builder/PDF → Deterministic ATS + AI Tailor → Job Search/Manual Tracker → AI Assistant`).
- Safely defers `S8` (Project Coach + Interview Prep) to Sprint 2 if timeline is tight, and defers or drops `S11` (Skills Assessments + Video Proctoring) unless required.

---

## 5. First-Two-Weeks Execution Plan

| Window | Milestones & Deliverables | Verification Gate |
| :--- | :--- | :--- |
| **Days 1–3 (`S0`)** | Initialize repository, PostgreSQL Docker + Drizzle/SQL migrations, `rate_limits`, `users`/`admin_users`, `HMAC`/`Argon2id` sessions, fail-closed boot guard, upfront `requireUser` + `404` owner helpers, CSP report-only, `/api/health`. | Auth security tests, rate-limit persistence test, CSRF check, typecheck/lint. |
| **Days 4–7 (`S1 + S3` parallel)** | Build Onboarding + in-memory resume parser (`10 MB`), Profile/My Data export & `ON DELETE CASCADE` full purge (`S1`). Build B1-upgraded Deterministic ATS Engine (`35/25/25/15`, standalone headings, real metrics, fresher fairness, non-software skills, `422` non-resume validator) (`S3`). | `100%` ATS determinism + B1 accuracy holdout benchmarks + deletion completeness suite. |
| **Days 8–11 (`S2 + S4` parallel)** | Build Resume Builder, 12+ A4 templates, monotonic versioning with pre-restore checkpoints, selectable A4 PDF print (`S2`). Build centralized prompts + XML escaping + Gemini/deterministic fallbacks + persistent `chat_sessions` (`S4`). | Multi-page A4 print/template checks + AI anti-fabrication & offline fallback tests. |
| **Days 12–14 (`S5 + S9`)** | Build Dashboard Readiness HUD + Role Roadmaps (3-state progress, no silent default role) (`S5`) and public Landing Page + `/ats-score` guest workbench (`S9`). | End-to-end Day-1 student journey + 4-viewport Playwright responsive (`0px` overflow) gate. |

---

## 6. Key Project Risks & Owner Decisions Required Before Kickoff

- **Top Risks:** (1) Job scraper blocking (`LinkedIn 429/999`, `Naukri 406`) making job feeds sparse without paid API keys; (2) Re-introducing AI hallucination or numeric ATS drift during prompt rewrites; (3) Copying third-party provider logos/copy without trademark/terms clearance; (4) Launching without persistent rate limits exposing public `/api/resume/analyze` and `/api/jobs/search` to abuse.
- **Decisions Needed from Owner (see [14_OPEN_QUESTIONS.md](./14_OPEN_QUESTIONS.md)):**
  1. Target framework/ORM stack & PostgreSQL-only vs dual SQLite support.
  2. Whether to keep Skills Assessments & Camera Proctoring (`S11`) or drop them completely in the new project.
  3. Whether to purchase commercial job APIs vs retaining guest HTML scrapers (`LinkedIn`/`Naukri`).
  4. Whether to include brand logos (with formal permissions) or trademark-safe initials/text badges for course providers.

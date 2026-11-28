# 10 — Test Inventory and Acceptance Strategy

**Document Status:** Complete (Batch B5)  
**Scope:** Complete inventory of existing unit/service/security/E2E test suites (`76` Node scripts + `34` Playwright specs), verified status with log dates, proposed acceptance suite mapped to [02_FEATURE_CATALOG.md](./02_FEATURE_CATALOG.md), and synthetic test-data scenarios.

---

## 1. Existing Test Inventory & Historical Status (From Disk & Logs)

*(Rules: Skipped is not passed. Results cite exact dates from `AGENT_LOG.md` and `docs/` reports; suites not re-run in the latest learning batch retain their historical dates.)*

### 1.1 External Learning & Course Discovery Suites (Latest Logged: `2026-11-27`)

| Test Suite | Intent & Coverage | Latest Recorded Result & Date |
| :--- | :--- | :--- |
| `scripts/test_learning_workflow.mjs` | Checklists, reviewed import, free/paid creds, saved jobs, resume gap, linked creds, preview+confirm resume insertion, replay, owner export, zero internal certs, suspension hiding, R2/R3 tie-breaking | **SQLite `16/16` Passed** (`2026-11-27`, verified in this session + R3 report); **PG `16/16` Passed** (`2026-11-27`, `LEARNING_RECOMMENDATIONS_R3.md`) |
| `scripts/test_learning_catalogs.mjs` | R1/R2 adapters (Microsoft, Python, SWAYAM, NPTEL, AICTE, Saylor, Skillshop, SkillsBuild, Cognitive Class, OCW, web.dev, FSO, HF), robots rules, SSRF, backoff, retries, 7 fee classes | **SQLite `17/17` Passed** (`2026-11-27`); **PG `17/17` Passed** (`2026-11-27`, R3 report) |
| `scripts/test_learning_discovery.mjs` | All 12 learning tables DDL, lease locks, cursor resume, canonical moves, 7 fee classes, market/expiry guards, retry cap, owner tracking & deletion | **SQLite `23/23` Passed** (`2026-11-27`); **PG `24/24` Passed** (`2026-11-27`, R3 report) |
| `scripts/test_learning_recommendations_r3.mjs` | R3 profile 4-way provenance, weighted saved jobs, prerequisite roadmap sequencing, experienced stage skipping, unset-goal guard, cache invalidation | **`6/6` Passed** (`320` items, `20` providers on SQLite `2026-11-27`; PG `6/6` Passed in R3 report) |
| `scripts/verify_certification_links.mjs --r1` | Live HTTP `HEAD` link reachability under shared `robots.txt`/pacing policy | **`263/263` URLs HTTP 200** (`2026-11-27`) |
| `scripts/test_learning_universal_r4.mjs` | Untracked R4 test script on disk (`taxonomy.ts`) | **`NOT VERIFIED`** *(Untracked WIP; not documented in `AGENT_LOG.md`)* |
| `e2e/learning.spec.ts` | Course discovery 2+9 filter toggle, saved searches, R1/R3 views, tracking & confirmed resume insertion, retired `/api/certificates` `410` & `/skills/certificate` `404`, admin `/admin/learning` resolution | **`5/5` Passed** on desktop (`2026-11-27`); **`20/20` Passed** across 4 viewports (`LEARNING_RECOMMENDATIONS_R3.md`, `2026-11-27`) |

### 1.2 Core Platform, Security, ATS, Templates & Career Suites

| Test Suite | Intent & Coverage | Recorded Result & Date |
| :--- | :--- | :--- |
| `scripts/test_postgres_parity_validation.mjs` | `?→$n`, literal `?`, `INSERT OR IGNORE`, `ROUND(AVG)`, timestamps, savepoints, rollback, schema parity | **`10/10` Passed** (`2026-11-27` & `2026-11-18`) |
| `scripts/test_account_deletion_completeness.mjs` | Dynamic SQLite table discovery across `22` direct + `3` indirect child tables, cascade purge, control preservation, PII-scrubbed audit | **`83/83` Passed** (`2026-11-27`, `AGENT_LOG.md`) |
| `scripts/test_account_deletion_session_invalidation.mjs` | Deleted user's valid cookie returns `401` on `/api/user/my-data` and `307` on `/dashboard` | **`3/3` Passed** (`2026-11-23`, `AGENT_LOG.md`) |
| `scripts/test_deterministic_ats_scoring.mjs` | Normalization repeatability, fixed `35/25/25/15` outputs across identical inputs | **`7/7` top-level checks Passed** (`2` optional live HTTP skipped, `2026-11-27`, `AGENT_LOG.md`) |
| `scripts/audit_deterministic_ats_accuracy.mjs` | Accuracy audit across synthetic ATS fixtures | Exists on disk (`Not verified` in recent logs) |
| `scripts/test_templates_comprehensive.mjs` & `test_resume_template_validation_deep.mjs` | All 17 templates (`12` core + `5` supplementary): A4 layout, fresher/experienced/sparse/long data, ATS semantics | **`63/63` Passed** (`2026-11-27`), **`10/10` Passed** (`2026-11-18`) |
| `scripts/test_phase1_database_and_versioning.mjs`, `test_resume_versions_flow.mjs`, `test_versions_api_http.mjs` | Monotonic versioning, duplicate check, pre-restore checkpoint, concurrent writes, owner isolation | **`24/24` Passed** (`2026-11-27`, `AGENT_LOG.md`) |
| `scripts/test_career_path_security.mjs` | Onboarding, My Data, export, unset goal, upload limits, cross-user `401`/`404` isolation | **`5/5` Passed** (`2026-11-27`, `AGENT_LOG.md`) |
| `scripts/test_proctoring_auth_regression.mjs` | Consent gate, active-only preview (`403`), owner checks, signaling auth | **`13/13` Passed** (`2026-11-27`, `AGENT_LOG.md`) |
| `scripts/run_live_e2e_isolated.mjs` (7 Suites) | Suites: (1) Auth/Privilege `24/24`, (2) P0/P1 Fixes `34/34`, (3) Admin Security `22/22`, (4) Student Journey `17/17`, (5) AI Project Mentor `24/24`, (6) Career Copilot `31/31`, (7) Legacy/Additional `13/13` | **`165/165` Passed** (`2026-11-18`, `AGENT_LOG.md` — historical before late-Nov UI/learning changes) |
| `scripts/test_chat_assistant_grounding.mjs` & `test_centralized_prompts.mjs` & `test_gemini_service_resilience.mjs` | Context grounding, skill hierarchy, company/goal guards, out-of-scope refusal, XML escaping, Gemini 503/429 failover | **`18/18`**, **`7/7`**, **`10/10` Passed** (`2026-11-18`, `AGENT_LOG.md`) |
| `scripts/test_career_intelligence_engine.mjs`, `test_ai_project_coach.mjs`, `test_unified_student_context.mjs` | Readiness weights, curated project fallback, Day-1 zero state | **`6/6`**, **`6/6`**, **`61/61` Passed** (`2026-11-18`, `AGENT_LOG.md`) |
| `scripts/test_job_platform_regression.mjs`, `test_job_search_spelling_tolerance.mjs`, `test_job_tailoring_workflow.mjs`, `test_naukri_cooldown.mjs` | Job providers, typo tolerance, ranking, tailoring `422` & preservation, Naukri `406` breaker | **`32/32`**, **`21/21`**, **`10/10` Passed** (historical `2026-11-07/18`) |
| `scripts/test_resume_document_validation.mjs`, `test_resume_improver_preservation.mjs`, `test_resume_comparison_view.mjs`, `test_ats_explainability_feature.mjs` | Rejects invoices/certs (`422`), bullet fact preservation, diff view, ATS explainability | **`17/17`**, **`7/7`**, **`5/5` Passed** (`2026-11-07/19`) |
| `scripts/test_accessibility_core_journeys.mjs` & `test_mobile_responsiveness_audit.mjs` | WCAG 2.1 AA across 10 journeys, 8 breakpoints (`320–1280px`), `0px` horizontal overflow | **`27/27`**, **`22/22` Passed** (`2026-11-18`, `AGENT_LOG.md`) |
| `scripts/test_db_security_gate.mjs`, `test_session_secret_security.mjs`, `test_serverless_session_and_isolation.mjs`, `test_proxy_security_and_headers.mjs` | W1–W5 prod blockers, fail-closed `>=32` secrets, cross-user isolation, headers | **`25/25`**, **`23/23`**, **`23/23`**, **`16/16` Passed** (historical `2026-11-07`) |
| `scripts/test_companion_motion.mjs` & `test_companion_pixels.mjs` | Robot gait phase, clamping, nearest-neighbor pixel canvas | **`26/26`**, **`7/7` Passed** (`2026-11-25`) |
| **Playwright Public Suite (`npm run test:e2e:public`)** | `landing`, `public-routes`, `ats-analyzer`, `jobs`, `theme`, `responsive-navigation` across 4 viewports | **`52/52` Passed** (`2026-11-26`, `AGENT_LOG.md`) |
| **Playwright Reference Recreation & Full Browser** | `reference-recreation`, public, `authenticated`, `builder`, `career-workflow` (4 viewports) | **`89 Passed, 3 Intentional Viewport Skips`** (`2026-11-24`, `REFERENCE_RECREATION_RESULTS.md`) |

*(Note: `test_cross_user_resume_delete.mjs` referenced in `MASTER_PROMPT.md` does not exist on disk — `AGENT_LOG.md` 2026-11-23.)*

---

## 2. Acceptance Test Suite Mapping for the New Project

Every feature in [02_FEATURE_CATALOG.md](./02_FEATURE_CATALOG.md) maps to an automated gate:

1. **Auth, Session & Rate Limit Gate:** Fail-closed startup test (`< 32` chars secret throws), login timing/generic error (`401`), DB-backed rate limit persistence across worker restart, anonymous ATS limit keyed on IP (cookie rotation does not bypass limit), admin RBAC (`USER` hitting `/api/admin/*` gets `401`).
2. **Multi-Tenant Isolation Gate (`404` Rule):** Every user-owned resource (`resumes`, `resume_versions`, `resume_analyses`, `assessments`, `proctoring/frame`, `guided_projects`, `user_interview_sessions`, `job_applications`, `user_learning_tracking`, `user_external_credentials`) tested with User A vs User B returning `404` (not `403` and zero leaked payloads).
3. **ATS Determinism, Validation & Accuracy Gate:** Repeatability (`100%` identical scores on normalized text), `422` rejection on invoice/certificate/assignment/report/legal PDFs, holdout accuracy assertions for B1 improvements (standalone headings, real metrics excluding years, anti-stuffing discount, fresher fairness, non-software domains).
4. **AI Anti-Fabrication & Fallback Gate:** Run `analyze`, `improve`, `tailor`, `match`, `projects`, `interview`, and `chat` with `GEMINI_API_KEY` empty AND mocked `503`/`429`: assert zero crash, zero invented metrics/employers, XML-injection payloads neutralized, out-of-scope chat declined.
5. **External Learning Compliance & Resume Insertion Gate:** Verify 7 offer classifications, `<= 90d` expiry, `robots.txt` + SSRF IPv4/IPv6 blocks, `Saved` vs `In progress` vs `Completed` (`<= today` civil date + attestation), separate `Self-reported` credentials, idempotent single-resume confirmed insertion (never overwriting/falling back), and zero internal certificates created anywhere.
6. **Account Deletion & Data Lifecycle Gate:** Dynamically verify `0` orphaned rows across every user-linked table + `401` immediate session invalidation + PII-free audit trail + intact sibling user data.
7. **Cross-Viewport UI & Print PDF Gate:** Playwright checks at `375x812`, `390x844`, `768x1024`, `1440x900` + `prefers-reduced-motion`, `0px` horizontal overflow, hydration-safe buttons, A4 PDF print layout check.

---

## 3. Synthetic Test Data Guidelines & Required Realistic Scenarios

**Strict Rule:** Never use real people's names, emails, phones, resumes, or personal DB rows in tests or fixtures (`MASTER_PROMPT.md` Rule 5). Use `.invalid` domains (`user@example.invalid`) and clearly synthetic `"Example Candidate"` personas.

Required ATS & Career Engine scenarios (`MASTER_PROMPT.md` B1 + `LEARNING_RECOMMENDATIONS_R3.md`):
1. **Fresher (`CS B.Tech`, `0` full-time experience):** Education, 2 academic projects, internship/skills → must **not** be unfairly penalized on Section completeness; Career R3 roadmap starts from missing stage foundations.
2. **Experienced Candidate (`4+ years`, assessed Python/Linux/Networking):** Must automatically skip beginner networking/Linux roadmap stages and prioritize advanced/certification tracks.
3. **Wrong-Role Candidate (e.g., Digital Marketer applying to Senior Kubernetes SRE JD):** Must accurately score low keyword/domain match and trigger role-mismatch alert without inventing tech skills.
4. **Keyword-Stuffed Resume (skills section crammed with `30` keywords absent from bullets):** Evidence-consistency anti-stuffing discount must ensure stuffed resume never outscores grounded baseline.
5. **Sparse / Minimal Resume (no target role, minimal bullets):** Must omit target-job gap claims, avoid guessing `"Software Engineer"`, and produce honest missing-section alerts.
6. **Non-Software Roles (Financial Analyst, Mechanical Engineer, HR Generalist, UI/UX Designer):** Must detect domain terms (`DCF`, `CAD/SolidWorks`, `SHRM/HRIS`, `Figma`) rather than collapsing to `0` due to software-only keyword lists.

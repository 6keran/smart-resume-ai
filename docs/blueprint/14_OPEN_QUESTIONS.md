# 14 — Open Questions, Conflicts and Assumptions

**Document Status:** Complete (Batch B6)  
**Purpose:** Lists everything marked `NOT VERIFIED` during this read-only blueprint extraction, observed conflicts between legacy documentation and actual files on disk, assumptions applied, and concrete decisions required from the project owner before building the new system.

---

## 1. Items Marked `NOT VERIFIED`

| Item | Reason Not Verified | Source / Context |
| :--- | :--- | :--- |
| **Remote Neon PostgreSQL Production / Staging State** | Strict read-only rule forbids accessing `.env` or connecting to remote Neon databases. Whether the `20261112`, `20261126`, and `20261127` migrations have been applied to staging/prod Neon is unknown. | `MASTER_PROMPT.md` Rule 2, `docs/LEARNING_PROGRESS.md` |
| **Live External Course Discovery Full Run (`verify_certification_links.mjs` without `--r1`)** | Only `--r1` (`263/263` HTTP 200) + Simplilearn (`18/18` HTTP 200) were verified in recent runs; Simplilearn and R2/pilot sources beyond `--r1` have varying external network timings. | `scripts/verify_certification_links.mjs`, `AGENT_LOG.md` |
| **Untracked R4 Learning WIP Files** | `src/lib/learning/taxonomy.ts` and `scripts/test_learning_universal_r4.mjs` exist on disk as untracked files without any corresponding `AGENT_LOG.md` entry or verified pass log. | `git status` (`2026-11-27`) |
| **Live Gemini API End-to-End Output Quality** | Local test harnesses (`e2e/`, `test_learning_*.mjs`) ran with `GEMINI_API_KEY` unset (deterministic fallback path). Live `gemini-3.5-flash` responses & JSON compliance rates are not verified in this session (`Not verified: no live Gemini API calls run`). | `e2e/gemini-live.spec.ts`, `AGENT_LOG.md` |
| **Non-Chromium Browsers & Physical Devices** | Playwright E2E covers Chromium only (`desktop`, `tablet`, `mobile`). Safari/WebKit, Firefox, iOS Safari print dialogs, and native screen readers (NVDA/VoiceOver) were not verified in logged runs. | `docs/REFERENCE_RECREATION_RESULTS.md`, `docs/LEARNING_PROGRESS.md` |
| **Full Non-Learning Regression Suite Currency (`2026-11-18` vs `2026-11-27`)** | Learning (`R1–R3`), build, lint, `tsc`, and PG parity tests passed on `2026-11-27`; older `run_live_e2e_isolated.mjs` (`165/165`) and accessibility/mobile audits (`2026-11-18`) predate the `2026-11-23–27` landing, companion, and learning changes. | `AGENT_LOG.md` |
| **Audit Script & Missing Test File** | `scripts/audit_deterministic_ats_accuracy.mjs` exists without a logged pass count in recent `AGENT_LOG.md`; `scripts/test_cross_user_resume_delete.mjs` named in `MASTER_PROMPT.md` is absent from disk. | `AGENT_LOG.md` (`2026-11-23`), `MASTER_PROMPT.md` § 5 |
| **Production Brand Logo Trademark Clearances** | `public/logos/providers/*` (`19` assets) were sourced from public publisher domains, but formal trademark/brand usage permissions for a distinct commercial deployment are unverified. | `src/lib/learning/providerLogos.ts` |

---

## 2. Conflicts Found Between Old Docs and Code on Disk

1. **Template Count (`12` vs `17`):**
   - `MASTER_PROMPT.md` § 1, `CODEX_LANDING_PROMPT.md`, and `docs/DESIGN.md` repeatedly cite **`12` resume templates**.
   - Actual `RESUME_TEMPLATES` in `src/lib/templates.ts` exports **`17`** canonical entries (`12` primary + `5` supplementary), plus `6` aliases in `normalizeTemplateId`. (`AGENT_LOG.md`, 2026-11-23, confirmed `Numbers.tsx` derives `17` dynamically.)
2. **Core Database Table Count (`31` vs `32` vs `44`):**
   - `SMART_RESUME_AI_COMPLETE_PROJECT_AUDIT.md`, `docs/production_setup.md`, and `test_postgres_parity_validation.mjs` reference **`31` tables**.
   - Actual `src/server/db/index.ts` & `scripts/init_postgres_schema.mjs` create **`32` core tables** (including `user_roadmap_progress`) + **`12` external learning tables** = **`44` tables total** (`verify_postgres_schema.mjs`).
3. **Gemini Model Versions (`2.5-flash` vs `3.5-flash`):**
   - `SMART_RESUME_AI_COMPLETE_PROJECT_AUDIT.md:242` cites `gemini-2.5-flash` / `gemini-2.5-flash-lite`.
   - `src/server/services/gemini.ts:68–73` and `.env.example` specify `gemini-3.5-flash`, `gemini-3.5-flash-lite`, and `gemini-flash-latest`.
4. **Legacy Certificate Retirement State (Old Phase 0 Audits vs Disk):**
   - `docs/LEARNING_PHASE_0_AUDIT.md` & `docs/LEGACY_CERTIFICATE_IMPACT.md` describe open ownership bugs in `submitAssessmentAttempt`, active `certificates` DB inserts, client `sra_certs` writes, public `/api/certificates` holder leaks, and `2024` default dates in `builder/page.tsx`.
   - **Direct inspection on disk (`2026-11-27`) proves those fixes are ALREADY applied:** `gradeOwnedAssessment` checks ownership first and inserts **0** certificates; `CareerContext.tsx` dropped `sra_certs`; `/api/certificates` returns `410`; `/skills/certificate/[id]` returns `404`; `/dashboard/certificates` redirects; `builder/page.tsx:4004` initializes `date: ''`. *(Residual legacy wording only remains in parts of `getUserDashboardData` / `CareerReadinessHUD`.)*
5. **Palette & Visual Direction Conflicts (`DESIGN.md` vs `REFERENCE_RECREATION.md`):**
   - `MASTER_PROMPT.md` § 3 specifies `#F6F7F9` + `#3157C8`; `docs/DESIGN.md` specifies `#ffffff`/`#f5f5f7` + `#0071e3`; `docs/REFERENCE_RECREATION.md` implemented `#f7f6f2` paper + `#2211ff` violet + Newsreader italic serif. (Free to unify cleanly in the new UI.)
6. **External Certification Scraping (`CODEX_CERTIFICATIONS_PROMPT.md` vs `LEARNING_DISCOVERY_R2.md`):**
   - `CODEX_CERTIFICATIONS_PROMPT.md:50` states *"FORBIDDEN: scraping provider sites"*, whereas `COURSE_DISCOVERY_DESIGN.md:85` and `LEARNING_DISCOVERY_R2.md` document an approved policy shift permitting compliant `robots.txt`/ToS-checked catalog discovery on explicit opt-in public sources while strictly barring ToS-restricted sites (`Coursera`, `edX`, `SIDH`, automated `Simplilearn`).

---

## 3. Assumptions Made

1. **Application Scope for New Project:** Assumed the new project will drop removed (`Application Assistant`) and retired (`internal certificate issuance/verification`) features permanently, while adopting `MASTER_PROMPT.md` B1 ATS fixes and C1–C3 security upgrades from Day 1.
2. **PostgreSQL Primary Database:** Assumed the new project will run PostgreSQL across local development and production (via container/Neon) rather than maintaining a dual SQLite regex-translation layer.
3. **Auth Password Minimum:** Assumed raising the registration password minimum from `6` to `8+` (or `12+`) characters is acceptable unless backward compatibility with existing short dev test passwords is required.

---

## 4. Decisions Needed from Project Owner

1. **Internal Skills Assessments & Camera Proctoring (`Slice S11`):** Keep MCQ skill assessments + camera proctoring in the new build (rebuilding frame storage cleanly in DB/object store/WebRTC), simplify to unproctored practice quizzes, or drop assessments altogether to focus purely on `Resume + ATS + Learning + Jobs + Coach`?
2. **Job Search Scraping Providers (`LinkedIn` & `Naukri`):** Continue maintaining unauthenticated HTML scraping alongside `Adzuna` & `Jooble` (with DB-backed circuit breakers & legal/ToS acceptance), or switch exclusively to paid/licensed job APIs?
3. **Course Provider Brand Logos:** Obtain written/guideline clearance per provider (`20` providers) in the new app, or display clean trademark-safe text & generated initials badges (`CODEX_CERTIFICATIONS_PROMPT.md` default)?
4. **Target Visual Design System:** Standardize the new UI on the clean `#ffffff / #f5f5f7 / #0071e3` `DESIGN.md` tokens, the `#f7f6f2 / #2211ff` editorial style, or a completely new brand system?
5. **AI Chat Persistence & Data Retention (`D3`):** Confirm maximum chat retention window (e.g., `90 days` or `50` sessions per user) and whether chat transcripts appear in user JSON exports.
6. **Self-Service Account Deletion:** Confirm adding a self-service `"Delete My Account"` action for students in `/dashboard/my-data` (currently admin-only via `/admin/users/[id]`).
7. **Target Tech Stack for Rebuild:** Confirm whether the new project stays Next.js App Router + PostgreSQL + Drizzle/Prisma or adopts a different frontend/backend stack.

# Executive Summary — Smart Resume AI Blueprint

**Document Status:** Complete (Batch B6)  
**Prepared From:** Read-only inspection of `D:\projects\builder-github` (`49` pages, `74` API routes, `44` tables, `18` feature modules)

---

## 1. What the Product Is

**Smart Resume AI** is an integrated career-acceleration workspace designed for **students, fresh graduates, and active job seekers**. Its core value is uniting the full job-search loop under one shared **Unified Student Context**:

```text
Profile & Goal ─► Skill-Gap Analysis ─► Verified External Courses & Projects ─► Resume Builder (A4 PDF) ─► Deterministic ATS Audit ─► Fact-Preserving AI Tailoring ─► Job Search & Manual Tracking ─► Mock Interview & Career Copilot
```

Unlike generic AI resume wrappers, Smart Resume AI enforces strict honesty boundaries:
- **Deterministic Numeric ATS Scores (`35/25/25/15`):** AI never chooses or alters numeric scores.
- **Zero Fabrication:** AI rewrites, project bullets, and chatbot coaching cannot invent employers, skills, degrees, or unprovided metrics.
- **No Fake Certificates:** The platform recommends **external** courses and certifications (`320` verified offerings across `20` providers), separates `Saved` / `In progress` / `Completed`, labels user-attested awards `"Self-reported"`, and **never** generates internal certificates or auto-applies to jobs.

---

## 2. What Is Solid vs. What Is Weak

### Solid Foundations (`Keep & Reuse Conceptually`)
1. **External Learning Discovery & R3 Career Engine (`R0–R3`):** Strict `12`-table relational schema (`FOREIGN KEY`, `CHECK`, `UNIQUE`), SSRF-safe & `robots.txt`-compliant catalog adapters, 7-class cost/credential classification (`90`-day freshness), profile 4-way skill provenance, prerequisite-aware roadmaps, and transactional single-resume preview+confirmation.
2. **Centralized Prompt & Fallback Architecture:** `9` modular prompt builders (`src/server/prompts/`) with XML `<untrusted_*>` injection boundaries, strict Rule 16 anti-fabrication directives, and deterministic offline fallbacks across every AI capability.
3. **Non-Resume Validation & Resume Versioning:** `422` validation gate rejecting invoices, assignments, and certificates; monotonic `resume_versions` with deduplication and pre-restore checkpoints; crisp DIN A4 print CSS (`window.print()`).
4. **Fail-Closed Auth & Account Deletion Completeness:** Separate user/admin `HMAC-SHA256` session secrets (`>= 32` chars in prod), CSRF origin checks, and transactional `deleteUserAndData` cascade covering all user-linked tables.

### Weaknesses & Technical Debt (`Fix in the New Build`)
1. **In-Memory Serverless State:** Auth, anonymous ATS, job search, and AI chat rate limiters (`rateLimit.ts`, `chatSafety.ts`), job cooldowns (`naukriCooldown.ts`), and proctoring video frames (`saveLiveStreamFrame`) live in process-local `Map` objects that fail across serverless instances.
2. **Cookie-First Anonymous ATS Bypass & Handler Auth Gaps:** Anonymous ATS rate limiting checks `sra_visitor_id` cookie before IP; `7` proxy-protected routes (`resume/improve`, `tailor`, `job/match`, `jobs/*`) lack upfront handler-level `401` checks.
3. **ATS Engine Heuristic Flaws (`Task B1`):** Current `deterministicAtsEngine.ts` uses substring section matching, counts years as metrics (`\b\d{2,}\b`), double-counts sections inside `formattingScore`, relies on `/\+?\d{3}/` for contact detection, and lacks non-software domain depth.
4. **Dual-Database Drift & Missing Core Foreign Keys:** Maintaining parallel SQLite DDL + PostgreSQL DDL (`index.ts` vs `init_postgres_schema.mjs`) caused schema/seed drift and left `32` core tables without SQL foreign-key cascades.
5. **UI / Navigation Fragmentation:** Overlapping standalone tool sidebar vs dashboard sidebar and residual legacy wording on a few secondary surfaces.

---

## 3. What to Keep vs. What to Change

| Category | **MUST KEEP** | **FREE / RECOMMENDED TO CHANGE** |
| :--- | :--- | :--- |
| **Core Engines** | Deterministic ATS (`35/25/25/15`), `422` document gate, Unified Student Context, R3 learning matching & 7 fee classes, Rule 16 anti-fabrication + offline fallbacks. | Fix all 6 B1 ATS heuristic bugs; expand keyword taxonomy beyond software; add DB-backed full-text search for >1k courses. |
| **Data & Auth** | Fail-closed `>=32` char secrets, separate admin/user RBAC, `404` on cross-tenant access, atomic versioning, `ON DELETE CASCADE` full deletion. | Standardize on **PostgreSQL-only** with a single migration tool; move rate limits, job cooldowns & chat history (`D3`) into DB/Redis; add strict CSP & `/api/health`. |
| **Product Scope** | External-only courses/certs, manual application confirmation, unset-role `"Set your goal"` honesty. | Keep Application Assistant & internal certificates permanently **excluded**; decide whether to drop or isolate maintenance-mode Skills/Proctoring (`S11`). |
| **UI & UX** | Real empty/loading/error states, WCAG 2.1 AA, `0px` horizontal overflow, A4 selectable PDF, zero fake stats/logos. | Unify navigation into 5 clean groups (`Home`, `Resume`, `Check`, `Jobs`, `Grow`); apply a clean new visual theme & modern component library; confirm provider logo trademark rights. |

---

## 4. Top 10 Risks for the New Project

1. **Serverless Abuse / Bypass:** Launching without persistent IP-first rate limiting exposes AI/scraping endpoints to automated cost drain.
2. **ATS Score Credibility Loss:** Replicating the existing heuristic bugs (counting `"2024"` as metrics, weak keyword-stuffing checks) undermines trust.
3. **AI Hallucination Regression:** Omitting XML escaping or Rule 16 constraints allows prompt injection or fabricated resume claims.
4. **Job Scraper Blocking:** LinkedIn (`429/999`) and Naukri (`406`) blocks can silently break job search without persistent cooldowns & commercial API keys.
5. **Trademark / Scraping Compliance:** Reusing `public/logos/providers/*` or crawling ToS-restricted sites (`Coursera`, `edX`, `SIDH`) without clearance creates legal exposure.
6. **Silent Cross-Tenant Leakage:** Relying solely on edge middleware without upfront handler-level ownership checks (`404`).
7. **Orphaned User PII:** Missing SQL foreign keys or retaining free-text PII in feedback/audit logs breaks deletion compliance.
8. **Accidental Internal Certificate Revival:** Confusing internal assessment scores with external certifications violates settled product policy.
9. **Dual-Schema Divergence:** Maintaining two hand-written DDLs recreates migration failures (already seen with `job_applications` nullable mismatches).
10. **Remote Database Incidents:** Running unguarded schema/seed scripts without environment safety gates (`W1–W5` checks) risks production data.

---

## 5. Recommended Path Forward

1. **Review Open Decisions (`14_OPEN_QUESTIONS.md`):** Confirm PostgreSQL-only stack, fate of Skills/Proctoring (`S11`), job API keys, and brand logo strategy.
2. **Execute MVP Slices `S0 → S7 + S9–S10 + S12` (`12_BUILD_PLAN_FOR_NEW_PROJECT.md`):** Prioritize Foundation/Auth (`S0`), Profile/Deletion (`S1`), B1-Hardened ATS Engine (`S3`), and Builder/A4 PDF (`S2`) in Week 1–2.
3. **Verify Every Slice Against Synthetic Holdout Fixtures (`10_TEST_AND_ACCEPTANCE.md`):** Gate every merge on cross-user `404` checks, zero-fabrication AI fallback tests, A4 print fidelity, and 4-viewport responsive passes.

# 08 — Non-Functional Requirements and Architecture

**Document Status:** Complete (Batch B4)  
**Scope:** Current architecture rationale, security/privacy/performance/accessibility/SEO/observability/backup/deployment/configuration/dependency/testing standards, and Definition of Done for the new build.

---

## 1. Current Architecture & Rationale

Smart Resume AI runs as a **monolithic Next.js 16 App Router full-stack web application** deployed to Vercel Serverless Functions + Edge Proxy (`src/proxy.ts`), backed by **SQLite (`node:sqlite`)** for zero-config local development and **Neon Serverless PostgreSQL (`pg.Pool`)** for staging/production.

```text
Client Browser (React 19, Tailwind v4, Print A4 PDF)
      │
      ▼
Edge Middleware / Proxy (src/proxy.ts)
  ├── HMAC-SHA256 Session Signature Verification (Web Crypto)
  ├── Origin === Host CSRF Verification on Mutating Methods
  └── Rate Limiting (Currently In-Memory -> MUST BE DB/REDIS IN NEW BUILD)
      │
      ├──► App Router SSR Pages (49 pages)
      └──► API Route Handlers (74 endpoints)
             ├── Auth & Ownership Guards
             ├── Server Services (Deterministic ATS, Career Engine, Learning R3, Job Search, Gemini Wrapper)
             └── Database Adapter (src/server/db/adapter.ts)
                   ├── Local: SQLite (DatabaseSync, WAL + Foreign Keys ON)
                   └── Cloud: PostgreSQL (pg.Pool, SSL required, SAVEPOINT support)
```

### Why This Architecture Was Chosen
- **Zero Headless Browser Overhead:** Generating A4 PDFs via browser print (`@page { size: A4; margin: 0; }`) avoids heavy Puppeteer/Chromium lambdas.
- **Stateless Serverless Auth:** Signed HMAC cookies avoid shared session Redis lookups on every navigation while supporting DB revocation checks for administrators.
- **Dual-Engine Resilience:** Wrapping SQLite and PostgreSQL behind one async `DatabaseClient` allows deterministic local sandboxes (`< 1ms` queries) and Neon staging parity.
- **Weakness to Improve in New Build:** Maintaining SQLite-first raw SQL with regex translation (`toPostgresSql()`) caused schema/seed drift (`courses`, `job_applications` nullable mismatches). The new project should use **PostgreSQL everywhere (with containerized local PG for tests) or a single typed migration/ORM source** while preserving all transaction/savepoint guarantees.

---

## 2. Security Requirements

| Domain | Current Baseline | Required Standard for New Project |
| :--- | :--- | :--- |
| **Authentication & Passwords** | `scrypt` + 16-byte random salt (`db/index.ts`). Fail-closed boot check (`>= 32` chars secret in `src/instrumentation.ts`). | `Argon2id` or `scrypt` (`>= 8` or `12` char minimum password length—raise from current `6`). Separate user vs admin secrets (`SESSION_SECRET` vs `ADMIN_SESSION_SECRET`). |
| **Authorization & Ownership** | `proxy.ts` gates routes; user APIs use `getUserFromRequest`; admin uses `verifyAdminTokenAsync`. Some routes (`resume/improve`, `tailor`, `job/match`, `jobs/*`) lack upfront handler auth. | **Zero-Trust Handler Auth:** Every protected route validates actor & role inside the handler itself (never rely on middleware alone). Cross-tenant resource lookups **MUST return `404` (not `403`)** to prevent ID enumeration (`MASTER_PROMPT.md` Task C3). Always use `verifyAdminTokenAsync` (check DB revocation). |
| **Session & Cookies** | `HttpOnly`, `SameSite=lax`, `Secure` in prod, `7d` TTL, `HMAC-SHA256`, `60s` clock skew. | Same + explicit session rotation on privilege change / password update. |
| **Rate Limiting (Serverless)** | Process-local `Map` in `rateLimit.ts`, `chatSafety.ts`, `jobs/search` (broken across serverless instances; anonymous ATS keys on cookie before IP). | **Persistent DB or Redis-backed sliding window** (`MASTER_PROMPT.md` Task C1). Key anonymous limits on verified client **IP first** (trust `x-forwarded-for` only behind trusted proxy). |
| **Upload Safety** | `10 MB` cap, in-memory buffer only, magic-byte validation (`%PDF-`, `PK\x03\x04`, UTF-8). | Keep strict `10 MB` cap, magic-byte validation, zero disk persistence, PDF text extraction timeout/memory bounds. |
| **SSRF Protection** | `learning_public_http.mjs` blocks private IPv4/IPv6 ranges, enforces HTTPS allowlists & redirect validation; user `credential_url` never fetched by server. | Mandatory DNS/IP resolution validation before outbound HTTP in workers; deny `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`; never fetch user-supplied URLs. |
| **XSS, CSRF & Security Headers** | `next.config.ts` sets `HSTS` (`63072000s`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`. `proxy.ts` enforces `Origin === Host`. **CSP missing.** | Keep all headers + deploy **Content-Security-Policy (CSP)** (`Report-Only` first, then enforced). Enforce `https://` protocol checks on all external/user URLs before rendering `<a href>`. |
| **Database Safety Gate** | `scripts/dbSecurityGate.mjs` (W1–W5) blocks `prod/production/main/master/primary/live` keywords and requires `APPROVED_STAGING_HOST` + staging flags. | Preserve mandatory environment confirmation guards on migration/seed CLIs. |

---

## 3. Privacy & Data Protection Requirements

1. **Data Minimization & PII Isolation:** Do not store raw uploaded resume binaries (`PDF`/`DOCX`)—extract text in memory only.
2. **Proctoring Consent & Ephemerality:** Live camera streams require explicit `consent_given = true`; admin preview blocked (`403`) once assessment ends. Store transient frames in bounded short-TTL encrypted store (not in-memory `Map`) and purge on completion.
3. **Right to Access, Export & Erasure:**
   - Complete machine-readable JSON export (`GET /api/user/my-data/export`).
   - Clear Career Goals/Roadmaps separately from Resumes/Assessments (`CLEAR` confirmation).
   - Full Account Deletion: Enforce `ON DELETE CASCADE` across all user-owned & indirect child tables, anonymize `visitors`, redact PII in `feedback` & `audit_events` descriptions (`deletedUserId` opaque ID only), and immediately invalidate active sessions.
4. **No Cross-Tenant Leakage to External AI or Course Providers:** Never transmit user resumes or profile data to course providers or unauthorized endpoints; escape untrusted text before LLM interpolation (`escapeXmlData`).

---

## 4. Performance, Accessibility & SEO

- **Performance Targets (`docs/STAGING_ACCEPTANCE_SIGNOFF_REPORT.md`, `LEARNING_RECOMMENDATIONS_R3.md`):**
  - Deterministic ATS Engine: `< 50 ms` execution (observed).
  - R3 Career Recommendation Plan (`320` items): `< 10 ms` cold / `< 2 ms` warm with fingerprinted cache on SQLite; `< 20 ms` on PostgreSQL (`LEARNING_RECOMMENDATIONS_R3.md`). Scale larger catalogs (`> 1,000` items) with SQL full-text / indexed pagination rather than full in-memory scanning.
  - Database queries (dashboard): `< 50 ms` p95 (`benchmark_dashboard_query.mjs`).
  - Frontend lazy-loading: Keep heavy floating widgets (AI Assistant) lazy-loaded without losing queued clicks (`AGENT_LOG.md`, 2026-11-25).
- **Accessibility:** Strict `WCAG 2.1 AA` (`>= 4.5:1` text contrast, `>= 3:1` controls, full keyboard traversal, focus trapping in drawers/modals, `aria-live="polite"`, `prefers-reduced-motion`, `44px` mobile targets).
- **SEO:** Meaningful `<title>` and meta descriptions on public pages (`/`, `/ats-score`, `/analyzer`, `/faq`, `/privacy`, `/terms`), single `<h1>`, semantic landmarks, `noindex` / auth-protection on user dashboards and admin routes.

---

## 5. Observability, Backups & Operations

- **PII-Safe Logging:** Never log `.env` values, session tokens, passwords, raw resumes, or full user emails in server logs or operational telemetry.
- **Health Endpoint (`PLANNED BUT NOT BUILT` — Task E2):** Add `GET /api/health` checking DB reachability without exposing secrets or stack traces.
- **Backup & Recovery (`docs/production_setup.md`, `docs/rollback_guide.md`):**
  - Cloud PostgreSQL (Neon): Point-in-Time Recovery (PITR) + daily snapshots, branch recovery prior to destructive migrations, **additive-only schema migrations** (`CREATE TABLE IF NOT EXISTS`, nullable new columns) so code rollbacks stay compatible.
  - SQLite (self-hosted): Pre-deploy filesystem snapshot backups with service stop/restore runbook.
- **Environments:** Local (`SQLite` + optional local PG container), Staging (isolated Neon branch + Vercel Preview), Production (managed Neon pooled URI `-pooler` with `?sslmode=require` & `PG_MAX_CONNECTIONS`).

---

## 6. Configuration Management — Environment Variable Names Only

*(Strictly variable names and purposes from code inspection; zero values or `.env` contents read.)*

| Variable Name | Purpose & Where Used | Required in Prod |
| :--- | :--- | :--- |
| `SESSION_SECRET` | Primary HMAC-SHA256 signing key for user sessions (`>= 32` chars). | Yes (or `ADMIN_SESSION_SECRET`) |
| `ADMIN_SESSION_SECRET` | Dedicated HMAC-SHA256 signing key for admin sessions (`>= 32` chars). | **Yes** (boot fails closed if missing) |
| `NODE_ENV` | Runtime mode (`development` / `production` / `test`). | Yes |
| `VERCEL` | Platform runtime detection flag (`instrumentation.ts`, `sessionAuth.ts`). | Auto-set by host |
| `DB_PROVIDER` | Selects `'sqlite'` or `'postgres'` (`adapter.ts`). | Yes (`postgres` in cloud) |
| `DATABASE_URL` | Primary PostgreSQL pooled connection URI (`?sslmode=require`). | Yes (in `postgres` mode) |
| `POSTGRES_URL` | Alternate PostgreSQL connection URI fallback. | Optional fallback |
| `NEON_DATABASE_URL` | Optional Neon CLI connection URI. | Optional |
| `PG_MAX_CONNECTIONS` | Pool max connections per serverless instance. | Optional |
| `FORCE_POSTGRES` | Overrides test fallback to force PostgreSQL adapter. | No (testing only) |
| `SQLITE_PATH` | Explicit SQLite DB file path override (`adapter.ts`, test sandboxes). | Local/testing only |
| `GEMINI_API_KEY` | Primary Google Gemini API key (`gemini.ts`, `chat/route.ts`). | Recommended (deterministic fallback if absent) |
| `GOOGLE_API_KEY` | Secondary Google AI API key fallback. | Optional |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Adzuna Jobs API credentials (`providers/adzuna.ts`). | Optional |
| `JOOBLE_API_KEY` | Jooble Jobs API key (`providers/jooble.ts`). | Optional |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Initial administrator seed credentials (`src/server/db/index.ts`). | Bootstrap only |
| `TARGET_DB_ENV`, `CONFIRM_STAGING_TARGET`, `APPROVED_STAGING_HOST`, `APPROVED_STAGING_HOSTS` | W1–W5 remote staging migration safety guards (`dbSecurityGate.mjs`). | Staging migration scripts only |
| `BASE_URL`, `STAGING_URL`, `STAGING_DB_PATH`, `LOCAL_POSTGRES_URL` | Staging verification / migration tooling targets. | Scripts only |
| `PLAYWRIGHT_TEST`, `PLAYWRIGHT_TEST_DB_PATH`, `TEST_BASE_URL`, `TEST_PORT`, `TEST_POSTGRES_URL`, `E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD`, `E2E_LIVE_GEMINI`, `E2E_GEMINI_API_KEY`, `E2E_GEMINI_TELEMETRY_PATH` | Automated test harness, sandbox isolation, and optional live Gemini telemetry. | Testing only |
| `NEXT_PHASE`, `NEXT_RUNTIME`, `NEXT_TELEMETRY_DISABLED`, `AWS_LAMBDA_FUNCTION_NAME` | Build/runtime framework & serverless environment flags. | Runtime internal |

---

## 7. Dependency Policy, Test Strategy & Definition of Done

- **Dependency Policy:** Minimal runtime footprint (`package.json`: `16` runtime deps); verify active licensing & security advisories (`npm audit`) before adding packages; no proprietary font/brand files without license; upgrade Next.js past `16.4.x` known security advisory in the new build.
- **Test Strategy:** Never copy live/dev databases in test helpers; isolate every DB suite in fresh disposable schemas; test both unit/service determinism, cross-user security (`401`/`404`), PostgreSQL constraint parity, multi-viewport Playwright (`375, 390, 768, 1366, 1440` + `prefers-reduced-motion`), and official URL verification.
- **Definition of Done (Every Feature Slice in New Project):**
  1. Static checks (`typecheck` + `lint`) exit `0`.
  2. Production build succeeds with zero SSR/hydration warnings.
  3. Upfront handler-level auth + `404` cross-tenant isolation verified by test.
  4. Schema migration & account-deletion cascade tested on PostgreSQL.
  5. Real empty, loading, error, and responsive states verified across desktop & mobile with `0px` horizontal overflow.
  6. Deterministic fallbacks verified with AI keys unset.

# Learn and certifications progress

## Certifications & Learning hub · 3 December 2026

The dashboard hub at `/dashboard/certifications` adds 11 official provider cards and instant course filters for price, topic, difficulty and credential evidence. Recommendations use the current career goal, résumé, ATS evidence and skills gaps from the existing career engine. My Learning shows per-account saves, self-reported completions, wishlist and recently viewed courses. [Feature and rollout notes](CERTIFICATIONS.md) · [Learning activity schema](../scripts/migrations/20261203_learning_activity.sql)

The isolated production build generated **90/90** pages and included the hub route and the additive migration in its deployment trace. SQLite discovery and schema checks passed **23/23**. Account-deletion checks passed **86/86**, including removal of the deleted learner’s activity and preservation of the control learner’s activity. [Build](../test-results/certifications-hub-20261203/production-build.log) · [SQLite discovery](../test-results/certifications-hub-20261203/sqlite-discovery.log) · [Deletion](../test-results/certifications-hub-20261203/account-deletion.log)

Both catalog and learning-activity scenarios passed on desktop and mobile Chromium across the focused run and the final mobile catalog rerun. The browser checks covered official links and all 11 logos, personalized results, instant filtering, persisted learning activity and account isolation. [Focused run](../test-results/certifications-hub-20261203/browser.log) · [Mobile catalog rerun](../test-results/certifications-hub-20261203/browser-mobile-final.log)

## R1 discovery expansion · 27 November 2026

**Complete locally.** The directory grew from 39 offerings across five providers to **82 across seven**. R1 indexes 16 Microsoft public beginner curricula and 26 Python Software Foundation tutorials from publisher catalogs. A separate Hugging Face adapter checks the Agents Course’s free completion certificate. In total, **79 offerings are free to learn and two have verified free external certificates**. The seven combined fee and award classes were measured on both databases. [Coverage and audit](LEARNING_DISCOVERY_R1.md) · [Database measurements](../test-results/learning-r1-20261127/coverage.json)

The three new sources share the existing job queue, source approvals and verification tables. The worker handles retries, independent source failures, incremental scans and weekly refresh. The application keeps personal tracking when an item is retired. The packaged source review and the administrator’s current approval control publication. [Operator commands and limits](CERTIFICATIONS.md#r1-live-catalog-refresh)

| R1 verification | Measured result |
| --- | --- |
| New catalog suite | **15/15** on SQLite and **15/15** on disposable PostgreSQL 16. [SQLite](../test-results/learning-r1-20261127/sqlite-catalog.log) · [PostgreSQL](../test-results/learning-r1-20261127/pg-catalog.log) |
| Affected end-to-end learning workflow | **14/14** on each database. A passing assessment still issued zero internal certificates and the historical owner export remained private. [SQLite](../test-results/learning-r1-20261127/sqlite-workflow.log) · [PostgreSQL](../test-results/learning-r1-20261127/pg-workflow.log) |
| Browser, build and link checks | **2/2** R1 Chromium cases, **91/91** pages in an isolated production build, **43/43** new and **82/82** combined official URLs reachable. [Browser](../test-results/learning-r1-20261127/r1-browser.log) · [Build](../test-results/learning-r1-20261127/r1-build.log) · [Link checks](../test-results/learning-r1-20261127/all-links.log) |
| Static checks | TypeScript, ESLint and the tracked diff whitespace check exited 0. [TypeScript](../test-results/learning-r1-20261127/tsc.log) · [Lint](../test-results/learning-r1-20261127/lint.log) |
| Course Discovery filter follow-up | Search now shows two filters by default. **More filters** opens for saved searches that use additional options. **4/4** focused browser cases passed across mobile and desktop. [Browser results](../test-results/course-discovery-filters-20261127/browser.log) |

**Next operator work.** Configure a hosted refresh schedule when deployment is approved. The investigation covers all fourteen requested provider families. Expanding the index further requires source-specific permissions or partner feeds and current evidence of pricing and award terms. Search currently filters eligible records in application memory. [Source decisions and remaining limits](LEARNING_DISCOVERY_R1.md#sources-investigated)

## Historical local release verification · 27 November 2026

The signed-in directory contains **39 reviewed offerings from five providers**. Of these, 36 are learning resources and three have documented external credentials. Hugging Face lists a free completion certificate, the Linux Foundation lists its CKA exam at USD 445, and GitHub Foundations has region-dependent pricing. GitHub remains outside both fee filters. [Provider evidence and exclusions](CERTIFICATIONS.md#indexed-sources)

| Discovery phase | State at this checkpoint |
| --- | --- |
| 0–2 · Inspection, design and foundation | Complete. The earlier R0 report covers the internal certificate dependencies and rollback. The foundation supplies the shared schema, source policy, verification evidence and discovery jobs. [R0 impact review](LEGACY_CERTIFICATE_IMPACT.md) · [Design](COURSE_DISCOVERY_DESIGN.md) |
| 3–4 · Sources and recommendations | Implemented for the five reviewed providers. Recommendations explain matches to a role gap, selected skill, owned saved job or selected résumé analysis. Both a manual job and a linked provider job were exercised on each database. |
| 5–6 · Directory, tracking and résumé | Implemented. The browser run covered fee filters, provider links, saved and in-progress states, attested completion, reviewer resolution, and preview and confirmation on one chosen résumé. [Browser cases](../e2e/learning.spec.ts) · [Screenshots](../scripts/visual-qa/certifications/INDEX.md) |
| 7 · Assessment ownership and legacy retirement | Implemented locally. Ownership precedes grading and replay. A pass records an assessed skill and adds zero internal certificates. The public JSON lookup returns 410 and the old public HTML URL returns 404. Historical records remain available through private owner export. [Workflow assertions](../scripts/test_learning_workflow.mjs) |
| 8 · Release verification | Local checks completed. The hosted migration, deployment and production refresh schedule remain operator steps. [Migration and rollback](CERTIFICATIONS.md#migration-release-and-rollback) |

| Check | Measured result |
| --- | --- |
| Learning workflow | SQLite **14/14** and local PostgreSQL 16 **14/14** groups. Tests covered saved jobs, résumé gaps, owner isolation, attestation, idempotent résumé insertion, assessment replay and private history. [SQLite](../test-results/learning-release-e586959a/verification-20261127-0812/sqlite-workflow.log) · [PostgreSQL](../test-results/learning-release-e586959a/verification-20261127-0812/pg-workflow.log) |
| Discovery and migration | SQLite **23/23** and PostgreSQL **24/24**. The additional PostgreSQL case reapplied the upgrade, preserved a provider-linked job, résumé and checklist progress, and retained a locally edited checklist title. Two initializer runs succeeded. The verifier accepted **44 tables** and their required columns and indexes. [Discovery suite](../scripts/test_learning_discovery.mjs) · [PostgreSQL output](../test-results/learning-release-e586959a/verification-20261127-0812/pg-discovery.log) · [Schema verification](../test-results/learning-release-e586959a/verification-20261127-0812/pg-verify-final.log) |
| Browser, build and links | The retained local production build generated **91/91** pages. Chromium passed **64/64** across four viewports, comprising 52 public regressions and 12 learning cases. The retained provider check recorded HTTP 200 for **39/39** official URLs. Review compared 418 application, browser, public asset and configuration files with the build copy byte for byte. [Build](../test-results/learning-release-e586959a/release-build.log) · [Browser run](../test-results/learning-release-e586959a/release-browser.log) · [URL status table](../test-results/learning-release-e586959a/link-check.log) |
| Service and static regressions | Account deletion **83/83**, career-path security **5/5**, database and résumé versioning **24/24**, templates **63/63**, deterministic ATS **7/7** top-level checks and retained proctoring authorization **13/13**. TypeScript and ESLint exited 0. Two optional ATS HTTP comparisons skipped with port 3000 free. The ATS engine hash matched the recorded fingerprint. [Service outputs](../test-results/learning-release-e586959a/verification-20261127-0812) · [Proctoring output](../test-results/learning-release-e586959a/proctor-results.log) |

The saved-job regression originally inserted a synthetic row directly. Exercising the application save function exposed PostgreSQL error `23502` for a manual job without a provider job ID. The compatibility migration makes the external ID and URL optional, preserves historical dates, and reconciles the known original interview checklist by ID. The schema verifier detects this mismatch before release. [Original failure](../test-results/learning-release-e586959a/verification-20261127-0812/pg-workflow-before.log) · [Compatibility SQL](../scripts/migrations/20261127_learning_postgres_compat.sql)

The release evidence covers Chromium and the named local suites. Live Gemini explanations, screen-reader testing, the full repository-wide browser suite, hosted database behavior and production scheduling are outside these results.

## Historical session checkpoint · 26 November 2026

**Course discovery Phases 0–2 are complete.** The offline foundation now imports a reviewed catalog snapshot, retains evidence for its claims and resumes interrupted discovery jobs. Pricing distinguishes learning access, credential charges, region and freshness. The catalog starts empty. The next phase begins with documented rights for a specific provider and access method. [Discovery design](COURSE_DISCOVERY_DESIGN.md) · [Exact migration SQL](../scripts/migrations/20261126_external_learning.sql) · [Agent log](../AGENT_LOG.md)

| Phase 2 verification | Result on 26 November 2026 |
| --- | --- |
| Synthetic discovery and migration suite | SQLite **23/23** and local PostgreSQL 16 **23/23**. Both ran the same tests for all 12 tables, named indexes, two migration applications, source review, publication, prices, retry limits, expired leases, owner constraints and course retirement. [Suite](../scripts/test_learning_discovery.mjs) |
| Application regressions | Account deletion **83/83** across 25 direct and three indirect tables. Career-path security **5/5**. Database and résumé versioning **24/24** with three migration invocations. Templates **63/63**. ATS determinism **7/7** top-level checks, with two optional HTTP comparisons skipped while port 3000 was free. |
| Static checks and packaging | TypeScript and lint exited 0. A production build of the final source in an isolated directory generated **90/90** pages. The server build traces include the migration SQL. |
| Coverage and handoff | Zero live providers or offerings indexed. Provider terms, access credentials, live prices and production scheduling remain open. Browser acceptance and deployment verification belong to later phases. The application database and legacy assessments were preserved. |

**Earlier learning and retirement work.** LEARN-1 Phase 0 and CERT-1 R0 are complete. S1 assessment ownership remains an independent decision. The earlier Phase 0 recorded the focused ATS retry (8/8), public browser suite (52/52) and three isolated SQLite suites (103/103). These are historical results. [Certification brief](CODEX_CERTIFICATIONS_PROMPT.md) · [Phase 0 evidence](LEARNING_PHASE_0_AUDIT.md#phase-0-verification-results)

| CERT-1 phase | Status on 26 November 2026 |
| --- | --- |
| R0 · Legacy certificate retirement impact | **Complete.** The source review traces grading, both code writers, public and private lookups, profile sync, exports, AI claims and historical records. It records severity, proposed behavior, preservation, before/after tests and rollback for each stage. [R0 report](LEGACY_CERTIFICATE_IMPACT.md) |
| S1 · Assessment ownership | **Next, awaiting approval.** The finished-attempt return precedes owner validation. S1 begins with a plan. [Ownership finding](LEGACY_CERTIFICATE_IMPACT.md#findings-that-determine-the-order) |
| P1–P3 · External learning | Pending. Directory planning, data and user-facing work follow S1. [Certification brief](CODEX_CERTIFICATIONS_PROMPT.md) |
| P4 · Retirement and P5 · Verification | Pending. Presentation, lookup closure and stopping issuance each require separate approval. The archive is a subsequent plan only. [Stage criteria and rollback](LEGACY_CERTIFICATE_IMPACT.md#implementation-order-acceptance-tests-and-rollback) |

R0 began on a clean working tree with port 3000 free and 39.1 GiB available on D:. TypeScript and ESLint exited 0 with zero diagnostics. All 129 report links resolved locally. The review used source only for runtime findings. It did not run application suites, query a database or check a deployed credential.

## Historical LEARN-1 checklist

These rows record the earlier learning brief and its Phase 0 audit. [Original phase scope](CODEX_LEARNING_PROMPT.md) · [Consolidated audit](../SMART_RESUME_AI_COMPLETE_PROJECT_AUDIT.md)

| Phase | Item | Status | File or evidence location |
| --- | --- | --- | --- |
| Preflight | Read the instructions and log. Check port 3000, Next.js locks, working tree and ATS fingerprint | Done | `AGENTS.md`, `MASTER_PROMPT.md`, `AGENT_LOG.md`, `docs/DESIGN.md`, `docs/CODEX_LEARNING_PROMPT.md`, `src/server/services/deterministicAtsEngine.ts` |
| Preflight | Select Phases 0–1 and take one verified source-only safety copy for the session | Done | `AGENT_LOG.md`, backup path below |
| 0 | Measure baseline checks and record the public browser failure | Done | `AGENT_LOG.md`, evidence directory below |
| 0 follow-up | Diagnose the lost first click and gate both input-mode buttons until mount | Done | `src/app/ats-score/page.tsx`, delayed-hydration evidence below |
| 0 follow-up | Verify the unchanged ATS Analyzer spec on the local application server | Done | [Individual results and screenshots](C:/Users/kiran/AppData/Local/Temp/ats-retry-phase0-fc9065c83c/INDEX.md), `e2e/ats-analyzer.spec.ts` |
| 0 | Browser/build/TypeScript/lint, templates, ATS determinism, protected-file comparison and handoff | Done | After-phase results below and `AGENT_LOG.md` |
| 0 | Account deletion completeness | Done | `scripts/test_account_deletion_completeness.mjs` · [74/74](C:/Users/kiran/AppData/Local/Temp/learn0-db-ff14e348e9c5/account-suite.txt) |
| 0 | Career-path security | Done | `scripts/test_career_path_security.mjs` · [5/5](C:/Users/kiran/AppData/Local/Temp/learn0-db-ff14e348e9c5/career-suite.txt) |
| 0 | Database and résumé versioning | Done | `scripts/test_phase1_database_and_versioning.mjs` · [24/24](C:/Users/kiran/AppData/Local/Temp/learn0-db-ff14e348e9c5/version-suite.txt) |
| 0 | Trace assessment ownership, server and browser credential writers, storage, APIs, public lookup, dashboards, exports, AI claims and retirement impact | Done | [Assessment audit](LEARNING_PHASE_0_AUDIT.md#assessment-ownership-and-grading) · [Dependency and impact map](LEARNING_PHASE_0_AUDIT.md#legacy-certificate-dependencies-and-impact) |
| 0 | Inventory catalog sources, course parity, roadmap states and the completed-only résumé boundary | Done | [Source inventory](LEARNING_PHASE_0_AUDIT.md#existing-external-references-excluded-from-verified-content) · [External recommendations and résumé gaps](LEARNING_PHASE_0_AUDIT.md#external-recommendations-and-completed-qualifications) |
| 1 | Review external recommendations, Recommended / In progress / Completed, ownership, catalog consistency, and any proposed API, page or adapter changes. Present legacy impact for a separate decision. | Not started | [Planning scope](CODEX_LEARNING_PROMPT.md) · [Audit findings](LEARNING_PHASE_0_AUDIT.md#recommended-priorities) |
| 1 | Propose defaulting test isolation to a fresh empty SQLite file and removing the fallback that copies the project database | Not started | `scripts/testDbIsolation.mjs` |
| 1 | Propose genuine external course candidates with offering-specific provider pages, dated evidence, relevance and exclusions | Not started | `src/lib/career/roleProfiles.ts`, `scripts/verify_career_links.mjs`, `docs/CODEX_LEARNING_PROMPT.md` |
| 2 | Implement only approved recommendation and progress data, adapter parity, account deletion coverage and tests | Not started | `src/server/db/index.ts`, `scripts/init_postgres_schema.mjs`, `scripts/migrations/`, `scripts/test_account_deletion_completeness.mjs` |
| 3 | Review catalog and user-scoped progress APIs, explicit state transitions, provider attribution and completion eligibility | Not started | `src/app/api/user/courses/route.ts`, `src/app/api/career/roadmap/progress/route.ts`, `docs/CODEX_LEARNING_PROMPT.md` |
| 3 | Verify assessment ownership independently of progress. Review separately authorized legacy changes against existing consumers and data-preservation obligations. | Not started | `src/app/api/assessments/submit/route.ts`, `src/server/db/index.ts`, [legacy dependencies](LEARNING_PHASE_0_AUDIT.md#legacy-certificate-dependencies-and-impact) |
| 4 | Review external offering pages, My Learning, status labels and navigation on mobile and desktop | Not started | `src/app/dashboard/courses/page.tsx`, `src/app/guidance/page.tsx`, `docs/CODEX_LEARNING_PROMPT.md` |
| 4 | Review completed-only résumé confirmation and each approved page group's accessibility and visual evidence | Not started | `src/app/builder/page.tsx`, planned `e2e/learning.spec.ts` and `scripts/visual-qa/learning/INDEX.md` |
| 5 | Run Part A verification, including link checks, service tests and four-viewport browser coverage. Document the feature and migration procedure | Not started | `scripts/verify_career_links.mjs`, planned `e2e/learning.spec.ts` and `docs/LEARNING.md` |
| 6 | Audit current external certification data. Design the directory, data model, pages and components | Not started | `src/lib/career/roleProfiles.ts`, `src/app/dashboard/courses/page.tsx`, `docs/CODEX_LEARNING_PROMPT.md` § Part B |
| 6 | Review source terms, endpoints, authentication, limits, price fields, caching and attribution. Present 30–40 candidates with provider-page and dated price evidence, and list exclusions | Not started | `docs/CODEX_LEARNING_PROMPT.md` § Data Sources and Phase 6 |
| 7 | Implement approved directory data and migrations, reviewed seed records, the link checker and per-user tracking | Not started | `scripts/init_postgres_schema.mjs`, `scripts/migrations/`, planned `scripts/verify_certification_links.mjs` |
| 7 | Test offering-specific provider links, cost classification, three distinct states, ownership, external URL safety and account deletion | Not started | `scripts/test_account_deletion_completeness.mjs`, `docs/CODEX_LEARNING_PROMPT.md` |
| 8 | Review directory APIs and UI, provider attribution, tracked states, completed-only confirmed résumé export, problem reports and admin management | Not started | `docs/CODEX_LEARNING_PROMPT.md` (Part B and Phase 8) |
| 8 | Review directory navigation, four-viewport browser tests and desktop/mobile screenshots with motion and reduced-motion evidence | Not started | Planned `scripts/visual-qa/certifications/INDEX.md` |
| 9 | Complete verification, document provider terms and exclusions, and update the migration runbook | Not started | Planned `docs/CERTIFICATIONS.md`, `scripts/verify_certification_links.mjs`, `AGENT_LOG.md` |

## Phase 0 baseline · 26 November 2026

| Check | Baseline | After phase |
| --- | --- | --- |
| TypeScript and ESLint | Both exited 0, with 0 errors or warnings | Both exited 0, zero diagnostics |
| Production build | Exit 0, 90/90 static pages generated | Exit 0, 90/90 generated |
| Public Playwright suite, four viewports | Exit 1, 51 passed, 1 failed, 0 skipped out of 52 | Exit 0, 52 passed, 0 failed, 0 skipped. Same six specs, production guest server and database-blocked configuration. |
| Account deletion completeness | Exit 0, 74/74 across 22 direct and 3 indirect tables | Exit 0, 74 passed, 0 failed, 0 skipped across the same 25 tables. The target session received 401 after deletion. |
| Career-path security | Exit 0, 5/5 after a local worker-permission retry. The first attempt ran 0 checks | Exit 0, 5 passed, 0 failed, 0 skipped. The verification launcher needed one module-loader retry before any assertion ran. |
| ATS engine SHA-256 | `F1ECC4BE87472F55F1A8C15253CB1F91219E84053B5056024F9317E052CE8251` | Exact match |
| Template suite | Outside this phase's baseline | Exit 0, 63/63 passed |
| ATS determinism | Outside this phase's baseline | Exit 0, 7/7 top-level checks passed. The two optional live HTTP comparisons in check 2 were skipped. |
| Database/versioning (`test:phase1` script) | Outside this phase's baseline | Exit 0, 24 passed, 0 failed, 0 skipped. Three local migration calls and preservation of synthetic records were verified. |

The 768×1024 baseline test found and clicked **Paste Text**, then waited 20 seconds for `aria-selected` to become `true`. It stayed `false`. A later replay confirmed that the click arrived before React attached the handler. The public suite used offline fallback fonts in the dev server. The previous complete public run was 52/52 on 23 November. [Failing assertion](../e2e/ats-analyzer.spec.ts)

Session backup — `D:\projects\backups\learn-phase\0-20261126-1423`. Verified 541 files (7,630,284 bytes) against source SHA-256 hashes. Free space before copying was 6,578,008,064 bytes, projected free space was 6,570,377,780 bytes, and the measured free space after copying was 6,538,231,808 bytes.

The source-only copy was reverified against its original manifest on this retry. The earlier disk inventory lists the 25 largest files and top-level folder sizes. The sandbox inventory contains names and sizes only. Legacy test-file provenance was not established. [Disk usage](C:/Users/kiran/AppData/Local/Temp/ats-tab-fix-fcb8412f17/disk-usage.md) · [Sandbox file sizes](C:/Users/kiran/AppData/Local/Temp/ats-tab-fix-fcb8412f17/sandbox-file-sizes.txt)

Local baseline evidence — `C:\Users\kiran\AppData\Local\Temp\learn0-baseline-497b4b0eaa30`. It includes the selected source-file list, the original `git status --short`, build and service output, and Playwright's failure screenshot, trace and error context. The initial status had 89 modified tracked paths and 14 untracked entries. The baseline career test added `?? data/`. That synthetic sandbox remains on disk. The three final suites used separate new directories. Read-only `git ls-files data/` returned zero tracked paths.

## Focused ATS verification · 26 November 2026

| Check | Before the fix | After the fix |
| --- | --- | --- |
| First click with client JavaScript held at 375×812, 390×844, 768×1024 and 1440×900 | Both buttons enabled in the HTML. The initial Paste click was lost at all four sizes. A second click after hydration worked at all four. | Both native buttons disabled in the HTML and enabled after mount at every size. The first enabled click selected Paste and displayed the textarea in 4/4 cases. Enter, Space, file selection and retention of typed text passed in 4/4. |
| TypeScript, ESLint and production build | Exited 0. Build generated 90/90 static pages. | All exited 0. TypeScript and ESLint reported zero diagnostics. Build generated 90/90 static pages. |
| Unchanged ATS Analyzer spec, both cases at four widths | 7 passed, 1 failed in the 52-case dev baseline | First launcher attempt had 0 passed, 8 failed, 0 skipped. All received HTTP 500 before the UI because the launcher omitted the disposable secret. The approved retry used the value generated by the standard configuration and passed all eight, with 0 failed and 0 skipped. |
| ATS engine SHA-256 | `F1ECC4BE87472F55F1A8C15253CB1F91219E84053B5056024F9317E052CE8251` | Exact match. The ATS spec also matches the verified backup byte for byte. |

The delayed-hydration probe used production HTML and JavaScript with a recorded guest response. Its first Chromium launch was blocked locally before any cases ran. Its permitted retry completed all four pre-fix observations. The subsequent server-backed retry exercised the actual public page and preserved the original fixtures and assertions. Its temporary launcher omitted account registration, restricted requests to GET/HEAD, and blocked SQLite and PostgreSQL. One desktop home-page background RSC request was canceled. All eight diagnostics reported zero console errors, HTTP errors and horizontal overflow. [Pre-fix observations](C:/Users/kiran/AppData/Local/Temp/ats-tab-fix-fcb8412f17/hydration-before.json) · [Post-fix observations](C:/Users/kiran/AppData/Local/Temp/ats-tab-fix-fcb8412f17/hydration-after.json) · [First server-backed attempt](C:/Users/kiran/AppData/Local/Temp/ats-tab-fix-fcb8412f17/ats-playwright.txt) · [Successful retry and screenshots](C:/Users/kiran/AppData/Local/Temp/ats-retry-phase0-fc9065c83c/INDEX.md)

## After-phase evidence and decision

`npm run test:e2e:public` ran with a temporary guest configuration. Individual suite counts were ATS Analyzer 8/8, jobs 4/4, landing 4/4, public routes 24/24, responsive navigation 4/4 and theme 8/8. The first launch approval timed out before starting a process. The permitted retry ran all 52 cases once. All 52 diagnostics reported zero console errors, HTTP errors and horizontal overflow. They recorded 17 browser-canceled requests. The server handled 2,176 GET requests. The backup verified against its original 541-file SHA-256 manifest. Metadata for all eight files under `data/` matched and no database-open attempt was recorded. [Full Playwright result](C:/Users/kiran/AppData/Local/Temp/ats-retry-phase0-fc9065c83c/public-result.json) · [Service and build evidence](C:/Users/kiran/AppData/Local/Temp/ats-retry-phase0-fc9065c83c)

No new learning tests apply to this read-only phase. The link checker was not run against providers. All 52 external catalog mentions are listed as unverified for admission, with their checked-in sources. The planned screenshot indexes `scripts/visual-qa/learning/INDEX.md` and `scripts/visual-qa/certifications/INDEX.md` are due when those page groups are built.

The three final service passes used fresh SQLite files with zero schema objects at first open. Each suite opened one assigned file. Each independent read-only inspection found only its own synthetic users and returned `ok` from SQLite's quick check. The fixture user, résumé and application in the versioning test matched their pre-test digest. The eight existing files matched their entry metadata throughout this run. Two sidecar timestamps already differed from the preceding audit before testing began. [Exact sandbox paths, launcher failures and evidence](LEARNING_PHASE_0_AUDIT.md#phase-0-verification-results)

The Phase 0 handoff identified legacy credential dependencies, assessment ownership, catalog parity and progress integrity. CERT-1 R0 completed the retirement review. S1 and the new discovery foundation have separate approval decisions. [Phase 0 findings](LEARNING_PHASE_0_AUDIT.md#recommended-priorities) · [R0 review](LEGACY_CERTIFICATE_IMPACT.md) · [Discovery design](COURSE_DISCOVERY_DESIGN.md)

# Security fix log

## S01 · Anonymous activity and account ownership

11 December 2026 · Phase 2, first approved batch

An anonymous scan submitted after sign-out stays out of the previous account's résumé history, analysis history and recommendations. Later password or Firebase sign-in does not import earlier guest records. Scans submitted with an authenticated user continue to appear in that user's history.

### Files changed

| File | Change in this batch |
| --- | --- |
| [Server database functions](../../src/server/db/index.ts) | Removed account inference and guest-history reassignment. Separated guest job-search deduplication from account records. Assessment grading and proctoring reports use the recorded account owner. |
| [Visitor tracking](../../src/server/auth/visitor.ts) | Reuses an existing unlinked visitor and issues a fresh random identifier for an unknown or historically linked cookie. A failed tracking write also returns a fresh identifier. |
| [Public analyzer](../../src/app/api/resume/analyze/route.ts) | Sends the replacement visitor cookie when its value changes. Newly issued cookies are HTTP-only and secure in production. |
| [Password sign-in](../../src/app/api/auth/login/route.ts) and [Firebase exchange](../../src/app/api/auth/firebase/route.ts) | Removed the visitor identifier from the sign-in path. |
| [Assessment submission](../../src/app/api/assessments/submit/route.ts) | Sends the DB-verified user ID to grading. A visitor-only legacy attempt has no authenticated owner and is unavailable for grading. |
| [Regression tests](../../scripts/test_visitor_attribution.mjs) | Exercises the public analyzer handler, real local sign-out, guest history, account creation, tracking writes, assessment grading and proctoring reports. Each run creates a new SQLite file under `data/test_sandboxes/` and removes its own fixture on exit. |
| [Project log](../../AGENT_LOG.md) and this fix log | Recorded the approved batch and its verification results. |

### Verification

| Command or check | Exit | Observed result |
| --- | --- | --- |
| Port 3000 listener check | 0 | Zero listeners at preflight. |
| `node --import tsx scripts/test_visitor_attribution.mjs` before application edits | 1 | The first launch encountered Windows `spawn EPERM` in the compiler setup. All six tests were reported failed at setup. The authorized rerun reached six failing assertions. After adding the assessment-start and analyzer-handler cases, all eight assertions under test failed as expected, with zero skipped. |
| Same test after the ownership and cookie changes | 0 | Eight passed, zero failed, zero skipped. |
| Same test with a ninth case for the historical proctoring joins | 1 | Eight passed, one failed, zero skipped. The event report returned an account email for an ownerless fixture assessment. |
| Same test after correcting the joins | 0 | **Nine passed, zero failed, zero skipped, zero cancelled.** The public analyzer returned a replacement cookie and wrote an ownerless résumé. The paired signed-in scan remained readable by its owner. |
| `npx.cmd tsc --noEmit --incremental false` | 0 | No TypeScript diagnostics. Incremental output was disabled to preserve the existing build cache. |
| `npm.cmd run lint` | 0 | No ESLint errors or warnings reported. The Windows command shims were used for the definitive checks after PowerShell's npm wrappers emitted pipe-access messages. |
| `git diff --check`, `git status --short --untracked-files=all`, `git diff --cached --name-status` and `git diff --cached --stat` | 0 | The staged index still contains the original ten file deletions. The new regression script and fix log are unstaged. |

Some initial read-only searches returned exit 1 for unavailable documentation paths or no matching text. The installed guides and relevant source files were subsequently read directly. No database migration or external identity-provider request was part of the tests.

### Remaining verification

The fix controls future writes and reads. Previously misattributed rows can still carry an incorrect owner. Their contents and provenance were not inspected or changed. PostgreSQL, browser behavior, hosted settings, the production build and the other findings remain outside the results of this batch. S02, the job-match résumé filename ownership check, is the proposed next approval.

## S02 · Résumé filenames in job-match history

11 December 2026 · Phase 2, second batch

The existing change scopes the résumé lookup inside the job-match insert to the account that owns the match. If the résumé is missing or belongs to another account, the match still records its score with a null résumé link. History joins on both résumé ID and account ID. An older inconsistent link therefore returns a null filename. [Match insert](../../src/server/db/index.ts#L1377) · [History query](../../src/server/db/index.ts#L4854)

The two regression cases cover current writes, historical links and the response from `GET /api/user/jobs`. The SQL change and both cases were present when this batch resumed. The earlier failing run could not be independently verified. This verification added entries to `docs/security/FIX_LOG.md` and `AGENT_LOG.md`. [Regression tests](../../scripts/test_visitor_attribution.mjs#L165)

| Command | Exit | Observed result |
| --- | --- | --- |
| Windows TCP listener check | 0 | Zero listeners on port 3000. The initial `netstat` invocation produced a Windows pipe-access error. The successful listener check used the Windows networking API. |
| `node --import tsx scripts/test_visitor_attribution.mjs` | 0 | 11 passed, 0 failed, 0 skipped, 0 cancelled on disposable SQLite. Two cover S02 and nine cover S01. |
| `npx.cmd tsc --noEmit --incremental false` | 0 | No TypeScript diagnostics. |
| `npm.cmd run lint` | 0 | No ESLint errors or warnings. |
| `git diff --check`, `git status --short`, `git diff --cached --name-status`, `git diff --cached --stat` | 0 | No whitespace errors. The same ten database and sidecar deletions are staged. |

PostgreSQL behavior, historical row counts, the Firebase production build and browser behavior remain unverified by this batch. S03 covers résumé links on applications and improvements.

## S03 · Application and improvement résumé links

The database write checks the résumé and account together for create, deduplicated create, update, confirm and improvement. The user routes return 404 for unavailable references. Application and improvement history also mask historical links whose owner differs. Files changed in this batch were `src/server/db/index.ts`, the application create/update, apply and confirm routes, the improvements route, `scripts/test_visitor_attribution.mjs` and the two logs.

`node --import tsx scripts/test_visitor_attribution.mjs` initially exited 1 with 11 passed, 3 failed and 0 skipped. After the fix Windows blocked the compiler subprocess and the runner reported 14 setup failures, exit 1. The authorized rerun exited 0 with 14 passed, 0 failed and 0 skipped. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` both exited 0. The tests used fresh SQLite fixtures. PostgreSQL execution and counts of affected historical records remain unverified.


## S04 · Protected handlers require an active account

Assessment start, feedback, career skill gap, application apply and user skills now return 401 if the database-backed user lookup fails. Each POST checks the account before reading its body.

Files in this batch: the five handlers under `src/app/api`, `scripts/test_visitor_attribution.mjs` and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 14 passed and 5 failed. After the fix it exited 0 with 19 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S05 · Logout revokes only the presented session

Student and administrator tab sign-out require the matching credential and tab. Modern session revocation matches the session ID, actor, tab and stored credential hash. Legacy sign-out requires the exact stored credential.

Correction to the fixture record for S01–S05: the earlier test harness indirectly executed `20261211_runtime_state.sql` on its newly created SQLite fixtures. This violated the no-migrations instruction. The migration created a table and index on those disposable files. The harness selected its own SQLite path and cleaned up on exit. It did not run the redaction migration or access a hosted database. The harness now creates a minimal runtime-state test table and uses an explicit list of inline schema definitions. All 21 cases and both static checks were rerun after this correction; the directory count for leftover visitor fixtures was zero.

Files in this batch: `src/server/db/index.ts`, user and admin logout routes, `scripts/test_visitor_attribution.mjs` and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 19 passed and 2 failed. After the fix it exited 0 with 21 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S06 · Byte ceilings for JSON handlers

46 direct JSON reads across 36 route modules and the structured résumé save now count streamed bytes with early cancellation. The standard limit is 256 KiB, with 8 MiB for the résumé envelope and version writes to accommodate existing Unicode content. Malformed JSON objects return 400 and oversized bodies return 413. Empty bodies remain supported for optional inputs. Next's independent proxy buffer still has the documented 12 MiB ceiling plus one byte.

Files in this batch: the 36 `src/app/api/**/route.ts` modules importing `readRequestObject`, `src/lib/requestLimits.ts`, the regression script and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 21 passed and 2 failed. After the fix it exited 0 with 23 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S07 · Chat and job search count incoming bytes

Chat, search and suggestions now use the existing stream reader with their individual ceilings and preserve their 400/413 responses. The suggestions test covers valid multibyte text on either side of its limit.

Files in this batch: `src/app/api/chat/route.ts`, `src/app/api/jobs/{search,suggestions}/route.ts`, the regression script and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 23 passed and 2 failed. After the fix it exited 0 with 25 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S08 · Job provider quotas on all entry points

GET and POST search and the legacy jobs GET call the same rate-limit function and validator. The database enforces the existing 30-per-minute account budget and a new 120-per-minute trusted-IP budget. Requests without a trusted IP share the fallback IP budget. The higher IP ceiling allows multiple signed-in users behind one campus or office address. Both database bucket writes were checked locally.

Files in this batch: `src/lib/rateLimit.ts`, both jobs routes, `src/server/services/jobs/validateSearchParams.ts`, the regression script and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 25 passed and 1 failed. After the fix it exited 0 with 26 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S09 · Shared budgets for career AI and upload OCR

Interview generation and evaluation, skill gaps, an uncached roadmap's skill-gap calculation, project recommendations and project mentoring use the existing account allowance. Builder multipart uploads share the onboarding parse allowance. Stored roadmap reads and interview completion do not consume AI quota. Provider calls were disabled in the test.

Files in this batch: the six affected route modules under `src/app/api/career` and `src/app/api/user/resumes`, the regression script and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 26 passed and 1 failed. After the fix it exited 0 with 27 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S10 · Bounded document expansion

The raw PDF fallback limits cumulative stream output to 32 MiB. DOCX preflight checks ZIP directory bounds, member count (1,024), methods, actual inflated lengths and a 32 MiB aggregate budget before Mammoth opens the document. Two ordinary fixture documents used small test budgets. Both checks and the full regression script were rerun after bounding cumulative compressed input as well. Third-party PDF.js internals and parser behavior under production concurrency were outside this batch.

Files in this batch: `src/server/services/extractResumeText.ts`, the regression script and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 27 passed and 2 failed. After the fix it exited 0 with 29 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S11 · Project links allow HTTP and HTTPS

Guided projects and student profiles validate submitted links and normalize links returned from historical records. Invalid new API input returns 400. Direct persistence also removes unsupported schemes. The fixture exercised an HTTPS link and a non-web contact link.

Files in this batch: `src/server/db/index.ts`, guided-project and student-profile routes, the regression script and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 29 passed and 1 failed. After the fix it exited 0 with 30 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S12 · Bounds for admin list queries

The records, users, questions and assessment-attempt list routes use a shared integer parser. It accepts up to 100 rows and an offset of 100,000, preserves each route default, and returns 400 outside those bounds.

Files in this batch: the four admin route modules, `src/lib/adminPagination.ts`, the regression script and both logs. The regression command was `node --import tsx scripts/test_visitor_attribution.mjs` using disposable SQLite. Before the fix it exited 1 with 30 passed and 1 failed. After the fix it exited 0 with 31 passed and 0 failed. Both runs had zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0.


## S13 · Historical database provenance remains unknown

The names-and-dates Git history check exited 0 and returned the same 12 paths documented in Phase 1. Ten additions date to 26 November 2026 and the other two to 14 and 15 November. All are under `data/test_sandboxes/`. File names identify a test location but do not establish whether historical records were synthetic. No file contents were read. No code fix, migration or history operation was appropriate. The ten staged deletions remain present. This is an open provenance risk for the data owner.


## S14 · Redaction handles malformed legacy metadata

The PostgreSQL 16+ SQL validates object syntax and JSONB conversion before reading an account identifier. The SQLite variant uses that engine's JSON validator. The existing migration verifier selects the matching dialect file. Unparseable metadata stays available for a separate retention decision. Files changed were both redaction SQL variants, `scripts/test_deleted_account_migration.mjs`, the regression script and both logs.

The new test reads the PostgreSQL guard and runs only a SELECT against synthetic SQLite values. It initially failed, exit 1, with 31 passed and 1 failed. The original follow-up session ended without retrievable output. Automatic review of the isolated compiler retry timed out. The ordinary restricted-shell run of `node --import tsx scripts/test_visitor_attribution.mjs` exited 0 with 32 passed, 0 failed and 0 skipped. TypeScript and lint both exited 0. Neither redaction migration was executed. PostgreSQL execution and recovery remain unverified.

## S15 · Turnstile for sign-in and registration

The login and registration pages use separate widget actions. The password login, registration and Firebase session exchange handlers check the server response, action and hostname. Browser-initiated Firebase registration checks the application gate first. Firebase’s own public endpoints remain subject to the provider’s settings. A password fallback or account-link step can require a fresh challenge because each widget response is single-use.

Files in this batch include the two account pages, `src/components/ats/useAtsChallenge.tsx`, `src/server/auth/atsChallenge.ts`, `src/lib/firebaseClient.ts`, the three account handlers, the regression script and both logs. The original pre-fix S15 output was unavailable at handoff. On re-verification the restricted run had 30 passes and 3 compiler startup failures, exit 1. The authorized retry of `node --import tsx scripts/test_visitor_attribution.mjs` exited 0 with 33 passed, 0 failed and 0 skipped. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` both exited 0. The provider response was mocked. Hosted settings and real challenge completion remain unverified.

## S16 · Companion frame lifetime

The image load and error handlers release each generated SVG object URL. Effect cleanup cancels painting while a pending browser decode finishes. The original 375-pixel drag test and its console assertion are intact.

Files changed were `AssistantCompanion.tsx`, `companionPixels.ts`, `scripts/test_visitor_attribution.mjs` and the two logs. Using the existing in-process TypeScript loader, `node --import ./test-results/security-review-pg/ts-loader.mjs scripts/test_visitor_attribution.mjs` went from 33 passed and 1 failed (exit 1) to 34 passed and 0 failed (exit 0), both with zero skips. `node scripts/test_companion_pixels.mjs` exited 0 with seven passed checks. TypeScript and lint exited 0. Browser results are recorded separately in Phase 3.

## S17 · Production stylesheet and image sources

Production inline style elements require the request nonce. Style attributes retain the exception needed by the résumé templates, charts and draggable controls. Development permits inline styles for hot reload. Remote images are limited to Google user-content hosts for profile photos. Same-origin, data and object URLs still support local logos and the companion. The Firebase identity parser separately limits profile-photo hosts to the numbered Google image hosts.

Files changed were `src/proxy.ts`, the regression script and both logs. The production header test calls the actual proxy. The in-process SQLite regression command above went from 34 passed and 1 failed (exit 1) to 35 passed and 0 failed (exit 0). Both runs had zero skips. TypeScript and lint exited 0. The residual style-attribute allowance remains a rollout consideration.

## S18 · Legacy admin session proof

The admin verifier requires an exact stored credential for the legacy branch and fails closed on a database error. A valid fixture credential succeeds while stored and is rejected after the stored value is cleared. Current tab sessions retain their row, hash, expiry and revocation checks.

Files changed were `src/server/db/index.ts`, the regression script and both logs. The in-process SQLite regression command went from 35 passed and 1 failed (exit 1) to 36 passed and 0 failed (exit 0), with zero skips. `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` exited 0. No live administrator credentials were examined.

Phase 2 covered all 18 findings. S13 remains open for data-owner provenance review. S14 requires a PostgreSQL 16+ staging rehearsal and S15 requires hosted configuration evidence. S17 retains the documented style-attribute allowance. The S05 entry records the earlier unintended application of the runtime-state migration on disposable SQLite fixtures.

## Phase 3 follow-up · Empty résumé list on SQLite

The original 375-pixel animation assertion detected two résumé API 500s after the object URL errors disappeared. A fresh SQLite account reproduced the missing `resumes.is_active` column. The shared table definition now creates it with the existing PostgreSQL compatibility default. The local SQLite initializer can reconcile older tables when explicitly run by the operator.

Files changed were `scripts/init_postgres_schema.mjs`, `scripts/init_sqlite_schema.mjs`, `scripts/test_visitor_attribution.mjs` and both logs. The fixture regression command went from 36 passed and 1 failed (exit 1, missing column) to 37 passed and 0 failed (exit 0). Both runs had zero skips. TypeScript and lint exited 0. Verification created the corrected table directly in a new test fixture. Neither initializer nor a migration was executed.


## Local browser and credential follow-up · 11 December 2026

The isolated app returned HTTP 200 and included the ATS level-one heading in the initial HTML. The historical 390px capture showed the framework error page after the template chunk failed. During initial navigation to the public ATS page, a nonce-authorized listener now reloads once when a same-origin Next script fails. A reload or an already interactive form cannot trigger that recovery. The upload and paste controls retain their hydration guard. See `src/app/layout.tsx:120`, `src/app/ats-score/page.tsx:225` and `e2e/ats-analyzer.spec.ts:3`.

The protected document marks its empty gate with the appropriate sign-in path. A fresh tab with no valid stored ID redirects before React hydration. An existing tab gets a database-backed session check. A ten-second deadline aborts a stalled check or redirects if a successful check never finishes refreshing the protected layout. Unmounting the gate cancels the deadline. The desktop test also checks authenticated identity and rendered content after a valid reload. See `public/tab-session-init.js:7`, `src/components/auth/TabSessionGate.tsx:43` and `e2e/tab-session.spec.ts:120`.

### Test administrator credential

Both launchers now generate a random password per run when the operator supplies none. The Playwright configuration and sign-in helper require the password from the launcher. The same previous value was present in reachable Git history in all four files. The historical matches below were checked against `HEAD` in memory.

| File | Former working-tree line | Matching line in HEAD | Current credential handling |
| --- | ---: | ---: | ---: |
| `scripts/run-playwright.mjs` | 37 | 37 | 37 |
| `e2e/auth-helpers.ts` | 38 | 22 | 38 |
| `playwright.config.ts` | 57 | 50 | 13 |
| `scripts/run_live_e2e_isolated.mjs` | 44 | 44 | 45 |

### Local checks

| Command | Exit | Observed result |
| --- | ---: | --- |
| `python credential-history.py` and `python check-locations.py` | 0 | Four exact working-tree locations before editing and four reachable historical matches. |
| `python credential-check.py check` before and after | 1, 0 | Four failing checks before removal. Four passed, zero failed and zero skipped after removal. |
| `node check-recovery.mjs --head` | 1 | Five passed, four failed, zero skipped. The original implementation missed the initial chunk retry, both fresh-tab redirects and the stalled-check deadline. A sandboxed Git subprocess was denied before testing. The read-only retry produced these counts. |
| `node check-recovery.mjs` | 0 | Nine passed, zero failed and zero skipped. The harness executed the shipped bootstrap and transpiled gate with controlled browser events and timers. |
| `node --experimental-vm-modules check-launcher-contract.mjs` | 0 | Eight passed, zero failed and zero skipped. Both real launcher modules generated distinct credentials, honored an explicit override and supplied the seeded password to their children. Database provisioning, process starts and network calls were replaced with in-memory test adapters. The Playwright config accepted the supplied credential and rejected a missing one. |
| `npx.cmd tsc --noEmit --incremental false` | 0 | TypeScript completed without diagnostics. |
| `npm.cmd run lint` | 0 | ESLint completed without reported errors or warnings. |

The follow-up verification helpers and JSON counts are under `data/test_sandboxes/sec-verify-browser-20261211/`.

### Value-suppressed secret scan

`python scan-followup.py` exited 0. The scanner read tracked and untracked project text plus ignored operator-maintained files, including `.env.local`. It checked named credential assignments, provider token formats, signing keys and credential-bearing database URIs. Generated build, dependency, browser-profile and disposable-test directories were excluded. Database and binary contents were excluded. Candidate rows include test fixtures and documentation examples. Credential validity was not tested.

The working-tree scan covered 764 text files and reported 136 candidate locations. The index had 10 deletions and 0 staged blobs to scan. Staged candidate count was 0. The local environment file is ignored. The text scan had no read errors.

| File | Line | Secret type |
| --- | --- | --- |
| `.env.example` | 26, 30 | Database connection string with credentials |
| `.env.local` | 5 | API or signing key literal |
| `.env.local` | 2 | Database connection string with credentials |
| `.env.local` | 9 | Firebase web API key (public client configuration) |
| `.env.local` | 21 | Private signing key |
| `.env.local` | 3 | Session signing secret |
| `.github/workflows/ci.yml` | 33 | Database connection string with credentials |
| `STAGING_DEPLOYMENT_RUNBOOK.md` | 36 | Database connection string with credentials |
| `VERCEL_NEON_STAGING_SETUP.md` | 70, 76, 212, 224, 253, 254 | Database connection string with credentials |
| `docs/production_setup.md` | 48, 49 | Database connection string with credentials |
| `e2e/career-workflow.spec.ts` | 12 | Password literal |
| `e2e/certification-hub.spec.ts` | 12 | Password literal |
| `e2e/firebase-auth.spec.ts` | 96 | Password literal |
| `e2e/personalized-career-path.spec.ts` | 9 | Password literal |
| `e2e/resume-removal.spec.ts` | 46, 180 | Password literal |
| `e2e/tab-session.spec.ts` | 157 | Password literal |
| `scripts/capture_typography_baseline.mjs` | 55 | Password literal |
| `scripts/capture_typography_baseline.mjs` | 37, 38 | Session signing secret |
| `scripts/capture_visual_qa.mjs` | 36, 79 | Password literal |
| `scripts/capture_visual_qa.mjs` | 43, 44 | Session signing secret |
| `scripts/run_live_e2e_isolated.mjs` | 54, 55 | Session signing secret |
| `scripts/smoke_test_production.mjs` | 99 | Password literal |
| `scripts/test_accessibility_core_journeys.mjs` | 396, 397 | Session signing secret |
| `scripts/test_account_deletion_session_invalidation.mjs` | 8 | Session signing secret |
| `scripts/test_admin_security_regression.mjs` | 161, 232, 243 | Password literal |
| `scripts/test_auth_and_theme_regression.mjs` | 450, 524 | Password literal |
| `scripts/test_auth_security_comprehensive.mjs` | 166, 167, 202, 239, 251 | Password literal |
| `scripts/test_auth_security_comprehensive.mjs` | 109, 150 | Session signing secret |
| `scripts/test_career_intelligence_fallback_child.mjs` | 14 | API or signing key literal |
| `scripts/test_career_mentor_comprehensive.mjs` | 42 | Password literal |
| `scripts/test_career_path_security.mjs` | 48, 54 | Password literal |
| `scripts/test_chat_safety_and_controls.mjs` | 208 | API or signing key literal |
| `scripts/test_chatbot_identity.mjs` | 104, 105 | Password literal |
| `scripts/test_db_security_gate.mjs` | 46, 53, 60, 75, 153, 162, 171, 191, 207, 223, 240, 262, 278, 293, 310, 330, 346, 355, 389 | Database connection string with credentials |
| `scripts/test_final_acceptance_audit.mjs` | 33, 141, 210, 293, 334 | Password literal |
| `scripts/test_firebase_auth_migration.mjs` | 27 | API or signing key literal |
| `scripts/test_firebase_auth_migration.mjs` | 44 | Firebase web API key (public client configuration) |
| `scripts/test_firebase_auth_migration.mjs` | 107 | Password literal |
| `scripts/test_firebase_auth_migration.mjs` | 76 | Token literal |
| `scripts/test_gemini_fallback_child.mjs` | 14, 15, 17, 18 | API or signing key literal |
| `scripts/test_integrated_career_platform.mjs` | 70, 71 | Password literal |
| `scripts/test_job_platform_regression.mjs` | 72, 73 | Password literal |
| `scripts/test_mobile_responsiveness_audit.mjs` | 91, 92 | Session signing secret |
| `scripts/test_next_gen_intelligence.mjs` | 45 | Password literal |
| `scripts/test_p0_p1_security_fixes.mjs` | 402 | Session signing secret |
| `scripts/test_personalized_career_path.mjs` | 40, 41 | Session signing secret |
| `scripts/test_phase1_database_and_versioning.mjs` | 68, 137, 138 | Password literal |
| `scripts/test_project_mentor_comprehensive.mjs` | 59 | Password literal |
| `scripts/test_proxy_security_and_headers.mjs` | 121, 151 | Session signing secret |
| `scripts/test_resume_management_comprehensive.mjs` | 100 | Password literal |
| `scripts/test_resume_versions_flow.mjs` | 48, 49 | Password literal |
| `scripts/test_session_secret_security.mjs` | 91, 118, 162, 181, 194, 207, 259, 277 | Secret literal |
| `scripts/test_session_secret_security.mjs` | 73, 128, 151, 219, 233, 256, 297, 318, 328 | Session signing secret |
| `scripts/test_staging_validation.mjs` | 27 | Password literal |
| `scripts/test_student_full_journey_e2e.mjs` | 37 | Password literal |
| `scripts/test_student_journey_transitions.mjs` | 80 | Password literal |
| `scripts/test_student_profile_day1.mjs` | 85, 96 | Password literal |
| `scripts/test_versions_api_http.mjs` | 25, 34 | Password literal |
| `scripts/verify_postgres_schema.mjs` | 53 | Database connection string with credentials |
| `src/lib/sessionAuth.ts` | 67 | Secret literal |
| `src/server/db/index.ts` | 26 | Secret literal |
| `src/server/services/projectMentor.ts` | 1509, 1510 | Database connection string with credentials |

### Browser verification checkpoint · 390px server heap exhaustion

The earlier full-suite server exhausted its JavaScript heap. The approved rerun used one fresh loopback webpack development server, one worker and a new SQLite fixture. The launcher supplied `NODE_OPTIONS=--max-old-space-size=4096` directly to the server and the Playwright process. Port 3000 was available before startup. The server again exhausted its heap. The launcher stopped its own Playwright child on server exit and recorded 7,958 seconds of wall time (2 h 12 min 38 s). The existing report retained every completed result. Subsequent loopback checks found ports 3000 and 3100 free on IPv4 and IPv6 and zero remaining fixture databases from this run.

| Viewport | Historical reruns selected | New regressions selected | Passed | Failed | Timed out | Skipped | Without a completed result | Runner exit |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 390 | 107 | 1 | 66 | 23 | 6 | 0 | 13 | 1 |
| 375 | 59 | 0 | 0 | 0 | 0 | 0 | 59 | Did not start |
| 768 | 104 | 0 | 0 | 0 | 0 | 0 | 104 | Did not start |
| 1440 | 112 | 1 | 0 | 0 | 0 | 0 | 113 | Did not start |

Across the 382 historical pairs and two new tests, 95 of 384 had a completed result. The 390px group had **66 passed, 29 failed including six timeouts, and zero skipped**. The 13 unfinished 390px cases and 276 cases at other widths have no result. The 390px ATS heading, interrupted-chunk recovery, responsive upload/paste interaction and public analyzer page passed in Chromium. The new 1440px stalled-check test and the original desktop valid-reload and fresh-tab sequence still require a post-fix browser result.

| Diagnostic command | Exit | Observed result |
| --- | ---: | --- |
| `node followup.mjs red 390` | 1 | `ATS heading and paste mode recover from a transient initial script failure` timed out. Zero passed, one failed, zero skipped. |
| `node followup.mjs red 1440` | 1 | `a stalled tab check returns to sign-in without showing the dashboard` failed at its UI sign-in setup. Zero passed, one failed, zero skipped. The updated test uses the seeded storage state directly and inherits the actual project viewport and touch options. |
| `node followup.mjs green 390` | 1 | Setup completed zero tests and the launcher rejected the empty result. Zero passed, zero failed, zero skipped and one without a result. |
| `node followup.mjs rerun 390` | 1 | The launcher preloaded the local auth, login and ATS routes before Playwright. The table above gives all terminal results. |
| Final `npx.cmd tsc --noEmit --incremental false` and `npm.cmd run lint` | 0, 0 | Both checks passed again after the viewport options were made explicit in the tab-session test. |

#### Every 390px rerun failure

| Spec | Test name | Result | Diagnostic |
| --- | --- | --- | --- |
| `antideploy-landing-visual.spec.ts` | landing batch 2 full-page and motion QA | Timed out | Expected browser control did not become ready |
| `antideploy-landing-visual.spec.ts` | landing batch 2 missing viewport and navigation QA | Failed | Expected browser control did not become ready |
| `assistant-mascot-chat.spec.ts` | abort and retry keep existing message handling | Failed | Expected browser control did not become ready |
| `assistant-mascot-chat.spec.ts` | first-visit bubble persists dismissal and stays off modal overlays | Failed | Expected browser control did not become ready |
| `assistant-mascot-chat.spec.ts` | launcher is clear of visible controls on major pages at the top and bottom | Timed out | Other browser failure |
| `assistant-mascot.spec.ts` | Nimbus tracks fine pointers within three pixels and ignores reduced motion | Failed | Browser assertion failed |
| `career-command-center.spec.ts` | Dashboard navigation keeps tool switches inside the member workspace | Timed out | Expected browser control did not become ready |
| `chronology-rail.spec.ts` | Builder exports Chronology Rail and Classic PDFs for all-fields | Failed | Fixture save returned HTTP 401 |
| `chronology-rail.spec.ts` | Builder exports Chronology Rail and Classic PDFs for long | Failed | Fixture save returned HTTP 401 |
| `chronology-rail.spec.ts` | Builder exports Chronology Rail and Classic PDFs for medium | Failed | Fixture save returned HTTP 401 |
| `chronology-rail.spec.ts` | Builder exports Chronology Rail and Classic PDFs for short | Failed | Fixture save returned HTTP 401 |
| `chronology-rail.spec.ts` | Chronology Rail picker, template switching and live previews | Failed | Fixture save returned HTTP 401 |
| `job-role-autocomplete.spec.ts` | Job Role Autocomplete Regression Tests › typing Financial displays Financial Analyst suggestion and allows selection | Failed | Expected browser control did not become ready |
| `landing-batch-3-visual.spec.ts` | landing batch 3 drawer motion at compact widths | Failed | Expected browser control did not become ready |
| `landing-batch-3-visual.spec.ts` | landing batch 3 real-score timeline and evidence motion | Failed | Expected browser control did not become ready |
| `landing.spec.ts` | landing links, scoring evidence and responsive navigation work | Failed | Expected navigation did not finish |
| `learning.spec.ts` | R1 provider filters distinguish free curricula from a provider-issued certificate | Timed out | 60-second test timeout |
| `learning.spec.ts` | an authenticated reviewer can resolve a catalog report | Failed | Browser assertion failed |
| `learning.spec.ts` | course discovery shows two filters and restores extra filters from saved searches | Failed | Expected browser control did not become ready |
| `learning.spec.ts` | external discovery, self-reported progress and confirmed résumé insertion | Failed | Browser assertion failed |
| `learning.spec.ts` | multi-discipline directory filtering, non-IT course details, and zero horizontal overflow | Failed | Expected browser control did not become ready |
| `personalized-career-path.spec.ts` | New user registration routes to /onboarding and supports Skip without assigning a software default | Failed | Expected navigation did not finish |
| `personalized-career-path.spec.ts` | Personalized multi-domain flow: onboarding -> guidance roadmap -> my career data -> job match -> builder import | Failed | Expected navigation did not finish |
| `reference-recreation.spec.ts` | authenticated reference surfaces › admin operations surfaces preserve authentication, tables and navigation | Failed | Browser assertion failed |
| `reference-recreation.spec.ts` | authenticated reference surfaces › every major workspace and record page renders responsively without console errors | Failed | Browser assertion failed |
| `reference-recreation.spec.ts` | authenticated reference surfaces › interview practice enters the night stage and evaluates an answer | Timed out | 60-second test timeout |
| `visual-audit.spec.ts` | Visual Design Audit - Admin Pages › Admin Dashboard visual audit | Failed | Expected navigation did not finish |
| `visual-audit.spec.ts` | Visual Design Audit - Admin Pages › Admin Settings visual audit | Timed out | 60-second test timeout |
| `visual-audit.spec.ts` | Visual Design Audit - Authenticated Student Pages › Learning Roadmap tab visual audit | Failed | Expected browser control did not become ready |

#### 390px cases without a completed result

| Spec | Test name |
| --- | --- |
| `application-responsive.spec.ts` | admin pages adapt to the screen and record loading costs |
| `application-responsive.spec.ts` | member pages adapt to the screen and record loading costs |
| `application-responsive.spec.ts` | public pages adapt to the screen and record loading costs |
| `assistant-companion-motion.spec.ts` | repeated cardinal/diagonal dragging, reversals, jitter and edge stops keep the robot upright |
| `assistant-companion-motion.spec.ts` | touch reversal, release and cancellation preserve position and the next tap |
| `assistant-companion-placement.spec.ts` | hover repeats coordinated gestures, follows the pointer and respects real request/reduced-motion states |
| `assistant-companion-placement.spec.ts` | scrolling pins both default and dragged positions; client navigation resets only the companion |
| `assistant-loading.spec.ts` | an early assistant click survives chunk loading and conversation survives client navigation |
| `assistant-loading.spec.ts` | public pages avoid downloading the full authenticated assistant |
| `assistant-pixels.spec.ts` | compact companion paints crisp moving pixel frames and keeps click/minimize behavior |
| `certification-hub.spec.ts` | certification hub recommends courses and applies topic, fee and level filters immediately |
| `certification-hub.spec.ts` | saving, completion, wishlist and viewing history persist for the signed-in owner |
| `visual-audit.spec.ts` | Visual Design Audit - Admin Pages › Admin Users visual audit |

The review used the application’s local security controls and disposable fixtures. The normal migration-backed PostgreSQL launchers, hosted identity settings and deployment were outside these runs. The Git index still contains the ten original staged database deletions.

`MASTER_PROMPT.md` rule 10 requires a stop when the same failure occurs twice. Completing the 13 unfinished 390px cases would also require a replacement server at that viewport. A local recovery option is to prioritize the desktop session tests and use the installed Next.js webpack memory-optimization and on-demand entry settings in the isolated test copy, retaining the 4096 MiB heap.


### Authorized continuation and host execution

The user approved all 289 remaining cases, the 4096 MiB heap, lower-memory settings in the isolated test copy and one replacement 390px server. The desktop tab-session group was placed first. The test copy uses the installed Next.js webpack memory optimization, two compiler tasks at a time and a shorter lifetime for inactive development entries. Test partitions retain the same server and database. These settings apply only to the disposable test copy.

| Check | Exit or host result | Observed result |
| --- | --- | --- |
| `python check-source-match.py` | 0 | Seven source comparisons passed. The gate, bootstrap, ATS form and related browser assertions match the checkout after allowing for the isolated layout fonts and SQLite adapter imports. |
| `python list-authorized.py` | 1, then 0 | The first discovery used Windows default decoding for saved test names. After explicit UTF-8 decoding, Playwright `--list` discovered all 59 cases at 375px, 13 unfinished cases at 390px, 104 at 768px and 113 at 1440px. The nine affected display names in the checkpoint were corrected against the original Playwright JSON. These 289 discoveries count as zero executed tests. |
| `node followup.mjs rerun 1440`, lower-memory launcher | Automatic permission review timed out twice before process creation | Zero servers started and zero browser tests ran. No command exit code exists. |
| Managed Node child-process probe | 1 | Windows returned `EPERM`. |
| Direct managed `node --expose-gc managed-server.mjs 1440` | 1 | The standalone server returned `EPERM` before opening a listener. Its disposable database was cleaned up. |
| Elevated server-only command | Automatic permission review timed out twice before process creation | This narrower request started neither a server nor a browser. No command exit code exists. |

The replacement 390px server allowance remains unused. The completed browser counts remain 66 passed, 29 failed and zero skipped. Every failed name is in the checkpoint above. The post-fix desktop browser checks, including the stuck verification state and valid-tab reload, remain outstanding. The separate recovery checks cover the gate logic with simulated browser events.

The checkout changes for this follow-up are `src/app/layout.tsx`, `src/app/ats-score/page.tsx`, `public/tab-session-init.js`, `src/components/auth/TabSessionGate.tsx`, `e2e/ats-analyzer.spec.ts`, `e2e/tab-session.spec.ts`, `scripts/run-playwright.mjs`, `scripts/run_live_e2e_isolated.mjs`, `e2e/auth-helpers.ts`, `playwright.config.ts` and this log. Test harnesses and result files are under the ignored sandbox directory.

`python check-report.py` exited 0 with seven passed and zero skipped after correcting the verifier's encoding name (initial exit 1). It matched every scan location and all 29 failure names to their source records, checked all 13 missing-result names, confirmed the report omits the historical password and local credential values, verified the ten staged deletions and found no remaining fixture database or browser session file. Ports 3000 and 3100 were free on IPv4 and IPv6.

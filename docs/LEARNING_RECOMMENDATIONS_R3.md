# R3 Personalized Career-Based Course Recommendation Engine

## 1. Recommendation Architecture

R3 transforms the verified `302`-offering, `19`-provider course catalog into an explainable career-learning recommendation system without changing the existing database schema:

1. **Shared Fingerprinted Catalog Cache (`src/server/services/learning/recommendations.ts`, `providers/pilot.ts`, `providers/catalogRegistry.ts`)**:
   - Replaces per-source loops in `importPilot` and `installCatalogSources` with single-shot batch queries against `learning_sources` and `learning_discovery_jobs`.
   - Adds `getVerifiedCatalogSnapshot(db, market, now)` keyed by DB identity, schema, market, day bucket, verified item count/timestamp (`external_learning_items`), and active approved policy count/version sum (`learning_sources`), eliminating repeated JSON deserialization of 302 catalog entries per request.
2. **Dependency-Free Cache Invalidation (`src/server/services/learning/cacheRegistry.ts`)**:
   - Registers catalog and owner-scoped plan invalidators fired cleanly on `publishObservation`, `approveSource`, `/admin/learning` reviews, `changeTracking`, `recordCredential`, and `clearStudentContextCache`.
3. **Profile, Target Job, Matching, & Roadmap Engine (`src/server/services/learning/careerEngine.ts`)**:
   - **Profile Analyzer**: Combines `UnifiedStudentContext`, raw `assessments`, `user_learning_tracking`, and `user_external_credentials` into a 4-way skill inventory (`assessed`, `explicit`, `inferred`, `not_found`) without assuming missing résumé entries equal lack of ability.
   - **Target Job Skill Analyzer**: Extracts weighted `requiredSkills`, `preferredSkills`, `technologies`, `tools`, `experienceExpectation`, `certificationsMentioned`, and `educationalRequirements` from saved/tracked jobs.
   - **Multi-Factor Matching & Explanation Builder**: Scores verified offerings across skill-gap coverage (`weightedNeeds`), job alignment (`required > preferred`), career role ontology, experience tier (`fresher`, `early_career`, `experienced`), prerequisite checks, practical value, free access/free certificate tie-breaking, and official institutional/publisher tier (without fabricated star ratings or salary promises).
   - **Prerequisite-Aware Sequential Roadmap Builder**: Sequences real catalog courses along role competency stages, enforcing difficulty and prerequisite ordering and skipping foundational stages already evidenced in experienced users' profiles unless revision (`includeCompleted=1`) is requested.
   - **10 Personalized Categories**: Produces non-empty sections for `recommended_career`, `skills_next`, `target_jobs`, `free_gaps`, `free_certificates`, `industry_certifications`, `beginner_paths`, `intermediate_paths`, `advanced_paths`, and `practical_projects`.
4. **API, Assistant & Course Dashboard UI**:
   - `GET /api/user/learning/recommendations?mode=career` & `GET /api/user/learning/plan`: Expose full structured `CareerLearningPlan` scoped to the authenticated user.
   - `CareerRecommendationsView.tsx` & `courses/page.tsx`: Render Skill-Gap Analysis, Target Job Requirements, In-Progress/Saved Tracker & Next Steps, Sequential Career Roadmap, and active Category Sections while preserving existing Course Discovery search filters and Learning Navigation.

## 2. Exact Files Changed / Created in R3

- Created: [cacheRegistry.ts](file:///d:/projects/builder-github/src/server/services/learning/cacheRegistry.ts)
- Created: [careerEngine.ts](file:///d:/projects/builder-github/src/server/services/learning/careerEngine.ts)
- Created: [CareerRecommendationsView.tsx](file:///d:/projects/builder-github/src/app/dashboard/courses/CareerRecommendationsView.tsx)
- Created: [test_learning_recommendations_r3.mjs](file:///d:/projects/builder-github/scripts/test_learning_recommendations_r3.mjs)
- Updated: [recommendations.ts](file:///d:/projects/builder-github/src/server/services/learning/recommendations.ts), [pilot.ts](file:///d:/projects/builder-github/src/server/services/learning/providers/pilot.ts), [catalogRegistry.ts](file:///d:/projects/builder-github/src/server/services/learning/providers/catalogRegistry.ts), [personal.ts](file:///d:/projects/builder-github/src/server/services/learning/personal.ts), [catalog.ts](file:///d:/projects/builder-github/src/server/services/learning/catalog.ts), [sourcePolicy.ts](file:///d:/projects/builder-github/src/server/services/learning/sourcePolicy.ts), [chat.ts](file:///d:/projects/builder-github/src/server/services/learning/chat.ts)
- Updated: [unifiedStudentContext.ts](file:///d:/projects/builder-github/src/server/services/unifiedStudentContext.ts), [route.ts](file:///d:/projects/builder-github/src/app/api/user/learning/%5B...action%5D/route.ts), [LearningLayout.tsx](file:///d:/projects/builder-github/src/app/dashboard/courses/LearningLayout.tsx), [page.tsx](file:///d:/projects/builder-github/src/app/dashboard/courses/page.tsx), [admin/(protected)/learning/page.tsx](file:///d:/projects/builder-github/src/app/admin/(protected)/learning/page.tsx), [e2e/learning.spec.ts](file:///d:/projects/builder-github/e2e/learning.spec.ts)

## 3. Observed Test Profile, Recommendations & Roadmaps

### Profile A — Fresher Cloud Engineer (Student, CS B.Tech, Passed Python Assessment, 1 Saved Job)
- **Skill Inventory**: `1` explicit (`Git`), `1` assessed (`Python`), `3` inferred (`Operating Systems`, `Computer Networks`, `Bash`), `10` not found in uploaded data (`Cloud Computing`, `Azure`, `Docker`, `Kubernetes`, `Cybersecurity`, etc.).
- **Sequential 6-Step Cloud Engineer Roadmap** (verified real courses):
  1. *Stage 1 · Networking Fundamentals*: `Network and Computer Security (6.857 · Spring 2014)` (MIT OpenCourseWare · Free to learn · No certificate)
  2. *Stage 2 · Linux & Command Line Foundations*: `Bash for Beginners` (Microsoft · Free to learn · Certificate availability not verified)
  3. *Stage 3 · Cloud Computing Basics*: `Develop an Agile Cloud Computing Solution` (IBM SkillsBuild · Free to learn · Free external certificate · 48+ hours)
  4. *Stage 4 · Cloud Platform & Azure/AWS Architecture*: `Implement a Data Streaming Solution with Azure Stream Analytics` (Microsoft Learn · Free to learn · No certificate · 3 hours)
  5. *Stage 5 · Cloud Security & Containers*: `Cybersecurity Fundamentals` (IBM SkillsBuild · Free to learn · Free external certificate · 7.5 hours)
  6. *Stage 6 · Practical Cloud Deployment & Certifications*: `Deliver remote desktops and apps with Azure Virtual Desktop` (Microsoft Learn · Free to learn · No certificate · 5.6 hours)
- **Sample Top Career Recommendations**:
  - `Create cloud-native apps and services with .NET and ASP.NET Core` (Microsoft Learn, 4.4 hours) — *Addresses missing skills: azure, cloud computing, docker, kubernetes · supports target job requirements (cloud computing, azure, docker).*
  - `Deliver remote desktops and apps with Azure Virtual Desktop` (Microsoft Learn, 5.6 hours) — *Addresses missing skills: azure, cloud computing.*
  - `Develop data-driven applications by using Azure SQL Database` (Microsoft Learn, 5.9 hours) — *Addresses missing skills: azure, sql.*

### Profile B — Data Analyst Learner (Entry Level, Excel on Résumé, Missing SQL/Stats/Visualization)
- **Sequential 4-Step Data Analyst Roadmap** (verified real courses):
  1. *Stage 1 · Statistics & Analytical Foundations*: `Statistics for Machine Learning Free Course` (Great Learning Academy · Free course · paid external certificate)
  2. *Stage 2 · SQL & Python for Data Analysis*: `Free Advanced Python Projects Course` (Great Learning Academy · Free course · paid external certificate)
  3. *Stage 3 · Data Visualization & Reporting*: `Interactive Data Visualization and Society (6.C35 · Spring 2025)` (MIT OpenCourseWare · Free learning material)
  4. *Stage 4 · Applied Analytics & Introductory Machine Learning*: `Machine Learning for Beginners - A Curriculum` (Microsoft · Free to learn · Certificate availability not verified)

### Profile C — Experienced Cloud Engineer (3+ Years Work Experience, Assessed in Python/Bash/Networking)
- Skipped Stages 1 & 2 (`Networking` and `Linux`) automatically (`Skipped 2 already-evidenced stage(s)`), prioritizing cloud/security/certification steps.

### Profile D — Minimal Learner Without Target Role or Target Jobs
- `targetJobs.totalSavedJobs === 0`, cleanly omitted `Courses matching your target jobs`, retained foundational career recommendations and guidance prompts without fabricating gaps.

## 4. Verification & Performance Measurements (Observed After Final Code Edits)

- **TypeScript (`npx tsc --noEmit`)**: Exit `0` (zero errors).
- **ESLint (`npm run lint`)**: Exit `0` (zero errors).
- **Production Build (`npm run build`)**: Exit `0`, **`91/91` static/dynamic pages built**.
- **Playwright Multi-Viewport E2E (`node scripts/run-playwright.mjs e2e/learning.spec.ts`)**: **`20/20` passed** across `mobile-375x812`, `mobile-390x844`, `tablet-768x1024`, and `desktop-1440x900` (including `/dashboard/courses?view=recommended` & `/api/user/learning/recommendations?mode=career`, `0` horizontal overflow, `0` runtime page errors).
- **SQLite Suites (`data/test_sandboxes/` isolated per run, cleaned afterward)**:
  - `test_learning_catalogs.mjs`: **`17/17` passed**.
  - `test_learning_discovery.mjs`: **`23/23` passed**.
  - `test_learning_workflow.mjs`: **`16/16` groups passed**.
  - `test_learning_recommendations_r3.mjs`: **`6/6` passed** (**`3.77 ms` cold / `0.56 ms` warm** after catalog bootstrap across `302` verified offerings and `19` providers).
- **PostgreSQL 16 Suite (disposable loopback-only Docker `postgres:16-alpine` `discovery_fixture`, removed after completion)**:
  - `init_postgres_schema.mjs`: `44/44` tables initialized cleanly.
  - `verify_postgres_schema.mjs`: `44/44` tables, critical columns, and indexes verified read-only.
  - `test_learning_catalogs.mjs --postgres-port 55432`: **`17/17` passed**.
  - `test_learning_discovery.mjs --postgres-port 55432`: **`24/24` passed**.
  - `test_learning_workflow.mjs --postgres-port 55432`: **`16/16` groups passed**.
  - `test_learning_recommendations_r3.mjs --postgres-port 55432`: **`6/6` passed** (**`16.36 ms` cold / `5.15 ms` warm**).

## 5. Known Limitations & Remaining Work

- **Limitations**: Recommendations and roadmaps rely strictly on the 302 locally indexed verified offerings and deterministic/curated skill-alias normalization; custom niche roles outside the core role ontology fall back to direct catalog facet/token matching rather than external web searches; 163 offerings have an unspecified difficulty level and 139 lack verified duration metadata and are labeled honestly (`Duration not verified`).
- **Remaining Work**: Optional hosted Neon migration (operator-controlled), scheduling live R2 incremental catalog refresh workers in production (`discover_learning.mjs refresh`), and optional Gemini narrative enrichment when `GEMINI_API_KEY` is configured in deployment environments.

# 05 — API Contracts

**Document Status:** Complete (Batch B3)  
**Scope:** Neutral HTTP/JSON interface specification for all **74** API route handlers (`src/app/api/**/route.ts`) in `D:\projects\builder-github`.  
**Middleware Gate (`src/proxy.ts`):** Unless marked **Public**, all routes require a valid session cookie (`sra_user_session` for user/shared endpoints, `sra_admin_session` for `/api/admin/*`). Note routes lacking upfront *handler-level* auth checks (`[Proxy-only auth bug]` noted per Task C3).

---

## 1. Authentication & Admin Auth (`7` Routes)

| Endpoint | Methods | Auth / Role | Request Shape | Response (`200`) / Error Statuses | Rate Limit & Side Effects | Tables & Tests |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/auth/register` | `POST` | **Public** | `{ fullName (min 2), email, password (min 6), confirmPassword }` | `200 { success, message, user }` + cookies (`sra_user_session`, `sra_user_name`). Errors: `400` validation, `409` duplicate email, `429`, `500`. | Proxy: `5 / 15 min` per IP. Creates visitor + user (`scrypt` hash). | `users`, `visitors` · `test_auth_security_comprehensive.mjs` |
| `/api/auth/login` | `POST` | **Public** | `{ email, password }` | `200 { success, message, user }` + session cookies. Errors: `400`, `401` invalid creds, `403` deactivated, `429`, `500`. | Proxy: `10 / 5 min` per IP. Updates `last_login_at`, `last_active_at`. | `users`, `visitors`, `audit_events` · `test_auth_security_comprehensive.mjs` |
| `/api/auth/logout` | `POST` | **Public** | Empty | `200 { success, message }`. Clears `sra_user_session`, `sra_user_name`. | None. | None · `test_auth_security_comprehensive.mjs` |
| `/api/auth/me` | `GET` | **Public/Session** | Session cookie | `200 { user }` or `401`. | Read-only. | `users` · `test_auth_security_comprehensive.mjs` |
| `/api/admin/auth/login` | `POST` | **Public** | `{ email, password }` | `200 { success, admin }` + `sra_admin_session` cookie. Errors: `400`, `401`, `403`, `429`. | Proxy: `5 / 5 min` per IP. Writes `session_token` + `ADMIN_LOGIN` audit. | `admin_users`, `audit_events` · `test_admin_security_regression.mjs` |
| `/api/admin/auth/logout` | `POST` | **Public/Admin** | Session cookie | `200 { success }`. Revokes DB token & clears `sra_admin_session`. | Writes revocation. | `admin_users`, `audit_events` · `test_admin_security_regression.mjs` |
| `/api/admin/auth/me` | `GET` | **Public/Admin** | Session cookie | `200 { admin }` or `401`. Uses `verifyAdminTokenAsync`. | Read-only. | `admin_users` · `test_admin_security_regression.mjs` |

---

## 2. Onboarding (`4` Routes)

| Endpoint | Methods | Auth / Role | Request Shape | Response (`200`) / Error Statuses | Rate Limit & Side Effects | Tables & Tests |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/onboarding` | `GET` | **USER** | Query/cookie | `200 { profile, skills, onboardingStatus }`. `401`. | Calls `getUserCareerDataSnapshot` (unneeded `certificates` read defect). | `student_profiles`, `user_skills` · `test_career_path_security.mjs` |
| `/api/onboarding/parse-resume` | `POST` | **USER** | `multipart/form-data` (`file <= 10 MB` PDF/DOCX/TXT) | `200 { success, claimedNotice, parsed: { fullName, headline, education, experienceCount, projectsCount, skills[] (confirmed:false) } }`. `400`, `401`, `429`. | `10 / 10 min` per user/IP (`rateLimit.ts`). In-memory parse only (no file/DB write). | None · `test_career_path_security.mjs` |
| `/api/onboarding/complete` | `POST` | **USER** | `{ targetRole, workMode, jobTypes, experienceBand, careerInterests, graduationYear, institution, degree, fieldOfStudy, preferredLocations, confirmedSkills[], rejectedSkills[] }` | `200 { success, profile, skills, goalSet }`. `401`, `500`. | Upserts profile + `confirmedSkills`; deletes `rejectedSkills`. | `student_profiles`, `user_skills` · `test_student_profile_day1.mjs` |
| `/api/onboarding/skip` | `POST` | **USER** | `{}` | `200 { success, profile }`. `401`. | Sets `onboarding_status = 'skipped'`, `onboarding_skipped_at`. | `student_profiles` · `test_career_path_security.mjs` |

---

## 3. Resume, ATS & Tailoring (`9` Routes)

| Endpoint | Methods | Auth / Role | Request Shape | Response / Error Statuses | Rate Limit & Side Effects | Tables & Tests |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/resume/analyze` | `POST` | **Public (Guest rate-limited) + USER** | `multipart/form-data` (`file`, `jobDescription?`, `jobTitle?`, `company?`, `allowUncertainOverride?`) OR JSON `{ resumeText, ... }` | `200` full `ResumeAnalysisResult`. `400` bad file/JSON, `422` non-resume document, `429` guest limit. | Guest: `5 / 10 min` (`sra_visitor_id` / IP in `proxy.ts`). Records `resumes` + `resume_analyses`. | `visitors`, `resumes`, `resume_analyses` · `test_deterministic_ats_scoring.mjs`, `test_resume_document_validation.mjs` |
| `/api/resume/improve` | `POST` | **USER (Proxy-only bug)** | `{ sectionName?, originalContent, jobDescription?, jobTitle? }` | `200 { improvedContent, reasoning, metricImpact }`. `400`, `401` (proxy), `500`. | Missing upfront `getUserFromRequest` in handler! | None (AI/fallback) · `test_resume_improver_preservation.mjs` |
| `/api/resume/tailor` | `POST` | **USER (Proxy-only bug)** | `{ resumeText, jobTitle?, company?, jobDescription, allowUncertainOverride? }` | `200` `{ tailoredSummary, suggestedBullets[], recommendedSkills[] }`. `400`, `401` (proxy), `422` non-resume. | Missing upfront `getUserFromRequest` in handler! | None (AI/fallback) · `test_job_tailoring_workflow.mjs` |
| `/api/user/resumes` | `GET, POST, PUT, DELETE` | **USER** | `GET`: list owned; `POST/PUT`: `{ id?, title, templateId, resumeData, isActive? }`; `DELETE`: `?id=` | `200/201` resume payload. `400`, `401`, `404`. | Saves/updates user's resumes; syncs `user_skills` if configured. | `resumes` · `test_resume_management_comprehensive.mjs` |
| `/api/user/resumes/versions` | `GET, POST, PUT` | **USER / ADMIN** | `GET ?resumeId=&versionId=&userId=`; `POST { resumeId?, resumeData, changeSummary? }`; `PUT { versionId }` | `200/201` `{ versions \| version \| preRestoreCheckpoint }`. `400`, `401`, `403`, `404`. | `POST` deduplicates (`isDuplicate: true` → `200`); `PUT` creates checkpoint + restores. | `resume_versions`, `resumes` · `test_resume_versions_flow.mjs`, `test_versions_api_http.mjs` |
| `/api/user/resumes/versions/restore` | `POST` | **USER** | `{ versionId }` | `200 { success, resumeData, newVersion, preRestoreCheckpoint }`. `400`, `401`, `404`. | Same atomic checkpoint-before-restore behavior. | `resume_versions`, `resumes` · `test_phase1_database_and_versioning.mjs` |
| `/api/user/analyses` | `GET` | **USER** | Query cookie | `200 { analyses[] }`. `401`. | Owner-scoped read. | `resume_analyses` · `authenticated.spec.ts` |
| `/api/user/analyses/[id]` | `GET` | **USER** | Path `id` | `200 { analysis }` or `404`. `401`. | Owner-scoped single analysis detail. | `resume_analyses` · `e2e/learning.spec.ts` |
| `/api/user/improvements` | `GET, POST` | **USER** | `GET`: list; `POST`: `{ resumeId?, category, title, beforeText, afterText }` | `200/201` improvement records. `400`, `401`. | Persists accepted/generated rewrites. | `resume_improvements` · `test_resume_improver_preservation.mjs` |

---

## 4. Student Profile, Dashboard, Career Intelligence, Projects & Interviews (`18` Routes)

| Endpoint | Methods | Auth / Role | Request Shape | Response / Error Statuses | Side Effects & Tables |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/dashboard` | `GET` | **USER** | Cookie | `200` summary dashboard payload. `401`. | `users`, `resumes`, `resume_analyses`, `job_applications`, `assessments` |
| `/api/user/dashboard` | `GET` | **USER** | Cookie | `200 { user, ...getUserDashboardData }`. `401`. | Same + `user_skills`, `verified_skills`, legacy `certificates` count |
| `/api/student/context` | `GET` | **USER** | Cookie | `200 { context: UnifiedStudentContext }`. `401`. | Reads all profile/resume/job/skill/project/learning tables |
| `/api/student/profile` | `GET, PUT` | **USER** | `PUT`: student academic & career goal fields | `200 { profile }`. `400`, `401`. | `student_profiles`, `user_career_goals` |
| `/api/student/readiness` | `GET` | **USER** | Cookie | `200 { success, readiness, targetRole, studentProfile, metrics }`. `401`. | Computes deterministic readiness from `UnifiedStudentContext` |
| `/api/student/readiness-history` | `GET` | **USER** | Cookie | `200 { history[] }`. `401`. | `career_readiness_history` |
| `/api/career/actions` | `GET` | **USER** | Cookie | `200 { actions[] }`. `401`. | Computed from `careerActionEngine.ts` |
| `/api/career/profile` | `GET, PUT` | **USER** | `PUT`: career goal & preference fields | `200 { profile }`. `401`. | `student_profiles`, `user_career_goals`, `user_skills` |
| `/api/career/skill-gap` | `POST` | **USER** | `{ targetRole?, jobDescription?, currentSkills? }` | `200 { matchScore, missingSkills, missingTools, ... }`. `400`, `401`. | Read + optional Gemini enrichment |
| `/api/career/roadmap` | `GET, POST, PATCH` | **USER** | `GET ?targetRole=`; `POST` generate/save; `PATCH` step updates | `200 { success, goalSet, roadmap }`. `401`. Returns `goalSet: false` if role unset. | `user_learning_roadmaps`, `user_career_goals` · `test_personalized_career_path.mjs` |
| `/api/career/roadmap/progress` | `GET, POST` | **USER** | `GET ?roleSlug=`; `POST { roleSlug, itemType, itemKey, status ('pending'\|'in_progress'\|'completed'), notes? }` | `200 { progress }`. `400`, `401`. | `user_roadmap_progress` |
| `/api/career/projects` | `GET, POST` | **USER** | `POST { title, difficulty?, targetRole?, techStack?, ... }` | `200/201 { success, project }`. `400`, `401`. | `guided_projects` · `test_ai_project_coach.mjs` |
| `/api/career/projects/recommendations` | `GET` | **USER** | Query params | `200 { recommendations[] }`. `401`. | `guided_projects` + `roleProfiles` / Gemini |
| `/api/career/projects/[id]` | `GET, PATCH, DELETE` | **USER** | `PATCH` milestone/status/progress; `DELETE` remove | `200 { project }`. `401`, `404` if not owned. | `guided_projects` · `test_project_mentor_comprehensive.mjs` |
| `/api/career/projects/[id]/mentor` | `POST` | **USER** | `{ message, history? }` | `200 { reply }`. `400`, `401`, `404`. | `guided_projects` + Gemini/`projectMentor` |
| `/api/career/projects/[id]/export` | `POST` | **USER** | `{}` | `200 { markdown, filename }`. `401`, `404`. | `guided_projects` |
| `/api/career/interview` | `GET, POST` | **USER** | `GET ?sessionId=`; `POST { action: 'start'\|'evaluate'\|'finish', ... }` | `200 { success, session \| evaluation }`. `400` (missing role on start), `401`, `404`. | `user_interview_sessions`, `guided_projects` · `test_career_copilot_integration.mjs` |
| `/api/user/profile` | `GET, PUT, POST` | **USER** | Profile name/preferences update | `200 { user }`. `400`, `401`. | `users`, `student_profiles` |

---

## 5. Job Search, Match & Applications (`9` Routes)

| Endpoint | Methods | Auth / Role | Request Shape | Response / Error Statuses | Rate Limit, Side Effects & Tables |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/jobs` | `GET` | **USER (Proxy-only bug)** | Legacy/curated job listing query | `200 { jobs[] }`. `401` (proxy). | No in-handler auth check (`C3`). |
| `/api/jobs/search` | `GET, POST` | **USER (Proxy-only bug)** | Query params or JSON `{ keywords, location, radiusKm, workplaceType, employmentType, experienceLevel, salaryMin, postedWithinDays, sortBy, page, limit, resumeSkills, candidateContext }` | `200 { jobs[], totalJobs, activeSources[], unavailableSources[] }`. `400`, `413` (`>32KB`), `429` (`30/60s` IP). | In-memory rate limit & `naukriCooldown`. Writes `job_searches`, `job_search_results` · `test_job_platform_regression.mjs` |
| `/api/jobs/nlp-search` | `POST` | **USER (Proxy-only bug)** | `{ query }` | `200 { filters, jobs? }`. `400`, `401` (proxy). | `jobMatcher` NLP prompt + fallback · `test_job_search_spelling_tolerance.mjs` |
| `/api/jobs/suggestions` | `POST` | **USER (Proxy-only bug)** | `{ query, kind? }` | `200 { suggestions[] }`. `401` (proxy). | Autocomplete (`suggestions.ts`) · `job-role-autocomplete.spec.ts` |
| `/api/job/match` | `POST` | **USER (Proxy-only upfront bug)** | `{ resumeId?, jobId?, resumeText, jobTitle?, company?, jobDescription (>=20 chars), allowUncertainOverride? }` | `200` `JobMatchResult`. `400`, `422` non-resume. | Writes `job_matches` · `test_job_tailoring_workflow.mjs` |
| `/api/user/jobs` | `GET` | **USER** | Cookie | `200 { jobs[] }`. `401`. | Owner saved jobs (`job_applications`) · `test_learning_workflow.mjs` |
| `/api/user/applications` | `GET, POST, PUT, DELETE` | **USER** | Manual save / edit / delete job application | `200/201` application(s). `400`, `401`, `404`. | `job_applications` (`job_id`/`job_url` nullable) · `test_learning_discovery.mjs` |
| `/api/user/applications/apply` | `POST` | **Optional Auth (Proxy USER)** | `{ jobId?, jobTitle, company, location?, source?, jobUrl (http/https), resumeId?, ... }` | `200 { success, applicationId, externalUrl, isAuthenticated }`. `400` invalid URL/fields. | Inserts `'Application pending'` in `job_applications` if signed in. |
| `/api/user/applications/confirm` | `POST` | **USER** | `{ applicationId, status ('Applied'\|'Ready to apply'\|'Saved'), resumeId? }` | `200 { success, message, application }`. `400`, `401`. | Updates `job_applications` + `applied_confirmed_at`. |

---

## 6. Skills, Assessments, Proctoring, Chat, My Data & Feedback (`14` Routes)

| Endpoint | Methods | Auth / Role | Request Shape | Response / Error Statuses | Side Effects & Tables |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/skills` | `GET` | **USER** | Query | `200 { skills[] }`. `401`. | `skills_catalog` |
| `/api/user/skills` | `GET, POST, DELETE` | **USER** | `POST { name, category, claimDirectly? }`; `DELETE ?skill=` | `200/201 { skills \| skill }`. `400`, `401`. | `user_skills` (syncs history safely). |
| `/api/user/skills/[id]` | `DELETE` | **USER** | Path `id` | `200 { success }`. `401`, `404`. | `user_skills` (preserves `assessments`). |
| `/api/user/assessments` | `GET` | **USER** | Cookie | `200 { assessments[] }`. `401`. | `assessments` |
| `/api/assessments/start` | `POST` | **USER** | `{ skill }` | `200 { attemptId, questions[], timeLimitSeconds, passPercentage }`. `400`, `401`. | `assessments`, `assessment_question_snapshots` |
| `/api/assessments/submit` | `POST` | **USER** | `{ attemptId, userAnswers, proctoringEvents[], durationSeconds, terminationReason? }` | `200` graded result + `topicBreakdown`. `400`, `401`, `403`, `404` non-owner. | Ownership-first `gradeOwnedAssessment`. Writes `assessments`, `snapshots`, `verified_skills`, `user_skills`, `proctoring_events`, `audit_events`. Zero certificates! |
| `/api/proctoring/session` | `POST, GET` | **USER / ADMIN** | `{ assessmentId, status, cameraStatus, consentGiven, ... }` | `200 { success, sessionId }`. `401`, `403`. | `live_proctoring_sessions` · `test_proctoring_auth_regression.mjs` |
| `/api/proctoring/frame` | `POST, GET` | **POST: USER/ADMIN; GET: ADMIN** | `POST { assessmentId, frame }`; `GET ?assessmentId=` | `200`. `401`, `403` (missing consent or non-active), `404`. | In-memory frame `Map` (`saveLiveStreamFrame` defect!). `POST` line 40 skips check if `session.user_id` null! |
| `/api/proctoring/heartbeat` | `POST` | **USER / ADMIN** | `{ assessmentId, status?, cameraStatus?, streamHealth?, frameRate?, resolution? }` | `200 { success, timestamp }`. `401`, `403`. | `live_proctoring_sessions` |
| `/api/proctoring/signal` | `POST, GET` | **USER / ADMIN** | WebRTC `offer` / `answer` / `candidate` | `200`. `401`, `403`. | `live_proctoring_sessions` |
| `/api/chat` | `POST` | **USER** | `{ message (<=2000), history (<=10 msgs), context? }` | `200 { reply, provider, isLive }`. `400`, `401`, `413` (`>16KB`), `429` (`12/5m` + concurrency `1`), `499` aborted. | Policy guard → `learningReply` → Gemini / deterministic fallback. Reads all context; writes 0 chat rows (`D3` pending) · `test_chat_assistant_grounding.mjs` |
| `/api/user/my-data` | `GET, PATCH, DELETE` | **USER** | `PATCH { action: 'addSkill'\|'confirmSkill'\|'deleteSkill'\|'updateProfile', ... }`; `DELETE { confirm: 'CLEAR' }` | `200 { success, ...snapshot }`. `400`, `401`, `404`. | `student_profiles`, `user_skills`, `user_career_goals`, `user_learning_roadmaps`, `user_roadmap_progress` |
| `/api/user/my-data/export` | `GET` | **USER** | Cookie | `200` complete private JSON export (includes labeled legacy `certificates`). `401`. | Read-only across all user tables · `test_learning_workflow.mjs` |
| `/api/feedback` | `POST` | **USER (Proxy)** | `{ rating, category?, feedback\|message, suggestions? }` | `200 { success, data }`. `400`, `401` (proxy). | `feedback`, `visitors` |

---

## 7. External Learning & Retired Legacy Certificates (`6` Routes)

| Endpoint | Methods | Auth / Role | Request Shape | Response / Error Statuses | Side Effects, Tables & Tests |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/learning/items` | `GET` | **USER (Proxy)** | Query (`q, price, provider, category, role, discipline, skill, level, format, language, market, sort, cursor`) | `200 { items[], total, facets, nextCursor? }`. `401`. | Imports pilot idempotently if needed; read-only cached search (`recommendations.ts`) · `e2e/learning.spec.ts` |
| `/api/learning/items/[id]` | `GET` | **USER (Proxy)** | Path `id`, `?market=` | `200 { item, offers[], evidence[] }`. `401`, `404`. | `external_learning_items`, `learning_offers`, `learning_verification_events`, `learning_item_facets` · `e2e/learning.spec.ts` |
| `/api/user/learning/[...action]` | `GET, POST` | **USER** | `GET`: `plan`, `recommendations` (`?mode=career&market=&includeCompleted=1`), `tracking`, `credentials`, `library`. `POST`: `tracking`, `credentials`, `credentials/resume`, `reports`. | `200` JSON. `400`, `401`, `404`, `409` revision conflict. | Atomic transactions (`personal.ts`), `careerEngine.ts`, cache invalidation · `test_learning_workflow.mjs`, `test_learning_recommendations_r3.mjs` |
| `/api/user/courses` *(Legacy)* | `GET, POST` | **USER** | `POST { courseId, lessonsCompleted (safe integer) }` | `200 { courses \| progress }`. `400`, `401`. | Legacy checklists (`courses`, `course_progress`). |
| `/api/certificates` *(Retired)* | `GET` | **Public** | `?code=` | **`410`** `{ message: 'Internal certificate verification has been retired.' }` (`Cache-Control: no-store`). | Zero DB reads · `e2e/learning.spec.ts` |
| `/api/user/certificates` *(Legacy Alias)* | `GET` | **USER** | Optional `?code=` | `401` if guest; `410` if `?code=`; `200 { certificates }` from `user_external_credentials`. | Read-only (`private, no-store`) · `e2e/learning.spec.ts` |

---

## 8. Admin Console APIs (`13` Routes — All Strictly `ADMIN`)

| Endpoint | Methods | Purpose & Key Contract | Tables & Tests |
| :--- | :--- | :--- | :--- |
| `/api/admin/stats` | `GET` | Platform-wide user, resume, ATS, job, assessment, feedback counts. | Aggregate read across core tables · `test_admin_security_regression.mjs` |
| `/api/admin/users` | `GET, POST` | List/filter users (`GET`); admin-create user (`POST`). | `users`, `admin_users`, `audit_events` · `test_admin_security_regression.mjs` |
| `/api/admin/users/[id]` | `GET, PATCH, DELETE` | View single user detail (`GET`); update role/active/password with last-admin protection (`PATCH`); atomic full purge `deleteUserAndData` (`DELETE`). | All user-linked tables + `audit_events` · `test_account_deletion_completeness.mjs` |
| `/api/admin/records` | `GET, DELETE` | Inspect or delete specific system records by table/ID with audit logging. | Core tables + `audit_events` |
| `/api/admin/skills` | `GET, PATCH, PUT` | Manage `skills_catalog` entries (toggle active, edit category/description). | `skills_catalog`, `audit_events` |
| `/api/admin/questions` | `GET, POST, PUT, PATCH, DELETE` | CRUD + soft-delete `assessment_questions`. | `assessment_questions`, `audit_events` |
| `/api/admin/assessments/config` | `GET, POST` | Read/update `assessment_configs` (`questions_count`, `pass_percentage`, `time_limit_minutes`). | `assessment_configs`, `audit_events` |
| `/api/admin/assessments/attempts` | `GET` | Paginated candidate attempts + attempt snapshot & violation detail. | `assessments`, `assessment_question_snapshots`, `proctoring_events` |
| `/api/admin/proctoring` | `GET, POST` | List active/recent `live_proctoring_sessions` and send admin terminate/flag actions. | `live_proctoring_sessions`, `proctoring_events`, `audit_events` |
| `/api/admin/feedback` | `PATCH` | Update `feedback.status` (`new` / `reviewed` / `resolved`). | `feedback`, `audit_events` |

*(Plus the 3 `/api/admin/auth/*` endpoints listed in § 1 and Next.js Server Actions in `/admin/learning` = complete admin surface.)*

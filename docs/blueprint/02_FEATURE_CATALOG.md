# 02 — Feature Catalog

**Document Status:** Complete (Batch B1)  
**Scope:** Complete functional and behavioral specification for all **18** feature modules extracted from `D:\projects\builder-github`.  
**Conventions:** Status labels follow [00_README_AND_STATUS.md](./00_README_AND_STATUS.md#2-status-labels-legend). Every module explicitly separates **MUST KEEP** (required product behavior & invariants) from **FREE TO CHANGE** (visual layout, framework, UI implementation).

---

## Feature Index

1. [Authentication & Sessions (Student & Admin)](#1-authentication--sessions-student--admin)
2. [Onboarding Flow](#2-onboarding-flow)
3. [Student Dashboard & Career Readiness Score](#3-student-dashboard--career-readiness-score)
4. [Resume Builder, Templates, Versions & A4 PDF Export](#4-resume-builder-templates-versions--a4-pdf-export)
5. [ATS Checker, Deterministic Scoring Engine & Document Validation](#5-ats-checker-deterministic-scoring-engine--document-validation)
6. [Resume AI Improver & Job Tailoring](#6-resume-ai-improver--job-tailoring)
7. [Job Match Evaluation](#7-job-match-evaluation)
8. [Job Discovery, Multi-Source Search & Application Tracker](#8-job-discovery-multi-source-search--application-tracker)
9. [Skills Assessments & Live Proctoring (Maintenance Mode)](#9-skills-assessments--live-proctoring-maintenance-mode)
10. [Project Mentor / AI Project Coach](#10-project-mentor--ai-project-coach)
11. [Career Roadmap, Career Guidance & Role Profiles](#11-career-roadmap-career-guidance--role-profiles)
12. [Interview Preparation & Answer Evaluation](#12-interview-preparation--answer-evaluation)
13. [AI Assistant (Career Copilot) & Visual Companion](#13-ai-assistant-career-copilot--visual-companion)
14. [Profile, My Career Data, Privacy Export & Account Deletion](#14-profile-my-career-data-privacy-export--account-deletion)
15. [User Feedback](#15-user-feedback)
16. [Admin Console & Audit Logging](#16-admin-console--audit-logging)
17. [External Course & Certification Discovery, Recommendations & My Learning](#17-external-course--certification-discovery-recommendations--my-learning)
18. [Legacy, Public Static & Removed Features](#18-legacy-public-static--removed-features)

---

## 1. Authentication & Sessions (Student & Admin)

### Purpose
Provide separate, fail-closed account registration, login, logout, and stateless cryptographic session management for students/job seekers (`USER`) and administrators (`ADMIN`).

### User Stories
- As a job seeker, I want to register and log in with email and password so my resumes, analyses, goals, and tracking history remain private across sessions.
- As an administrator, I want an isolated login flow so administrative powers are strictly separated from student accounts.
- As an already signed-in user visiting `/login` or `/register`, I want to be redirected to `/dashboard` (unless a `?from=` override exists).

### Main Flows (Step-by-Step)
1. **Student Registration (`/register` → `POST /api/auth/register`):**
   - User submits `fullName`, `email`, `password`, `confirmPassword`.
   - API validates inputs, derives/assigns `sra_visitor_id` cookie (`getOrCreateVisitorId`), calls `registerUser` (scrypt + 16-byte salt), generates 7-day `HMAC-SHA256` token (`createSessionToken`), sets `HttpOnly` `sra_user_session` cookie and readable `sra_user_name` cookie.
2. **Student Login (`/login` → `POST /api/auth/login`):**
   - User submits `email`, `password`. Proxy enforces `checkAuthRateLimit(req, 'login')`.
   - `loginUser` verifies password via constant-time `scrypt` check, checks active status, records login, returns user + sets session cookies.
3. **Admin Login (`/admin/login` → `POST /api/admin/auth/login`):**
   - Admin submits `email`, `password`. Proxy enforces `checkAuthRateLimit(req, 'admin_login')`.
   - Verifies against `admin_users` (`getAdminByEmail`, `verifyPassword`), sets `HttpOnly` `sra_admin_session` cookie.
4. **Logout (`POST /api/auth/logout`, `POST /api/admin/auth/logout`):**
   - Clears session cookies; admin logout also records session revocation (`revokeAdminSession`).
5. **Startup & Request Gate (`src/instrumentation.ts`, `src/proxy.ts`):**
   - In production (`NODE_ENV=production` or `VERCEL`), startup fails closed if `ADMIN_SESSION_SECRET || SESSION_SECRET` is `< 32` chars.
   - `proxy.ts` validates `sra_user_session` / `sra_admin_session` signatures (`verifySessionToken`), checks CSRF `Origin === Host` on mutating requests, redirects unauthenticated page requests to `/login?from=...` or `/admin/login?from=...`, and returns `401` on protected `/api/*`.

### Inputs & Outputs
- **Register Input:** `{ fullName, email, password, confirmPassword }`. **Output:** `200` `{ success, message, user }` + `Set-Cookie`.
- **Login Input:** `{ email, password }`. **Output:** `200` `{ success, message, user }` + `Set-Cookie`.
- **Me (`GET /api/auth/me`, `GET /api/admin/auth/me`):** Returns current actor summary or `401`.

### Business Rules & Validation Limits
- `fullName` length `>= 2` chars (`register/route.ts:11`); email matches `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` and case-insensitive uniqueness enforced; password `>= 6` chars (`register/route.ts:33`, admin bootstrap requires `>= 12` per `docs/production_setup.md`).
- Token claims (`src/lib/sessionAuth.ts`): `sub`, `email`, `role` (`'USER' | 'ADMIN'`), `iat`, `exp` (`7` days). Rejects `exp <= iat`, future `iat > now + 60s`, or `now > exp`.
- Auth Rate Limits (`src/lib/rateLimit.ts:132`): `login`: 10 / 5 min; `admin_login`: 5 / 5 min; `register`: 5 / 15 min per IP.

### Edge Cases & States
- **Deactivated User:** `login/route.ts:55` returns `403`.
- **Invalid/Tampered Cookie:** `proxy.ts:207,243` deletes invalid cookie and redirects to login.
- **Loading/Error:** Auth forms show submission loading disablement and generic error banners (`"Invalid email or password."` — no email enumeration on login).

### Permissions & Data Touched
- **Tables:** `users`, `admin_users`, `visitors`, `audit_events`.
- **AI Involvement:** None. **Dependencies:** All protected features depend on this module.

### Status & Defects
- **Status:** `IMPLEMENTED AND BUGGY/PARTIAL` (Core auth & HMAC verified `24/24` in `test_auth_security_comprehensive.mjs` & `23/23` in `test_serverless_session_and_isolation.mjs` [`AGENT_LOG.md`, 2026-11-18]; however rate limiting is in-memory and resets across serverless instances).
- **Known Defects:** (1) Process-local `Map` in `rateLimit.ts` fails distributed limits on Vercel; (2) Sync `verifyAdminToken` skips DB revocation check on PostgreSQL vs `verifyAdminTokenAsync`; (3) `register` allows 6-character passwords (weak by modern standards); (4) `test` harness `next dev` login rate limits caused 429 collisions in monolithic Playwright runs (`AGENT_LOG.md`, 2026-11-15).
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** a production environment with missing or `< 32` char session secret, **When** the server boots, **Then** initialization fails closed with a fatal error.
- **Given** a valid user email and wrong password, **When** `POST /api/auth/login` is called, **Then** `401` is returned with `"Invalid email or password."` without revealing whether the email exists.
- **Given** an unauthenticated request to `/dashboard` or `/api/user/resumes`, **When** processed by auth middleware, **Then** `/dashboard` redirects (`307`) to `/login?from=%2Fdashboard` and `/api/user/resumes` returns `401`.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Separate user & admin session namespaces/secrets, fail-closed secret length `>= 32` in prod, `HttpOnly` signed cookies, generic login errors, case-insensitive email uniqueness, active/revocation checks, CSRF origin check, DB-backed rate limiting (upgraded from in-memory).
- **FREE TO CHANGE:** Password policy strength threshold (recommend raising to 8–12 chars), JWT vs opaque DB session token format, auth UI page styling.

---

## 2. Onboarding Flow

### Purpose
Capture a new student's target career role, academic profile, work/location preferences, and confirmed initial skills—optionally seeded from an uploaded resume—so all downstream recommendations and roadmaps are immediately personalized without inventing claims.

### User Stories
- As a new user, I want to optionally upload my PDF/DOCX/TXT resume to extract candidate skills and education as **unconfirmed drafts** so I save time entering data.
- As a student who doesn't have a resume yet, I want to skip onboarding (`POST /api/onboarding/skip`) or set my role manually without being forced into a fabricated default role.

### Main Flows
1. **Load State (`/onboarding` → `GET /api/onboarding`):** Loads current onboarding status, student profile, and skills.
2. **Optional Resume Seed (`POST /api/onboarding/parse-resume`):**
   - Validates `file <= 10 MB`, extracts text in memory (`extractResumeText`), parses structure (`parseResumeTextToResumeData`).
   - Returns extracted `fullName`, `headline`, `education`, `experienceCount`, `projectsCount`, and `skills` with `source: 'resume_parsed'`, `confirmed: false`, and notice: `"Parsed resume items are unconfirmed claims until you review and confirm them."` Raw uploaded file is discarded.
3. **Confirm & Complete (`POST /api/onboarding/complete`):**
   - Saves `student_profiles` (`targetRole`, `institution`, `degree`, `fieldOfStudy`, `graduationYear`, `studentType`, `targetWorkType`, `preferredLocations`, `onboardingStatus: 'completed'`, `preferences`), deletes any `rejectedSkills`, and calls `bulkUpsertUserSkills` with `confirmedSkills`.
4. **Skip (`POST /api/onboarding/skip`):** Marks onboarding skipped without setting a fake target role.

### Inputs & Outputs
- **Parse Input:** `multipart/form-data` (`file`). **Output:** `200` `{ success, claimedNotice, parsed }`.
- **Complete Input:** `{ targetRole, workMode, jobTypes, experienceBand, careerInterests, graduationYear, institution, degree, fieldOfStudy, preferredLocations, confirmedSkills, rejectedSkills }`. **Output:** `200` `{ success, profile, skills, goalSet }`.

### Business Rules & Validation Limits
- `MAX_FILE_SIZE_BYTES = 10 MB`; `checkParseResumeRateLimit`: 10 parses / 10 min per user+IP (`rateLimit.ts:190`).
- `workMode` enum: `'remote' | 'hybrid' | 'onsite' | 'any'`.
- `experienceBand` enum: `'student' | 'fresher' | 'early_career' | 'experienced'`.
- `graduationYear` bounded: `1980 <= y <= currentYear + 10` else `0`.
- `targetRole` resolves against `findCuratedRoleProfile`; unknown roles are kept as custom `targetRole` with `targetRoleSlug: null` (never silently defaulted).

### Edge Cases & States
- Empty/corrupt/scanned PDF → `400` extraction error prompting manual entry.
- Unauthenticated user → `401`.
- Empty state / skipped → User lands on dashboard with `"Set your goal"` prompt rather than hidden default role.

### Permissions & Data Touched
- **Permissions:** Authenticated `USER` only (`getUserFromRequest`).
- **Tables:** `student_profiles`, `user_skills`, `user_career_goals` (read via snapshot).
- **AI Involvement:** None (uses deterministic `parseResumeTextToResumeData`).
- **Dependencies:** Depends on Auth, `extractResumeText`, `roleProfiles`; feeds Profile, Dashboard, Roadmaps, Learning.

### Status & Defects
- **Status:** `IMPLEMENTED AND WORKING` (Verified in `test_career_path_security.mjs` `5/5`, `AGENT_LOG.md` 2026-11-26, and `test_student_profile_day1.mjs` `15/15`, 2026-11-18).
- **Known Defects:** `GET /api/onboarding` historically invokes `getUserCareerDataSnapshot`, needlessly querying `certificates` (`docs/LEGACY_CERTIFICATE_IMPACT.md`). Rate limiter for parse-resume is in-memory.
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** an authenticated user uploads a valid 2 MB PDF resume to `/api/onboarding/parse-resume`, **When** parsed, **Then** skills return with `confirmed: false` and the raw file is not persisted on disk.
- **Given** a user completes onboarding without selecting a role, **When** `POST /api/onboarding/complete` finishes, **Then** `goalSet` is `false` and no fake role is assigned.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** In-memory resume parsing (no raw file persistence), unconfirmed status until user confirmation, skip capability, no silent default role, 10 MB & rate limits.
- **FREE TO CHANGE:** Step wizard layout, multi-step vs single-page onboarding UI.

---

## 3. Student Dashboard & Career Readiness Score

### Purpose
Serve as the authenticated home hub (`/dashboard` and signed-in `/`), summarizing the student's Career Readiness Score (`0–100`), prioritized next career actions, milestone timeline, resume summary, applications overview, and learning status.

### User Stories
- As a student, I want to see an honest, explainable Career Readiness score based on my real profile, resume ATS score, projects, skills, and applications so I know what to work on next.
- As a returning user, I want recommended next actions ordered by impact without fabricated numbers or false "certificate earned" counts.

### Main Flows
1. **Dashboard Load (`/dashboard` → `GET /api/user/dashboard` & `GET /api/dashboard`):**
   - Aggregates user's resumes, analyses, applications, assessments, skills, career goal, and milestones via `getUserDashboardData(user.id)`.
2. **Readiness & Next Actions (`GET /api/student/readiness`, `GET /api/student/readiness-history`, `GET /api/career/actions`):**
   - Evaluates `UnifiedStudentContext` via `generateCareerIntelligence` (`careerIntelligenceEngine.ts`) and `careerActionEngine.ts`.
   - Returns component scores, readiness score, prioritized actions, and historical trend from `career_readiness_history`.

### Inputs & Outputs
- **Inputs:** Session cookie (`user.id`).
- **Outputs:** Dashboard aggregate JSON (`user`, counts, timeline, achievements, resumes, applications) + explainable `readiness` breakdown and `nextActions`.

### Business Rules & Validation Limits
- Readiness history records periodic snapshots in `career_readiness_history`.
- Priority actions adapt dynamically to missing target role, missing resume, low ATS score (`< 70`), missing projects, or unassessed skills.

### Edge Cases & States
- **Brand-new Day-1 User:** All counts are `0`; readiness explains missing baseline items; empty cards prompt onboarding/builder rather than showing placeholder metrics (`test_student_profile_day1.mjs`).
- **Fetch Error:** Renders explicit error card (`StateViews.tsx`).

### Permissions & Data Touched
- **Permissions:** Authenticated `USER`, strictly filtered by `user.id`.
- **Tables:** `users`, `resumes`, `resume_analyses`, `assessments`, `verified_skills`, `user_skills`, `job_applications`, `career_readiness_history`, `guided_projects`, `user_career_goals`, `student_profiles`, `certificates` (legacy read), `course_progress` / `user_learning_tracking`.
- **AI Involvement:** Deterministic engine (`careerIntelligenceEngine.ts` + `careerActionEngine.ts`); zero AI requirement.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (Core dashboard & readiness verified in `career-workflow.spec.ts` and `test_career_intelligence_engine.mjs` `6/6`; however legacy certificate coupling remains in dashboard counts & HUD labels).
- **Known Defects:** (1) `getUserDashboardData` still counts `COMPLETED` on assessments vs `passed/failed/INCOMPLETE` stored by grader (`docs/LEGACY_CERTIFICATE_IMPACT.md:36`); (2) `CareerReadinessHUD.tsx` and `getUserDashboardData` still expose/label legacy internal certificate counts (`certificatesEarned`) which contradict the external-only certification policy.
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** a brand-new user with zero resumes and zero assessments, **When** they open `/dashboard`, **Then** all metric counters show `0` with actionable empty-state CTAs and zero fabricated scores.
- **Given** a user improves their resume and runs an ATS analysis, **When** `/api/student/readiness` is queried, **Then** the readiness score updates deterministically and explains why.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Strictly owner-scoped metrics, zero fabricated defaults, explainable readiness breakdown, honest empty states, exclusion of internal certificate awards in the new system.
- **FREE TO CHANGE:** Dashboard widget grid, chart library (`recharts` vs alternative), readiness formula weight tuning (if documented).

---

## 4. Resume Builder, Templates, Versions & A4 PDF Export

### Purpose
Enable users to create, edit, organize, preview across 17 templates (12 core + 5 supplementary), version with restore checkpoints, and export selectable-text DIN A4 PDF resumes.

### User Stories
- As a fresher or experienced candidate, I want a structured form editor with live A4 preview across multiple ATS-friendly templates so my resume matches recruiter expectations.
- As an active applicant, I want to save named version snapshots and restore older versions safely without losing my current draft.
- As a user, I want to export an A4 PDF with selectable text directly from the browser without layout clipping.

### Main Flows
1. **Load/Create Resume (`/builder` → `GET / POST /api/user/resumes`):**
   - Authenticated user loads saved resumes (`resumes` table) or initializes empty `ResumeData` (`initialData.ts`) / localStorage draft (`sra_builder_draft`).
   - Users can choose template (`RESUME_TEMPLATES`, normalized by `normalizeTemplateId`).
2. **Edit & Auto-Save (`ResumeContext.tsx`):**
   - Sections: `personalInfo`, `summary`, `skills` (`technical`, `tools`, `soft`), `experience`, `education`, `projects`, `certifications`, `achievements`, `publications` / custom.
   - `A4ResumeDocument.tsx` + `ResumeRenderer.tsx` render exact `210mm × 297mm` (`794px × 1123px` at 96 DPI) output. Includes `AtsFriendlyPreview` toggle.
3. **Version Snapshots (`POST /api/user/resumes/versions`) & Restore (`PUT /api/user/resumes/versions/restore`):**
   - Deduplicates identical consecutive snapshots (`isDuplicate`).
   - Restoring creates a pre-restore checkpoint version first so no work is lost (`test_resume_versions_flow.mjs`).
4. **PDF Export (`#toolbar-download-pdf`):**
   - Triggers `window.print()` with `@media print` and `@page { size: A4; margin: 0; }` (`globals.css`).

### Inputs & Outputs
- **Resume Payload:** `ResumeData` JSON (`src/types/resume.ts`), `templateId`, `title`, `is_active`.
- **Output:** Persisted `resumes` row + monotonically incremented `resume_versions` rows + print-ready A4 DOM.

### Business Rules & Validation Limits
- 17 canonical templates (`12` core + `5` supplementary in `src/lib/templates.ts:3–212`), plus 6 legacy template ID aliases in `normalizeTemplateId`.
- All templates except `modern-two-column` (`isVisualLayout: true`, 32% sidebar) are single-column `isAtsFriendly: true`.
- Certifications added via builder must preserve user-entered text; confirmed external learning insertions require explicit confirmation and target resume ID (no silent fallback to "latest resume").

### Edge Cases & States
- **Empty Resume in Template Picker:** Renders `MINI_SAMPLE_RESUME_DATA` ("Alexandra Chen") strictly inside miniature preview cards while keeping user's draft empty.
- **Concurrent Restore / Save:** Pre-restore checkpoint prevents overwriting unsaved changes.
- **No-change Save:** Returns `200` with `isDuplicate: true` instead of bloating `resume_versions`.

### Permissions & Data Touched
- **Permissions:** Authenticated `USER` (routes allow `ADMIN` inspection via `?userId=` in `versions/route.ts`). Strictly scoped by `user_id`.
- **Tables:** `resumes`, `resume_versions`.
- **AI Involvement:** None in builder core (delegated to Improver/Tailor).

### Status & Defects
- **Status:** `IMPLEMENTED AND WORKING` (Builder, templates `63/63` + deep `10/10`, and versioning `24/24` pass in logs [`AGENT_LOG.md`, 2026-11-18/26]; previous `2024` default year bug fixed on disk in `src/app/builder/page.tsx:4004`).
- **Known Defects:** (1) Landing copy / docs sometimes say "12 templates" while `RESUME_TEMPLATES` has 17 canonical entries (`12` primary + `5` supplementary); (2) Guest `/builder` session probe previously returned 401 before session discovery (mitigated in responsive pass, `AGENT_LOG.md` 2026-11-25).
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** a user saves Resume v1, edits a bullet, and restores v1, **When** restore executes, **Then** a pre-restore checkpoint version is saved first and the restored state becomes a new incremented version.
- **Given** a user adds a blank certification in the builder, **When** rendered in the new project, **Then** the issue date/year field is empty until the user supplies a real date (fixing the `2024` literal bug).
- **Given** the user prints/exports PDF, **When** `@media print` runs, **Then** the page exports clean selectable text at DIN A4 (`210mm × 297mm`) with no clipped lines.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Selectable-text A4 PDF export, monotonic non-destructive version history with pre-restore checkpoint & duplicate suppression, clear separation between template sample preview and actual user draft, explicit target-resume confirmation for external credentials, removal of default year `2024`.
- **FREE TO CHANGE:** Editor layout (step wizard vs accordion), number/design of templates, server-side vs browser-print PDF generator (provided selectable text & A4 fidelity hold).

---

## 5. ATS Checker, Deterministic Scoring Engine & Document Validation

### Purpose
Validate that an uploaded or pasted document is genuinely a resume/CV, then compute an explainable, 100% deterministic `0–100` ATS compatibility score across 4 fixed pillars without AI hallucination.

### User Stories
- As a guest or signed-in user, I want to upload a PDF/DOCX/TXT (or paste text) and get an immediate, repeatable ATS score so identical resumes always yield identical numbers.
- As a user, I want non-resume files (invoices, assignment sheets, certificates, legal contracts) to be rejected cleanly (`422`) rather than receiving a nonsense ATS score.

### Main Flows
1. **Input (`/ats-score`, `/analyzer` → `POST /api/resume/analyze`):**
   - Accepts `multipart/form-data` (`file` + optional `jobDescription`, `jobTitle`, `company`, `allowUncertainOverride`) or JSON (`resumeText`, optional JD fields).
2. **Text Extraction (`src/server/services/extractResumeText.ts`):**
   - In-memory buffer extraction (`<= 10 MB`), magic-byte verification (`%PDF-`, `PK\x03\x04` DOCX, UTF-8 TXT); 3-layer PDF parser (`pdfjs-dist` → Node buffer stream decoder → deterministic fallback).
3. **Normalization & Document Gate (`normalizeAtsInput`, `validateResumeDocument`):**
   - Normalizes line endings, quotes, dashes, bullets, spaces.
   - Scores positive structural signals vs negative domain patterns (`INVOICE_PATTERNS`, `ASSIGNMENT_PATTERNS`, `CERTIFICATE_PATTERNS`, `REPORT_PATTERNS`, `LEGAL_PATTERNS`). Non-resumes receive `HTTP 422` (`isValid: false`).
4. **Deterministic Scoring (`calculateDeterministicAtsScore` + `performAdvancedResumeAudit`):**
   - Computes 4 pillar scores, overall weighted score (`35/25/25/15`), readability, bullet strength, evidence consistency, duplicate verb checks, section-by-section feedback, missing info alerts, and top 3 prioritized suggestions.
5. **Optional AI Qualitative Enrichment (`analyzeResume` in `gemini.ts`):**
   - Only runs for qualitative feedback when Gemini is available; **never modifies numeric scores**.
6. **Persistence (when authenticated or tracking visitor):** Saves `resumes` and `resume_analyses` rows.

### Inputs & Outputs
- **Inputs:** File (`PDF`, `DOCX`, `TXT`, up to `10 MB`) or raw `resumeText`, optional `jobDescription` (`> 20` chars triggers JD matching), `jobTitle`, `company`.
- **Outputs:** `422` `{ message, validation }` if non-resume; or `200` full `ResumeAnalysisResult` (`overallAtsScore`, `keywordMatchScore`, `formattingScore`, `contentScore`, `sectionScore`, `sectionScores`, `evidenceConsistency`, `readabilityMetrics`, `detectedKeywords`, `missingKeywords`, `detectedSections`, `missingSections`, `topSuggestions`, etc.).

### Business Rules & Validation Limits
- **Fixed Pillar Weights (`MASTER_PROMPT.md` § 1):**
  `overall = round(keywordMatchScore * 0.35 + formattingScore * 0.25 + contentScore * 0.25 + sectionScore * 0.15)`.
- **Anonymous Rate Limit:** 5 scans / 10 min per visitor/IP (`rateLimit.ts:62`). Authenticated users bypass this limit.
- **Validation Thresholds:** Text `< 35` chars or `< 8` words rejected immediately as `EMPTY_OR_CORRUPT`.

### Edge Cases & States
- **Image-only PDF:** All 3 extraction layers yield `< 35` chars → `400` prompting user to use Paste Text tab.
- **Uncertain Document (`allowUncertainOverride`):** Allows borderline valid docs when user confirms override.
- **Hydration Delay on `/ats-score`:** Input-mode tabs (`Upload` / `Paste Text`) render `disabled` before hydration completes so early clicks are not dropped (`src/app/ats-score/page.tsx`, fixed `2026-11-26`).

### Permissions & Data Touched
- **Permissions:** Public (`POST /api/resume/analyze`, rate-limited for guests); saved history routes (`/api/user/analyses`, `/api/user/analyses/[id]`) require authenticated `USER` owner.
- **Tables:** `visitors`, `resumes`, `resume_analyses`.
- **AI Involvement:** Qualitative enrichment only via `resumeAnalyzer` prompt; deterministic engine is primary source of truth.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (Engine determinism `7/7` and document validation `17/17` pass, ATS SHA256 `F1ECC4B...` verified [`AGENT_LOG.md`, 2026-11-27]; however known scoring accuracy flaws remain queued for Task B1 in `MASTER_PROMPT.md`).
- **Known Defects:** (1) Substring section matching instead of standalone heading matching; (2) `hasContact` matches `/\+?\d{3}/` (any 3-digit year); (3) `formattingScore` duplicates section count (`sectionsDetectedCount/6`); (4) `metricMatches` counts 2-digit numbers like years (`2024`); (5) JD dynamic parser treats capitalized words as skills; (6) `consistencyScore` defaults to `80` when `0` skills detected and checks mere word repetition rather than bullet backing; (7) Anonymous scan rate limit keys on `sra_visitor_id` cookie before IP (bypassable by clearing cookies) and uses process-local `Map`.
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** the same normalized resume text and JD submitted twice, **When** scored, **Then** every numeric pillar and overall score is bit-for-bit identical.
- **Given** a tax invoice PDF uploaded to `/api/resume/analyze`, **When** validated, **Then** `HTTP 422` is returned and zero `resume_analyses` rows are written.
- **Given** `GEMINI_API_KEY` is missing or times out, **When** a valid resume is analyzed, **Then** full deterministic scores and top 3 actionable suggestions are returned within `< 500ms`.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** `100%` deterministic numeric scoring (`35/25/25/15` fixed weights), canonical input normalization, non-resume rejection gate (`422`), in-memory file parsing (`10 MB` max), anonymous guest scan access with IP-first rate limit, deterministic fallback, fixing the 6 accuracy defects listed above in the new build.
- **FREE TO CHANGE:** Breakdown UI charts (`AtsExplainabilityBreakdown`), keyword taxonomy extensibility (supporting non-software domains), PDF parsing library choice.

---

## 6. Resume AI Improver & Job Tailoring

### Purpose
Rewrite individual resume sections or tailor a full resume to a specific target job description using AI (with deterministic fallback), showing side-by-side diffs while strictly prohibiting fabricated experience, skills, companies, or metrics.

### User Stories
- As a job seeker, I want to paste a weak resume bullet or summary and get a stronger X-Y-Z phrasing without the AI inventing numbers I didn't supply.
- As an applicant, I want to tailor my resume to a JD and review every change side by side (`ResumeComparisonView.tsx`) before accepting it.

### Main Flows
1. **Section Improvement (`/improver` → `POST /api/resume/improve`):**
   - User provides `sectionName`, `originalContent`, optional `jobTitle`/`jobDescription`.
   - Calls `improveResumeSection` (`gemini.ts` + `resumeImprover` prompt) → returns `{ improvedContent, reasoning, metricImpact }`.
2. **Full Job Tailoring (`/improver` → `POST /api/resume/tailor`):**
   - User provides `resumeText`, `jobDescription`, optional `jobTitle`, `company`, `allowUncertainOverride`.
   - Validates `validateResumeDocument` (`422` on non-resume) → calls `tailorResumeToJob` (`jobMatcher` / `resumeImprover` logic) → returns tailored sections & suggestions for diff comparison (`ResumeComparisonView`).
3. **History (`/dashboard/improvements` → `GET /api/user/improvements`):** Lists saved improvement records for the authenticated owner.

### Inputs & Outputs
- **Improve Input:** `{ sectionName, originalContent, jobDescription?, jobTitle? }`. **Output:** `{ improvedContent, reasoning, metricImpact }`.
- **Tailor Input:** `{ resumeText, jobTitle?, company?, jobDescription, allowUncertainOverride? }`. **Output:** Tailored diff JSON (`422` if non-resume).

### Business Rules & Validation Limits
- `originalContent` must be non-empty string (`400` if empty).
- Tailoring requires both `resumeText` and `jobDescription` (`400` if missing) and authentic resume structure (`422`).
- Anti-fabrication prompt rule (`MASTER_PROMPT.md` Rule 16): Prompt explicitly forbids inventing employers, dates, degrees, or unprovided quantitative metrics (must use `[X%]` placeholders or qualitative framing when numbers are absent).

### Edge Cases & States
- **Gemini Offline / Quota Exceeded:** Deterministic fallback rewriter returns structured guidance and safe phrasing adjustments without crashing (`test_gemini_service_resilience.mjs`).
- **Non-Resume Pasted into Tailor:** Rejected at `422`.

### Permissions & Data Touched
- **Permissions:** Proxy-protected user routes (`proxy.ts`). **Tables:** `resume_improvements` (for saved improvements).
- **AI Involvement:** Heavy (`gemini.ts`, 12s timeout, model failover cascade) with deterministic fallback.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (`test_job_tailoring_workflow.mjs` `10/10`, `test_resume_improver_preservation.mjs`, `test_resume_comparison_view.mjs` `7/7` pass [`AGENT_LOG.md`, 2026-11-18/19]; however handler-level auth check is missing).
- **Known Defects:** `src/app/api/resume/improve/route.ts` and `src/app/api/resume/tailor/route.ts` do **not** call `getUserFromRequest(req)` inside the route handler itself, relying solely on Edge `proxy.ts` (`MASTER_PROMPT.md` Task C3 open issue).
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** a resume bullet `"Worked on database queries"`, **When** improved without metrics provided, **Then** the rewrite improves active phrasing without inventing fake percentages like `"45%"`.
- **Given** an unauthenticated request bypassing middleware hits `/api/resume/improve` or `/tailor` in the new system, **When** executed, **Then** the handler itself rejects with `401`.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Handler-level auth check, non-resume `422` validation gate on tailoring, zero fabrication of facts/metrics, user review/diff acceptance before overwrite, deterministic offline fallback.
- **FREE TO CHANGE:** Diff visualization layout (`ResumeComparisonView`), prompt phrasing refinements, interactive accept/reject per bullet.

---

## 7. Job Match Evaluation

### Purpose
Evaluate how well a user's resume matches a specific job posting (`jobTitle`, `company`, `jobDescription`), breaking down matched, partial, and missing skills and persisting match history.

### User Stories
- As a job seeker, I want to compare my resume against a target JD and see an honest match percentage, matched skills, partial skills, and missing keywords before applying.

### Main Flows
1. **Submit Match Request (`/job-match` → `POST /api/job/match`):**
   - Validates `resumeText` (non-empty) and `jobDescription` (`>= 20` chars).
   - Runs `validateResumeDocument` (`422` if non-resume).
   - Calls `matchResumeToJob` (`gemini.ts` + `jobMatcher` prompt + deterministic skill matching).
   - Persists `job_matches` record (`recordJobMatchEvent`) with `visitorId`, optional `userId`, `resumeId`, `jobId`, scores, and matched/partial/missing skill arrays.

### Inputs & Outputs
- **Input:** `{ resumeId?, jobId?, resumeText, jobTitle?, company?, jobDescription, allowUncertainOverride? }`.
- **Output:** `{ overallMatchScore, matchedSkills, partialSkills, missingSkills, recommendations, ... }`.

### Business Rules & Validation Limits
- `jobDescription.trim().length >= 20` required (`src/app/api/job/match/route.ts:26`).
- Non-resume `resumeText` blocked with `422`.

### Edge Cases & States
- DB persistence failure is non-blocking (logs error and still returns match result to caller, lines 75–77).
- Missing `jobTitle` / `company` defaults cleanly to `'Target Role'` / `'Target Company'` for prompt labels only.

### Permissions & Data Touched
- **Permissions:** Authenticated `USER` via `proxy.ts` (`POST /api/job/match`).
- **Tables:** `job_matches`, `visitors`.
- **AI Involvement:** `jobMatcher` prompt via Gemini with deterministic keyword fallback.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (Tested in `test_job_tailoring_workflow.mjs`; handler-level auth check missing).
- **Known Defects:** `src/app/api/job/match/route.ts` calls `getUserFromRequest(req)` at line 61 *after* running `matchResumeToJob`, rather than rejecting unauthenticated callers upfront with `401` inside the handler.
- **Priority:** `Should`

### Acceptance Criteria (Given / When / Then)
- **Given** a job description under 20 characters, **When** `POST /api/job/match` is called, **Then** `400` is returned.
- **Given** a valid resume and JD, **When** Gemini is unavailable, **Then** a deterministic match score and matched/missing skill arrays are still returned.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** `>= 20` char JD validation, non-resume `422` guard, matched/partial/missing breakdown, deterministic fallback, upfront handler-level auth check.
- **FREE TO CHANGE:** Match UI card layout, match history dashboard table (`/dashboard/jobs` / `/job-match`).

---

## 8. Job Discovery, Multi-Source Search & Application Tracker

### Purpose
Aggregate live job listings from multiple external APIs and public web sources with resilient cooldowns, spelling/location tolerance, resume-aware ranking, and a manual confirmation-based application tracker (zero auto-apply).

### User Stories
- As a job seeker, I want to search jobs across Adzuna, Jooble, LinkedIn public guest search, and Naukri with typo tolerance and resume skill matching so I don't miss relevant openings.
- As an applicant, I want to click "Apply" to open the employer's site in a new tab, then explicitly confirm whether I actually applied (`Applied` vs `Saved` vs `Ready to apply`) and track interview stages manually.

### Main Flows
1. **Query Autocomplete (`GET /api/jobs/suggestions`):** Suggests curated roles, skills, and locations (`suggestions.ts`).
2. **Search Execution (`/jobs` → `GET / POST /api/jobs/search`, `POST /api/jobs/nlp-search`):**
   - Validates query (`<= 120` chars), location (`<= 120` chars), page (`1..100`), limit (`5..50`), enum filters, payload (`<= 32 KB`).
   - Calls `executeJobSearch` (`src/server/services/jobs/search.ts`): normalizes query & spelling (`searchQuery.ts`), runs active providers (`adzuna.ts`, `jooble.ts`, `linkedin.ts`, `naukri.ts`), applies `naukriCooldown`, normalizes & deduplicates listings (`normalize.ts`, `dedupe.ts`), scores/ranks with optional `candidateContext` (`ranking.ts`), caches short-term (`cache.ts`), logs `job_searches` + `job_search_results`.
3. **Saved Jobs (`GET / POST / DELETE /api/user/jobs`):** Saves manual or provider-linked jobs into `job_applications` (used both for tracking and R3 course recommendations).
4. **Apply Intent & Manual Confirmation (`POST /api/user/applications/apply` → `POST /api/user/applications/confirm`):**
   - `/apply` validates `http:`/`https:` `jobUrl`, creates an `'Application pending'` row if signed in, returns `externalUrl`.
   - `/confirm` requires authenticated user and explicit status (`'Applied' | 'Ready to apply' | 'Saved'`) via `confirmJobApplication`.
5. **Status Progression (`GET / PATCH / DELETE /api/user/applications`):** Tracks stages (`Saved`, `Ready to apply`, `Application pending`, `Applied`, `Interview`, `Offer`, `Rejected`).

### Inputs & Outputs
- **Search Input:** Keywords, location, `radiusKm` (`0..500`), `workplaceType`, `employmentType`, `experienceLevel`, `salaryMin`, `postedWithinDays` (`0,1,3,7,14,30`), `sortBy`, `page`, `limit`, `candidateContext`.
- **Search Output:** Normalized job list with provider attribution, external URL, match score (if resume context sent), active/unavailable source statuses.

### Business Rules & Validation Limits
- Rate limit in `api/jobs/search/route.ts`: `30` searches / `60s` per IP (in-memory `Map` capped at `2,000` keys).
- All 4 job providers are kept (`MASTER_PROMPT.md` § 1 & E1).
- Application status transitions protect advanced states (`Interview`, `Offer`) from accidental downgrade (`SMART_RESUME_AI_COMPLETE_PROJECT_AUDIT.md` § 4).
- Manual saved jobs can omit `job_id` and `job_url` (PostgreSQL compatibility fixed in `20261127_learning_postgres_compat.sql`).

### Edge Cases & States
- **Provider Blocked / CAPTCHA (e.g., Naukri HTTP 406):** `naukriCooldown.ts` trips circuit breaker, enters cooldown window, returns honest unavailable status while Adzuna/Jooble/LinkedIn continue serving results.
- **Zero Results / Offline Providers:** Shows clear empty state with external search fallback link; never fabricates listings.
- **XSS URL Injection:** `apply/route.ts` rejects non-`http(s)` URLs (`javascript:`, `data:`).

### Permissions & Data Touched
- **Permissions:** `/api/jobs/search`, `/api/jobs`, `/api/jobs/nlp-search`, `/api/jobs/suggestions` are proxy-protected (`proxy.ts`), though `/api/user/applications/apply` checks `user` optionally; `/api/user/applications*` and `/api/user/jobs` strictly require `user`.
- **Tables:** `job_searches`, `job_search_results`, `job_applications`, `visitors`.
- **AI Involvement:** `nlp-search` parses natural language queries; core ranking/dedupe/spelling tolerance are deterministic.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (`test_job_platform_regression.mjs` `32/32` and `test_job_search_spelling_tolerance.mjs` `21/21` pass; however cooldown/cache/rate-limits are in-memory and mobile autocomplete has historical hydration timing issues).
- **Known Defects:** (1) `naukriCooldown.ts`, `jobs/cache.ts`, and `api/jobs/search` rate limiter use process-local memory (reset on every serverless invocation); (2) `/api/jobs*` and `/api/user/applications/apply` lack upfront `401` enforcement inside the handler itself (rely on `proxy.ts`); (3) No per-provider env kill-switch flags yet (`MASTER_PROMPT.md` E1); (4) Mobile-375 `JobSearchAutocomplete` hydration timing failure flagged for Task A3.
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** Naukri returns HTTP 406/429, **When** a job search executes, **Then** the cooldown engages without crashing and results from healthy providers still return with honest source status.
- **Given** a user clicks Apply on a job listing, **When** `POST /api/user/applications/apply` runs, **Then** the status is `'Application pending'` (never `'Applied'`) until the user confirms via `/confirm`.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Multi-source aggregation (including API + public guest/HTML sources under strict no-bypass/no-login/cooldown boundaries), external-only URL safety (`http`/`https`), honest unavailable source feedback, manual apply confirmation, DB-backed cooldown/rate-limiting in new build, upfront handler auth.
- **FREE TO CHANGE:** Search UI cards/filters, pagination mechanics, ranking weight adjustments.

---

## 9. Skills Assessments & Live Proctoring (Maintenance Mode)

### Purpose
Administer timed, multiple-choice skill assessments from a seeded question bank (`123` questions across `12` skills) with optional camera-consent proctoring, server-side snapshot grading, and verified skill tracking. *(In Maintenance Mode per `MASTER_PROMPT.md` § 0; internal certificate issuance is legacy/out-of-scope.)*

### User Stories
- As a candidate, I want to take a timed multiple-choice test on a skill (e.g., Python, SQL) so my assessed score appears on my profile and informs course recommendations.
- As an admin, I want to configure pass thresholds/durations, inspect candidate violations, and view live consented camera frames only while an exam is active.

### Main Flows
1. **Browse Skills (`/skills` → `GET /api/skills`, `GET /api/user/skills`):** Lists `12` skills catalog + user's assessed/verified/claimed status.
2. **Start Assessment (`/skills/assess/[skill]` → `POST /api/assessments/start`):**
   - Loads `assessment_configs` (defaults: `10` questions, `70%` pass threshold, `20` min / `1200s` duration), randomly selects active questions from `assessment_questions`, creates `assessments` row, persists immutable `assessment_question_snapshots` with correct answers.
3. **Proctoring Lifecycle (`POST /api/proctoring/{session,frame,heartbeat,signal}`):**
   - Requires explicit camera consent (`consent_given`). Heartbeats track stream health; frames stored in memory (`saveLiveStreamFrame`); signals log tab switches / fullscreen exits / violations to `proctoring_events`.
4. **Submit & Grade (`POST /api/assessments/submit`):**
   - Requires authenticated `USER` (`401` if guest), verifies ownership *first* (`gradeOwnedAssessment` in `src/server/db/index.ts:3337–3346`, using `FOR UPDATE` on PostgreSQL), grades user's `userAnswers` against `assessment_question_snapshots` on server, computes score & topic breakdown, updates `assessments` (`passed`, `failed`, or `INCOMPLETE`), writes `verified_skills` + `syncUserSkillVerification` on pass (without generating any internal certificate or code), logs `SKILL_VERIFIED` and `ASSESSMENT_*` audit events, and ends `live_proctoring_sessions`.
   - *(Note: Earlier Phase 0 audit noted `certificates` writes and `sra_certs` browser issuance; verified on disk that both `gradeOwnedAssessment` and `CareerContext.tsx` have stopped generating/writing internal certificates.)*

### Inputs & Outputs
- **Start:** `{ skill }` → `{ attemptId, questions (no answer keys), timeLimitSeconds, passPercentage }`.
- **Submit:** `{ attemptId, userAnswers, proctoringEvents, durationSeconds, terminationReason? }` → `{ score, totalQuestions, percentage, passed, topicBreakdown, status }`.

### Business Rules & Validation Limits
- `POST /api/assessments/submit` requires authenticated `USER` (`401` if guest, added in Phase 7 learning release `2026-11-27`).
- Live proctoring frame `GET` requires `ADMIN`, `session.consent_given === true`, and `session.status === 'in_progress'` (`403` otherwise).
- Assessment results represent platform multiple-choice test performance ONLY, never external provider certifications.

### Edge Cases & States
- **Violation Termination:** Excess violations set status `terminated` and record zero credential.
- **Unconsented Proctoring:** Admin live frame preview blocked with `403`.
- **Retakes & Replay:** Replay of an already-submitted `attemptId` returns saved state without creating duplicate `verified_skills`.

### Permissions & Data Touched
- **Permissions:** Candidate APIs require `USER`; proctoring review & config require `ADMIN`.
- **Tables:** `skills_catalog`, `assessment_configs`, `assessment_questions`, `assessments`, `assessment_question_snapshots`, `verified_skills`, `user_skills`, `proctoring_events`, `live_proctoring_sessions`, `certificates` (legacy).
- **AI Involvement:** None.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (Retained proctoring authorization `13/13` passes; Phase 7 fixed submission ownership order and halted internal certificate issuance in `gradeOwnedAssessment`, while proctoring frame storage & guard defects remain open).
- **Known Defects:**
  1. **HIGH (Serverless Broken):** `saveLiveStreamFrame` / `getLiveStreamFrame` stores camera frames in an in-memory `Map` (`MASTER_PROMPT.md` C2), fails across serverless instances, and lacks payload size / data-URL MIME validation.
  2. **MEDIUM:** `POST /api/proctoring/frame` line 40 skips owner check if `session.user_id` is empty/null; `assessment_question_snapshots` does not freeze the `passPercentage` active at test start (`LEARNING_PHASE_0_AUDIT.md:108`).
- **Priority:** `Could` (Maintenance mode in current product; rebuild cleanly without internal certificates only if needed).

### Acceptance Criteria (Given / When / Then)
- **Given** User B submits User A's finished or active `attemptId`, **When** `POST /api/assessments/submit` runs, **Then** ownership is checked *first* and `404` is returned without disclosing scores or snapshots.
- **Given** a candidate passes a SQL assessment, **When** graded in the new project, **Then** `verified_skills` is updated with score & date and **zero** internal certificates or codes are created.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP (if included):** Strict upfront owner validation on all active/finished/proctoring paths, immutable question+threshold snapshots, consent-gated proctoring with payload limits, zero internal certificate generation.
- **FREE TO CHANGE:** Proctoring storage mechanism (persistent object/DB vs WebRTC peer), assessment UI layout, question bank topics.

---

## 10. Project Mentor / AI Project Coach

### Purpose
Recommend role-aligned portfolio projects based on a student's skill gaps and target role, then generate a structured build blueprint (architecture, database design, folder structure, tech stack, milestones, git workflow, deployment guide, interview Q&A, and explicitly marked draft resume bullets).

### User Stories
- As a fresher with a target role, I want personalized project recommendations that directly target my missing skills so my portfolio fills real job gaps.
- As a student building a guided project, I want milestone tracking (`0%–100%`), an AI mentor Q&A chat scoped to my project, Markdown export, and honest draft resume bullets labelled `"Draft: edit after you build it"`.

### Main Flows
1. **Recommendations (`/projects` → `GET /api/career/projects/recommendations`):**
   - Loads `UnifiedStudentContext`, computes role/skill gaps, returns curated or AI-tailored `RecommendedProject[]` (falls back deterministically to curated blueprints in `roleProfiles.ts` / `projectMentor.ts` when Gemini is offline).
2. **Create Guided Project (`POST /api/career/projects`):**
   - Validates `title`, resolves `targetRole` (never invents if unset unless passed), builds 10-part specification (`generateProjectSpecification`) and milestones (`buildStandardProjectMilestones`), persists to `guided_projects`.
3. **Progress & Milestone Updates (`GET / PATCH / DELETE /api/career/projects/[id]`):**
   - Owner marks milestones completed, updates status (`in_progress` / `completed`) and `progressPercent`.
4. **Project Mentor Coaching (`POST /api/career/projects/[id]/mentor`):**
   - Contextual Q&A grounded in the project's spec and student's context via `projectMentor` prompt.
5. **Markdown Export (`GET /api/career/projects/[id]/export`):**
   - Exports the complete project guide, architecture notes, and draft bullets cleanly for local editing.

### Inputs & Outputs
- **Create Input:** `{ title, difficulty?, targetRole?, techStack?, problemStatement?, realWorldUseCase?, architectureOverview?, databaseDesign? }`.
- **Output:** `201` `{ success, project }` with specification JSON, milestone array, `currentMilestone: 1`, `progressPercent: 0`.

### Business Rules & Validation Limits
- `difficulty` enum: `'Beginner' | 'Intermediate' | 'Advanced'` (defaults to `'Intermediate'`).
- Draft resume bullets must explicitly carry `"Draft: edit after you build it"` framing and **must not** contain fabricated completion metrics or auto-insert into resumes (`MASTER_PROMPT.md` Task D5 & `projectMentor.ts`).
- Offline/no-API-key fallback uses curated deterministic blueprints—never returns an empty screen.

### Edge Cases & States
- **No Target Role:** Prompts user to choose a target role or select a track instead of fabricating one.
- **Unowned Project ID:** Returns `404` scoped by `user_id` (`getGuidedProjectById(id, user.id)`).

### Permissions & Data Touched
- **Permissions:** Authenticated `USER` owner (`401` if guest).
- **Tables:** `guided_projects`, `student_profiles`, `user_career_goals`, `user_skills`.
- **AI Involvement:** `projectMentor` prompt via Gemini with rich deterministic specification fallback (`src/server/services/projectMentor.ts`).

### Status & Defects
- **Status:** `IMPLEMENTED AND WORKING` (`test_ai_project_coach.mjs` `6/6` and Live E2E Suite 5 `24/24` pass [`AGENT_LOG.md`, 2026-11-18]).
- **Known Defects:** None blocking; live Gemini enrichment skipped cleanly in offline tests.
- **Priority:** `Should`

### Acceptance Criteria (Given / When / Then)
- **Given** an authenticated fresher with `GEMINI_API_KEY` unset, **When** they create a guided project, **Then** a complete multi-milestone specification is generated from curated blueprints with zero errors.
- **Given** User B requests `GET /api/career/projects/<userA_project_id>`, **When** executed, **Then** `404` is returned.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Grounded target-role + skill-gap alignment, curated offline fallback blueprints, milestone tracking, owner isolation (`404` for cross-user), draft-only non-fabricated resume bullets, Markdown export.
- **FREE TO CHANGE:** Step count (`8` milestones vs flexible), project specification schema layout, visual workspace UI.

---

## 11. Career Roadmap, Career Guidance & Role Profiles

### Purpose
Provide role-specific skill-gap analysis, ordered learning/career roadmaps, and curated reference resources across **9 curated target roles** (`src/lib/career/roleProfiles.ts`) plus custom roles.

### User Stories
- As a job seeker, I want to set a target role and immediately see matched skills, missing critical/recommended skills, and an ordered roadmap so I follow a coherent path.
- As a learner on `/guidance`, I want to mark roadmap resources (`pending` → `in_progress` → `completed`) and persist progress per role.

### Main Flows
1. **Skill Gap Analysis (`/guidance`, `/skills` → `POST / GET /api/career/skill-gap`):**
   - Evaluates `UnifiedStudentContext` skills against target role profile via `performSkillGapAnalysis` (`careerIntelligence.ts`).
2. **Roadmap Retrieval & Generation (`GET / POST /api/career/roadmap`):**
   - Checks `user_learning_roadmaps` for `user.id` and `targetRole`.
   - If absent and `targetRole` is explicitly set (from request or `user_career_goals` / `student_profiles`), computes gap and persists `generateLearningRoadmap(targetRole, missingSkills)`.
   - If **no** role is set, returns `{ success: true, goalSet: false, roadmap: null }` (never silently assumes a role).
3. **Roadmap Progress (`GET / POST /api/career/roadmap/progress`):**
   - Persists item completion status (`pending | in_progress | completed`) in `user_roadmap_progress` scoped by `(user_id, role_slug, item_type, item_key)`.

### Inputs & Outputs
- **Inputs:** `?targetRole=...`, `{ roleSlug, itemType, itemKey, status }`.
- **Outputs:** `{ goalSet, roadmap, progress }` or skill-gap breakdown.

### Business Rules & Validation Limits
- 9 curated domains (`roleProfiles.ts`): Software Engineer, Data Analyst, Mechanical Engineer, Electrical Engineer, Civil Engineer, Digital Marketing Specialist, Financial Analyst, HR Generalist, UI/UX Designer.
- Note: Static role references (`20` references, `12` certification mentions—`4` without URLs) and `20` YouTube videos (`youtubeResources.ts`) are curated *leads* / reference study aids, strictly distinct from the verified R2/R3 External Learning catalog (`docs/LEARNING_PHASE_0_AUDIT.md:129-190`).

### Edge Cases & States
- **Custom Role Outside 9 Curated Roles:** Falls back cleanly to general/token gap matching without error (`roleProfiles.ts` `findCuratedRoleProfile` returns `null`).
- **Unset Goal:** Explicitly displays `"Set your goal"` empty state (`goalSet: false`).

### Permissions & Data Touched
- **Permissions:** Authenticated `USER` (`401` if guest).
- **Tables:** `user_career_goals`, `user_learning_roadmaps`, `user_roadmap_progress`, `student_profiles`, `user_skills`.
- **AI Involvement:** Deterministic core (`roleProfiles.ts` + `careerIntelligence.ts`), optional Gemini narrative via `careerRoadmap` prompt.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (`test_personalized_career_path.mjs` `11/11` and `test_career_path_security.mjs` `5/5` pass [`AGENT_LOG.md`, 2026-11-15/26]; minor state & role-reference defects documented).
- **Known Defects:** (1) `/guidance` UI checkbox toggles `pending` ↔ `completed` skipping `in_progress` even though the backend API supports `in_progress` (`docs/LEARNING_PHASE_0_AUDIT.md:35`); (2) `user_roadmap_progress` helper performs read-then-write rather than atomic upsert and overwrites `completed_at` on repeated writes (`LEARNING_PHASE_0_AUDIT.md:35`); (3) 4 of 12 static role certification mentions lack URLs (`roleProfiles.ts`); (4) Saved roadmaps persisted before legacy certificate retirement may still contain legacy certificate text unless projected cleanly (`docs/LEGACY_CERTIFICATE_IMPACT.md:33`).
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** a signed-in user with no `targetRole` set, **When** `GET /api/career/roadmap` runs, **Then** `{ goalSet: false, roadmap: null }` is returned with zero fabricated role assumptions.
- **Given** a user toggles an item in `user_roadmap_progress`, **When** saved in the new project, **Then** all three states (`pending`, `in_progress`, `completed`) are selectable in UI and persisted via atomic upsert.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Explicit `"Set your goal"` behavior when role is unset, non-software + software domain support, 3-state progress (`pending`, `in_progress`, `completed`) separated from verified external certifications, deterministic fallback.
- **FREE TO CHANGE:** Curated role list expansion, roadmap visual timeline UI, unverified static link cleanup.

---

## 12. Interview Preparation & Answer Evaluation

### Purpose
Generate targeted mock interview questions tailored to the student's target role, academic projects, guided projects, and verified skills, then evaluate candidate answers with rubric-grounded feedback.

### User Stories
- As a job seeker, I want interview questions customized to my real projects and target role (not generic trivia) so I practice relevant talking points.
- As a candidate, I want each answer scored (`0–100`) with specific strengths, areas for improvement, and a refined sample framing.

### Main Flows
1. **Start Session (`/interview-prep` → `POST /api/career/interview` `{ action: 'start', ... }`):**
   - Resolves `targetRole` from payload, linked `projectId` (`getGuidedProjectById`), or `UnifiedStudentContext`. Requires non-empty role (`400` if unset).
   - Builds grounded `effectiveSnippet` from student education, coursework, verified skills, work experience, and up to 4 projects (`interview/route.ts:84–104`).
   - Calls `generateInterviewQuestions` (`interviewCoach` prompt + deterministic fallback) and saves row in `user_interview_sessions`.
2. **Evaluate Answer (`POST /api/career/interview` `{ action: 'evaluate', ... }`):**
   - Calls `evaluateInterviewAnswer(question, answer, role)` → returns `{ score, strengths, areasForImprovement, sampleRefinement }`.
   - Saves answer & feedback to `user_interview_sessions` (`saveInterviewSessionAnswer`).
3. **Complete & History (`action: 'finish'`, `GET /api/career/interview?sessionId=...`):**
   - Completes session with overall score/feedback (`completeInterviewSession`); supports listing past sessions.

### Inputs & Outputs
- **Start Input:** `{ action: 'start', targetRole?, jobTitle?, company?, jobDescription?, resumeSnippet?, projectId? }`.
- **Evaluate Input:** `{ action: 'evaluate', sessionId?, questionIndex?, question, answer, targetRole? }`.
- **Output:** Session object + per-question rubric evaluation.

### Business Rules & Validation Limits
- Cannot start session if no target role can be resolved (`400`: `"Please set a target role before starting an interview session."`).
- Project linking strictly validates `getGuidedProjectById(projectId, user.id)`.

### Edge Cases & States
- **Gemini Offline:** `generateInterviewQuestions` and `evaluateInterviewAnswer` fall back deterministically to curated role/rubric questions and keyword/STAR heuristic feedback (`careerIntelligence.ts`).
- **Missing `sessionId` on `GET`:** Returns list of all sessions for `user.id`; non-owned `sessionId` returns `404`.

### Permissions & Data Touched
- **Permissions:** Authenticated `USER` owner (`401` if guest).
- **Tables:** `user_interview_sessions`, `guided_projects`, `student_profiles`, `user_skills`, `resumes`.
- **AI Involvement:** `interviewCoach` prompt via Gemini with deterministic fallback.

### Status & Defects
- **Status:** `IMPLEMENTED AND WORKING` (Verified in `reference-recreation.spec.ts` `2026-11-24`, `test_career_copilot_integration.mjs` `16/16` and Live E2E `2026-11-18`).
- **Known Defects:** `evaluate` action falls back to `'General Role'` string if `targetRole` is omitted on standalone evaluation calls (`interview/route.ts:125`).
- **Priority:** `Should`

### Acceptance Criteria (Given / When / Then)
- **Given** a user with no target role and no `targetRole` parameter, **When** `POST /api/career/interview` (`action: 'start'`) is called, **Then** `400` is returned cleanly.
- **Given** a valid session with `GEMINI_API_KEY` unset, **When** `start` and `evaluate` run, **Then** questions and numeric/qualitative rubric feedback still return without error.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Grounding questions in user's actual projects/skills/role, explicit role requirement (`400` when absent), rubric evaluation (`strengths`, `areasForImprovement`, `sampleRefinement`), deterministic offline fallback, owner isolation (`404`).
- **FREE TO CHANGE:** Question count, audio/voice input extensions, dark vs light interview UI theme.

---

## 13. AI Assistant (Career Copilot) & Visual Companion

### Purpose
Provide a persistent, floating/dockable contextual Career Copilot (`AI Assistant`) that answers user questions about resumes, ATS scores, job search, interviews, career roadmaps, and external learning catalog options—strictly grounded in the signed-in user's real data.

### User Stories
- As a user on any app screen, I want to open the AI Assistant and ask `"What skills am I missing for my target role?"` or `"Which free SQL course fits my gap?"` and get grounded answers referencing my actual profile and verified catalog.
- As a user typing an off-topic request (e.g., `"Write a poem"` or prompt injection), I want a polite career-scope refusal without breaking session state.

### Main Flows
1. **Launcher & First-Visit Companion (`AssistantEntry.tsx` → `CareerChatbot.tsx` + `AssistantCompanion.tsx`):**
   - Renders compact 88px desktop / 72px mobile pixel-art articulated cloud robot launcher (`Nimbus` visual avatar; accessible label stays `"AI Assistant"`).
   - Supports keyboard/pointer drag with edge clamping, safe clearance from primary buttons, collapsed/docked/expanded panel modes, and 92dvh mobile bottom sheet.
2. **Send Message (`POST /api/chat`):**
   - Checks `MAX_CHAT_REQUEST_BYTES`, enforces `getUserFromRequest` (`401` if guest), parses & sanitizes payload (`sanitizeChatPayload`), applies per-user `chatRateLimiter` and `chatConcurrencyGate`.
   - Checks `getChatPolicyRefusal` (declines off-topic / jailbreak requests via `'Smart Policy Guard'`).
   - Checks `isLearningQuestion(message)` → routes directly to deterministic grounded `learningReply(user.id, message)` (`src/server/services/learning/chat.ts`) citing verified catalog courses and user gaps/states.
   - Otherwise fetches `UnifiedStudentContext` + `CareerIntelligenceRecommendation`, builds `careerAssistant` system prompt, calls Gemini candidate models (`20s` timeout, model failover) or falls back to `getDeterministicCareerChatResponse`.
3. **Response Display & Controls:**
   - Companion state switches (`idle` / `thinking` / `answering` / `limited` / `error`). `"Limited mode"` displays truthfully only when fallback provider was used.
   - User can copy replies (clipboard check), clear chat, abort in-flight request, or submit feedback.

### Inputs & Outputs
- **Input:** `{ message (<= 2000 chars), history, context? { currentPage, jobTitle?, jobDescription?, resumeScore? } }`.
- **Output:** `{ reply (<= 6000 chars), provider, isLive }`.

### Business Rules & Validation Limits
- `MAX_CHAT_REQUEST_BYTES` enforced before & after body read (`413` on oversize).
- Policy guard blocks non-career queries and prompt-injection patterns (`chatSafety.ts`).
- `formatChatContents` strips initial assistant greetings and merges consecutive same-role turns for Gemini compatibility.
- Learning replies strictly distinguish `"recommended"`, `"in progress"`, and `"completed (self-reported)"` (`test_learning_workflow.mjs`).
- Prompt identity strictly `"AI Assistant"` (never claims a human name or `"I'm Nimbus"`).

### Edge Cases & States
- **Concurrent Request by Same User:** `chatConcurrencyGate` returns `429` (`Retry-After: 1`).
- **Tab Hidden / Reduced Motion:** Page Visibility & `prefers-reduced-motion` pause all companion animations (`assistant-companion-motion.spec.ts`).
- **Aborted Request:** Server checks `req.signal.aborted` and returns `499`.
- **Chat History Persistence:** Currently browser/in-session only (no DB table yet — Task D3 queued in `MASTER_PROMPT.md`).

### Permissions & Data Touched
- **Permissions:** Authenticated `USER` (`401` if guest). **Tables Read:** All user context + verified external learning tables via `UnifiedStudentContext` & `learningReply`. **Tables Written:** None currently (`PLANNED BUT NOT BUILT`: `chat_sessions` / `chat_messages` per Task D3).
- **AI Involvement:** Gemini `2.5-flash` / `2.5-flash-lite` cascade via `careerAssistant` prompt, plus deterministic career & learning fallback engines.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (`test_chat_assistant_grounding.mjs` `18/18` and companion Playwright specs pass [`AGENT_LOG.md`, 2026-11-18/25]; missing persistence and serverless limiters).
- **Known Defects:** (1) Chat conversations are not persisted server-side (lost on storage clear, unexportable in My Data — Task D3); (2) `chatRateLimiter` and `chatConcurrencyGate` are in-memory (`chatSafety.ts`); (3) Hover-fixed placement browser verification pending after port-3000 stop (`AGENT_LOG.md`, 2026-11-25).
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** a user asks `"How do I bake sourdough bread?"`, **When** `POST /api/chat` runs, **Then** `getChatPolicyRefusal` returns a polite career-only refusal without calling Gemini.
- **Given** a user asks `"Recommend a free SQL course"`, **When** `POST /api/chat` runs, **Then** `learningReply` returns only real verified catalog offerings matching the user's SQL gap.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Unified Student Context grounding, strict career-only topic guard & anti-injection sanitization, learning-state honesty (`recommended`/`in progress`/`completed`), deterministic fallback + truthful limited-mode label, `"AI Assistant"` identity, adding DB-backed rate limits & server-side chat history (D3) in new build.
- **FREE TO CHANGE:** Visual companion avatar/absence thereof, floating vs sidebar chat shell, streaming SSE vs JSON response.

---

## 14. Profile, My Career Data, Privacy Export & Account Deletion

### Purpose
Give users full transparency and control over all personal data stored by Smart Resume AI: inspect profile/skills/resumes/learning/history, edit career goals/preferences, download a full JSON export, clear career goals/roadmap data, or undergo complete admin/self-initiated account deletion.

### User Stories
- As a user, I want one `/dashboard/my-data` page to review every skill (with provenance), career goal, resume, and learning record stored about me, and export a complete JSON archive (`GET /api/user/my-data/export`).
- As a user, I want `"Clear Career Data"` (`DELETE /api/user/my-data` with `{ confirm: "CLEAR" }`) to reset my goals/roadmaps cleanly without accidentally deleting my resumes or historical assessments.
- As an operator/system handling account deletion (`deleteUserAndData`), I need **every** user-linked table deleted atomically without leaving orphaned personal records.

### Main Flows
1. **Profile & Goal Updates (`/dashboard/profile`, `/dashboard/my-data` → `GET / PATCH /api/user/profile`, `GET / PATCH /api/student/profile`, `GET / PATCH /api/career/profile`, `GET / PATCH /api/user/my-data`):**
   - `PATCH /api/user/my-data` supports `action`: `'addSkill'`, `'confirmSkill'`, `'deleteSkill'`, `'updateProfile'`.
2. **Data Export (`GET /api/user/my-data/export`):**
   - Returns downloadable JSON snapshot of user profile, student profile, skills, resumes, versions, analyses, applications, assessments, tracking, external credentials, and historical legacy records (labeled clearly).
3. **Clear Career Data (`DELETE /api/user/my-data`):**
   - Requires `{ confirm: "CLEAR" }`. Clears `user_career_goals`, `user_learning_roadmaps`, `user_roadmap_progress` and resets `student_profiles` fields (`clearUserCareerData`) while retaining resumes and assessment history.
4. **Full Account Deletion (`deleteUserAndData` in `src/server/db/index.ts:6268`):**
   - Transactional deletion across `22` directly `user_id`-linked tables and `3` indirect child tables (`assessment_question_snapshots`, `proctoring_events`, `job_search_results`) including the `3` private external learning tables (`user_learning_tracking`, `user_external_credentials`, `learning_item_reports`), plus anonymizes `ADMIN_USER_DELETED` audit event.

### Inputs & Outputs
- **Clear Input:** `{ confirm: "CLEAR" }`.
- **Export Output:** Complete JSON snapshot (`Content-Disposition` / download).

### Business Rules & Validation Limits
- Removing a profile skill (`deleteUserSkill`) preserves historical assessment rows (`assessments`, `verified_skills`).
- Account deletion retains anonymous/aggregate `visitors` and `feedback` rows with `user_id = NULL` (`AGENT_LOG.md`, 2026-11-23).
- Confirmed deletion audit retains opaque `deletedUserId` and admin attribution, omitting deleted user's name and email.

### Edge Cases & States
- Missing `{ confirm: "CLEAR" }` on `DELETE` → `400` rejected cleanly.
- Cross-user `my-data` access → Impossible (`user.id` strictly derived from verified session).

### Permissions & Data Touched
- **Permissions:** Authenticated `USER` for self-data/export/clear; `ADMIN` for `deleteUserAndData`.
- **Tables:** Virtually all user-owned tables (`users`, `student_profiles`, `user_skills`, `resumes`, `resume_versions`, `resume_analyses`, `resume_improvements`, `job_applications`, `job_matches`, `job_searches`, `job_search_results`, `assessments`, `assessment_question_snapshots`, `proctoring_events`, `live_proctoring_sessions`, `verified_skills`, `certificates`, `course_progress`, `user_career_goals`, `user_learning_roadmaps`, `user_roadmap_progress`, `guided_projects`, `career_readiness_history`, `user_interview_sessions`, `user_learning_tracking`, `user_external_credentials`, `learning_item_reports`).

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (Account deletion verified `83/83` on SQLite [`AGENT_LOG.md`, 2026-11-27] and My Data export/clear tested in `test_career_path_security.mjs`; minor archival/email bugs documented).
- **Known Defects:** (1) `feedback.message`/`suggestions` and historical `audit_events` created before `2026-11-23` may still contain user PII after deletion (`AGENT_LOG.md`, 2026-11-23); (2) Legacy email-matching deletion fallback in `admin_users` could affect an admin sharing a student's email; (3) No self-service "Delete My Account" button/endpoint directly exposed to students yet (admin-triggered only); (4) `clearUserCareerData` does not clear `career_readiness_history`, `guided_projects`, or `user_interview_sessions` (verify desired scope).
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** User A with rows across all user-linked tables is deleted via `deleteUserAndData`, **When** deletion commits, **Then** zero rows referencing User A's ID remain in user-owned or indirect child tables, User A's active cookie returns `401`, and User B's rows remain untouched.
- **Given** a user submits `DELETE /api/user/my-data` without `{ confirm: "CLEAR" }`, **When** processed, **Then** `400` is returned and no data is cleared.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Full JSON export, explicit `"CLEAR"` confirmation, atomic cascade deletion across all direct & indirect user tables + session invalidation, PII-scrubbed deletion audit logs, zero self-reported credential leakage into verified skills.
- **FREE TO CHANGE:** Profile editor UI, adding self-service full account deletion endpoint, feedback PII redaction on user deletion.

---

## 15. User Feedback

### Purpose
Allow users and visitors to submit structured UX feedback (numeric rating, category, message, optional suggestions) stored in the database for administrator review.

### User Stories
- As a user, I want to rate my experience and submit suggestions from `/feedback` or inline result thumbs controls (`FeedbackButtons.tsx`).

### Main Flows
1. **Submit (`/feedback` → `POST /api/feedback`):**
   - Validates `rating` and `feedback` (`message`) are present.
   - Attaches `user?.id` (if logged in) and `visitorId`, writes to `feedback` table via `recordFeedbackEvent`.
2. **Admin Review (`/admin/feedback` → `GET / PATCH /api/admin/feedback`):** Admins inspect and manage feedback items.

### Inputs & Outputs
- **Input:** `{ rating, category?, feedback|message, suggestions? }`. **Output:** `200` `{ success: true, data }`.

### Business Rules & Validation Limits
- Requires both `rating` and `feedbackText` (`400` if missing). Default category `'General UX'`.

### Edge Cases & States
- Malformed JSON → `400`.
- Inline `FeedbackButtons.tsx` handles thumbs-up/down submissions cleanly (`test_features_7_through_12.mjs`).

### Permissions & Data Touched
- **Permissions:** `POST /api/feedback` protected by `proxy.ts` for authenticated `USER` (though handler supports nullable `user?.id`); admin review requires `ADMIN`.
- **Tables:** `feedback`, `visitors`. **AI Involvement:** None.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (Functional and verified in UI tests; schema defect noted in `COURSE_DISCOVERY_DESIGN.md`).
- **Known Defects:** `feedback` table requires mandatory `rating`, which previously forced external learning item problem reports into their own separate `learning_item_reports` table so users wouldn't have to submit fake star ratings to report a broken course link (`docs/COURSE_DISCOVERY_DESIGN.md:106`).
- **Priority:** `Could`

### Acceptance Criteria (Given / When / Then)
- **Given** a signed-in user submits `{ rating: 5, message: "Fast ATS breakdown" }`, **When** `POST /api/feedback` executes, **Then** a row is inserted in `feedback` with `user_id` and returned with `200`.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Separate typed reporting for broken external learning links vs general UX feedback, PII handling on user deletion.
- **FREE TO CHANGE:** Inline vs dedicated page UX, optional vs required rating.

---

## 16. Admin Console & Audit Logging

### Purpose
Provide an authenticated administrative portal (`/admin/*`) for platform metrics, user lifecycle management, system records inspection, skills & question bank CRUD, assessment threshold & proctoring review, feedback moderation, external learning catalog rights/coverage/report review, and security configuration visibility. *(Maintenance mode for assessments/proctoring; active review tooling for `/admin/learning`.)*

### User Stories
- As an administrator, I want a protected dashboard showing platform stats and audit events so I can monitor system usage and troubleshoot issues.
- As a learning reviewer, I want `/admin/learning` to show measured coverage across disciplines/fee classes, let me approve/suspend sources, publish reviewed observations, and resolve user-reported broken links with mandatory reason + audit trail.

### Main Flows
1. **Admin Overview & Analytics (`/admin/dashboard`, `/admin/users`, `/admin/users/[id]`, `/admin/resumes`, `/admin/analyses`, `/admin/jobs`, `/admin/job-matches`, `/admin/records`):**
   - Backed by `/api/admin/{stats,users,users/[id],records}` (`getAdminFromRequestAsync` / `verifyAdminTokenAsync`).
   - Supports user deactivation, user detail audit, and full `deleteUserAndData`.
2. **Skills, Questions & Proctoring Maintenance (`/admin/skills`, `/admin/assessments`, `/admin/proctoring`, `/admin/feedback`, `/admin/settings`):**
   - Backed by `/api/admin/{skills,questions,assessments/config,assessments/attempts,proctoring,feedback}`.
3. **External Learning Review (`/admin/learning` Server Actions):**
   - Displays `buildLearningCoverageReport` (active providers, indexed offerings, discipline counts, 7 fee classes, failed/paused sources, restricted origins, verification events, pending user reports).
   - Server actions (`resolve` report, `suspend`/`resume` source, `rights` policy approval with `policy_version` optimistic lock, `publish` observation) require confirmation checkbox + `reason`, run inside DB transaction, log `LEARNING_REVIEW` to `audit_events`, and call `notifyCatalogChanged()`.

### Inputs & Outputs
- Every admin action requires valid `sra_admin_session` verified against DB (`verifyAdminTokenAsync`), explicit confirmation for destructive/moderation actions, and records an immutable `audit_events` row.

### Business Rules & Validation Limits
- `sra_admin_session` uses separate secret (`ADMIN_SESSION_SECRET`) and DB session check.
- Source approval updates enforce optimistic concurrency (`policy_version`) and valid ISO expiry dates (`approveSource`).
- Learning moderation requires `confirm === 'on'` and non-empty `reason` (`<= 300` chars).

### Edge Cases & States
- Unauthenticated `/admin/*` redirects (`307`) to `/admin/login?from=...`; `/api/admin/*` returns `401`.
- Non-admin `USER` session hitting `/api/admin/*` receives `401` (`proxy.ts:213`).

### Permissions & Data Touched
- **Permissions:** Strictly `ADMIN` role verified asynchronously against DB (`verifyAdminTokenAsync`).
- **Tables:** All core, assessment, proctoring, feedback, learning (`learning_sources`, `learning_verification_events`, `learning_item_reports`, `external_learning_items`), and `audit_events` tables.

### Status & Defects
- **Status:** `IMPLEMENTED BUT BUGGY OR PARTIAL` (`test_admin_security_regression.mjs` `22/22` passes, `/admin/learning` verified in `e2e/learning.spec.ts`; minor defects noted).
- **Known Defects:** (1) Monolithic single-worker Playwright runs hit `429` on `/api/admin/auth/login` (`5` attempts / 5 min); (2) Legacy `admin_users` password/email deletion overlap risk noted in `AGENT_LOG.md` `2026-11-23`; (3) Two tablet action-button horizontal overflows reported in earlier responsive audits (fixed in `2026-11-25` batch).
- **Priority:** `Should` (`MVP` for `/admin/learning` moderation & user deletion safety)

### Acceptance Criteria (Given / When / Then)
- **Given** an authenticated `USER` (non-admin) calls `GET /api/admin/stats` or `POST` on `/admin/learning`, **When** processed, **Then** access is denied (`401`/redirect).
- **Given** an admin resolves a broken-link report on `/admin/learning` with confirmation and reason, **When** submitted, **Then** `learning_item_reports.status` becomes `'resolved'`, `audit_events` logs `LEARNING_REVIEW`, and cache invalidates.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Strict RBAC separation (`ADMIN` vs `USER`), async DB verification of admin sessions, transactional audit logging on every moderation/deletion action, optimistic policy-version checks on learning sources.
- **FREE TO CHANGE:** Admin UI tables/filters, separating Server Actions into REST endpoints if desired.

---

## 17. External Course & Certification Discovery, Recommendations & My Learning

### Purpose
Discover, verify, index, and recommend **genuine external courses and certifications** from compliant public publisher catalogs (`320` verified offerings across `20` providers), display authentic provider logos, compute personalized R3 career learning plans & sequential roadmaps, and let users track progress and self-report completed external certifications for optional single-resume confirmation.

### User Stories
- As a user, I want to search external courses and certifications, filter by **Free learning / Free certificate / Paid certificate or exam**, provider, level, format, and role, and see verified prices with `"checked as of"` dates or `"See provider"` (never guessed).
- As a job seeker, I want personalized R3 recommendations (`Recommended for your career`, `Skills you should learn next`, `Courses matching your target jobs`, `Free courses for your skill gaps`, `Free external certification opportunities`, `Industry-relevant certifications`, difficulty paths, `Practical project-based learning`) and a step-by-step roadmap tailored to my profile without repeating stages I already proved.
- As a learner, I want to bookmark (`Saved`), start (`In progress`), mark `Completed` (with actual civil date + attestation), separately record an earned external credential (`Self-reported`), and preview+confirm inserting it into one chosen saved resume.
- As a user, I want to browse the Certification Providers directory with authentic local company logos, offering counts, categories, brand relationships (e.g., Simplilearn & Simplilearn SkillUp), and official links.

### Main Flows
1. **Catalog Discovery & Bootstrapping (`providers/pilot.ts`, `catalogRegistry.ts`, `catalogSnapshot.json`, `reviewedCredentials.json`, `discover_learning.mjs`):**
   - `importPilot(db)` transactionally installs shipped verified providers (`20` providers) and catalog snapshots (`320` items) idempotently with `catalogSources.json` policy checks.
   - Offline/CLI worker (`discover_learning.mjs`) runs bounded `robots.txt`-compliant, SSRF-safe (`learning_public_http.mjs`) crawlers/adapters (`swayam-catalog`, `nptel-catalog`, `sitemap-jsonld-html`, `mslearn-catalog-api`, `skillsbuild-nextjs`, `skillshop-exceedlms`, `saylor-moodle`, `mit-ocw-sitemap`, `webdev-learn`, `fullstackopen`, `huggingface-learn`, `github-curricula`, `sphinx-howtos`) with durable `learning_discovery_jobs` leases, cursor resumption, 3-retry backoff, and 7-class fee verification (`verification.ts`).
2. **Browse & Filter (`/dashboard/courses` → `GET /api/learning/items`, `GET /api/learning/items/[id]`):**
   - Default view shows primary filters (`Search`, `Price & Credential`, `Provider`) + expandable **More filters** (`9` additional filters: category, role, discipline, skill, level, format, language, sort, market) auto-expanded when saved URL params use them (`e2e/learning.spec.ts`).
   - Renders `CertificationProvidersSection` with `ProviderLogo` (19 local assets under `public/logos/providers/` + dark/light contrast surfaces + accessible initials fallback).
3. **Personalized Career Recommendations (`/dashboard/courses?view=recommended` → `GET /api/user/learning/recommendations?mode=career`, `GET /api/user/learning/plan`):**
   - `careerEngine.ts` fuses `UnifiedStudentContext`, `assessments`, `user_learning_tracking`, and `user_external_credentials` into a 4-way skill inventory (`assessed`, `explicit`, `inferred`, `not_found`).
   - Analyzes saved jobs (`required > preferred` weights).
   - Scores catalog offerings deterministically (with fingerprinted catalog cache `getVerifiedCatalogSnapshot` + `cacheRegistry.ts`), generates prerequisite-aware sequential roadmap (skipping stages already evidenced unless `includeCompleted=1`), and populates up to 10 non-empty categories.
4. **Learning Tracker & External Credential Attestation (`/dashboard/courses/[id]`, `/dashboard/courses/my-learning` → `POST /api/user/learning/tracking`, `/credentials`):**
   - `Saved` is bookmark-only (`status: null`).
   - `In progress` sets `started_at`.
   - `Completed` requires explicit `attested: true` and `completedOn` (`YYYY-MM-DD`, not in the future). Completed courses do **not** auto-create credentials.
   - Recording an external credential requires separate confirmation, actual `name`, `issuer`, `completedOn`, optional `credentialId`, optional HTTPS `credentialUrl` (never fetched server-side). Stored as `source = 'self_reported'`. Linked items require `completed` tracking + compatible credential eligibility.
5. **Confirm Resume Insertion (`POST /api/user/learning/credentials/resume`):**
   - Preview binds user, credential ID, target `resumeId`, and revision; on confirmation writes one idempotent `CertificationItem` to that exact resume (creating a version snapshot) without fallback to another resume and without overwriting existing certifications.
6. **Problem Reporting (`POST /api/user/learning/reports`):**
   - Users report `link | price | eligibility | other` (`<= 500` chars) to `learning_item_reports` for `/admin/learning` review.

### Inputs & Outputs
- **Catalog Query Params:** `q`, `price` (`free_learning | free_certificate | paid_certificate | paid_exam | ...`), `provider`, `category`, `role`, `discipline`, `skill`, `level`, `format`, `language`, `market`, `sort`, `cursor`.
- **Plan Output:** `CareerLearningPlan` (`skillInventory`, `targetJobs`, `trackerSummary`, `roadmap` steps, `categories[]`, `performance` telemetry).

### Business Rules & Validation Limits
- **7 Offer Classes (`learning_offers` + `verification.ts`):** `free_with_free_certificate`, `free_with_paid_certificate`, `audit_with_paid_certificate`, `paid_including_certificate`, `free_material`, `paid_exam`, `unknown`.
- **Freshness Policy:** Identity ages at `30` days, fee offers expire at `<= 90` days; stale/contradictory offers revert to `unknown` / `"Price may have changed. Check the provider."`.
- **Compliance Exclusions (`docs/LEARNING_DISCOVERY_R2.md`):** Automated crawling strictly blocked/excluded for `SIDH` (`robots.txt Disallow: /`), `Coursera`, `edX`, `Simplilearn` (ToS forbids bots — Simplilearn added instead via `reviewedCredentials.json`), `OpenLearn` (Cloudflare 403), `Kaggle Learn` (JS SPA), `Infosys Springboard` (`403`).
- **Date Validation:** `completed_on` strict `YYYY-MM-DD` civil date `<= today` in user's timezone (`personal.ts`).
- **URL Safety:** `credential_url` must be `https://` only, length-bounded, render-escaped, never fetched by server.
- **No Fabrication:** Unknown difficulty (`163` items in R2) or missing duration (`139` items in R2) render `"Not verified"` / `"Duration not verified"`; self-reported credentials never inflate `verified_skills` or Readiness scores.

### Edge Cases & States
- **Missing Logo or Broken Image:** `ProviderLogo.tsx` swaps cleanly to initials pill (`SL`, `MO`, `HF`, etc.).
- **Source Suspended or Discontinued (`404/410`):** Item leaves public discovery search while users' historical `user_learning_tracking` and `user_external_credentials` remain intact in My Learning and exports.
- **Concurrent Resume Edit During Insertion:** Revision mismatch triggers conflict requiring fresh preview (`personal.ts`).
- **Unset Career Goal:** Omits `target_jobs` section rather than inventing fake job gaps (`test_learning_recommendations_r3.mjs`).

### Permissions & Data Touched
- **Permissions:** `GET /api/learning/items*` requires session via `proxy.ts` (`401` if guest); all `/api/user/learning/*` require authenticated `USER` owner; `/admin/learning` requires `ADMIN`.
- **Tables:** All `12` learning tables (`learning_providers`, `learning_sources`, `external_learning_items`, `learning_discovery_jobs`, `learning_item_aliases`, `learning_verification_events`, `learning_item_facets`, `learning_item_terms`, `learning_offers`, `user_learning_tracking`, `user_external_credentials`, `learning_item_reports`), plus `resumes`, `resume_versions`, `student_profiles`, `user_skills`, `assessments`, `job_applications`, `audit_events`.
- **AI Involvement:** Deterministic engine (`careerEngine.ts` + `recommendations.ts` + `learningReply`) is primary and complete offline; optional bounded explanation selection (`explanations.ts`) constrained strictly to supplied ordinal IDs/reason codes (`COURSE_DISCOVERY_DESIGN.md` § 8).

### Status & Defects
- **Status:** `IMPLEMENTED AND WORKING` (Verified in this workspace on 2026-11-27: `test_learning_workflow.mjs` `16/16`, `test_learning_catalogs.mjs` `17/17`, `test_learning_discovery.mjs` `23/23`, `test_learning_recommendations_r3.mjs` `6/6` [`320` items, `20` providers], Playwright `e2e/learning.spec.ts` `5/5`, `verify_certification_links.mjs --r1` `263/263` HTTP 200).
- **Known Defects / Operational Gaps:** (1) Search currently filters & ranks `320` items in memory (`recommendations.ts`) rather than SQL full-text queries (fine at `320`, needs DB-side FTS/pagination if scaling to 10k+); (2) Hosted production cron scheduler for `discover_learning.mjs refresh` is not configured in Vercel yet; (3) `test_learning_universal_r4.mjs` and `src/lib/learning/taxonomy.ts` exist on disk as untracked WIP—full R4 verification state not yet logged in `AGENT_LOG.md` (`Not verified: R4 script/taxonomy not documented in AGENT_LOG.md`).
- **Priority:** `MVP`

### Acceptance Criteria (Given / When / Then)
- **Given** a fresher Cloud Engineer with Python assessed and 1 saved Azure job, **When** `GET /api/user/learning/recommendations?mode=career` runs, **Then** an explainable 4-way skill breakdown, target job requirement gaps, sequential roadmap, and categorized verified offerings return without fabricating skills or durations.
- **Given** a user marks a free-material course (no certificate) as `Completed`, **When** they try to link a certificate or add to resume, **Then** no certificate is awarded automatically and incompatible linked awards are blocked.
- **Given** a user attests an earned external certification with completion date `2026-10-15`, selects Resume A, and confirms preview, **When** `POST /api/user/learning/credentials/resume` executes, **Then** Resume A receives the single `"Self-reported"` certification entry with year `2026`, Resume B is untouched, and repeating the request is idempotent.

### MUST KEEP vs FREE TO CHANGE
- **MUST KEEP:** Strictly external provider attribution & outbound links (`"Opens <provider>"`), 7-class cost/credential separation, separate `Saved` / `In progress` / `Completed` / `Self-reported External Credential` states, civil date validation (`<= today`), explicit single-resume preview+confirmation, `robots.txt`/ToS compliance & SSRF protections, deterministic R3 career matching + fallback, authentic local brand logos with initials fallback, self-reported exclusion from assessed skills.
- **FREE TO CHANGE:** Database-side search vs in-memory ranking, worker scheduler mechanism (cron/queue), provider list additions (subject to compliance review), visual filter bar & roadmap card styling.

---

## 18. Legacy, Public Static & Removed Features

### Sub-modules & Disposition
1. **Application Assistant (`/apply-assistant`, `/api/career/assistant/*`) — `REMOVED`:**
   - Removed on `2026-11-09` (`MASTER_PROMPT.md` § 1). Zero routes/files remain in `src/app/`; must **never** be restored or recreated in the new project.
2. **Legacy Internal Certificate Generation & Public Verification — `REMOVED` (Public Routes) / `IMPLEMENTED BUT BUGGY OR PARTIAL` (Legacy Storage Retained):**
   - Public `GET /api/certificates` returns `410` (`no-store`); `/skills/certificate/[id]` returns `404`; `/dashboard/certificates` redirects to `/dashboard/courses/my-learning`; `/api/user/certificates` returns `410` for `?code=` and otherwise returns `user_external_credentials`; `gradeOwnedAssessment` (`src/server/db/index.ts:3476`) no longer writes `certificates` rows; `CareerContext.tsx` no longer writes `sra_certs`.
   - **Retained Compatibility Surface:** `certificates` table & legacy `getUserCertificates` / `getUserCareerDataSnapshot` / `audit_events` metadata remain readable for private My Data exports and account deletion cascade (`docs/LEGACY_CERTIFICATE_IMPACT.md`). Note: `getUserDashboardData` & `CareerReadinessHUD.tsx` still contain minor legacy wording/counts (`Not verified` full Stage 1 UI sweep across every dashboard/FAQ page).
   - **Rule for New Project:** **Do NOT build `certificates` table, `CERT-...` generators, `/skills/certificate/[id]`, or `/api/certificates` at all.**
3. **Public Landing Page (`/`) & Supporting Static Pages (`/faq`, `/privacy`, `/terms`) — `IMPLEMENTED AND WORKING`:**
   - Verified in `landing-batch-3-visual.spec.ts` and `public-routes.spec.ts` (`52/52` public Playwright pass, `AGENT_LOG.md` 2026-11-26).
   - Landing page `/` displays real server-computed deterministic ATS example scores (`src/lib/landingPageData.server.ts`, `79` before → `82` after), real counts derived from `RESUME_TEMPLATES.length` (`17`) and `ROLE_PROFILES.length` (`9`), capabilities, template gallery, honest limits section ("Where it stops"), FAQ accordion, and footer.
   - **MUST KEEP:** Honest limits section, real computed example scores (not fake hardcoded stats), clear privacy/terms copy matching actual system behavior (remove any leftover internal-certificate promises in `faq`/`privacy`/`terms`).
   - **FREE TO CHANGE:** Entire visual design, landing section composition, copywriting.
4. **Legacy Study Checklists (`courses`, `course_progress`, `GET/POST /api/user/courses`) — `IMPLEMENTED AND WORKING` (Legacy Preservation):**
   - 6 seeded checklists (`checklists.mjs`), integer `lessonsCompleted` validation enforced (`route.ts:30`). Kept for backward compatibility; superseded for external learning by R0–R3 tables.
5. **Dev Style Guide (`/dev/style-guide`) — `IMPLEMENTED AND WORKING`:**
   - Returns `404` in production (`NODE_ENV === 'production'`); internal UI component showcase only. Skip or adapt cleanly for new UI design system.

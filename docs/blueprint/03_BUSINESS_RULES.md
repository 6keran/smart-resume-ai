# 03 — Business Rules Catalog

**Document Status:** Complete (Batch B2)  
**Scope:** Numbered catalog of every domain formula, classification rule, provenance policy, rate limit, validation boundary, security constraint, and configurable constant extracted directly from `D:\projects\builder-github`.

---

## 1. Deterministic ATS Scoring Rules (`src/server/services/deterministicAtsEngine.ts`)

| Rule ID | Rule Name | Formula / Behavior | Source Reference |
| :--- | :--- | :--- | :--- |
| **BR-ATS-01** | Canonical Normalization | Before any parsing or scoring, normalize `\r\n`/`\r` → `\n`, Unicode whitespace (`\u00A0`, `\u2000-\u200A`, `\uFEFF`, etc.) → ASCII space, smart quotes → straight quotes, dashes → `-`, bullets → `•`, collapse horizontal spaces, cap newlines at `\n\n`, trim. Guarantees identical text yields identical score. | `deterministicAtsEngine.ts:29–51` (`normalizeAtsInput`) |
| **BR-ATS-02** | Fixed Overall ATS Formula | `overallAtsScore = clamp(0..100, round(keywordMatchScore * 0.35 + formattingScore * 0.25 + contentScore * 0.25 + sectionScore * 0.15))`. AI NEVER computes or modifies numeric scores. | `deterministicAtsEngine.ts:388–399`, `MASTER_PROMPT.md` § 1 |
| **BR-ATS-03** | Boundary-Safe Skill Detection | Each skill in `UNIQUE_CANONICAL_SKILLS` (81 canonical tech/tool entries, deduplicated/sorted) is matched case-insensitively with delimiter-safe boundaries (`C++`, `C#`, `.NET`, `Node.js` preserved). | `deterministicAtsEngine.ts:57–98` (`checkSkillPresent`) |
| **BR-ATS-04** | Keyword Match Pillar (`35%`) | **With JD (`normJd.length > 20`):** `totalJobSkills = matched + missing`; if `> 0`, `clamp(15..98, round((matched / totalJobSkills) * 65 + (detectedKeywords.length > 0 ? 30 : 10)))`; else `min(detectedKeywords.length * 8 + 20, 95)`. **Without JD:** `20` if `0` keywords, else `min(25 + detectedKeywords.length * 7, 95)`. | `deterministicAtsEngine.ts:344–361` |
| **BR-ATS-05** | Formatting Pillar (`25%`) *(Contains Known Weakness)* | Currently: `0` sections → `20`; else `clamp(25..96, round((sectionsDetectedCount / 6) * 60 + (200 <= wordCount <= 900 ? 35 : 15)))`. **Weakness / Redesign Rule:** Reuses section count instead of true formatting metrics (bullet discipline, line length, readability); replace in new project per `MASTER_PROMPT.md` Task B1. | `deterministicAtsEngine.ts:364–371`, `MASTER_PROMPT.md` B1 |
| **BR-ATS-06** | Content Quality Pillar (`25%`) *(Contains Known Weakness)* | If `wordCount < 40` → `15`; else `clamp(20..95, 25 + min(metricCount * 7, 35) + min(actionVerbCount * 5, 25) + (wordCount >= 250 ? 15 : 0))`. **Weakness / Redesign Rule:** Current `metricMatches` regex `\b\d{2,}\b` erroneously counts years (`2024`); new system must match real metrics only (`%`, currency, explicit scale units) and unique action verbs. | `deterministicAtsEngine.ts:280–286, 374–382`, `MASTER_PROMPT.md` B1 |
| **BR-ATS-07** | Section Completeness Pillar (`15%`) *(Contains Known Weakness)* | `round((sectionsDetectedCount / 6) * 100)` across 6 expected sections: Work Experience, Education, Skills, Projects, Professional Summary, Contact Information. **Weakness / Redesign Rule:** Substring matching (`lowerResume`) & `/\+?\d{3}/` for contact yield false positives; freshers without Employment should rely on Projects + Education + Skills without penalty (`MASTER_PROMPT.md` B1). | `deterministicAtsEngine.ts:249–277, 385` |
| **BR-ATS-08** | Evidence Consistency *(Contains Known Weakness)* | Checks if skills appear more than once (`indexOf !== lastIndexOf`) in lowercase resume; defaults to `80` when `0` keywords detected. **New-Project Rule:** Skills not evidenced in Project/Experience bullets must be discounted (anti-stuffing); empty keyword list must score `0`, not `80`. | `deterministicAtsEngine.ts:536–554` |
| **BR-ATS-09** | Non-Resume Document Validation Gate | Documents `< 35` chars or `< 8` words fail (`EMPTY_OR_CORRUPT`). Negative patterns (`INVOICE_PATTERNS`, `ASSIGNMENT_PATTERNS`, `CERTIFICATE_PATTERNS`, `REPORT_PATTERNS`, `LEGAL_PATTERNS`) vs structural resume signals reject non-resumes with `HTTP 422` unless borderline + `allowUncertainOverride`. | `resumeValidator.ts:55–128`, `api/resume/analyze/route.ts:105–118` |

---

## 2. Skill Provenance & Career Readiness Rules

| Rule ID | Rule Name | Rule Definition | Source Reference |
| :--- | :--- | :--- | :--- |
| **BR-SKL-01** | 6-State Skill Provenance Model | Every candidate skill distinguishes provenance strictly: (1) **`assessed` / `verified`**: earned via passing platform multiple-choice skill assessment (`verified_skills`, includes numeric score & date); (2) **`confirmed`**: explicitly reviewed & confirmed by user during onboarding or My Data (`user_skills` with `confirmed_at`); (3) **`explicit`**: directly listed on saved resume Skills section; (4) **`inferred`**: extracted from resume Experience, Projects, Education/Coursework; (5) **`self_reported`**: from `user_external_credentials` (completed external certs); (6) **`not_found`**: absent from available evidence (never assumed to mean lack of ability). | `careerEngine.ts`, `unifiedStudentContext.ts`, `LEARNING_RECOMMENDATIONS_R3.md` |
| **BR-SKL-02** | Self-Reported Isolation Rule | Self-reported external certifications (`user_external_credentials`) and course checklists (`course_progress`, `user_learning_tracking`) NEVER increment `verified_skills` or platform assessment scores and NEVER alter Career Readiness weights. | `CODEX_CERTIFICATIONS_PROMPT.md:15,40`, `personal.ts` |
| **BR-SKL-03** | Career Readiness Composite Formula | `overallScore = round(resumeCompleteness * 0.10 + atsScore * 0.15 + skillAlignment * 0.25 + projectReadiness * 0.20 + assessmentReadiness * 0.15 + interviewReadiness * 0.15)`. Bands: `>= 80` `READY`; `65–79` `NEAR_READY`; `45–64` `DEVELOPING`; `< 45` `NEEDS_FOCUS`. | `careerIntelligenceEngine.ts:372–385` |
| **BR-SKL-04** | Target Role Resolution Rule | Never silently default an unset target role to `"Software Engineer"` (or first role in `roleProfiles`). If unset, roadmaps return `goalSet: false` and recommendations prompt `"Set your goal"`. | `api/career/roadmap/route.ts:29`, `COURSE_DISCOVERY_DESIGN.md:28` |

---

## 3. Assessments & Proctoring Rules (Maintenance Mode)

| Rule ID | Rule Name | Rule Definition | Source Reference |
| :--- | :--- | :--- | :--- |
| **BR-ASM-01** | Default Assessment Config | When `assessment_configs` lacks a row for `skill_slug`: `questions_count = 10`, `pass_percentage = 70`, `time_limit_minutes = 20`. Questions selected randomly from active non-deleted `assessment_questions` and frozen into `assessment_question_snapshots`. | `src/server/db/index.ts:3238–3265, 3417–3420` |
| **BR-ASM-02** | Ownership-First Submission & Lock | `gradeOwnedAssessment` verifies attempt ownership (`attempt.user_id === requesterUserId` or `visitor_id` match) **before** checking finished-attempt status or grading; locks row (`FOR UPDATE` in PostgreSQL). Non-owner receives `404` (`attempt_not_found`). | `src/server/db/index.ts:3337–3366` |
| **BR-ASM-03** | Proctoring Violation Termination | If `violations >= 3` (`severity === 'violation'`, `TAB_SWITCH`, or `FULLSCREEN_EXIT`) or explicit `terminationReason`, score is forced to `0`, `status = 'INCOMPLETE'`, `passed = false`, and session ends as `'terminated'`. | `src/server/db/index.ts:3409–3432`, `api/assessments/submit/route.ts:63` |
| **BR-ASM-04** | Time Bound Enforcement | Submission caps `durationSeconds` to `(time_limit_minutes * 60) + 180` (3-minute grace window). | `src/server/db/index.ts:3428–3429` |
| **BR-ASM-05** | Live Video Preview Privacy Gate | Admin `GET /api/proctoring/frame` requires valid `ADMIN` session, `session.consent_given === true`, and `session.status === 'in_progress'` (`403` otherwise). Heartbeats age out after `12s` (`isHeartbeatFresh = diffSec <= 12`). | `api/proctoring/frame/route.ts:76–88`, `db/index.ts:6556` |
| **BR-ASM-06** | Zero Internal Certificates | Passing an assessment records `verified_skills`, updates `user_skills` (`status = 'verified'`, score, date), and logs `SKILL_VERIFIED` audit event. **Zero** `certificates` rows or codes are emitted. Public certificate lookup returns `410` (`/api/certificates`) or `404` (`/skills/certificate/[id]`). | `src/server/db/index.ts:3476–3494`, `api/certificates/route.ts` |

---

## 4. External Course & Certification Rules (R0–R3)

| Rule ID | Rule Name | Rule Definition | Source Reference |
| :--- | :--- | :--- | :--- |
| **BR-LRN-01** | Seven Cost & Credential Classifications | Derived deterministically from `(market, access_model, credential, fee_model, amount, terms, outcome, checked_at, expires_at)`: (1) `free_with_free_certificate`, (2) `free_with_paid_certificate`, (3) `audit_with_paid_certificate`, (4) `paid_including_certificate`, (5) `paid_with_separate_certificate`, (6) `free_material` (`credential: 'none'`), (7) `paid_exam`, plus fallback `unknown`. | `verification.ts:43–62` (`classifyOffer`) |
| **BR-LRN-02** | Strict Offer Verification & Freshness | Claims require valid non-expired `terms` (`accessLocator`, `credentialLocator`, plus `issuer` if `credential !== 'none'`), matching market or `'GLOBAL'`, `outcome === 'verified'`, `expiresAt > now`, and `checkedAt` `< 90 days` old (`90 * 86_400_000 ms`). Identity evidence ages out after `30 days`. Contradictions (e.g., `access: 'free'` with `amount.minor > 0` for `'course'`) force classification to `'unknown'`. | `verification.ts:45–52`, `personal.ts:36` |
| **BR-LRN-03** | Exact Monetary Storage | Exact prices use integer `amount_minor` (`0..9007199254740991`), `amount_scale` (`0..6`), 3-letter uppercase ISO `currency`, and `amount_basis` (`course | certificate | exam | subscription`). Never store binary floats or silently convert currencies. | `20261126_external_learning.sql:111–122`, `verification.ts:37–40` |
| **BR-LRN-04** | Tracking State Machine | Four distinct states in `user_learning_tracking`: **Recommended** (computed only, unstored), **Saved** (`saved=1, status=NULL`), **In progress** (`status='in_progress', started_at NOT NULL, completed_on=NULL`), **Completed** (`status='completed', completed_on YYYY-MM-DD NOT NULL, attested_at NOT NULL`). `start` cannot downgrade `completed` (must use explicit `reopen` with `confirmed: true` + matching `revision`, which withdraws linked credentials). | `20261126_external_learning.sql:139–141`, `personal.ts:53–76` |
| **BR-LRN-05** | Civil Completion Date Rule | `completed_on` must match `YYYY-MM-DD`, be a valid calendar date, and satisfy `date <= today` in the caller's supplied IANA `timeZone` (default `'UTC'`), paired with `attested === true`. Never pre-fill a year like `2024`. | `personal.ts:15–25` (`civilDate`) |
| **BR-LRN-06** | Self-Reported Credential & Linked Eligibility | Recording a `user_external_credentials` row requires `attested: true`, `completed_on <= today`, non-empty `name` & `issuer`, unique `submissionKey` (idempotent retries), and HTTPS-only optional `credentialUrl` (never fetched server-side). If linked to `itemId`, user must have `status = 'completed'` on `itemId` AND item's active offers must list `'certificate' | 'exam'` matching `issuer`. | `personal.ts:90–120` |
| **BR-LRN-07** | Single-Resume Preview & Confirmed Insertion | Adding a credential to a resume binds `user_id`, exact `resumeId` (no fallback to latest), `credentialId`, and `revision`. Saves atomically via `saveResumeVersion` with `"Self-reported"` attribution and user's attested completion year. Concurrent edits return `409` requiring fresh preview. | `personal.ts` (`resumeCredential`), `COURSE_DISCOVERY_DESIGN.md` § 10 |
| **BR-LRN-08** | R3 Matching & Roadmap Sequencing | `careerEngine.ts` aggregates Target Job `required > preferred` skills + missing role/profile gaps; scores verified offerings (`20` providers, `320` items); prioritizes free access & free certificates as tie-breakers; enforces prerequisite/difficulty progression; skips already-evidenced beginner stages for experienced candidates unless `includeCompleted=1`; emits non-empty categories only (up to 10). | `careerEngine.ts`, `LEARNING_RECOMMENDATIONS_R3.md` |
| **BR-LRN-09** | Source Rights & Crawler Boundaries | Discovery jobs run outside web requests via `learning_discovery_jobs` (`attempts` `0..3`, durable `lease_token`/`lease_until`). Outbound HTTP checks `robots.txt`, blocks private IPv4/IPv6 ranges (SSRF), enforces allowlisted origins/paths, bounded timeouts/bytes, and excludes ToS-prohibited origins (`Coursera`, `edX`, `SIDH`, `OpenLearn`, `Kaggle`, `Infosys Springboard`, automated `Simplilearn` crawl). | `learning_public_http.mjs`, `sourcePolicy.ts`, `LEARNING_DISCOVERY_R2.md` |

---

## 5. Job Search, Ranking & Application Rules

| Rule ID | Rule Name | Rule Definition | Source Reference |
| :--- | :--- | :--- | :--- |
| **BR-JOB-01** | Provider Retention & Cooldown Circuit Breaker | All 4 sources (`adzuna`, `jooble`, `linkedin`, `naukri`) are kept. HTTP `406`/`429`/anti-bot challenges trip `naukriCooldown.ts` without failing healthy providers. (New project: persist cooldown & per-provider env kill-switches in DB.) | `MASTER_PROMPT.md` § 1 & E1, `naukriCooldown.ts` |
| **BR-JOB-02** | Query & Filter Boundaries | `keywords <= 120` chars, `location <= 120` chars, `page` `1..100`, `limit` `5..50`, `radiusKm` `0..500`, `postedWithinDays` in `{0, 1, 3, 7, 14, 30}`, POST body `<= 32,768` bytes, `resumeSkills <= 50` items. | `api/jobs/search/route.ts:44–91, 220` |
| **BR-JOB-03** | Job Listing Aging & Cluster Matching | Listings posted `> 60 days` ago are marked `isExpired: true`. Ranking matches exact candidate skills + `RELATED_TECH_CLUSTERS` (partial credit for ecosystem siblings e.g. `react` ↔ `next.js`/`typescript`) and evaluates `fresherEligible` from level or text cues (`fresher`, `intern`, `entry level`, `0-1`, `0-2`). | `jobs/ranking.ts:7–44` |
| **BR-JOB-04** | Manual Application Lifecycle | Clicking Apply validates `http:`/`https:` URL and writes `'Application pending'` (if signed in). Users confirm via `/api/user/applications/confirm` to `'Applied' | 'Ready to apply' | 'Saved'`. Status progression protects `Interview` and `Offer` stages from downgrade. | `api/user/applications/apply/route.ts`, `confirm/route.ts` |

---

## 6. Security, Session, Chat & Upload Rules

| Rule ID | Rule Name | Rule Definition | Source Reference |
| :--- | :--- | :--- | :--- |
| **BR-SEC-01** | Session Secrets & Cookies | Production boot requires `ADMIN_SESSION_SECRET || SESSION_SECRET` `>= 32` chars (`src/instrumentation.ts`). Session cookies (`sra_user_session`, `sra_admin_session`) are `HttpOnly`, `SameSite=lax`, `Secure` in production, `7-day` TTL, signed with `HMAC-SHA256`, `60s` clock skew tolerance. | `sessionAuth.ts:15–48, 178–188`, `auth/login/route.ts` |
| **BR-SEC-02** | CSRF & Cross-Origin Guard | Mutating methods (`POST`, `PUT`, `PATCH`, `DELETE`) with an `Origin` header must match `Host` (except localhost/127.0.0.1 in non-production), else `403`. | `src/proxy.ts:27–45` |
| **BR-SEC-03** | Upload Size & Magic-Byte Rules | Max resume upload: `10 MB` (`10 * 1024 * 1024` bytes). Extracted in-memory only (zero disk persistence). Validated by magic bytes (`%PDF-` for PDF; `PK\x03\x04` for DOCX; UTF-8 for TXT). | `extractResumeText.ts`, `parse-resume/route.ts:7` |
| **BR-SEC-04** | Current Rate Limits *(Process-Local — Upgrade to DB in New Project)* | `login`: `10 / 5 min` (IP); `admin_login`: `5 / 5 min` (IP); `register`: `5 / 15 min` (IP); anonymous `resume/analyze`: `5 / 10 min` (`sra_visitor_id` cookie fallback IP — **fix to IP-first in new build**); `onboarding/parse-resume`: `10 / 10 min` (user/IP); `jobs/search`: `30 / 60s` (IP); `chat`: `12 / 5 min` (user) + `1` concurrent request per user. | `rateLimit.ts`, `chatSafety.ts:136`, `jobs/search/route.ts:8–9` |
| **BR-SEC-05** | Chat Payload & Scope Safety | `MAX_CHAT_REQUEST_BYTES = 16,000`, `MAX_CHAT_MESSAGE_LENGTH = 2,000`, `MAX_CHAT_HISTORY_MESSAGES = 10`, `MAX_CHAT_HISTORY_CHARACTERS = 8,000`, `MAX_CHAT_CONTEXT_CHARACTERS = 1,800`. Prompt-injection patterns and non-career queries (`clearlyOutOfScopePattern` or lacking `careerScopePattern` without career history) refused via `Smart Policy Guard`. | `chatRequest.ts:1–4`, `chatSafety.ts:4, 93–117` |

---

## 7. Hard-Coded Constants That Should Become Configuration in New Project

1. **ATS Pillar Thresholds & Keyword Taxonomy:** `UNIQUE_CANONICAL_SKILLS` (81 tech-heavy terms in `deterministicAtsEngine.ts`) should be a versioned configuration/JSON taxonomy supporting non-software disciplines alongside weights (`35/25/25/15`).
2. **Assessment Defaults:** `10` questions / `70%` pass / `20` min (`src/server/db/index.ts`) should always come from config, and active config values should be snapshotted on attempt creation.
3. **Rate Limit Windows & Ceilings:** Hard-coded numbers across `rateLimit.ts`, `chatSafety.ts`, and `jobs/search/route.ts` should live in centralized rate-limit config backed by persistent DB/Redis storage.
4. **Role Profiles (`roleProfiles.ts`) & Checklists (`checklists.mjs`):** Curated career roles (`9`) and checklists (`6`) should move from TypeScript source arrays to versioned database/config tables with a single shared seed source (eliminating SQLite vs PostgreSQL seed drift).
5. **Offer Freshness & Discovery Budgets:** `90-day` offer expiry, `30-day` identity expiry, `10s` HTTP timeout, `1,000` page cap should be configurable in catalog policy settings.
6. **Legacy Certificate References:** Remove legacy `certificates` / `SRA-VER` constants completely in the new project.

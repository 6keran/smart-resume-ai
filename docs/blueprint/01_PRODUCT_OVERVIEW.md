# 01 — Product Overview

**Document Status:** Complete (Batch B1)  
**Source Authority:** `MASTER_PROMPT.md`, `AGENT_LOG.md`, `docs/DESIGN.md`, `docs/COURSE_DISCOVERY_DESIGN.md`, `docs/LEGACY_CERTIFICATE_IMPACT.md`, `src/app/page.tsx`, `src/server/services/*`

---

## 1. Product Vision

Smart Resume AI is a unified career-preparation and resume-intelligence workspace built primarily for **students, freshers (recent graduates), and job seekers**. Rather than offering disconnected resume templates or black-box AI guesses, the platform guides users through one connected career loop:

```
Profile & Target Role ─► Skill-Gap Analysis ─► Career Roadmap & Guided Projects ─► Resume Builder (A4 PDF) ─► Deterministic ATS Check & Honest AI Tailoring ─► Job Discovery & Manual Tracking ─► Interview Prep & AI Assistant
```

All intelligence, guidance, and coaching modules read from one **Unified Student Context** (`src/server/services/unifiedStudentContext.ts`) so that skills, resume revisions, ATS gaps, saved jobs, assessments, and external learning progress reinforce one another without fabricating user qualifications.

---

## 2. Target Users & Personas

| Persona | Profile & Needs | Primary Platform Workflows |
| :--- | :--- | :--- |
| **Student / Fresher (Entry-Level)** | University student, diploma holder, or recent graduate with academic projects, coursework, and internships rather than years of full-time tenure. Needs fresher-friendly resume layouts, concrete project blueprints, foundational skill-gap discovery, and free or verified external course paths. | Onboarding (paste/upload or skip), Fresher templates (`graduate-fresher`, `internship-applicant`), ATS check, Project Mentor, Role Roadmap, Free Courses & External Certifications. |
| **Active Job Seeker (Experienced / Career Switcher)** | Candidate with prior roles targeting specific job descriptions. Needs side-by-side job tailoring without invented employers/metrics, deterministic ATS alignment checks, multi-source job search, manual application pipeline tracking, and role-specific mock interview coaching. | Builder + Resume Versioning, JD-targeted ATS Analyzer, Resume Improver/Tailor, Job Match, Job Search & Applications Tracker, Interview Prep, Career Copilot. |
| **Platform Administrator** | Operator managing catalog moderation, skills question banks, proctoring logs, user account lifecycle, and external course/certification source approvals. | Admin Portal (`/admin/*`): User management & deletion, Skills & Question Bank CRUD, Assessment Config & Proctoring review, External Learning source approvals & problem reports, Audit Log review. |
| **Anonymous / Guest Visitor** | Unauthenticated visitor evaluating the platform on `/` or running quick ATS resume checks before creating an account. | Landing Page (`/`), Anonymous ATS check (`/ats-score`, `/analyzer` via `/api/resume/analyze`, rate-limited), Legal/FAQ pages (`/faq`, `/privacy`, `/terms`). |

---

## 3. Core Problems Solved & Value Proposition

1. **Opaque / Dishonest Resume Scoring:** Eliminates arbitrary LLM-generated ATS numbers by computing scores deterministically from text, keywords, formatting, and sections while using AI strictly for qualitative suggestions.
2. **AI Hallucination & Resume Fabrication:** Enforces strict fact-preservation rules across AI rewriting, tailoring, project resume bullets, and career coaching—never inventing employers, dates, metrics, or certifications.
3. **Fragmented Career Tools:** Connects resume authoring, ATS diagnostics, skill assessments, guided projects, external course recommendations, job search, and interview coaching through shared user state (`UnifiedStudentContext`).
4. **Misleading Certificate Claims:** Explicitly separates platform learning recommendations (`Recommended`, `In progress`, `Completed`) and internal multiple-choice skill assessments from verified external credentials, forbidding fake certificates or unconfirmed resume entries.
5. **Client-Side Print Distortion:** Renders resumes in true ISO 216 A4 geometry (`210mm × 297mm`) via browser print CSS (`src/components/builder/A4ResumeDocument.tsx` + `src/app/globals.css`), producing selectable text PDFs without fragile server-side headless Chrome overhead.

---

## 4. Product Scope & Settled Boundaries

### 4.1 In Scope (Current Product)
- Account authentication & onboarding (email/password + optional resume parse seed).
- Multi-resume management, version history with pre-restore checkpoints, 17 resume templates (12 core + 5 supplementary), and A4 PDF export.
- Public & authenticated deterministic ATS scoring (`0–100` across 4 fixed pillars) and non-resume document validation gate (`HTTP 422`).
- Generative AI resume improvement & job tailoring with side-by-side comparison and deterministic fallback.
- Job matching, multi-source job discovery (Adzuna, Jooble, LinkedIn guest HTML, Naukri HTML), spelling/location normalization, and manual application status tracking.
- Curated career roadmaps across 9 domains (`src/lib/career/roleProfiles.ts`), AI Project Coach with curated offline fallback, and mock interview practice.
- External course & certification directory (`320` verified offerings across `20` providers), R3 career-based recommendation engine & sequential roadmap, private learning tracker, self-reported external credential attestation, and confirmed single-resume insertion.
- Contextual AI Assistant ("AI Assistant" / Career Copilot) reading Unified Student Context with strict topic & honesty guardrails.
- Privacy & Data Controls ("My Career Data": inspect, export JSON, clear career goal/roadmap data, admin/account full deletion).
- Maintenance-mode Skills Assessments & WebRTC/snapshot Proctoring, Feedback submission, and Admin Portal.

### 4.2 Explicit Non-Goals & Settled Product Decisions
1. **No Internal Certificate Issuance or Public Verification (`2026-11-26` Decision):** Smart Resume AI does **not** issue, award, generate, store, or publicly verify internal platform certificates. Public certificate routes (`/api/certificates` → `410`, `/skills/certificate/[id]` → `404`) are retired; remaining legacy writers/displays are scheduled for complete retirement (`docs/LEGACY_CERTIFICATE_IMPACT.md`).
2. **No Auto-Apply / Automated Job Submission (`2026-11-09` Decision):** Application Assistant was removed on `2026-11-09`. Users apply on external employer/provider websites and manually confirm/track their applications (`Saved → Applied → Interview → Offer → Rejected`).
3. **No AI-Generated Numeric ATS Scores:** Generative AI must never set or alter numeric ATS scores (`MASTER_PROMPT.md` § 1).
4. **No Unconfirmed Credentials on Resumes:** Recommendations, in-progress courses, checklists, and internal assessment passes cannot auto-populate a user's resume certifications list; only user-confirmed external completions with user-supplied completion dates and explicit resume selection may be added.
5. **No Payment / Enrollment / Subscription Handling:** The platform has no billing, checkout, or paid enrollment system; external course prices are informational only (`Free` / `Paid` / `See provider`).
6. **Feature Freeze on Legacy Maintenance Areas (`MASTER_PROMPT.md` § 0):** Skills assessment, proctoring, and admin console remain in maintenance mode (bug/security fixes only, no feature expansion).

---

## 5. Product Principles & Priority Hierarchy

When trade-offs conflict, decisions follow the priority ranking in `MASTER_PROMPT.md` § 0:

1. **Data Integrity & Zero Fabrication:** Never invent candidate data, skills, metrics, courses, certificates, job listings, prices, URLs, or reviews. Unknown fields remain explicitly `"Not verified"` or `"See provider"`.
2. **User Data Security & Tenant Isolation:** Fail-closed production session secrets (`>= 32` chars), cryptographic `HMAC-SHA256` tokens, strict `user_id` ownership checks (prefer `404` over `403` for non-owned resources), CSRF origin validation, and complete account deletion across all user-linked tables.
3. **ATS & Analyzer Determinism & Honesty:** Identical inputs yield identical scores (`normalizeAtsInput`), non-resumes are rejected before scoring, and known weaknesses are transparently addressed.
4. **Resume Builder & A4 PDF Reliability:** Clean single/multi-page A4 print rendering and selectable text without clipping user content.
5. **AI Quality, Grounding & Graceful Degradation:** Every AI endpoint reads grounded context, preserves facts, and degrades cleanly to a deterministic fallback if the AI provider is unconfigured, throttled, or offline.
6. **Chatbot Scope Discipline:** Answers career/resume/job/interview/learning topics grounded in user data; politely declines off-topic queries; refuses guessing.
7. **Job Portal Honesty:** Keeps all 4 sources behind resilience/circuit-breakers, surfaces source attribution and external apply links, and reports temporary source unavailability honestly.
8. **Interview Prep Grounding.**
9. **Skills / Proctoring / Admin Stability.**
10. **Visual Calm & Clarity:** Light editorial design, honest labels, real empty/loading/error states, zero fake social proof.

---

## 6. Measurable Product Success Metrics

The new system can measure product effectiveness directly from stored application data without inventing analytics:
- **Onboarding & Goal Completion Rate:** Percentage of registered users who complete onboarding or set a `user_career_goals` target role.
- **Resume Lifecycle Completion:** Users with `>= 1` saved resume, average `resume_versions` iterations per active resume, and ATS score delta between initial upload/draft and subsequent analyses (`resume_analyses`).
- **Tailoring & Gap Closure:** Reduction in `missing_keywords` across paired `resume_analyses` and `resume_improvements` acceptances.
- **Learning & Credential Discipline:** Distinct tracking transitions (`saved` → `in_progress` → `completed` in `user_learning_tracking`) vs attested `user_external_credentials` added to resumes, with zero fabricated/default dates.
- **Job Search & Manual Confirmation Funnel:** Search execution reliability (`job_searches` provider hit rate vs cooldowns), `job_applications` progression (`Saved` → `Applied` → `Interview`), and manual user confirmations.
- **AI Resilience Ratio:** Percentage of AI requests served via primary model vs deterministic fallback (`gemini.ts` telemetry / logs).
- **Operational & Security Health:** `0` cross-tenant access leaks, `0` non-resume documents scored, `100%` deterministic ATS repeatability, and `100%` account-deletion cascade completeness.

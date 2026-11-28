# 07 — UX and Information Architecture

**Document Status:** Complete (Batch B4)  
**Scope:** Implementation-agnostic UX, page inventory (`49` pages + `3` route aliases), navigation IA, end-to-end journeys, state/accessibility/responsive requirements, copy honesty rules, and `MUST CONVEY` vs `FREE TO REDESIGN` separation.

---

## 1. Product-Level UX & Content Principles (`MASTER_PROMPT.md` § 3, `docs/DESIGN.md`)

1. **Zero Fake Proof:** Never display invented customer logos, testimonials, user counts, course star ratings, salary promises, or fake `"All systems operational"` indicators (`CODEX_LANDING_PROMPT.md:46, 114`). Sample data in templates or landing demos must be explicitly labelled **`"Example data"`**.
2. **Honest Boundaries ("Where it stops"):** Every high-stakes surface explicitly states real limitations (ATS score is guidance not a hiring guarantee; AI suggests without inventing facts; job sources may pause cleanly; course prices/awards come from providers with verified dates or `"See provider"`; assessments are MCQ scores, not external credentials).
3. **One Primary Action Per Screen/Empty State:** Empty states use clear descriptive text + one primary CTA button (`StateViews.tsx`).
4. **Explicit Confirmation for Irreversible or External Writes:** Clearing Career Data requires `{ confirm: "CLEAR" }`; marking a course completed requires attestation + civil date; adding a certification to a resume requires preview + exact resume choice + confirm; applying to a job requires user confirmation after opening the external URL.
5. **Preserve Every Existing URL:** Route consolidations use permanent redirects or rewrites rather than breaking bookmarks (`/dashboard/certificates` → `/dashboard/courses/my-learning`, `/resume-analyzer` → `/analyzer`, `/skill-verification` → `/skills`, `/job-search` → `/jobs`).

---

## 2. Complete Page Inventory (`49` Routes + `3` Aliases)

### 2.1 Public, Auth & Supporting Pages (`9`)

| Route | Access | Functional Purpose & Key Elements |
| :--- | :--- | :--- |
| `/` | Public (or Redirect/Signed-in Home) | Landing hero + server-computed real ATS score demo ("Example data"), 3-step workflow, rule-scoring proof, real product counts (`17` templates, `4` score parts, `9` roles), capability bento grid, template gallery, honest limits section, FAQ accordion, CTA, footer. |
| `/ats-score` | Public (Guest rate-limited) + User | Dedicated ATS checker: hydration-guarded `Upload File` / `Paste Text` tabs, optional Job Description target, 4-pillar breakdown, `AtsExplainabilityBreakdown`, top 3 suggestions, `422` non-resume warning. |
| `/analyzer` *(alias `/resume-analyzer`)* | Public / Proxy-accessible | Resume analyzer workbench showing deeper section-level scores, readability metrics, duplicate verb alerts, and missing information alerts. |
| `/login` | Public (redirects to `/dashboard` if logged in) | Email/password sign-in form, generic error banner, link to `/register`. |
| `/register` | Public (redirects to `/dashboard` if logged in) | Full name, email, password, confirm password registration form. |
| `/faq` | Public | Functional Q&A accordion explaining ATS scoring, file handling, privacy, and learning states. |
| `/privacy` | Public | Privacy & data-handling explanation (in-memory file parsing, My Data export/deletion). |
| `/terms` | Public | Terms of service and scope boundaries. |
| `/skills/certificate/[id]` *(Retired)* | Public | Returns HTTP `404` (`notFound()`) — retired internal certificate verification URL. |

### 2.2 Authenticated Workspaces & Onboarding (`9`)

| Route | Access | Functional Purpose & Key Elements |
| :--- | :--- | :--- |
| `/onboarding` | `USER` | Multi-step setup: optional PDF/DOCX/TXT upload (`confirmed: false` extracted skills review), target role selector (no silent default), academic profile, work/location preferences, or `Skip`. |
| `/builder` | `USER` | Structured multi-step resume editor (`#mobile-step-select` on mobile), `17`-template selector (`MINI_SAMPLE_RESUME_DATA` preview on empty), `A4ResumeDocument` live preview, ATS-friendly plain preview toggle, version checkpoint save/restore, `Download PDF` (`window.print()`). |
| `/improver` | `USER` | Section-by-section AI bullet improver + full JD tailoring with `ResumeComparisonView` side-by-side diff & accept/reject actions. |
| `/jobs` *(alias `/job-search`)* | `USER` | Multi-source job search bar with spelling-tolerant autocomplete, filters (workplace, employment, experience, salary, days), resume-aware match ranking badges, honest provider availability notices, external `"Apply"` flow + manual confirm dialog. |
| `/job-match` | `USER` | Deep side-by-side comparison of saved/pasted resume vs target JD with matched/partial/missing skill chips. |
| `/projects` | `USER` | AI Project Coach: role-gap recommended projects, custom project creator, 10-part specification viewer, milestone tracker (`0–100%`), interactive project mentor chat, Markdown export, draft-only resume bullets. |
| `/guidance` | `USER` | Curated role roadmaps across 9 domains, critical/recommended skill gaps, resource cards, progress checklist (`pending`/`in_progress`/`completed`). |
| `/interview-prep` | `USER` | Role & project-grounded mock interview runner: 5 questions, answer editor, rubric score (`0–100`), STAR feedback, session history. |
| `/feedback` | `USER` | Standalone UX feedback form (rating, category, message, suggestions). |

### 2.3 Skills & Assessments (`2`)

| Route | Access | Functional Purpose & Key Elements |
| :--- | :--- | :--- |
| `/skills` *(alias `/skill-verification`)* | `USER` | Browse 12 assessable skills, view verified/claimed status, launch assessment, inspect saved roadmap steps. |
| `/skills/assess/[skill]` | `USER` | Fullscreen exam UI (hides sidebars/assistant): camera consent prompt, timer, question navigator, behavioral/tab-switch proctoring monitor, submit & topic breakdown results (no certificate generation). |

### 2.4 Student Dashboard (`14`)

| Route | Access | Functional Purpose & Key Elements |
| :--- | :--- | :--- |
| `/dashboard` | `USER` | Home hub: welcome header, Career Readiness score (`0–100`) & 6-factor HUD, prioritized next actions, resume deck, recent activity & milestones. |
| `/dashboard/courses` | `USER` | External Course & Certification Discovery (`Discover` & `Career Recommendations` tabs): 2 primary filters (`Search`, `Price & Credential`, `Provider`) + expandable `More filters` (9 controls), course cards with free/paid credential badges & verified dates, `CertificationProvidersSection` with 20 official provider cards & local `ProviderLogo`. |
| `/dashboard/courses/[id]` | `USER` | Offering detail: provider logo, issuer, verified skills/summary, difficulty, duration (`"Duration not verified"` if absent), per-market offers, `"Opens <provider>"` outbound link, independent `Save`, `Start learning`, `Mark Completed` (attestation + date), `Record Credential`, and `Report a problem`. |
| `/dashboard/courses/my-learning` | `USER` | Personal library: `Saved`, `In progress`, `Completed` courses (with private notes, reopen/remove confirmations), and attested `Self-reported` external credentials with `"Add to resume"` single-resume preview & confirmation. |
| `/dashboard/certificates` *(Legacy Redirect)* | `USER` | Redirects immediately to `/dashboard/courses/my-learning`. |
| `/dashboard/my-data` | `USER` | Complete profile/skills/goal inspector, inline skill provenance editor (`Verified`, `Confirmed`, `Claimed`, `Inferred`), tracked external learning summary, JSON export download, `"Clear Career Data"` modal (`CLEAR` confirmation). |
| `/dashboard/profile` | `USER` | Account name, target role, academic details, location/work preferences editor. |
| `/dashboard/resumes` | `USER` | Saved resumes grid, active toggle, version history drawer/restore, delete. |
| `/dashboard/analyses` | `USER` | Past ATS analysis runs & scores list. |
| `/dashboard/improvements` | `USER` | Saved AI section rewrite history (`before` → `after`). |
| `/dashboard/applications` | `USER` | Manual application pipeline tracker (`Saved`, `Ready to apply`, `Pending`, `Applied`, `Interview`, `Offer`, `Rejected`) + notes & status editing. |
| `/dashboard/jobs` | `USER` | Saved jobs & past Job Match evaluations. |
| `/dashboard/skills` | `USER` | User's skill ledger with provenance badges and assessment links. |
| `/dashboard/assessments` | `USER` | Assessment attempt history, scores, pass/fail/terminated states, topic breakdowns. |

### 2.5 Admin Console (`14`) & Dev (`1`)

- **Admin (`/admin/*`):** `/admin/login` (public), `/admin/dashboard` (KPIs + audit stream), `/admin/users` (search/create/manage), `/admin/users/[id]` (account edit/role/full deletion), `/admin/proctoring` (active sessions + consented live stream preview), `/admin/learning` (coverage report, fee class breakdown, source rights/suspend/resume, manual publish, problem reports resolution), `/admin/skills`, `/admin/assessments` (question bank + attempts), `/admin/resumes`, `/admin/analyses`, `/admin/jobs`, `/admin/job-matches`, `/admin/feedback`, `/admin/settings`.
- **Dev Utility:** `/dev/style-guide` (returns `404` in production).

---

## 3. Navigation Information Architecture

- **Current Multi-Shell Structure:**
  - **Public / Guest Shell (`components/landing/sections/Header.tsx`):** Sticky top bar (`Product` mega-menu: Build / Check / Grow, FAQ, Sign in, CTA) + accessible mobile drawer (`100dvh`, focus-trapped, single close button).
  - **Workspace Shell (`components/layout/Sidebar.tsx`):** Shown on standalone tools (`/ats-score`, `/analyzer`, `/builder`, `/projects`, `/skills`, `/jobs`, `/feedback`, `/improver`, `/job-match`). Hides automatically during `/skills/assess/*` and `/dashboard/*`.
  - **Dashboard Shell (`UserDashboardSidebar.tsx` + `UserDashboardHeader.tsx`):** Collapsible sidebar with `Overview`, `Course discovery`, `My Learning`, `Career Roadmap`, `My Career Data`, `Resume Builder`, `Project Mentor`, `My Resumes`, `Job Search`, `Skill Assessment`, `Application Tracker`, `Profile & Settings` + `AI Tools` group + mobile drawer.
  - **Admin Shell (`AdminSidebar.tsx` + `AdminHeader.tsx`):** Isolated admin navigation including `Learning catalog` moderation.
  - **Floating Overlay (`AssistantEntry.tsx` → `CareerChatbot.tsx`):** Persistent across signed-in workspaces (`assistantVisibility.ts` hides during exams/retired pages/auth pages).
- **Recommended New-Project IA (`MASTER_PROMPT.md` F3):** Consolidate Workspace + Dashboard sidebars into **one unified 5-group app navigation**: **Home** (`/dashboard`), **Resume** (`/builder`, `/dashboard/resumes`), **Check** (`/ats-score`, `/analyzer`, `/improver`), **Jobs** (`/jobs`, `/job-match`, `/dashboard/applications`), and **Grow** (`/guidance`, `/dashboard/courses`, `/dashboard/courses/my-learning`, `/projects`, `/interview-prep`, `/skills`, `/dashboard/my-data`), keeping all legacy routes redirected cleanly.

---

## 4. End-to-End User Journeys

1. **New Student Day-1 Journey:** Land on `/` → Register (`/register`) → `/onboarding` (upload optional resume → review `confirmed: false` skills → pick target role or skip) → `/dashboard` (honest `0` baseline + Next Action) → `/projects` or `/dashboard/courses` (close gaps) → `/builder` (draft resume) → `/ats-score` (check score) → `/jobs` (search & confirm applied).
2. **External Course → Resume Certification Journey:** `/dashboard/courses` → filter `Free certificate` → open `/dashboard/courses/[id]` → click `"Opens <provider>"` (state unchanged) → return and click `Start learning` (`in_progress`) → complete externally → click `Mark Completed` (attest + civil date) → `Record Credential` (issuer + optional HTTPS link, `"Self-reported"`) → `/dashboard/courses/my-learning` → `"Add to resume"` → choose exact resume → preview → confirm → saved to `resumes` + `resume_versions`.
3. **Guest Quick ATS Scan Journey:** Visit `/` or `/ats-score` → upload PDF/DOCX/TXT or paste text → `422` rejects non-resumes → valid resume displays 4 deterministic sub-scores & top 3 improvements (up to 5 free scans / 10 min) → CTA prompts registration to save & improve.

---

## 5. Empty, Loading, Error, Accessibility & Responsive Requirements

- **State Views (`src/components/ui/StateViews.tsx`, `courses/loading.tsx`, `courses/error.tsx`):**
  - **Empty:** Line icon, plain 1-sentence explanation, 1 primary action (e.g., `"Set your goal"`, `"Create your first resume"`). Never render fake rows/ratings.
  - **Loading:** Structural skeletons or `LoadingState` spinner; interactive hydration buttons (such as `/ats-score` mode tabs) disabled until mounted.
  - **Error:** Explicit `ErrorState` with non-leaking message + retry action; zero-results search vs API failure must be visibly distinct (`COURSE_DISCOVERY_DESIGN.md:28`).
- **Accessibility (`test_accessibility_core_journeys.mjs`, `27/27` Pass):**
  - WCAG 2.1 AA contrast (`>= 4.5:1` body text, `>= 3:1` UI borders/inputs).
  - Semantic landmarks (`<header>`, `<main>`, `<nav>`, `<aside>`), single `<h1>` per page, keyboard focus rings (`2px solid accent`), Escape-dismissible focus-trapped modals/drawers, `aria-live="polite"` announcements for AI Assistant/filtering updates, `prefers-reduced-motion` disables transitions/animations cleanly.
  - Minimum `44px` interactive touch targets on mobile.
- **Responsiveness (`test_mobile_responsiveness_audit.mjs`, `22/22` Pass & `responsive-speed` `32/32`):**
  - Tested across `320px`, `375px`, `390px`, `768px`, `1024px`, `1366px`, `1440px` with **`0px` horizontal overflow** (`documentElement.scrollWidth <= window.innerWidth`).
  - Tables wrap in horizontal scroll containers on mobile; Resume Builder provides `#mobile-step-select` dropdown under `1024px`.

---

## 6. MUST CONVEY vs FREE TO REDESIGN

- **MUST CONVEY (Product-Level Invariants):**
  - Clear distinction between deterministic ATS score vs qualitative AI advice.
  - Clear `"Example data"` labeling wherever synthetic demos appear.
  - Explicit 4-state learning terminology (`Recommended`, `In progress`, `Completed`, `Self-reported`) and outbound warning (`"Opens <provider>"`).
  - Honest `"Where it stops"` / platform limitations and non-resume rejection errors.
  - Zero fabricated statistics, ratings, logos, or internal certificates.
- **FREE TO REDESIGN (Visual & UI Choices):**
  - Color palette (switching between reference paper/violet vs clean `#F6F7F9`/royal-blue tokens in `DESIGN.md`), typography scale, landing section count, sidebar grouping (recommended 5-group IA), card layouts, chart library, and companion avatar presence.

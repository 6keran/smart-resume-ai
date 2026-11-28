# 11 — Third Parties, Licenses and Compliance

**Document Status:** Complete (Batch B5)  
**Scope:** External services, job providers, course/certification publishers, runtime libraries (`package.json`), fonts, brand assets, licensing/ToS risks, and strict prohibitions on asset copying.

---

## 1. Runtime & Build Dependencies (`package.json`)

| Dependency | Version & Purpose | License / Risk Notes & Alternatives |
| :--- | :--- | :--- |
| `next` | `^16.4.6` App Router + React 19 (`19.2.8`) | MIT. **Advisory Warning:** Local Next `16.4.3–16.4.6` repeatedly emitted security upgrade notices in logs (`AGENT_LOG.md`). New project should install latest patched stable framework. |
| `pg` | `^8.23.1` PostgreSQL client | MIT. Externalized in `next.config.ts` (`serverExternalPackages`). |
| `node:sqlite` | Built-in Node 24 experimental SQLite (`DatabaseSync`) | Node.js license. Only for local SQLite; new project may simplify to PostgreSQL-only or Drizzle/Prisma. |
| `@google/genai` | `^2.27.0` Google Gemini SDK | Apache-2.0. Free/pay-as-you-go tiers via Google AI Studio; `429` quota throttling handled via model failover + deterministic fallback. |
| `pdf-parse` | `^1.1.1` PDF text extraction | MIT. Externalized (`serverExternalPackages`); paired with `pdfjs-dist` worker/buffer fallbacks. |
| `mammoth` | `^1.13.0` DOCX → text/HTML parser | BSD-2-Clause. Externalized (`serverExternalPackages`). |
| `recharts` | `^3.10.1` Dashboard charts | MIT. Free to replace with any chart library or pure CSS/SVG. |
| `framer-motion` | `^14.0.0` UI animations | MIT. Replaceable with CSS transitions / WAAPI. |
| `lucide-react` | `^1.51.0` Line icons | ISC. |
| `clsx`, `tailwind-merge`, `tailwindcss` v4 | Styling helpers | MIT. |
| `canvas-confetti` | `^1.9.4` Assessment celebration confetti | ISC. Legacy/optional (not needed if assessments stay maintenance-only). |
| `next-themes` | `^0.4.6` Theme switcher | MIT. |
| `@playwright/test` | `^1.64.1` E2E browser testing | Apache-2.0 (devDependency). |

---

## 2. External AI & Job Provider Integrations

| Provider | Type & Endpoint | Auth / Quotas / Cost | Terms, Risks & Compliance Boundary |
| :--- | :--- | :--- | :--- |
| **Google Gemini API** | Official REST/SDK (`generativelanguage.googleapis.com`) | `GEMINI_API_KEY` (or `GOOGLE_API_KEY`). Tier-dependent RPM/TPM limits; `429`/`503` observed under load. | User resume text & escaped job snippets are sent to Google AI APIs when key is configured; must be disclosed in `/privacy` and fallback gracefully when offline. |
| **Adzuna API** | Official REST API (`src/server/services/jobs/providers/adzuna.ts`) | `ADZUNA_APP_ID` + `ADZUNA_APP_KEY`. Free/commercial developer quotas apply per plan. | Terms require displaying source attribution and linking to original Adzuna/employer URL. |
| **Jooble API** | Official REST API (`src/server/services/jobs/providers/jooble.ts`) | `JOOBLE_API_KEY`. API key rate limits apply. | Attribution + outbound links required; no long-term republication of full job bodies. |
| **LinkedIn Public Guest Endpoints** | Public guest HTML fetch (`src/server/services/jobs/providers/linkedin.ts`) | Unauthenticated HTTP. Frequently returns HTTP `429`/`999` or throttling under volume. | **High ToS/Blocking Risk:** Automated access runs without logins/cookies/CAPTCHAs; `MASTER_PROMPT.md` E1 mandates keeping this provider behind low request rates, short timeouts, short caching, kill-switch flag, and graceful degradation. |
| **Naukri Public Search** | Public HTML/endpoint fetch (`src/server/services/jobs/providers/naukri.ts`) | Unauthenticated HTTP. Observed returning **HTTP 406 CAPTCHA challenge** (`SMART_RESUME_AI_COMPLETE_PROJECT_AUDIT.md`). | **High Blocking Risk:** Must NEVER solve CAPTCHAs, rotate proxies, or bypass anti-bot controls. Circuit-breaker (`naukriCooldown.ts`) must pause requests cleanly on blocks. |

---

## 3. External Course & Certification Providers (`20` Indexed + Exclusions)

Detailed compliance verification recorded in `docs/LEARNING_DISCOVERY_R1.md`, `docs/LEARNING_DISCOVERY_R2.md`, and `docs/CERTIFICATIONS.md`:

- **Permitted / Indexed Open & Catalog Sources (`20` active providers, `320` items):**
  - *APIs / Structured Feeds:* Programming Historian (`Crossref` DOI API `CC BY`), Microsoft Learn Catalog API + Microsoft GitHub MIT curricula (`github-curricula`), NPTEL (`CC BY-NC-SA`, SvelteKit `__data.json`), SWAYAM & AICTE via SWAYAM (`onlinecourses.swayam2.ac.in`), IBM Cognitive Class (`sitemap` + `JSON-LD`), IBM SkillsBuild (`__NEXT_DATA__`), Google Skillshop (`exceedlms.com` `robots.txt` allowed), Great Learning Academy (`gl_academy_sitemap.xml`), Saylor Academy, MIT OpenCourseWare (`CC BY-NC-SA 4.0`), `web.dev` (`CC BY 4.0`), Full Stack Open (Univ. of Helsinki), Hugging Face Learn (`Apache-2.0`), Python Software Foundation (`PSF License`), Software Carpentry (`CC BY 4.0`).
  - *Manually Reviewed Snapshot Entries (`reviewedCredentials.json`):* Simplilearn (12 SkillUp + 6 certifications), The Linux Foundation (CKA USD 445), GitHub Foundations (hosted on Microsoft Learn), Hugging Face Deep RL.
- **Explicitly Blocked / Excluded Sources (Compliance Guard — DO NOT SCRAPE):**
  - **Coursera** (`/about/terms` forbids bots/scraping)
  - **edX** (`/edx-terms-service §11.6` forbids crawlers)
  - **Simplilearn automated crawl** (`/terms-and-conditions` forbids automated spiders — indexed via manual review only, never crawled)
  - **Skill India Digital Hub (`SIDH`)** (`robots.txt` `Disallow: /`)
  - **OpenLearn** (HTTP 403 Cloudflare anti-bot challenge — never bypass)
  - **Infosys Springboard** (`robots.txt` HTTP 403)
  - **freeCodeCamp** (`/news/terms-of-service/` automation restrictions)
  - **Harvard CS50x** (noncommercial license)
  - **Kaggle Learn** (client-only JS SPA)

---

## 4. Fonts, Brand Assets & Strict Non-Copy Prohibitions

### 4.1 Fonts (`src/app/layout.tsx`)
- Uses `Inter`, `Geist_Mono`, and `Newsreader` via `next/font/google` (open-source font licenses: SIL OFL / Apache).
- **Do NOT copy or bundle proprietary fonts** (e.g., Apple `SF Pro Display/Text` rejected in `docs/DESIGN.md:123`).

### 4.2 Third-Party Logos & Reference Content — **DO NOT BLINDLY COPY INTO NEW PROJECT**
1. **Provider Brand Logos (`public/logos/providers/*`):** `19` logos were downloaded locally in the current repo for the Certification Providers directory with documented `sourceOrigin` (`providerLogos.ts`). **Compliance Rule for New Project:** Brand logos remain trademarks of their respective owners (`Microsoft`, `IBM`, `Google`, `GitHub`, `Simplilearn`, `MIT`, `NPTEL`, etc.). Do **not** blindly copy `public/logos/providers/*` into a separate new codebase without verifying each brand's current trademark guidelines and terms of use—using plain text + clean initials badges (`ProviderLogo` fallback) is trademark-safe until written/policy brand permission is confirmed (`CODEX_CERTIFICATIONS_PROMPT.md:33`).
2. **Third-Party Reference Site Branding & Assets:** Never copy copywriting, layout names, brand names, icons, or screenshots from external inspiration references (`antideploy.com` cited in `docs/DESIGN.md` / `CODEX_LANDING_PROMPT.md`).
3. **Provider Marketing Text & Course Material:** Never scrape or copy-paste copyrighted course videos, quiz questions, syllabus text, or provider marketing descriptions verbatim; generate short **original summaries** (`COURSE_DISCOVERY_DESIGN.md` § 6).
4. **Assistant Companion / Mascot Assets:** Never use external proprietary sprite sheets (e.g., `codex-spritesheet-v4.webp` explicitly rejected in `docs/CODEX_PET_REUSE_REVIEW.md`). Custom original SVGs or simple icons only.
5. **No Affiliate / Tracking URLs:** Strip tracking/referral query parameters; never accept sponsored placements that distort career relevance ranking (`CODEX_LEARNING_PROMPT.md:85`).

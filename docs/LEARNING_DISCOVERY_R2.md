# R2 Public Course and Certification Discovery Expansion

## 1. R1 Baseline Audit · 27 November 2026

Before implementing R2, the existing repository and R1 catalog were inspected directly:

- **Shipped R1 directory**: **82 distinct official URLs across 7 providers and 8 sources**:
  - Programming Historian (`35` tutorials via Crossref DOI API, `reviewed_import`)
  - Software Carpentry (`1` SQL lesson, `reviewed_import`)
  - GitHub (`1` GH-900 exam hosted on Microsoft Learn, `reviewed_import`)
  - Hugging Face (`2` courses: Deep RL Course + AI Agents Course, `reviewed_import` + `agents-certificate`)
  - The Linux Foundation (`1` CKA exam, `reviewed_import`)
  - Microsoft (`16` MIT-licensed `*-for-beginners` GitHub curricula, `github-curricula`)
  - Python Software Foundation (`26` Python HOWTOs on `docs.python.org`, `sphinx-howtos`)
- **Overlap with R2 targets**: **0 of the 10 target providers** (SIDH, SWAYAM, NPTEL, AICTE, Google Skillshop, IBM SkillsBuild, Simplilearn SkillUp, Great Learning Academy, Coursera, edX) were indexed in R1.
- **Database & queue foundation**: The 12-table SQLite/PostgreSQL schema (`scripts/migrations/20261126_external_learning.sql` and `20261127_learning_postgres_compat.sql`) already supports source review, durable leased jobs, retries, cursor resume, field-level verification events, all seven cost/credential classifications, user tracking (`Saved`, `In progress`, `Completed`), self-reported external credentials, and typed problem reports. No schema change is required for R2.

## 2. Provider Inspection & Compliance Register

Every target provider and additional candidate was verified live against its official website, `robots.txt`, Terms of Service, sitemaps, structured metadata, and public catalog endpoints without bypassing authentication, CAPTCHAs, paywalls, or crawler restrictions.

### Target Providers (India and Global)

| # | Provider | Official Origin(s) Inspected | `robots.txt` & Terms Assessment | Discovery & Extraction Outcome | Pricing & Certification Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | Skill India Digital Hub (SIDH) | `https://www.skillindiadigital.gov.in/` | `robots.txt` sets `User-agent: * Disallow: /` (allows only Googlebot/Bingbot); client-only Angular SPA shell (`0` links in HTML). | **Blocked / Restricted** — excluded from automated crawling. | Not verified due to `robots.txt` restriction. |
| 2 | SWAYAM | `https://swayam.gov.in/`, `https://learn.swayam2.ac.in/unique-courses`, `https://onlinecourses.swayam2.ac.in/` | `swayam.gov.in` & `learn.swayam2.ac.in` `robots.txt` return 404 (not disallowed); `onlinecourses.swayam2.ac.in/robots.txt` permits `/e-learning/preview/*`. | **Successfully scraped** via official `learn.swayam2.ac.in/unique-courses` catalog payload (**3,453 courses** across 8 coordinators) + live HTTP 200 `/e-learning/preview/<id>` checks. | Free course learning; optional proctored certification exam requires paid exam registration (`paid_exam`, exact fee varies/unknown). |
| 3 | NPTEL | `https://nptel.ac.in/` | `robots.txt` sets `User-agent: * Disallow:` (allows all); `/faq` publishes CC BY-NC-SA open courseware policy. | **Successfully scraped** via `/courses` catalog HTML (**3,483 course links**) + per-course `/courses/<id>/__data.json` SvelteKit metadata. | Free course videos & assignments (`access: free`); certificate requires paid proctored exam (`paid_exam`, exact fee varies/unknown). |
| 4 | AICTE | `https://www.aicte-india.org/`, `https://free.aicte-india.org/`, SWAYAM `nc_code=AICTE` | `www.aicte-india.org` timed out to automated HTTP client; `free.aicte-india.org` hosts legacy 2020 partner pages without live enroll links (`0/12` valid external URLs). | **Partially restricted on main origin; scraped via SWAYAM AICTE coordinator** (**64 active AICTE courses** with HTTP 200 preview pages). | Free learning access; SWAYAM proctored exam fee applies for certification (`paid_exam`). |
| 5 | Google Skillshop | `https://skillshop.withgoogle.com/`, `https://skillshop.exceedlms.com/`, `https://skillshop.docebosaas.com/` | `skillshop.exceedlms.com/robots.txt` explicitly allows `/student/path/*` & `/student/activity/*`. `skillshop.docebosaas.com/robots.txt` returns HTML SPA and `/course/v1/courses` returns HTTP 401. | **Scraped via `skillshop.exceedlms.com`** public catalog & course pages (Grow with Google, YouTube, Android Enterprise, etc.); Docebo sub-origin recorded as restricted. | Free learning access; explicit completion badge/award documented on ExceedLMS course pages (`free_with_free_certificate` where award stated, else `unknown`). |
| 6 | IBM SkillsBuild | `https://skillsbuild.org/`, `https://skills.yourlearning.ibm.com/` | `skillsbuild.org/robots.txt` sets `User-agent: * Allow: /`; Terms permit crawling as allowed by `robots.txt`. `skills.yourlearning.ibm.com` redirects (`302`) to SSO login. | **Scraped via `skillsbuild.org/digital-credentials`** structured `__NEXT_DATA__` credential catalog (**62 public credentials** with duration, languages, description, domain, skill area). | Free learning access + free IBM digital credential/badge (`free_with_free_certificate`). |
| 7 | Simplilearn SkillUp | `https://www.simplilearn.com/skillup-free-online-courses` | `robots.txt` allows public pages, **but** `/terms-and-conditions` explicitly prohibits any robot/spider/automated scraping without prior written permission. | **Restricted by Terms of Service** — excluded from automated crawling. | Not indexed pending written permission. |
| 8 | Great Learning Academy | `https://www.mygreatlearning.com/academy`, `https://www.mygreatlearning.com/gl_academy_sitemap.xml` | `robots.txt` allows `/academy/learn-for-free/courses/*` and publishes `gl_academy_sitemap.xml` (1,445 URLs); `/terms` (verified) contains no anti-crawler restriction. | **Successfully scraped** via `gl_academy_sitemap.xml` + HTML course pages (title, summary, duration, level, skills). | `/terms` states courses are free while obtaining a certificate incurs a non-refundable fee (`free_with_paid_certificate`, exact fee unknown). |
| 9 | Coursera | `https://www.coursera.org/` | `robots.txt` allows `/learn/*`, **but** `/about/terms` explicitly forbids all manual or automated content/data/text scraping by bots. | **Restricted by Terms of Service** — excluded from automated crawling. | Not indexed pending partner catalog permission. |
| 10 | edX | `https://www.edx.org/` | `robots.txt` sets `Crawl-delay: 10`, **but** `/edx-terms-service` §11.6 explicitly prohibits accessing/searching via spiders, robots, crawlers, or data mining tools. | **Restricted by Terms of Service** — excluded from automated crawling. | Not indexed pending partner catalog permission. |

### Additional Legitimate Open Providers Investigated

| Provider | Origin(s) | `robots.txt` & Terms Assessment | Outcome | Pricing & Certification Evidence |
| --- | --- | --- | --- | --- |
| Microsoft Learn (Catalog API) | `https://learn.microsoft.com/api/catalog/` | Official public REST API documented for third-party linking; `robots.txt` allows `/api/catalog/`. (Distinct from Microsoft GitHub beginner curricula in R1.) | **Successfully scraped** (Learning Paths + Role Certifications). | Learning Paths: free learning (`free_material`). Certifications: paid proctored exam (`paid_exam`, regional price unknown). |
| IBM Cognitive Class | `https://cognitiveclass.ai/courses` | `robots.txt` allows `/courses/*`; `sitemap.xml` lists 733 offerings with `schema.org/Course` JSON-LD. | **Successfully scraped** (JSON-LD + per-page certificate verifier). | Free learning; verified individually per course (`Certificate Offered` -> `free_with_free_certificate`; `No Certificate Offered` -> `free_material`). |
| Saylor Academy | `https://learn.saylor.org/` | `robots.txt` 404; public Moodle catalog with explicit duration and `Free Certificate` markers. | **Successfully scraped**. | Free course + free completion certificate (`free_with_free_certificate`). |
| MIT OpenCourseWare | `https://ocw.mit.edu/` | `robots.txt` `Allow: /`; CC BY-NC-SA 4.0; `sitemap.xml` + per-course `data.json`. | **Successfully scraped**. | Free open courseware without certificate (`free_material`). |
| Google `web.dev/learn` | `https://web.dev/learn` | `robots.txt` allows `/learn/*`; Google Developer Site Policies (CC BY 4.0). | **Successfully scraped**. | Free learning material without certificate (`free_material`). |
| Full Stack Open (Univ. of Helsinki) | `https://fullstackopen.com/en/` | `robots.txt` 404; `/en/about` explicitly confirms free course and free certificate/ECTS credit option. | **Successfully scraped**. | Free course + free certificate (`free_with_free_certificate`). |
| Hugging Face Learn (Expanded) | `https://huggingface.co/learn` | `robots.txt` `Allow: /`; Apache-2.0 open courses (`llm-course`, `mcp-course`, `computer-vision-course`, `audio-course`, `diffusion-course`, `robotics-course`, `smol-course`). | **Successfully scraped**. | Per-course verification: free learning access (`free` + `unknown` where certification is conditional/deadline-bound/unverified). |
| OpenLearn | `https://www.open.edu/openlearn/` | HTTP 403 Cloudflare challenge on `robots.txt` and catalog. | **Blocked / Restricted**. | Excluded (anti-bot challenge not bypassed). |
| Kaggle Learn | `https://www.kaggle.com/learn` | Client-only JS SPA shell (`5.9 KB`, no server-rendered course list). | **Restricted / Unparseable without JS execution**. | Excluded. |

## 3. R2 Implementation Plan

1. **General-Purpose HTTP & Extractor Core (`scripts/learning_public_http.mjs`, `scripts/learning_extractors.mjs`)**:
   - Add bounded gzip/deflate decompression, per-source response byte budgets, IPv6 private-range checks, optional allowlisted redirect handling (`allowRedirects`), and reusable HTML/JSON-LD/XML-sitemap/text/skill/duration/difficulty extractors.
2. **Reusable Source Adapters (`scripts/learning_catalog_adapters.mjs`, `catalogSources.json`)**:
   - Generalize `liveCatalog` to support configurable page batch sizes (`pageSize`), per-source byte limits, cross-source duplicate prevention, and reusable adapter families (`swayam-catalog`, `nptel-catalog`, `sitemap-jsonld-html`, `mslearn-catalog-api`, `skillsbuild-nextjs`, `skillshop-exceedlms`, `saylor-moodle`, `mit-ocw-sitemap`, `webdev-learn`, `fullstackopen`, `huggingface-learn`) alongside all three existing R1 adapters.
   - Add `discover_learning.mjs status` for catalog, fee-class, and failed/paused-source inspection.
3. **Extended Course Metadata & Smarter Recommendations (`src/server/services/learning/`)**:
   - Support `certificateType`, `examRequirements`, `certificateConditions`, `institution`, and `instructor` inside `details_json` (zero DB schema changes).
   - Integrate resume skills, missing skills, ATS missing keywords, education/coursework, projects, experience, target roles, and saved jobs in `recommendations.ts`, prioritizing free courses and free certificates as tie-breakers without sacrificing relevance.
4. **Course Discovery UI & Admin Visibility (`src/app/dashboard/courses/`, `src/app/admin/(protected)/learning/page.tsx`)**:
   - Render course descriptions, difficulty/duration metadata, clear free-learning vs certificate/exam badges, certificate conditions, exam requirements, prerequisites, and provider links without fabricated ratings/counts.
   - Show failed/paused source and recent discovery job diagnostics in `/admin/learning`.
5. **Verification**:
   - Expand `scripts/test_learning_catalogs.mjs` with synthetic fixture suites for all new reusable adapters, fee/certificate distinctions, duplicate detection, failed-source handling, and interrupted-job recovery.
   - Run full R0/R1/R2 suites on both SQLite and PostgreSQL, verify live HTTP 200 URLs via `verify_certification_links.mjs`, run TypeScript, ESLint, production build, and Playwright UI tests.

## 4. R2 Measured Results Summary

- **Total directory size**: **302 verified offerings across 19 providers** (`82` preserved R0/R1 offerings + **`220` newly discovered R2 offerings**).
- **Verified free learning access (`free`/`audit`)**: **297 offerings** (`79` from R0/R1 + **`218`** from R2; `5` remaining are exam-only / unverified access).
- **Verified free external certificates (`free_with_free_certificate`)**: **43 offerings** (`2` Hugging Face R0/R1 + **`41`** R2: `24` IBM SkillsBuild, `15` Saylor Academy, `1` Google Skillshop, `1` University of Helsinki Full Stack Open).
- **Separated paid certificate / proctored exam / free-material classes**:
  - `paid_exam`: **62** (`24` SWAYAM, `12` AICTE via SWAYAM, `24` NPTEL, `1` Microsoft Learn Certification, `1` The Linux Foundation)
  - `free_with_paid_certificate`: **20** (`20` Great Learning Academy)
  - `free_material` (no certificate): **77** (`27` Microsoft Learn Paths, `20` IBM Cognitive Class, `18` MIT OpenCourseWare, `12` web.dev Google)
  - `unknown` / unverified offer metadata: **100** (`97` with `unknown` credential classification + `3` with no verified offer claim).

# TASK BLUEPRINT-1: EXTRACT A COMPLETE PRODUCT BLUEPRINT FROM THE EXISTING PROJECT

Goal: I am going to build a SECOND project with the same features, but with a different UI and possibly different logic and technology.
Produce a detailed, implementation-agnostic blueprint of Smart Resume AI so a new team (or a new AI agent) can rebuild every feature from the documents alone, without the old code.
This is an analysis task about MY OWN project. It is READ-ONLY for the application.

Read first: AGENTS.md, MASTER_PROMPT.md (all hard rules stay in force), AGENT_LOG.md, docs/ (all existing audits, reports and progress files), then inspect the whole repository at D:\projects\builder-github.

---

## RULES (strict)

- Read-only for the application: do NOT modify src/, scripts/, e2e/, package.json, configs, databases or backups. You may create files ONLY under docs/blueprint/ and append to AGENT_LOG.md.
- No git changes (no add, commit, push, restore, stash, clean). No servers, containers, crawlers, network requests or test runs unless I allow them in this task (default: do not run anything; take results from AGENT_LOG.md and existing reports and cite their dates).
- Never read, copy or print secrets: no .env values, API keys, tokens, connection strings, passwords or real user data. Do not open data/*.db or any sandbox database; derive schemas from DDL in code. Environment variables: names only.
- Cite evidence: every statement about current behavior must name the file (and function, route or table). Mark anything unverified as "Not verified: <reason>". Never invent behavior, numbers or features. Distinguish clearly:
  IMPLEMENTED AND WORKING, IMPLEMENTED BUT BUGGY OR PARTIAL, PLANNED BUT NOT BUILT, REMOVED, and NOT VERIFIED.
- Write requirements, behaviors, rules and acceptance criteria, NOT code. You may quote a business rule, a formula, a limit or a prompt's intent. Do not paste large code blocks.
- The new project will use a different UI and possibly different logic. For every feature separate: MUST KEEP (the product behavior and rules that define the feature), and FREE TO CHANGE (visual design, layout, implementation, library choices).
- Include product decisions already made: the Application Assistant was removed (2026-11-09); the product does NOT issue, generate or verify certificates; it only recommends external courses and certifications; AI is for suggestions and explanations, never for the numeric ATS score;
  never fabricate candidate data; users confirm every job application themselves (no auto-apply).
- One agent only. Work in batches and write each document as you finish it; give a short progress report after each batch and CONTINUE to the next batch unless a rule blocks you or you run low on context. If you run low on context, write a handoff in AGENT_LOG.md and docs/blueprint/PROGRESS.md and STOP; I will start a fresh session.
  Never continue from memory; always re-read files from disk.

---

## DELIVERABLES (create these files; each complete and cross-referenced)

docs/blueprint/00_README_AND_STATUS.md
- Table of contents, how to use the blueprint, verification status per document, glossary, and the legend for status labels.

docs/blueprint/01_PRODUCT_OVERVIEW.md
- Vision, target users and personas (students, freshers, job seekers, admins), problems solved, value proposition, scope, non-goals, product principles (honesty, no fabrication, deterministic scoring, user control), success measures that can be measured from the product.

docs/blueprint/02_FEATURE_CATALOG.md
- One section per feature/module (at least: authentication and sessions; onboarding; student dashboard and readiness score; resume builder, templates, versions and PDF export; ATS checker and analyzer; resume improver and tailoring; job match; job discovery and tracker;
  skills assessments and proctoring; project mentor; career roadmap and role profiles; interview preparation; AI assistant; profile and My Career Data; feedback; admin console; external course and certification discovery; legacy and removed features).
  For EACH feature: purpose; user stories; main flows step by step; inputs and outputs; business rules and formulas; validation rules and limits; edge cases; empty, loading and error states; permissions; data read and written; AI involvement and fallback;
  dependencies on other features; current status label with evidence; known defects; priority for the new project (MVP, Should, Could); acceptance criteria as testable statements (Given, When, Then); MUST KEEP versus FREE TO CHANGE.

docs/blueprint/03_BUSINESS_RULES.md
- A numbered catalog of every rule that affects behavior, with source: ATS formula and each part's intent (keywords, content, formatting, sections), the weights, normalization steps, known accuracy weaknesses and the improvements already designed; skill provenance (claimed, confirmed, assessed, verified, inferred);
  readiness score parts; assessment rules (question counts, pass mark, time limits, attempts, proctoring events); role profiles and how gaps are computed; recommendation and relevance rules; rate limits; upload limits and accepted types; session and cookie rules; chat limits and safety rules;
  job search ranking, dedupe and filters; application status model; anything hard-coded that should be configuration.

docs/blueprint/04_DATA_MODEL.md
- Conceptual entities, fields (name, type, meaning), constraints, relationships, lifecycles and retention for every table (use the DDL in code), including tables added later and the planned external-learning tables; a text ER diagram; which data is personal; data deletion rules (including the account deletion routine); known design problems (for example no declared foreign keys, time-based identifiers) and recommended improvements for the new project.

docs/blueprint/05_API_CONTRACTS.md
- Every endpoint grouped by feature: method, path, purpose, authentication and role, request fields, response fields, status codes and error messages, rate limits, side effects, tables touched, and tests that cover it. Mark public versus protected, legacy and unused endpoints. Describe contracts in neutral terms (JSON shapes), not framework code.

docs/blueprint/06_AI_SPECIFICATION.md
- Every use of generative AI: purpose, trigger, inputs, outputs, guardrails (fact preservation, scope limits, untrusted-data handling), fallback when the AI is unavailable, model and quota considerations, and the intent and constraints of each prompt (quote prompts in an appendix, with a note on which parts are essential). Evaluation ideas and the grounding tests that exist.

docs/blueprint/07_UX_AND_INFORMATION_ARCHITECTURE.md
- Page inventory (route, purpose, who can access, key elements by function, not by styling), navigation structure, user journeys end to end, onboarding flow, empty, loading and error state requirements, accessibility requirements, responsive requirements, content and copy rules (honest, no fake stats), what the UI MUST convey versus FREE TO REDESIGN. List of design principles that are product-level (for example one primary action per screen, honest limits section).

docs/blueprint/08_NON_FUNCTIONAL_AND_ARCHITECTURE.md
- Current architecture and why; required qualities for the new project: security (authentication, authorization, ownership checks, password storage, session handling, rate limiting that works on serverless, upload safety, SSRF, XSS, CSRF, CSP), privacy and data protection, performance, accessibility, SEO, observability, backup, environments and deployment, configuration management, dependency policy, test strategy, definition of done.
  Include environment variable NAMES and purposes only.

docs/blueprint/09_DEFECTS_AND_LESSONS.md
- A register of every known defect, risk and mistake with severity and status (open or fixed): include all findings from existing audits and AGENT_LOG.md (for example the in-memory rate limiter, anonymous limit bypass, proctoring frames in memory, assessment ownership issue, client-generated certificate code, public exposure of holder and score, silent default role, hard-coded certification year, seed drift between databases, progress integrity, template count mismatch, score accuracy problems and their causes, Neon schema not initialized, test environment collisions).
  For each: what went wrong, root cause, how it was found, fix or workaround, and a rule for the new project so it is not repeated.

docs/blueprint/10_TEST_AND_ACCEPTANCE.md
- Inventory of existing tests and what each protects (name, intent, status with dates from the logs, known failures); a proposed acceptance test suite for the new project mapped to the Given, When, Then criteria in the feature catalog; synthetic test data guidelines (no real people); realistic scenarios (fresher, experienced, wrong-role, keyword-stuffed, sparse resume, non-software roles).

docs/blueprint/11_THIRD_PARTIES_AND_COMPLIANCE.md
- Every external service and library: purpose, alternatives, licensing, quotas and costs known from the code or docs, terms and compliance notes (for example job providers, unofficial endpoints, font and brand licensing, content copyright), and what must not be copied into the new project (third-party names, logos, text, images, fonts without a license).

docs/blueprint/12_BUILD_PLAN_FOR_NEW_PROJECT.md
- Recommended build order in slices with dependencies (foundation, auth and data, resume core, ATS engine, AI layer, career layer, jobs, learning discovery, assessments, admin, hardening), what can be built in parallel, MVP cut line, risks, effort estimates (relative: S, M, L), decisions the owner must make, and a first-two-weeks plan.

docs/blueprint/13_TRACEABILITY_MATRIX.md
- A table linking each feature to: old files and folders, tables, endpoints, tests and documents, so the new project can compare behavior. Also docs/blueprint/feature_matrix.csv (feature, status, priority, tables, endpoints, tests, defects).

docs/blueprint/14_OPEN_QUESTIONS.md
- Everything you could not determine, assumptions you made, conflicts between old documents and the code, and decisions needed from me.

docs/blueprint/EXECUTIVE_SUMMARY.md
- Two pages: what the product is, what is solid, what is weak, what to keep, what to change, the top 10 risks, and the recommended path for the new project.

---

## BATCHES (continue automatically; report briefly after each)

B0: inventory: folder map, route and endpoint list, table list, feature list, existing docs; write 00 and the skeletons; confirm scope.
B1: 01 and 02 (features; the largest document, write per module and save as you go).
B2: 03 and 04.
B3: 05 and 06.
B4: 07 and 08.
B5: 09, 10 and 11.
B6: 12, 13, feature_matrix.csv, 14, EXECUTIVE_SUMMARY and the final consistency check (every feature in 02 appears in 13 and 12; every endpoint in 05 maps to a feature; no secret or personal data anywhere; all unverified items listed in 14).

FINAL REPORT: files created with sizes, number of features, endpoints, tables, rules and defects documented, items marked Not verified, conflicts found, and what you recommend I read first. Append to AGENT_LOG.md and STOP.

START: B0 now. Check that the application folder has no pending edits by you (you must not change anything), and begin.

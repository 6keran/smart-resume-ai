# TASK TEMPLATES-1: ADD NEW RESUME TEMPLATES FROM REFERENCE IMAGES (original, ATS-tested)

Read first, in this order: AGENTS.md, MASTER_PROMPT.md (all rules stay in force), AGENT_LOG.md, docs/DESIGN.md, docs/blueprint/02_FEATURE_CATALOG.md (resume builder section).
This task is ADDITIVE and is the ONLY task that may touch the resume template code. Existing templates must keep rendering exactly as they do now.
Folder: D:\projects\builder-github. No git changes (no add, commit, push, restore, stash, clean). No dependencies added. No remote database, no Neon, no .env reading, no containers, no servers beyond what a test needs.
My dev server must be stopped before any build, test or screenshot run (ask me if port 3000 is busy). One agent only. Never kill a process you did not start; never delete .next or its lock. Disk check before large runs (stop if less than 5 GB free on D:).

Do NOT change: the ATS engine (record and keep its SHA256 F1ECC4BE87472F55F1A8C15253CB1F91219E84053B5056024F9317E052CE8251), APIs, services, database code, authentication, the existing 17 template components, or the base A4 and print CSS rules.
You MAY add: new template components, template-scoped CSS (classes prefixed per template, never global overrides), new entries in the template registry, tests, thumbnails generated from the real components, and docs.

---

## INPUT: REFERENCE IMAGES

I will attach reference images (ref-01, ref-02, ...) and may add notes per image ("I like the sidebar", "the header band", and so on). Save copies ONLY in docs/templates/reference/ and add that folder to .gitignore (reference designs may be copyrighted; do not commit or redistribute them).
If an image is unreadable or I did not attach any, say so and wait; never guess a design.

ORIGINALITY RULES (strict):
- Take only the layout structure and ideas: grid and columns, section order, header arrangement, spacing rhythm, type hierarchy, bullet and date alignment, use of an accent color.
- Do NOT reproduce the reference's exact artwork, icons, decorative shapes, photos, copy, fonts (unless the font is open-licensed and I approve), brand marks or distinctive details. Do not trace or copy pixel for pixel. Each new template must be visibly its own design.
- Give every template an original descriptive name (for example "Clear Sidebar", "Timeline Professional", "Compact Header"). Never use a person's name, a brand or a marketplace name.
- If an image contains a person's photo or text, ignore both: use no photo by default and never copy its words.
- Ask me where each image comes from and under what license, and record my answer in docs/templates/SOURCES.md. If a design is clearly a paid or protected template, build a more generic variation instead of a close copy and tell me why.

---

## TEMPLATE REQUIREMENTS (every new template)

1. Data integrity: render ONLY the user's real data. No default names, dates, employers or numbers inside the template component. Empty sections disappear cleanly. Sample content exists only in the template preview and is labelled "Example data" with the name "Example Candidate".
2. A4 and print: 210 x 297 mm pages, safe margins (at least 12 mm), body text at least 9.5 pt in print, headings not orphaned at page bottom, entries (a job, a project, a degree) never split in the middle (break-inside: avoid) unless longer than a page, sensible page breaks for 1, 2 and 3 pages, no clipped content, no content outside the page, no position: fixed. Selectable text only (no text inside images or SVG), links as real text.
3. Reading order = DOM order. For sidebar or two-column layouts the DOM order must be the logical reading order (identity, summary, experience, projects, education, skills, certifications, and so on) so PDF text extraction is linear. Do not use tables for layout. No icons required to understand content; if icons are used they are decorative (aria-hidden) and optional.
4. Typography: only open-licensed fonts already available through the project's existing font setup or next/font with an OFL license (for example Inter, Source Serif 4, Lato); web-safe fallbacks; no proprietary fonts. Sizes from a documented scale; line height 1.3 to 1.5.
5. Colors: black or dark charcoal text; at most one accent color per template; WCAG contrast 4.5:1 for text; prints well in grayscale. Optional accent color choices (a small fixed palette) only if the existing builder already has color customisation; otherwise skip.
6. Honest labelling in the registry for every template: columns (1 or 2), atsFriendly ("ATS-safe" for single-column plain text structure; "Designer layout" for sidebars, icons or graphics, with a short note that some ATS may read these less reliably), supportsPhoto (default off; if a photo option is added it is optional, off by default, and never required), recommended for (fresher, experienced, technical, creative, academic, and so on), and pages (1 to 2 typical).
7. Skill display: simple text lists or inline tags. Do NOT use rating bars, stars or percentage skill meters (not ATS friendly and subjective).
8. Accessibility of the preview: real headings (h1 for name, h2 for sections), landmarks inside the preview region, logical tab order, no motion.
9. Performance: lazy-load each template component; no new heavy dependencies; thumbnails are rendered from the real component at small scale (CSS scale), not stored images.
10. Switching templates never loses content; every field the user entered appears in every template (a template may place it differently).

---

## REGISTRY AND UI INTEGRATION

- Add the new templates to the existing registry (src/lib/templates.ts and the renderer mapping) with unique ids, original display names, the metadata above, and no change to existing ids or aliases.
- The template picker shows the new ones with the ATS-safe or Designer layout badge, columns, and a live miniature. Filter by columns, ATS-safe, and recommended-for if the picker already filters; otherwise keep it simple.
- Anything that shows a template COUNT (landing page, docs, README) must derive it from the registry, never from typed numbers. Report every place that hard-codes the count (the landing "Numbers" section and README mention 17).
- Do not change builder behaviour (steps, validation, saving). Add no new fields to the resume data model unless a design truly needs one; if so, show the proposal and WAIT for approval (data model changes need a migration plan).

---

## TESTS AND EVIDENCE (for each new template and all together)

- Extend scripts/test_templates_comprehensive.mjs (or add a new script) to cover each new template: registry entry and metadata complete; renders with full, sparse, very long, empty-section and multi-page synthetic data; unknown or alias handling unchanged for existing templates.
- Print and pagination tests with Playwright in print media emulation at A4: no overflow, no clipped text, headings not orphaned, entries not split, page count within expectation; save screenshots of each page.
- PDF round trip: generate a PDF through the app's print path (page.pdf) for each template with synthetic data; extract text with the project's own extraction code (extractResumeText); assert every data field appears, order is logical (name first, sections in order), no duplicated or garbled text; then run the project's deterministic ATS engine on the extracted text and report the section scores. Compare with the plain single-column baseline template and report any drop caused by layout (do not change the engine).
- Existing templates: prove no change (git diff shows no changes in existing template files; their tests still pass with identical counts).
- Visual review artifacts: for each template save to scripts/visual-qa/templates/<id>/: preview at 100 percent, print pages, mobile preview (390 wide) and the miniature; plus a side-by-side sheet with the reference image used (local only, not committed).
- Run with my dev server stopped: npx tsc --noEmit, npm run lint, npm run build, npm run test:e2e:public, test:templates, the new tests, test_deterministic_ats_scoring. Report real counts; skipped is not passed; state exactly which suites ran. Confirm the ATS SHA256 is unchanged.

---

## PHASES (STOP for my "approved" after each; report format: files changed, commands with exit codes and counts, screenshots, what is NOT verified, risks; append to AGENT_LOG.md)

T0 (read-only): audit how templates work today: registry, renderer, shared utilities, A4 document, print CSS, picker, thumbnails, tests; list what can be reused; list every place that depends on the template count or ids; list risks for adding templates. Also inspect my attached images and write a short analysis per image. No changes.
T1 (PLAN, no code): for each reference image, a design spec: name, layout grid, DOM and reading order, header, section styles, typography, spacing, accent use, bullet and date handling, pagination behaviour, ATS label, what is deliberately different from the reference (originality notes), and the registry entry. Also the list of shared primitives to add (for example SectionHeading, EntryRow, DateRange, ContactLine) without changing existing templates, the test plan, and the license questions for each image. STOP.
T2: implement shared primitives and the first template only, with tests and screenshots. STOP for my visual review.
T3: implement the remaining templates one at a time (STOP after each with screenshots and test results), fixing issues I report.
T4: picker integration, thumbnails, derived counts, docs (docs/templates/README.md and each template's spec), final verification of everything. STOP.

START: T0 only. Check port 3000 and free space on D: first (stop and ask if either is a problem). Do not write code yet.

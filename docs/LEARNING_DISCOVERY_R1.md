# R1 course discovery expansion

## Local result · 27 November 2026

R1 added **43 verified offerings** to the original 39. The signed-in directory on SQLite and PostgreSQL returned **82 distinct official URLs from seven publishers**. Two new publisher catalogs are enumerable. A third source checks one additional credential at the existing Hugging Face publisher. [Measured directory and fee classes](../test-results/learning-r1-20261127/coverage.json)

| R1 source | Newly verified | Learning and credential evidence |
| --- | ---: | --- |
| Microsoft public beginner curricula | 16 | Microsoft owns the active MIT-licensed repositories. The GitHub search and each repository README establish curriculum identity. Public learning access is free. Credential eligibility is unknown. |
| Python Software Foundation HOWTOs | 26 | The official index and matching page headings establish tutorial identity. The documentation is free to read. Credential eligibility is unknown. |
| Hugging Face Agents Course | 1 | The introduction explicitly offers free learning and a free external completion certificate and lists its requirements. The adapter withdraws the free-certificate claim when the page stops supplying the required fee, award or deadline evidence. |

Across both releases, 79 offerings have verified free learning access. Two have a verified free certificate, one is a paid certification exam, and one exam has a regional fee of unknown amount. Of the 79 offerings with an unknown combined cost-and-credential classification, 77 have verified free learning access and unverified award eligibility. Free reading alone is insufficient evidence for the expressly credential-free class. [Operator guide and provider evidence](CERTIFICATIONS.md#indexed-sources)

| R1 verification | Result |
| --- | --- |
| Catalog adapters and durable worker | SQLite **15/15**, PostgreSQL **15/15**. Synthetic cases cover enumeration, duplicates, restricted URLs, all seven fee classes, changed award terms, 404/410 responses, retries, resumed scans, retirement, freshness, saved history and an independent source continuing after a block. [SQLite](../test-results/learning-r1-20261127/sqlite-catalog.log) · [PostgreSQL](../test-results/learning-r1-20261127/pg-catalog.log) |
| Affected learning workflow | SQLite **14/14**, PostgreSQL **14/14**. Assertions preserve the original offerings, owner-only historical assessment records and zero internal certificates after a pass. [SQLite](../test-results/learning-r1-20261127/sqlite-workflow.log) · [PostgreSQL](../test-results/learning-r1-20261127/pg-workflow.log) |
| Official URL reachability | HTTP 200 for **43/43** R1 URLs and **82/82** combined URLs under the shared network policy. [R1](../test-results/learning-r1-20261127/r1-links.log) · [Combined](../test-results/learning-r1-20261127/all-links.log) |
| Live scheduler entry points | The SQLite worker published a Microsoft page. The PostgreSQL worker checked the Hugging Face offering and its immediate replay processed zero pages. The original import command reported its five completed import jobs while the Microsoft job remained pending. [SQLite worker](../test-results/learning-r1-20261127/worker-live.log) · [PostgreSQL worker](../test-results/learning-r1-20261127/pg-worker-live.log) · [Original importer](../test-results/learning-r1-20261127/reviewed-import.log) |
| Application | Isolated production build **91/91** pages. The R1 filter and detail-page browser case passed **2/2** on mobile and desktop Chromium. [Build](../test-results/learning-r1-20261127/r1-build.log) · [Browser](../test-results/learning-r1-20261127/r1-browser.log) |

The approved discovery sources use the existing twelve tables. R1 requires zero schema changes and zero new dependencies. Remaining work includes partner access or reuse permission for the held providers below, hosted scheduler setup and database-side directory search for larger catalogs. Reviews and offering evidence expire independently. [Refresh and extension instructions](CERTIFICATIONS.md#r1-live-catalog-refresh)

## Coverage audit and implementation plan · 27 November 2026

The starting distribution has 39 records across five attributed providers. These counts refer to the shipped catalog and its R0 verification. Deployment coverage depends on source approval, evidence dates and the local index. [Previous release evidence](LEARNING_PROGRESS.md)

| Existing provider | Records | How the records enter the directory |
| --- | ---: | --- |
| Programming Historian | 35 | A bounded Crossref query for publisher prefix 10.46430 enumerates DOIs. The refresh checks the DOI on the official lesson and merges by DOI into the reviewed snapshot. |
| Software Carpentry | 1 | The same script checks one named SQL lesson and its repository license. |
| GitHub | 1 | Reviewed Foundations exam metadata. Microsoft Learn hosts the offering. The regional fee is unknown. |
| Hugging Face | 1 | Reviewed Deep Reinforcement Learning Course and its documented free certificate. |
| The Linux Foundation | 1 | Reviewed CKA exam and its published USD 445 exam-only price. |

The existing database adapter imports dated JSON through one shared paged adapter. The schema stores providers, sources, jobs, items, aliases, facets, terms, verification events, offers, personal tracking, external credentials and reports. It resolves identity within a provider using its external key, canonical URL and aliases. Ambiguous identities generate review evidence. Official HTTPS paths, market, currency, fee basis, claim dates and source review determine what can be published. Seven cost and credential classes already exist. [Schema](../scripts/migrations/20261126_external_learning.sql) · [Publication and evidence](../src/server/services/learning/catalog.ts) · [Fee rules](../src/server/services/learning/verification.ts)

Search currently imports the bundled snapshot, reads approved offerings in batches, then ranks and filters them in memory. Matching uses the user's selected skill, owned job or résumé, or career-goal gaps. Jobs already have unique schedule keys, leases, bounded retries and transactional cursor updates. The existing operator CLI drains reviewed imports. Its input is a shipped snapshot. The previous live refresh only knew the Crossref prefix and one named lesson. The release included no recurring production scheduler. [Search](../src/server/services/learning/recommendations.ts) · [Queue](../src/server/services/learning/discovery.ts) · [Original refresh](../scripts/refresh_learning_sources.mjs)

### Sources investigated

| Source | Access decision and evidence |
| --- | --- |
| Microsoft Learn | The replacement Learn Platform API serves modules, learning paths, credentials and exams and refreshes at least daily. It requires application onboarding and authentication. Its older catalog API has a published deprecation notice. Hold this feed pending access. Microsoft's public MIT-licensed curricula on GitHub are a separate source. [Platform API](https://learn.microsoft.com/en-us/training/support/integrations-learn-platform-api-catalog) · [Previous API](https://learn.microsoft.com/en-us/training/support/catalog-api) · [Example public curriculum and license](https://github.com/microsoft/Web-Dev-For-Beginners) |
| Google Cloud Skills Boost / Google Skills | The old origin redirected its robots document. The Google Skills catalog and terms were examined at the current origin. Subscriptions, credits and programs have different entitlements. A metadata redistribution feed and offering-specific credential fees remain open. Google's web.dev collection was also reachable. Its archived repository license and current page notices require a separate rights decision. [Google Skills terms](https://www.skills.google/terms_of_service) · [web.dev collection](https://web.dev/learn) · [Google site licensing](https://developers.google.com/terms/site-policies) |
| AWS Skill Builder and Cisco Networking Academy | The official catalogs were reachable. An approved redistributable catalog, permitted request rate and per-offering fee evidence remain open for each. Badges and exam fees require separate evidence. [AWS](https://aws.amazon.com/training/digital/) · [Cisco](https://www.netacad.com/) |
| IBM SkillsBuild | Its terms describe non-commercial use and conditional crawling. Seek permission covering this deployment before indexing. [IBM terms](https://skillsbuild.org/terms-of-use-students-and-educators) |
| Oracle University and NVIDIA | The Oracle education request timed out. NVIDIA redirected to its training portal and the crawler policy at that destination could not be established. Both remain candidates for a permitted feed. [Oracle](https://education.oracle.com/) · [NVIDIA](https://learn.nvidia.com/en-us/training/self-paced-courses) |
| NPTEL / SWAYAM | The FAQ displays a non-commercial license. The catalog exceeded the review request's response limit. Seek metadata-specific rights and verify each exam term, fee and enrollment window. [NPTEL FAQ](https://nptel.ac.in/faq) |
| freeCodeCamp | The site publishes automation restrictions. Its software license alone does not establish curriculum ingestion rights. Seek an expressly permitted export. [Terms](https://www.freecodecamp.org/news/terms-of-service/) |
| Coursera and edX | The official terms were reviewed. Partner catalog access, permitted reuse and offering-specific paid or audit entitlements need confirmation. edX's terms distinguish the unpaid audit track from its certificate track. [Coursera](https://www.coursera.org/about/terms) · [edX](https://www.edx.org/edx-terms-service) |
| Great Learning and Simplilearn | Great Learning's terms distinguish free learning from a charge for certificates. Simplilearn advertises free certificates but requires prior written consent for automated monitoring or scraping. Hold both for permitted metadata access. [Great Learning terms](https://www.mygreatlearning.com/terms) · [Simplilearn terms](https://www.simplilearn.com/terms-and-conditions) |
| Infosys Springboard | The official origin returned HTTP 403 for its robots document. Review stopped there. [Infosys Springboard](https://www.infosys.com/about/springboard.html) |
| Other reviewed sources | Python's official HOWTO directory and license support attributed documentation metadata. The Carpentries lists many more lessons, but the Data and Library Carpentry destinations returned 403 for robots. Hugging Face explicitly confirms free certification with no deadline for the Agents Course. Its MCP page mentions a deadline, so its ongoing award eligibility remains open. [Python HOWTOs](https://docs.python.org/3/howto/index.html) · [PSF license](https://docs.python.org/3/license.html) · [Carpentries catalog](https://carpentries.org/lessons/) · [Agents Course](https://huggingface.co/learn/agents-course/unit0/introduction) · [MCP Course](https://huggingface.co/learn/mcp-course/unit0/introduction) |

### Local implementation plan

1. Add a source registry, licensed catalog adapters and an initial metadata snapshot. Microsoft repositories are enumerated from the official GitHub REST API and Python tutorials from the publisher's index. A separate Hugging Face source checks the course-specific credential terms under its current review. An individual course list is unnecessary for the two enumerated catalogs. [GitHub REST limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) · [Hugging Face course license](https://github.com/huggingface/agents-course/blob/main/LICENSE)
2. Extend the existing public HTTP helper and link checker. Use reviewed origins and paths, robots checks, bounded requests, pacing, and HTTP retry or retirement evidence. Integrate background refresh with existing database jobs. The request path can use a shipped snapshot without contacting publishers. No new dependencies or database migration are required.
3. Test source parsing with labeled fixtures, weekly scheduling, pagination and retries, rechecks of moved or discontinued offerings, pricing and credential independence, and publication on SQLite and PostgreSQL. Exercise the existing learning workflow where the larger catalog changes its inputs. Record newly indexed coverage separately from candidates.

| Change surface | Purpose |
| --- | --- |
| `src/server/services/learning/providers/catalogSources.json`, `catalogSnapshot.json`, `catalogRegistry.ts`, `pilot.ts` | Source identity, review expiry, initial verified observations and database bootstrap |
| `scripts/learning_catalog_adapters.mjs`, `learning_public_http.mjs`, `discover_learning.mjs`, `verify_certification_links.mjs`, `index_learning_sources.mjs` | Catalog enumeration, network policy, scheduled refresh, initial snapshot generation, link checking and separate job reporting for the original importer |
| `src/server/services/learning/discovery.ts`, `providers/index.ts` | Bounded network page time within an existing job lease where needed |
| `src/app/dashboard/courses/[id]/page.tsx`, `scripts/test_learning_catalogs.mjs`, `scripts/test_learning_workflow.mjs`, `e2e/learning.spec.ts` | Display available enrollment information and verify provider, workflow, database and browser behavior |
| `docs/CERTIFICATIONS.md`, `docs/LEARNING_PROGRESS.md`, `AGENT_LOG.md` | Operator commands, actual coverage, verification and handoff |

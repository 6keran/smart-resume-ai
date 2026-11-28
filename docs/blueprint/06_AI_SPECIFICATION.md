# 06 — AI Specification

**Document Status:** Complete (Batch B3)  
**Scope:** Complete specification of generative AI usage, model selection, resilience & deterministic fallbacks, centralized prompts (`src/server/prompts/`), anti-fabrication guardrails, prompt-injection defenses, and grounding tests.

---

## 1. Generative AI Architecture & Core Principles

1. **Qualitative Assistance Only (`MASTER_PROMPT.md` § 1):** Generative AI (Google Gemini via `@google/genai`) is strictly limited to qualitative explanations, phrasing improvements, project blueprint synthesis, interview question generation/evaluation, natural-language search parsing, and conversational coaching.
2. **Never Sets Numeric ATS Scores:** `overallAtsScore` and its 4 pillars (`35/25/25/15`) are computed 100% deterministically in `deterministicAtsEngine.ts`. Even when Gemini enriches `resume/analyze`, all numeric scores remain locked to the deterministic engine (`src/server/services/gemini.ts`).
3. **Zero Fabrication (Rule 16):** Prompts forbid inventing candidate metrics, employers, degrees, technologies, certifications, or fake scale. Draft bullets for unbuilt projects must carry explicit `"Draft: edit after you build it"` / `"DRAFT - EDIT AFTER BUILDING"` labels.
4. **Always Graceful Fallback:** Every single AI entry point works end-to-end when `GEMINI_API_KEY` (and `GOOGLE_API_KEY`) is absent, rate-limited (`429`), unavailable (`503`), or times out (`12s` / `20s` / `3.5s`).

---

## 2. Model Configuration, Discovery & Resilience (`src/server/services/gemini.ts`, `src/app/api/chat/route.ts`)

| Aspect | Implementation in Code | Source Reference |
| :--- | :--- | :--- |
| **SDK & Keys** | `@google/genai` (`GoogleGenAI`), reading `process.env.GEMINI_API_KEY \|\| process.env.GOOGLE_API_KEY`. | `gemini.ts:4, 22`, `chat/route.ts:200` |
| **Candidate Model Cascade** | `PRIMARY_GEMINI_MODEL = 'gemini-3.5-flash'`; cascade: `['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest']`. *(Note: Audit report `SMART_RESUME_AI_COMPLETE_PROJECT_AUDIT.md:242` mentions `gemini-2.5-flash` — see `14_OPEN_QUESTIONS.md`.)* | `gemini.ts:68–73` |
| **Dynamic Model Probe** | `probeAvailableGeminiModels(forceRefresh)` queries `aiClient.models.list()` with `1-hour` in-memory TTL cache (`MODEL_PROBE_CACHE_TTL_MS`). | `gemini.ts:94–100` |
| **Timeouts & Abort** | Core Gemini wrapper: `12s` timeout; `POST /api/chat`: `20s` (`REQUEST_TIMEOUT_MS`) combined with `req.signal` (`AbortSignal.any`); Learning explanation picker: `3.5s` (`AbortSignal.timeout(3500)`). | `chat/route.ts:30, 239`, `explanations.ts:22` |
| **E2E Telemetry** | When `PLAYWRIGHT_TEST=1` & `E2E_LIVE_GEMINI=1`, wraps `fetch` on `generativelanguage.googleapis.com` to log `provider-status`, latency, and HTTP outcome to `E2E_GEMINI_TELEMETRY_PATH` without logging keys/prompts. | `gemini.ts:25–65` |

---

## 3. Inventory of AI Use Cases (`9` Use Cases)

| # | AI Capability | Trigger / Endpoint | Inputs | Outputs | Prompt Builder | Deterministic Fallback |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **AI-01** | **Resume Qualitative Audit** | `POST /api/resume/analyze` | Normalized resume text, optional JD, role, company | `{ strengths[], topSuggestions[3], summaryFeedback }` | `buildResumeAnalysisPrompt` (`resumeAnalyzer.ts`) | Deterministic `calculateDeterministicAtsScore` suggestions/strengths (`deterministicAtsEngine.ts`) |
| **AI-02** | **Resume Section Improver** | `POST /api/resume/improve` | `sectionName`, `originalContent`, optional JD/role | `{ improvedContent, reasoning, metricImpact }` | `buildResumeSectionImprovementPrompt` (`resumeImprover.ts`) | Action-verb & structure rule-based rewriter in `gemini.ts` |
| **AI-03** | **Resume Job Tailoring** | `POST /api/resume/tailor` | `resumeText`, `jobTitle`, `company`, `jobDescription` | `{ tailoredSummary, suggestedBullets[], recommendedSkills[] }` | `buildResumeTailoringPrompt` (`jobMatcher.ts:68`) | Deterministic keyword-diff & bullet highlighter in `gemini.ts` |
| **AI-04** | **Job Match Evaluation** | `POST /api/job/match` | `resumeText`, `jobTitle`, `company`, `jobDescription` | `{ overallMatchScore, skills/experience/education/keyword/project scores, matched/partial/missingSkills, strengths, gaps, summary }` | `buildJobMatchPrompt` (`jobMatcher.ts:25`) | Deterministic skill/cluster match calculator in `gemini.ts` |
| **AI-05** | **Job Search NLP Parser** | `POST /api/jobs/nlp-search` | Natural-language search query (`query`) | `{ keywords, location, workplaceType, experienceLevel, contractType, explanation }` | `buildJobSearchNlpPrompt` (`jobMatcher.ts:103`) | Heuristic keyword/location/type extractor (`searchQuery.ts`) |
| **AI-06** | **Career Roadmap & Skill Gap Enrichment** | `GET/POST /api/career/roadmap`, `POST /api/career/skill-gap` | `roleTitle`, `currentSkills`, `missingCritical/Recommended`, optional JD, ATS baseline | Roadmap summary + `priorityActions[3]` / `SkillGapAnalysisResult` | `buildCareerRoadmapEnrichmentPrompt` (`careerRoadmap.ts`), `buildSkillGapAnalysisPrompt` (`skillGapAnalyzer.ts`) | Deterministic gap matching against `roleProfiles.ts` + JD tokens (`careerIntelligence.ts`) |
| **AI-07** | **Project Coach Recommendations, Mentor & Defense** | `GET /api/career/projects/recommendations`, `POST /api/career/projects/[id]/mentor` | `student`, `targetRole`, `allGaps`, `existingTitles`, `projectTitle`, `techStack`, `currentMilestone` | 3–4 project specs, interactive milestone guidance, 5 project defense questions | `projectMentor.ts` (`buildProjectRecommendationsPrompt`, `buildProjectMentorSystemInstruction`, `buildProjectInterviewPrepPrompt`) | Curated `ROLE_PROJECT_BLUEPRINTS` & deterministic milestone templates (`careerIntelligenceEngine.ts` + `projectMentor.ts`) |
| **AI-08** | **Mock Interview Questions & Answer Grader** | `POST /api/career/interview` (`start`, `evaluate`) | `roleTitle`, `jobDescription`, grounded `resumeSnippet`, `question`, `gradingCriteria`, `candidateAnswer` | 5 structured questions + rubric score (`0–100`), STAR feedback, `sampleRefinement` | `interviewCoach.ts` (`buildInterviewQuestionsPrompt`, `buildInterviewAnswerEvaluationPrompt`) | Deterministic role question bank & keyword/STAR rubric scorer (`careerIntelligence.ts`) |
| **AI-09** | **Career Copilot (`AI Assistant`) & Learning Reason Picker** | `POST /api/chat` & internal `explanations.ts` | `message`, bounded `history`, `UnifiedStudentContext`, `CareerIntelligenceRecommendation`, active workspace context | Grounded conversational reply (`<= 6000` chars) OR ordinal `{ key, reason }[]` | `careerAssistant.ts` (`buildCareerAssistantPrompt`) + inline ordinal prompt (`explanations.ts:21`) | `learningReply` (for catalog queries) + `getDeterministicCareerChatResponse`; `explanations.ts` returns empty map keeping deterministic reason text |

---

## 4. Guardrails, Safety & Prompt-Injection Defenses

1. **Untrusted Data Escaping (`src/server/prompts/sharedUtils.ts`):**
   - `escapeXmlData()` converts `<` / `>` to `&lt;` / `&gt;` so candidate resumes, job snippets, and project notes cannot close XML wrapper tags (`<untrusted_resume_data>`, `<untrusted_job_description>`, `<untrusted_project_notes>`).
   - `sanitizePromptInput(text, 3000)` truncates and escapes untrusted blocks.
2. **Pre-LLM Chat Safety (`src/server/services/chatSafety.ts` & `src/lib/chatRequest.ts`):**
   - **Payload Size Caps:** Max request `16,000` bytes (`413`), message `<= 2,000` chars, history `<= 10` turns and `<= 8,000` chars, client context `<= 1,800` chars.
   - **Prompt-Injection Refusal (`sensitiveRequestPattern`):** Blocks requests asking to ignore/override instructions, reveal system prompts/keys/secrets/configs, or view another user's records.
   - **Topic Scope Guard (`clearlyOutOfScopePattern` + `careerScopePattern`):** Politely declines weather, recipes, horoscopes, creative writing, etc., unless anchored to a recent career conversation turn (`history.slice(-4)`).
   - **PII & Leak Post-Filter (`chat/route.ts:244–248`):** Strips null bytes and accidental identity-preamble regurgitation (`I'm your AI Assistant...`).
3. **Closed-Set Output Validation (`explanations.ts`):**
   - Model receives only ordinal keys and reviewed reason codes (`temperature: 0`); `selectReasons` discards any key or reason string not present in the original `evidence` array. Server always renders canonical catalog facts, prices, and links.
4. **Learning State Honesty (`careerAssistant.ts:193` & `chat.ts`):**
   - Assistant must never claim a user earned a certificate unless explicitly recorded in `user_external_credentials`; internal skill assessments record scores only.

---

## 5. Evaluation & Existing Grounding Tests

| Test Script | What It Protects | Latest Recorded Result |
| :--- | :--- | :--- |
| `scripts/test_gemini_service_resilience.mjs` | HTTP 503/429 failover, 12s timeout handling, deterministic ATS parity on outage | `10/10` Passed (`AGENT_LOG.md`, 2026-11-18) |
| `scripts/test_centralized_prompts.mjs` | All 9 centralized prompt builders, XML escaping, Rule 16 anti-fabrication presence | `7/7` Passed (`AGENT_LOG.md`, 2026-11-17) |
| `scripts/test_chat_assistant_grounding.mjs` | Unified Student Context grounding, skill hierarchy, unset-goal refusal to guess, company-advice guard, out-of-scope refusal | `18/18` Passed (`AGENT_LOG.md`, 2026-11-18) |
| `scripts/test_resume_improver_preservation.mjs` | Section rewriter preserves original companies/metrics without fabricating tools/numbers | Verified (`AGENT_LOG.md`, 2026-11-19) |
| `scripts/test_ai_project_coach.mjs` | Project specs, milestones, `"Draft: edit after you build it"` labels, offline fallback | `6/6` Passed (`AGENT_LOG.md`, 2026-11-18) |
| `e2e/gemini-live.spec.ts` | Optional live Gemini telemetry check (skipped when `E2E_LIVE_GEMINI !== '1'`) | Conditional skip offline |

**Recommended New-Project Evals:** Run an automated adversarial injection & fact-preservation suite on every prompt revision (checking hallucinated tech insertion rate = `0%`, metric fabrication = `0%`, cross-user leakage = `0%`, non-career refusal accuracy `>= 98%`).

---

## 6. Appendix — Prompt Intents & Essential Constraints (Excerpts)

*(Large code omitted; essential constraints quoted verbatim for clean rebuild.)*

1. **Career Assistant (`careerAssistant.ts:131–196`):**
   - *Essential Identity:* `"Your official name is 'AI Assistant'... Do not adopt a personal human persona or human name."`
   - *Essential Rules:* Skill hierarchy (`Verified` → `Confirmed` → `Claimed` → `Inferred`); missing skills strictly from target role profile or saved JD snippets; unset goal prompts user to set goal (never defaults to software); XML `<untrusted_*>` delimiters; course queries must route to reviewed catalog only (`isLearningQuestion`); prospective project bullets tagged `"DRAFT - EDIT AFTER BUILDING"`.
2. **Resume Section Improver (`resumeImprover.ts:35–58`):**
   - *Essential Rules:* `"TREAT THE USER'S INPUT AS THE ABSOLUTE SOURCE OF TRUTH... DO NOT invent technologies, frameworks, or tools the user did not mention... DO NOT invent performance metrics, percentages (e.g., 'by 40%'), dollar amounts... PRESERVE STRUCTURE."`
3. **Resume Analyzer (`resumeAnalyzer.ts:33–45`):**
   - *Essential Rules:* `"The deterministic ATS scoring engine has already evaluated this resume. Numerical scores are fixed and must NOT be generated or modified."` Must quote `extractedText` verbatim from resume.
4. **Job Matcher & Tailor (`jobMatcher.ts:39–43, 81–85`):**
   - *Essential Rules:* `"NEVER invent candidate experience, projects, tools, or qualifications. Distinguish clearly between required skills and preferred/bonus skills... Rewrite the candidate's actual bullet points... without inventing false numbers."`
5. **Interview Coach (`interviewCoach.ts:28–32, 83–87`):**
   - *Essential Rules:* Generate 5 questions (`Technical Fundamentals`, `Practical Problem Solving`, `Behavioral STAR`, `Database/Performance/Edge Case`, `System Design`); evaluate ONLY what candidate stated without inventing metrics.
6. **Project Mentor (`projectMentor.ts:48–52, 105–110`):**
   - *Essential Rules:* Grounded in `targetRole` & `techStack`; resume bullets labelled `"Draft: edit after you build it"`; never claim unbuilt work or fabricated metrics.
7. **Skill Gap & Roadmap (`skillGapAnalyzer.ts:94–100`, `careerRoadmap.ts:32–36`):**
   - *Essential Rules:* Escaped `<untrusted_job_description>` / `<untrusted_resume_text>`; derive missing skills/tools/keywords strictly from supplied inputs; zero arbitrary timeline promises.
8. **Learning Explanation Selector (`explanations.ts:14–22`):**
   - *Essential Rule:* `temperature: 0`, closed JSON `{ key, reason }[]` selecting strictly from server-supplied reason strings.

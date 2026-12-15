# GradBridge: CloudCamp Final Round Audit, Build Status and Submission Draft

First prepared 14 Dec 2026 (evening, BST). **Updated after the build the same night.**

- **Code:** most of the plan is built and verified locally, but it is **not committed or deployed yet** (see 3.2).
- **CloudCamp form:** nothing has been changed on it.

---

## 0. Deadlines (read first)

| What | When (BST) | Source |
|---|---|---|
| **Team member changes close** (only chance to add an NRB member) | **14 Dec, 11:59 PM (tonight)** | Team tab of your submission |
| **Finalist update window closes** (last time you can press "Save Final Updates") | **15 Dec, 11:59 PM** | Submissions page and submission banner |
| FAQ "Final Submission deadline" | 24 Dec, 24:00 | Congress page FAQ; **this conflicts with the dashboard.** Plan for 15 Dec and ask the secretariat (Secretariat@cloudcampbd.com) |
| Congress Day: 3-minute live demo to judges | 26 Dec, physical judging 12:15–1:15 PM | Program schedule and FAQ |

Status: **Finalist, Edit Open, v4.** Domain: LearnSphere AI. Challenge: Career Navigator (both locked). Scores: pre-judgment 368/425, submission score 191/215 + 14 bonus.

**Order of work for 15 Dec:**
1. Commit and push.
2. Set the Render and GitHub secrets (3.2).
3. Check the live site.
4. Paste section 5 into the form.
5. Press "Save Final Updates".

Paste only after the deploy is live, because judges and the link checker read the live site.

---

## 1. What the judges score (from the Congress page)

| Criterion | Weight | What it asks for | GradBridge after this build |
|---|---|---|---|
| Innovation | 20% | Non-obvious, systems-level AI use | "AI retrieves and explains, rules decide" is now **true in code**. The **Country Decision Report agent** is the systems-level showcase: the agent plans and calls tools, a coverage guard checks it, rules rank and AI explains |
| Technical execution | 20% | Input → processing → output, model selection, RAG, reliability, explainability | Rule-based eligibility with a points table. Gemini timeout + fallback model + cooldown. Cost estimates labelled by source. Agent trace visible to the user. MCP server |
| Business model + global readiness | 20% | Monetization, adoption, cross-border, validation | Business model drafted (section 4). **Still no real validation data** (P4) |
| Real-world impact + ethical AI | 20% | KPIs, responsible data, bias, transparency | Ethics text is strong. KPIs are defined, but **none have been measured yet** |
| Scalability + NRB collaboration | 10% | Cloud readiness, modularity, NRB or global collaboration | Deployed; stateless MCP endpoint; rate limits. **Still 0 NRB members** (auto-check 0/1) |
| Presentation | 10% | 3-minute live demo, explaining the AI reasoning | The Decision Report is the demo centrepiece; the keep-warm workflow prevents a cold start on stage |

Other FAQ rules that matter:
- **Links are auto-checked as PASS / RESTRICTED / FAIL.** PASS means "reachable without login". Use the **root URL** (public landing page), not `/dashboard`.
- **MCP usage disclosure** is a mandatory final field, and "affects AgentOps/architecture scoring". It is now fillable honestly (section 5).
- **NRB integrity:** "Listing an NRB name without meaningful involvement … is a policy violation." Only add an NRB member who really contributes.
- **No real personal data in the public demo.** Use synthetic data and disclose it. You already do this.

---

## 2. Audit findings and their status

### 2.1 Claims in the submission that the code contradicted

| # | Submission says | What the code did | Status now |
|---|---|---|---|
| A | "AI never produces a verdict … eligibility … is rule-based" | Gemini produced the eligibility verdict | **Fixed.** `services/eligibilityRules.js` scores CGPA (40), English (30) and research (10 for Masters, 30 for PhD) against `data/admissionRequirements.js`, with a stricter tier for selective universities. Eligible means ≥ 80% with no critical gap. Gemini only writes the explanation and gap advice, and the page shows a "How this was scored" table |
| B | Cost is "a number rather than a feeling", rules on every scored path | Tuition, rent and visa were Gemini estimates presented as fact | **Fixed.** Costs are labelled "AI estimate" or "Baseline table", with assumptions listed. If Gemini fails, a sourced per-country baseline table is used. Exchange rates are live |
| C | Weather comes from Open-Meteo | Code used OpenWeather | **Fixed.** `services/weather.js` uses Open-Meteo geocoding + forecast (no key) |
| D | "Daily 06:00 cron keeps scholarships fresh" | The in-process cron never fires on sleeping free Render | **Fixed in code.** GitHub Actions calls `POST /api/cron/scrape` (shared secret). Every run writes a `ScrapeRun` audit record. **Needs the secrets in 3.2** |
| E | "Four people" built it | The commit authors and the CloudCamp team are different groups, apart from you | **Open: your decision** (3.3) |

Verified true as of this build:

| Item | Count / detail |
|---|---|
| Models | 12 |
| Controllers | 19 |
| Route files | 19 |
| REST endpoints | 68, plus the `/mcp` endpoint |
| Pages | 30 |
| Lines of source | ~19,500 |
| Default model | `gemini-3.6-flash`, with `gemini-2.5-flash` as fallback and `gemini-3.5-flash-lite` as last resort |
| Embeddings | `gemini-embedding-001` at 768 dimensions |
| Knowledge chunks | 24 (6 cities × 4 topics) |
| Alumni CSV | 50 rows (illustrative sample data) |
| Scraper sources | Scholars4Dev + DAAD |
| Deduplication | Jaccard 0.60 |
| Deployment | Vercel + Render + Atlas |

### 2.2 Placeholder and broken text inside the saved submission (fix in the form)

| Tab → Field | Problem | Fix |
|---|---|---|
| AI-Native → Frontend AI / Visual Builders | Literal `Roughly [X]% of shipped UI code was AI-generated` | Section 5 |
| Prompt Library → AI Models | Leftover AI-tool instruction mentioning "clude" | Section 5 |
| AI-Native → How & why did you use these LLMs? | Ends with a stray `[` | Section 5 (full replacement) |
| AI-Native → Local / On-device LLMs | Starts mid-sentence: `. Everything goes through hosted Gemini.` | Section 5 |
| Proof → Demo link | `/dashboard` sends judges to a login wall | Use the root URL |
| Proof → Test credentials | "No credentials required" is ticked, which is false | **Untick it.** There is no judge login by decision; judges register free (section 5) |
| Proof → Figma | File is named "Untitled" | Rename in Figma, or remove the link |
| Data Sources | Said Open-Meteo while the code used OpenWeather | **Now true. Leave the text as it is** |

### 2.3 Ticked checkboxes that contradict your own text

Your written answers say "no agent framework, no local models, no charting library". These ticks say otherwise. A judge who reads both sees a contradiction.

| Section | Untick (not used) | Keep or add (true) |
|---|---|---|
| LLMs / Models | Grok, ChatGPT (unless someone really used them while building) | Gemini, **add gemini-embedding-001**, Claude (dev assistant) |
| Token optimization tools | none | Sliding-window, Structured outputs |
| RAG techniques | Contextual RAG, Variable/Semantic Chunking, Graph RAG | Naive RAG, Vector Database, Query Rewriting (history folding) |
| Frontend AI builders | Lovable, v0, Gemini Canvas, ChatGPT Canvas | Claude Artifacts (the public pitch page) |
| Workflow automation | n8n, Zapier, Apache Airflow, LangGraph | **GitHub Actions** (now true), node-cron |
| Local LLM runtimes / models | Ollama, GPT4All, TensorRT-LLM, DeepSeek | none |
| Agentic frameworks | LangGraph, OpenAI Swarm, OpenAI Agents SDK | **MCP SDK** (now true). The Decision Report agent is a hand-written Gemini function-calling loop, so tick "Custom / other" if the form offers it |
| AI-DLC frameworks | AWS AI-DLC, GitHub Spec-Kit | none |
| Storage | Graph DB (Neo4j) | NoSQL, Vector DB |
| Visualization | Recharts, Chart.js | Leaflet, hand-written SVG |
| ML methods | Deep Learning, Anomaly Detection, Clustering/Segmentation | LLM Inference/RAG, Rule Engine, **Tool-calling agent** |
| Tunneling | Serveo (unless used) | GitHub Codespaces |

Effect: unticking false boxes lowers the **auto pre-judgment score** by roughly 40 points. The MCP disclosure, the agent and GitHub Actions win back a good share of that honestly. That score only ranks how complete the form is; human judges score the rubric in section 1.

### 2.4 Product and technical gaps

| # | Gap | Status |
|---|---|---|
| 1 | Judges hit a login wall | **By decision, no judge login.** The root URL is public. Registration takes about 30 s and unlocks every student feature. Say so in the credentials note |
| 2 | No README | **Fixed.** Root `README.md` covers architecture, the AI-vs-rules table, MCP setup, data provenance and known limits |
| 3 | Cold start (22 s) | **Mitigated.** Login shows "Waking the server up…" after 4 s, and the optional `keep-warm.yml` workflow pings `/api/health` every 10 minutes while `KEEP_WARM=true` |
| 4 | No rate limiting; CORS open to every site | **Fixed.** CORS allow-list (Vercel + localhost, extendable with `CORS_ORIGINS`), shared with Socket.io. Rate limits keyed so a shared venue Wi-Fi can't lock out a room: login 10 attempts per account per 15 min (plus 200 per IP), AI 40 and reports 8 per signed-in account per 10 min, MCP 60 per IP per 10 min |
| 5 | Profile data in `console.log` | **Fixed** (removed from the AI controller) |
| 6 | No KPIs or impact numbers | **Open** (P4, team work) |
| 7 | `GET /api/universities` returns 404 | Open, harmless. Judges should use `/api/universities/search` |
| 8 | Gemini 3.6 Flash returned "high demand" (503) after ~60 s during testing | **Fixed in code:** 25 s timeout, automatic fallback to 2.5 Flash, 2-minute cooldown on an overloaded model. **Live production does not have this until you deploy** |

---

## 3. Build status

### 3.1 What was built (verified locally on 14 Dec)

| Item | What it does | Verified |
|---|---|---|
| **Country Decision Report** (`/decision-report`) | Gemini function-calling agent over 10 GradBridge tools; compares 1–3 countries or shortlists for you. Coverage guard fills any skipped tool. Rules rank on 6 dimensions (eligibility, affordability, scholarships, jobs, daily life, network) with weights the student can drag live. Gemini writes the recommendation from the evidence only. Live progress over Socket.io, visible agent trace, print to PDF | 3 countries in **30 s, 21 tool calls, all chosen by the agent**; 2 countries in 13–45 s |
| **Rule-based eligibility** | Country picker, verdict by rules, points table per criterion, Gemini explanation with rules-only fallback | Toronto: 81% eligible |
| **MCP server** | `server/src/mcp/`: read-only, 10 tools; stdio (`npm run mcp`) + stateless Streamable HTTP (`POST /mcp`) | Official MCP client: tools listed, eligibility, scholarship and corpus calls worked (halal-food query → Berlin passage, similarity 0.785) |
| **Cost honesty** | Source tags, assumptions, baseline table fallback | Baseline table used when Gemini was busy; labelled on the page |
| **Gemini reliability** | Timeout, fallback model, cooldown | Run time of the agent fell from 167 s to 30–45 s |
| **Hardening** | CORS allow-list, rate limits, PII logs removed | Unknown origin blocked, Vercel allowed, rate-limit headers present |
| **Scheduled ingestion** | Audited `runAuditedScrape` used by the admin button, in-process cron and `POST /api/cron/scrape`; `.github/workflows/scrape.yml` + `keep-warm.yml` | Endpoint rejects a wrong secret; workflows not run yet (need secrets) |
| **Open-Meteo weather** | No API key | Live readings for Stockholm and Kuala Lumpur |
| **README** | Root of the repo | Written |
| Regression | All 22 student pages loaded with no console errors; client build passes | Done |

### 3.2 What you need to do (before pasting the form)

1. **Commit and push** (commit message was given in chat).
2. **Render → Environment:**
   - Set `GEMINI_FALLBACK_MODEL=gemini-2.5-flash`.
   - Set `CRON_SECRET` to a long random string.
   - Redeploy. Render runs `npm install`, which picks up `@modelcontextprotocol/sdk` and `express-rate-limit`.
   - You can delete `OPENWEATHER_API_KEY`.
3. **GitHub → Settings → Secrets and variables → Actions:**
   - Add the secrets `GRADBRIDGE_API_URL` = `https://gradbridge-0l8a.onrender.com` and `CRON_SECRET` (the same value as on Render).
   - Run "Daily scholarship ingestion" once by hand (Actions tab → Run workflow) to prove it works.
4. **Check the live site:**
   - Open `https://gradbridge-0l8a.onrender.com/`; it should list `mcp`.
   - Register a test student, set a CGPA, then run one Decision Report and one Eligibility check.
5. **Before Congress Day:** set the repository variable `KEEP_WARM=true` on 25 Dec and back to `false` after judging.

### 3.3 Still open

- **P4, business evidence (team work):** run a real 5-minute Google Form survey of BRACU/DIU students planning to go abroad (target 50+ responses), turn on Vercel Analytics, and quote only numbers you actually collected.
- **NRB member (tonight only):** add someone only if they really contribute, for example a Bangladeshi student abroad who reviews the Toronto/Berlin corpus or mentors on the platform.
- **Provenance (finding E), your decision:** either (1) state that GradBridge began as a BRAC University CSE471 course project with co-authors X, Y, Z, and say what the Thunderbolt team built on top, or (2) describe concretely how the CloudCamp teammates contributed (research, data, design, video). Judges value provenance transparency, and "Build Provenance" is scored.

---

## 4. Startup pitch and business framing

**Theme fit: "From Bangladesh to the World."** GradBridge helps Bangladeshi talent leave well-prepared and stay connected. The network map and mentor layer are literally an NRB (Non-Resident Bangladeshi) network: students already abroad help the next cohort. The Decision Report counts them per country ("people to ask"), so the NRB network directly shapes each student's recommendation. This is the NRB collaboration story, but only if real NRB mentors are on it.

**Problem:** One of the largest financial decisions a Bangladeshi family makes is taken on agent hearsay and Facebook groups. Consultancies earn commission per placement, so nobody is paid to say "don't go" or "go somewhere cheaper".

**Target market:**
- **Primary:** Bangladeshi undergraduates and graduates planning a Master's or PhD abroad. UNESCO UIS counts **50,000+ Bangladeshi students enrolled abroad**; verify the latest figure before quoting it.
- **Secondary:** Bangladeshi universities' career and alumni offices, and NRB alumni communities.
- **Expansion:** the same problem exists in Nepal, Pakistan, Sri Lanka and Nigeria. Requirements, cost baselines and the corpus are data files, not code.

**Monetization (keeps "free for students" and "no placement commission" intact):**
1. **University and alumni-office licence (B2B, main revenue):** a branded Success Path and Decision Report using that university's own alumni outcomes. The code already loads alumni data from a `GOOGLE_SHEET_CSV_URL`, so onboarding a university is a config change.
2. **Paid mentor sessions:** students pay verified NRB mentors directly for longer 1:1 sessions, and GradBridge takes a small platform fee. Booking, ratings and conflict checks already exist.
3. **Verified scholarship and program listings:** providers pay for verification and featured placement, always labelled and never ranked above fit.
4. **Data access through MCP (later):** a rate-limited, read-only MCP endpoint lets counselling services and AI assistants query verified scholarship and requirement data. Free tier now; paid higher limits later.
5. **Explicitly not doing:** per-placement commissions. This is the trust differentiator against consultancies.

**Validation (be honest):** deployed and live, with 73 REST endpoints, an MCP endpoint, a daily audited ingestion pipeline and synthetic demo data. Real-user validation comes from the P4 survey and usage analytics. Quote only numbers you have actually collected.

**Impact KPIs to report:**
- % of users whose top-ranked country in the Decision Report differs from the country they started with.
- % of users who change destination or budget after using the Cost/Eligibility tools.
- Scholarship deadlines surfaced per user.
- Mentor sessions booked.
- Median time from sign-up to first mentor contact.

---

## 5. Ready-to-paste submission text

Fields not listed here are accurate. They can stay as they are once the checkbox corrections in 2.3 are made. **Paste only after the deploy in 3.2 is live.**

### Story → Elevator Pitch
> GradBridge is an AI decision platform for Bangladeshi students going abroad: an agent that researches countries with our own verified data, transparent rule-based scores, and real Bangladeshis already abroad to ask.

### Story → Public Summary
> GradBridge is an AI-powered decision platform for Bangladeshi students considering higher education abroad. It is not an application portal and not a consultancy. It helps a family answer the questions agents are not paid to answer honestly: should I go, can I afford it, am I competitive, and what will life actually be like there?
>
> The flagship is the Country Decision Report. A Gemini agent receives GradBridge's own tools (eligibility rules, cost estimates, verified scholarships, live jobs, a curated daily-life corpus, the Bangladeshi network and past outcomes) and decides what to look up for one to three countries, or shortlists them for you. A coverage check fills anything it skipped. Rules then rank the countries on six visible dimensions that the student can re-weight, and Gemini writes the recommendation using only the evidence gathered. The student watches every step live.
>
> Around it sit focused tools. A retrieval-augmented Destination Advisor answers from MongoDB Atlas Vector Search with live weather. An Eligibility & Gap Analyzer scores a profile with a transparent rule engine before Gemini explains each gap. A Cost Predictor gives a first-year budget in taka, labelled as an estimate with its assumptions. Career tools add live job data and permanent-residency points. A daily, audited pipeline scrapes scholarships, parses them at temperature 0 against a forced schema, removes duplicates and sends uncertain matches to human review.
>
> The people layer is the NRB layer: a map of Bangladeshi students already abroad, verified mentors with bookings, and real-time chat. Each Decision Report names who to talk to in every country it compares, and can be shared with parents as a read-only page in Bangla.
>
> Our rule is that AI retrieves and explains, and rules decide. The same grounded tools are exposed through an MCP server, so any AI assistant can query them. React 19, Express 5, MongoDB Atlas (vector + geo), Socket.io and Gemini; deployed and live.

### Story → Problem Statement
Keep your current text (it is strong). Append this paragraph:
> The scale is national. Tens of thousands of Bangladeshi students go abroad every year (UNESCO counts 50,000+ enrolled abroad), and the same gap exists across South Asia. Yet most free help is Facebook groups and search portals that list options without judging fit, and the paid help is commission-driven. Meanwhile the knowledge that would fix this already exists in the heads of Bangladeshis who have made the move, and the decision is usually made with parents who read Bangla more comfortably than English. GradBridge connects both: each report shows real Bangladeshis already in each country, and a Bangla version can be shared with the family.

### Story → Solution Description
Keep your current text, with these four edits:

1. Add as the **first** paragraph:
> Deciding where to go. The Country Decision Report is an AI agent built on Gemini function calling. It has ten tools that wrap GradBridge's own services, and it decides which to call for each country within a fixed budget of turns and calls. A coverage guard then checks every country has every section, and the trace records which calls the agent chose and which the guard added. Six scores (can I get in, can I afford it, scholarships, jobs, daily life, people to ask) are computed by rules from that evidence and combined with weights the student can drag. Missing data is shown as "n/a" and left out, never guessed. Gemini writes the recommendation last and is told the ranking is final. If the model is unavailable, the same plan runs without it and every score is still complete.

2. Replace the "Deciding whether they can get in…" paragraph with:
> Deciding whether they can get in. The Eligibility & Gap Analyzer applies a rule engine to published typical minimums for the chosen country and degree: CGPA, English test score and, for PhDs, research experience, with a stricter tier for well-known universities. Each criterion has fixed, visible points, and the verdict (eligible, borderline, not yet) is computed, not generated. Gemini is then given the scorer's output and writes the explanation and a concrete plan to close each gap. The PR points calculator works the same way, and live job-market data shows what the degree leads to.

3. In the Cost paragraph, replace "so affordability is a number rather than a feeling" with:
> converted to taka with live exchange rates and labelled as an AI estimate with its assumptions listed (or as our baseline table when the model is unavailable), so a family starts from an explicit number rather than a guess.

4. Append:
> Business model. GradBridge stays free for students and takes no placement commission, which is our trust advantage over consultancies. Revenue comes from:
> - licensing a branded Success Path and Decision Report to Bangladeshi universities and alumni associations (onboarding is a config change: they publish their alumni outcomes sheet);
> - a platform fee on paid sessions with verified NRB mentors;
> - labelled verification fees from scholarship providers.
>
> Because requirements, cost baselines and the corpus are data rather than code, the same platform extends to students from Nepal, Pakistan and Sri Lanka.
>
> For judges: open the live site and register free. It takes about 30 seconds, and every feature is unlocked. Add a CGPA to your profile, then open Decision Report.

### Proof → Links
- **Demo / Live link:** `https://grad-bridge-theta.vercel.app/` (root URL, not /dashboard).
- **Test credentials:** **untick "No credentials required".** Credential note:
  > Register free at the live link (about 30 seconds; any email works, no verification). Add a CGPA in your profile, then try Decision Report, Eligibility and Destination Advisor. The first load after inactivity can take ~20 s while the free-tier API wakes.
- **GitHub:** the repo link now opens on the README.
- **MCP endpoint (if the form has an "other link" slot):** `https://gradbridge-0l8a.onrender.com/mcp` (POST, Streamable HTTP, read-only).
- **Figma:** rename the file from "Untitled" to "GradBridge — UI Design System" in Figma, or remove the link if it is empty.
- **Other links:** keep the public pitch page (`claude.ai/artifact/4MGvV1XipuX2hj6uhRDsKT`).

Before pasting the credential note, check "no verification": register once on the live site and confirm no email confirmation step appears.

### AI-Native → How & why did you use these LLMs?
> In production, one model family: Gemini. All calls go through one shared wrapper (server/src/services/gemini.js):
> - gemini-3.6-flash by default, with automatic fallback to gemini-2.5-flash and then gemini-3.5-flash-lite, a 25-second timeout and a short cooldown when a model is overloaded;
> - gemini-embedding-001 at 768 dimensions for retrieval.
>
> Flash is enough because the model never produces a verdict. It plans tool calls in the Decision Report agent, synthesises retrieved text, explains rule-engine output and extracts structure from scraped pages at temperature 0 against forced JSON schemas. During development we used Claude (Claude Code) as a coding and review assistant, including for live QA of the deployed site.

*(Delete the last sentence if any teammate used something else; list only what was actually used.)*

### AI-Native → Local / On-device LLMs
Replace the broken first line `. Everything goes through hosted Gemini.` with:
> None. Everything goes through hosted Gemini.

(The rest of that field stays.)

### AI-Native → Frontend AI / Visual Builders
Replace the sentence containing `[X]%` with:
> AI assistants were used for review and occasional component drafts; every page was integrated by hand against our own design system.

### AI-Native → Agents / Agentic workflow (if the form has such a field)
> One agent, deliberately small: the Country Decision Report. It is a hand-written Gemini function-calling loop (no framework) with ten read-only tools, a budget of 6 turns and 32 calls, and a deterministic coverage guard. The agent decides what to research; rules decide the ranking; the full trace (which tool, who chose it, how long it took) is shown to the student.

### Prompt Library → AI Models
Replace the bracketed placeholder line with:
> During development: Claude (Claude Code) for code review, architecture discussion and live QA of the deployed site. It was not used in the running product.

### Data Lifecycle and Prompt Library → Data Sources
Leave "Open-Meteo" as it is (now true). Add if there is room:
> Admission requirements and first-year cost baselines are small reviewed tables in the repo (server/src/data/), dated, and shown to students with a "verify on the official page" note.

### MCP section
- **We built and/or used MCP servers:** Yes
- **MCP servers built:** `gradbridge`, a read-only server over GradBridge's verified data.
- **Transports:** stdio (`npm run mcp`), Streamable HTTP (`POST https://gradbridge-0l8a.onrender.com/mcp`, stateless)
- **Tools exposed (10):**
  - `shortlist_destinations`
  - `check_eligibility`
  - `estimate_cost`
  - `search_scholarships`
  - `job_market`
  - `pr_points`
  - `destination_life`
  - `search_destination_corpus`
  - `bangladeshi_network`
  - `alumni_outcomes`
- **MCP servers used:** Claude in Chrome (live end-to-end QA of the deployed app)
- **Clients / hosts:** Claude Code, Claude Desktop, any MCP client over HTTP
- **Permissions:** read-only (tools are annotated `readOnlyHint`). No user accounts or tokens are involved, and profile fields are passed as arguments. Network results are aggregate counts with no names or contact details. Rate-limited per IP.
- **Architecture notes:**
> The MCP server and the Decision Report agent share one tool layer (server/src/services/agentTools.js): the same rule engines, the same Atlas Vector Search RAG path and the same de-duplicated scholarship collection. There is no second source of truth. The HTTP transport is stateless (a fresh server per request), so it scales like any other route. This turns GradBridge from an app into a data source: any assistant answering a Bangladeshi student's study-abroad question can call our grounded tools instead of guessing.

### Team / provenance note (wherever the form allows free text)
See 3.3 (finding E). Suggested wording for option 1:
> GradBridge began as a BRAC University CSE471 course project (co-authors in the commit history: [names]). The Thunderbolt team took it into the Congress: [one concrete line per teammate, e.g. user research, scholarship data verification, pitch and video, NRB mentor outreach].

The bracketed parts are facts only you can fill in. They are the only placeholders left in this draft.

---

## 6. Congress Day 3-minute demo (outline)

Prepare a synthetic demo student account in advance, with CGPA, IELTS, budget and career field filled in. Generate one Decision Report beforehand so it is cached for 30 minutes as a fallback.

1. **0:00–0:25: the problem.** Tell it as one family's story: savings, agent hearsay.
2. **0:25–1:45: Decision Report, live.** Pick Canada, Germany and Malaysia, then press Generate. While the agent's steps stream in, explain: "the agent chooses what to look up; a coverage check makes sure nothing is skipped".
   - Show the ranking table.
   - Drag the "Can I afford it?" weight and watch the order change: "rules rank, and the student controls the weights".
   - Open "How this report was made" to show the trace.
3. **1:45–2:15: Eligibility points table, then the Network Map.** Find a Bangladeshi in Berlin and press "Say hi".
4. **2:15–2:40: MCP.** "The same tools are an MCP server, so any AI assistant can use GradBridge's verified data." Show one call from Claude Desktop, or the README table.
5. **2:40–3:00: business model, NRB network and the ask.**

Logistics:
- Set `KEEP_WARM=true` the day before.
- Open `/api/health` 2 minutes before judging.
- If the live agent is slow, use the cached report: the same inputs return instantly.

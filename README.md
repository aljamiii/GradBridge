# GradBridge

**An AI decision platform for Bangladeshi students going abroad: grounded answers, transparent scores, and real Bangladeshis already abroad to ask.**

GradBridge is not an application portal or a consultancy. It helps a family answer the questions nobody in the commission-driven pipeline is paid to answer honestly: *Should I go? Can I afford it? Am I competitive? What will life actually be like there?*

**Live app:** https://grad-bridge-theta.vercel.app (register free in about 30 seconds) · **API:** https://gradbridge-0l8a.onrender.com · **MCP endpoint:** `POST https://gradbridge-0l8a.onrender.com/mcp`

> The API runs on Render's free tier, so the first request after a quiet spell takes about 20 seconds while it wakes up.

---

## The design rule: AI retrieves and explains, rules decide

Every number a student is judged by is computed by code with visible weights. The model is never allowed to produce a verdict, because a family can't act on a number they can't question.

| Feature | What decides | What AI does |
|---|---|---|
| Eligibility & Gap Analyzer | Rule engine over a published-requirements table ([`eligibilityRules.js`](server/src/services/eligibilityRules.js), [`admissionRequirements.js`](server/src/data/admissionRequirements.js)) | Explains each gap and writes one concrete action |
| Country Decision Report | Rule-based ranking with student-adjustable weights | An agent chooses which tools to call; Gemini writes the recommendation |
| Mentor matching, PR points, compatibility, financial risk | Weighted rules / arithmetic | Nothing |
| Destination Advisor | Atlas Vector Search retrieval | Answers only from retrieved passages + live weather |
| Cost Predictor | Live exchange rates | Estimates line items, **labelled "AI estimate"** (falls back to a sourced baseline table) |
| Scholarship pipeline | Fingerprint dedup + Jaccard ≥ 0.60 → human review queue | Parses scraped pages at temperature 0 against a forced JSON schema |

## Architecture

```mermaid
flowchart LR
  subgraph Client["React 19 + Vite (Vercel)"]
    UI[31 pages · Tailwind v4 design system]
  end
  subgraph API["Node / Express 5 (Render)"]
    R[REST · 73 endpoints] --> S[Services]
    WS[Socket.io: chat, presence,<br/>notifications, agent progress]
    MCP[MCP server<br/>stdio + Streamable HTTP]
    S --> T[Tool layer<br/>agentTools.js]
    MCP --> T
    AG[Decision agent<br/>Gemini function calling] --> T
  end
  subgraph Data["MongoDB Atlas"]
    D[(Documents · 14 models)]
    V[(Vector index · 768-d)]
    G[(2dsphere geo index)]
  end
  UI <--> R
  UI <--> WS
  T --> D & V & G
  S --> GM[Gemini 3.6 Flash<br/>+ 2.5 Flash fallback]
  S --> X[Adzuna jobs · Open-Meteo weather<br/>open.er-api FX · OSM Nominatim/Overpass]
  CRON[GitHub Actions<br/>daily ingestion] -->|x-cron-secret| R
```

**Input → processing → output, for the flagship flow (Country Decision Report):**
1. **Agent gathers.** Gemini receives GradBridge's 10 tools as function declarations and decides what to look up: shortlist destinations, check eligibility, estimate cost, search scholarships, pull live jobs, read the life corpus, count the Bangladeshi network, read alumni outcomes, compute PR points. It works within a turn and call budget.
2. **Coverage guard.** A fixed checklist fills anything the agent skipped, so every country gets every section. The trace records `agent` vs `coverage` for each call. If the model is unavailable, the guard runs the whole plan.
3. **Rules rank, AI explains.** Six 0–100 components (eligibility, affordability, scholarships, jobs, life, network) are combined with visible weights, which the student can re-weight live. Gemini writes the narrative, told the ranking is final and to use only numbers from the evidence.

## Features

- **Country Decision Report:** an agent compares up to 3 countries, or picks them for you, with live progress over Socket.io and print-to-PDF.
  - **Family link in Bangla:** a read-only page for parents (no login) with the ranking, estimated costs in লাখ টাকা and questions to discuss. The rules' numbers are copied as they are; AI only writes the Bangla explanation, and the page still works without it. It shows the student's first name only, and the student can turn the link off.
  - **Talk to someone there:** for each country, Bangladeshis already studying there (opt-in map users, same field first) and verified mentors, with one-click chat and an editable first message.
- **Eligibility & Gap Analyzer:** a rule-scored verdict with a per-criterion points table, plus AI advice for each gap.
- **Destination Advisor (RAG):** a curated corpus (climate, safety, living & work, halal community) across 6 cities, with Atlas Vector Search, an in-memory cosine fallback, query rewriting from the last 3 turns, and live weather.
- **Cost Predictor and Financial Risk Planner:** costs in BDT at live exchange rates, shortfall risk and a monthly savings plan.
- **Scholarships:** a daily audited ingestion pipeline (Cheerio → Gemini JSON → fingerprint dedup → human review queue → `ScrapeRun` audit record).
- **Jobs & PR:** live Adzuna job data, plus simplified Canada CRS and Australia 189 points calculators.
- **Housing & Survival Guide:** mosques, halal food, hospitals and transit near any campus. Search-as-you-type suggestions tolerate typos and capital letters ("univercity of toronot" finds the University of Toronto). OpenStreetMap Overpass with a Nominatim fallback when it is overloaded, and results cached in MongoDB.
- **People layer:** a geospatial map of Bangladeshis abroad (opt-in, `$geoNear`), verified mentors with rule-based matching, bookings and ratings, real-time chat, connections and notifications.
- **Community:** a forum with votes and search, and an insights dashboard (7 aggregation pipelines in parallel).
- **Supervisor Email Composer:** a rule-based mail merge, so students can defend every sentence they send.

## MCP server (Model Context Protocol)

GradBridge exposes its data to any AI assistant through a **read-only** MCP server that reuses the exact tools the Decision Report agent uses.

| Tool | Returns |
|---|---|
| `shortlist_destinations` | Rule-based first pass over all destinations |
| `check_eligibility` | Rule verdict + points per criterion |
| `estimate_cost` | First-year cost in USD/BDT (AI estimate, labelled) |
| `search_scholarships` | De-duplicated, reviewed scholarships |
| `job_market` | Live Adzuna postings + average salary |
| `pr_points` | Canada CRS / Australia 189 points (rules) |
| `destination_life` | Curated corpus passages + editorial ratings |
| `search_destination_corpus` | Semantic RAG retrieval (reports which path served it) |
| `bangladeshi_network` | Anonymised counts of students abroad + mentors |
| `alumni_outcomes` | Past outcomes (provenance stated) |

**Claude Desktop / Claude Code (stdio):**
```json
{ "mcpServers": { "gradbridge": { "command": "node", "args": ["<path-to-repo>/server/mcp-stdio.js"] } } }
```
**Remote (Streamable HTTP, stateless):** `POST https://gradbridge-0l8a.onrender.com/mcp`

## Data and provenance

| Source | Used for | Notes |
|---|---|---|
| MongoDB Atlas (own data) | Profiles, mentors, bookings, forum, chat | Passwords bcrypt-hashed; map location strictly opt-in |
| Scholars4Dev, DAAD (scraped) | Scholarships | Daily, idempotent, human review for near-duplicates |
| Curated corpus (24 chunks) | RAG advisor, reports | Written by the team, not scraped |
| Admission requirements table | Eligibility rules | Typical published minimums, reviewed 2026-12; students are told to verify |
| Cost baseline table | Cost fallback | Country averages, labelled when used |
| Adzuna · Open-Meteo · open.er-api · OSM | Jobs, weather, FX, geocoding | All free tiers |
| Alumni CSV (50 rows) | Success Path, reports | **Illustrative sample data**, replaceable by a published sheet (`GOOGLE_SHEET_CSV_URL`) |
| Seed scripts | Demo mentors, forum, students abroad | Synthetic; never presented as real |

## Run locally

```bash
# API
cd server
cp .env.example .env        # fill MONGO_URI, GEMINI_API_KEY, JWT_SECRET (all free)
npm install
npm run dev                 # http://localhost:1384

# Client
cd client
npm install
npm run dev                 # http://localhost:5173 (proxies /api and /socket.io)

# MCP server over stdio
cd server && npm run mcp
```

Useful scripts in `server/src/scripts/`: `seedKnowledge.js` (embeds the corpus), `createVectorIndex.js`, and the `seed*.js` files for demo data.

## Deployment

- **Client:** Vercel (SPA rewrites; `VITE_API_URL` is inlined at build time).
- **API + Socket.io + MCP:** Render, one shared HTTP server.
- **Database:** MongoDB Atlas (documents, vector index, 2dsphere index).
- **Scheduled jobs:** GitHub Actions (`.github/workflows/`):
  - `scrape.yml` runs the daily audited ingestion.
  - `keep-warm.yml` is turned on with the repo variable `KEEP_WARM=true` before demos.
  - Both need the secrets `GRADBRIDGE_API_URL` and `CRON_SECRET`.
- **Hardening:** CORS allow-list (`config/cors.js`). Security headers on the API and the Vercel site. Rate limits per account on AI and reports, failed logins per account + IP, per IP on MCP and public links (`middleware/rateLimits.js`). Unexpected errors return a plain message, never internal details; an exhausted AI quota returns a clear 503. Gemini calls have a timeout, model fallback and a cooldown.

## Repository map

```
client/src/pages/          31 pages (DecisionReport, FamilyReport, Eligibility, NetworkMap, …)
client/src/components/     AppShell, design-system primitives (ui.jsx), Icon set
server/src/services/       gemini, decisionAgent, agentTools, eligibilityRules, costEstimate,
                           knowledge, scraper, scrapeJob, adzuna, prPoints, weather, notify, …
server/src/mcp/            MCP server definition
server/src/data/           requirements, cost baselines, corpus, destinations, alumni.csv
docs/                      design system, feature specs, member module specs
```

## Known limits (stated, not hidden)

- Eligibility uses typical national minimums with a stricter tier for well-known universities, not each program's exact rules.
- The corpus covers 6 cities; other destinations show "not in our corpus yet" rather than guessed text.
- Alumni outcomes are sample data until a university publishes its own sheet.
- The free-tier API cold-starts after about 15 idle minutes.

## Team

Built by K. M. Muhaiminul Islam and contributors (see the commit history), BRAC University.

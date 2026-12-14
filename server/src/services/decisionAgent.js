// SERVICE: the Country Decision Report agent.
//
// Three stages, each with one job:
//
//   1. AGENT GATHERS — Gemini is given GradBridge's tools (services/agentTools.js)
//      as function declarations and decides what to look up: which countries to
//      shortlist, which field to check jobs for, whether PR points apply, and
//      when it is curious enough to search the knowledge base. Bounded by a
//      turn and call budget so a report always finishes on the free tier.
//
//   2. COVERAGE GUARD — a fixed checklist makes sure every chosen country has
//      every section. Anything the agent skipped is filled in deterministically,
//      and the trace records who ran what (agent vs guard). If the model is
//      unavailable entirely, the guard runs the whole plan and the report still
//      ships.
//
//   3. RULES RANK, AI EXPLAINS — the ranking is computed from the evidence with
//      fixed, visible weights (the student can re-weight it in the UI). Gemini
//      then writes the recommendation, told the ranking is final and to use only
//      numbers present in the evidence.
import { generateWithTools, generateJSONPatient } from "./gemini.js";
import { tools, runTool, COUNTRIES } from "./agentTools.js";

const MAX_TURNS = 6;
const MAX_CALLS = 32;
const MAX_COUNTRIES = 3;

// Default importance of each dimension. Shown to the student, adjustable in the UI.
export const DEFAULT_WEIGHTS = {
  eligibility: 25,
  affordability: 25,
  scholarships: 15,
  jobs: 15,
  life: 10,
  network: 10,
};

const PER_COUNTRY_TOOLS = [
  "check_eligibility",
  "estimate_cost",
  "search_scholarships",
  "job_market",
  "destination_life",
  "bangladeshi_network",
  "alumni_outcomes",
];

const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const truncate = (obj, n = 3500) => {
  const s = JSON.stringify(obj);
  return s.length > n ? `${s.slice(0, n)}…(truncated)` : s;
};

function studentSummary(user, input) {
  const p = user.studentProfile ?? {};
  const english =
    p.englishTest?.name && p.englishTest.name !== "None"
      ? `${p.englishTest.name} ${p.englishTest.score ?? "(no score)"}`
      : "no English test yet";
  return [
    `Degree: ${p.degree || "not set"}, CGPA ${p.cgpa ?? "not set"}/4.0, ${english}`,
    `Research: ${p.researchExperience?.hasExperience ? `${p.researchExperience.months || 0} months, ${p.researchExperience.publications || 0} publications` : "none reported"}`,
    `Applying for: ${input.degreeLevel}; career field: ${input.field || "not given"}`,
    `Yearly budget: ${input.budgetUSD ? `USD ${input.budgetUSD}` : "not given"}; lifestyle: ${input.lifestyle}`,
    `Age: ${input.age ?? "not given"}; work experience: ${input.yearsExperience ?? 0} years`,
    `Weather preference: ${p.weatherTolerance || "no-preference"}; community priority: ${p.communityPriority || "not set"}`,
  ].join("\n");
}

// ------------------------------------------------------------------ stage 1
async function gather({ user, input, onProgress, evidence, trace }) {
  const suggestMode = input.countries.length === 0;
  const system = `You are GradBridge's research agent for Bangladeshi students choosing where to study abroad.
You gather evidence with tools; you do not give advice in this phase.

Supported destinations: ${COUNTRIES.join(", ")}.
${suggestMode
    ? `The student has NOT chosen countries. First call shortlist_destinations, pick the ${MAX_COUNTRIES} best candidates for THIS student (eligibility first, then life fit and community), then research those.`
    : `Research exactly these countries: ${input.countries.join(", ")}.`}

For each researched country call: check_eligibility, estimate_cost (lifestyle "${input.lifestyle}"), search_scholarships (degreeLevel "${input.degreeLevel}"),
job_market (use the student's career field${input.field ? ` "${input.field}"` : ", inferred from their degree"}), destination_life, bangladeshi_network, alumni_outcomes.
${input.age ? `Call pr_points once (age ${input.age}, education "${input.degreeLevel === "PhD" ? "phd" : "masters"}", yearsExperience ${input.yearsExperience ?? 0}, use their IELTS or 6.5) if Canada or Australia is researched.` : "Skip pr_points (age not given)."}
Use search_destination_corpus only for a specific concern the profile raises.
Make many tool calls in parallel per turn — you have at most ${MAX_TURNS} turns.
When finished, reply with one line: CHOSEN: <comma-separated countries researched>.`;

  const contents = [{ role: "user", parts: [{ text: `Student profile:\n${studentSummary(user, input)}\n\nBegin.` }] }];
  let calls = 0;
  let chosen = [...input.countries];
  let finalText = "";
  let model; // fixed after the first turn so the conversation stays on one model

  for (let turn = 0; turn < MAX_TURNS && calls < MAX_CALLS; turn++) {
    const response = await generateWithTools({ contents, tools, systemInstruction: system, model });
    model ??= response.modelUsed;
    const fnCalls = response.functionCalls ?? [];
    const modelContent = response.candidates?.[0]?.content;
    if (!fnCalls.length) {
      finalText = response.text ?? "";
      break;
    }
    if (modelContent) contents.push(modelContent);

    const batch = fnCalls.slice(0, MAX_CALLS - calls);
    calls += batch.length;
    const results = await Promise.all(
      batch.map((c) => execute(c.name, c.args ?? {}, "agent", { user, onProgress, evidence, trace }))
    );
    contents.push({
      role: "user",
      parts: batch.map((c, i) => ({
        // Keep long tool results within the context budget.
        functionResponse: {
          name: c.name,
          id: c.id,
          response: JSON.stringify(results[i]).length > 3500
            ? { resultTruncated: truncate(results[i]) }
            : { result: results[i] ?? {} },
        },
      })),
    });
  }

  if (suggestMode) {
    const m = /CHOSEN:\s*(.+)/i.exec(finalText);
    const named = m
      ? m[1].split(",").map((s) => s.trim())
      : [...new Set(evidence.filter((e) => e.args?.country).map((e) => e.args.country))];
    chosen = named.filter((c) => COUNTRIES.includes(c)).slice(0, MAX_COUNTRIES);
  }
  return chosen;
}

// Run one tool, record it in evidence + trace, and report progress.
// Calls in one batch run in parallel, so progress ids come from a counter
// (trace.length would be the same for every call in the batch).
let progressSeq = 0;
async function execute(name, args, by, { user, onProgress, evidence, trace }) {
  const tool = tools.find((t) => t.name === name);
  const id = `${name}:${++progressSeq}`;
  const label = tool ? tool.label(args) : name;
  onProgress?.({ id, label, status: "running", by });
  const started = Date.now();
  // Safety: the JSON-safe deep copy stops a tool result being mutated later.
  const result = JSON.parse(JSON.stringify(await runTool(name, args, { profile: user.studentProfile ?? {} })));
  const ok = !result?.error;
  evidence.push({ tool: name, args, result });
  trace.push({ tool: name, args, by, ok, ms: Date.now() - started });
  onProgress?.({ id, label, status: ok ? "done" : "failed", by });
  return result;
}

// ------------------------------------------------------------------ stage 2
async function ensureCoverage({ user, input, chosen, onProgress, evidence, trace }) {
  const have = (tool, country) =>
    evidence.some((e) => e.tool === tool && !e.result?.error && (!country || e.args?.country === country));

  const jobs = [];
  for (const country of chosen) {
    for (const tool of PER_COUNTRY_TOOLS) {
      if (have(tool, country)) continue;
      const args = { country };
      if (tool === "estimate_cost") args.lifestyle = input.lifestyle;
      if (tool === "search_scholarships") args.degreeLevel = input.degreeLevel;
      if (tool === "check_eligibility") args.degreeLevel = input.degreeLevel;
      if (tool === "job_market") args.field = input.field || user.studentProfile?.researchInterest || "graduate";
      jobs.push(execute(tool, args, "coverage", { user, onProgress, evidence, trace }));
    }
  }
  const needPR = input.age && chosen.some((c) => c === "Canada" || c === "Australia") && !have("pr_points");
  if (needPR) {
    const p = user.studentProfile ?? {};
    jobs.push(
      execute("pr_points", {
        age: input.age,
        education: input.degreeLevel === "PhD" ? "phd" : "masters",
        yearsExperience: input.yearsExperience ?? 0,
        ielts: p.englishTest?.name === "IELTS" && p.englishTest.score ? p.englishTest.score : 6.5,
      }, "coverage", { user, onProgress, evidence, trace })
    );
  }
  await Promise.all(jobs);
}

// ------------------------------------------------------------------ stage 3a
const latest = (evidence, tool, country) =>
  [...evidence].reverse().find((e) => e.tool === tool && !e.result?.error && e.args?.country === country)?.result ?? null;

function rankCountries({ user, input, chosen, evidence }) {
  const pref = user.studentProfile?.weatherTolerance ?? "no-preference";
  const costs = chosen.map((c) => latest(evidence, "estimate_cost", c)?.totalUSD).filter(Boolean);
  const cheapest = costs.length ? Math.min(...costs) : null;

  return chosen
    .map((country) => {
      const elig = latest(evidence, "check_eligibility", country);
      const cost = latest(evidence, "estimate_cost", country);
      const schol = latest(evidence, "search_scholarships", country);
      const jobs = latest(evidence, "job_market", country);
      const life = latest(evidence, "destination_life", country);
      const net = latest(evidence, "bangladeshi_network", country);
      const alumni = latest(evidence, "alumni_outcomes", country);

      const r = life?.ratings;
      const weatherFit = r ? (pref === "prefer-warm" ? r.warmth : pref === "prefer-cold" ? 100 - r.warmth : 70) : null;

      // Each component is 0-100, or null when there is no data (then it is
      // left out and the remaining weights are rescaled — never guessed).
      const components = {
        eligibility: elig ? elig.score.percent : null,
        affordability: cost?.totalUSD
          ? input.budgetUSD
            ? Math.round(clamp((input.budgetUSD / cost.totalUSD) * 100))
            : Math.round((cheapest / cost.totalUSD) * 100)
          : null,
        scholarships: schol ? Math.round(clamp(schol.fullyFunded * 25 + (schol.total - schol.fullyFunded) * 8)) : null,
        jobs: jobs?.available ? Math.round(clamp((Math.log10(jobs.openPostings + 1) / 4) * 100)) : null,
        life: r ? Math.round((r.safety + r.community + weatherFit) / 3) : null,
        network: net ? Math.round(clamp(net.studentsOnMap * 15 + net.verifiedMentors * 10)) : null,
      };

      const explain = {
        eligibility: elig ? `${elig.verdict} · ${elig.score.earned}/${elig.score.max} rule points` : "no data",
        affordability: cost?.totalUSD
          ? input.budgetUSD
            ? `budget USD ${input.budgetUSD} covers ${Math.round((input.budgetUSD / cost.totalUSD) * 100)}% of est. USD ${cost.totalUSD}`
            : `est. USD ${cost.totalUSD} vs cheapest option USD ${cheapest}`
          : "no estimate",
        scholarships: schol ? `${schol.total} found, ${schol.fullyFunded} fully funded` : "no data",
        jobs: jobs?.available ? `${jobs.openPostings.toLocaleString()} open postings (Adzuna, live)` : jobs?.reason ?? "no data",
        life: r ? `safety ${r.safety}, community ${r.community}, weather fit ${weatherFit} (${r.cities.join(", ")})` : "not in our curated corpus yet",
        network: net ? `${net.studentsOnMap} Bangladeshis on the map, ${net.verifiedMentors} verified mentors` : "no data",
      };

      return {
        country,
        components,
        explain,
        hardBlock: elig?.verdict === "not-eligible",
        facts: {
          eligibility: elig,
          cost: cost && {
            totalUSD: cost.totalUSD, totalBDT: cost.totalBDT, breakdownUSD: cost.breakdownUSD,
            sources: cost.sources, assumptions: cost.assumptions, lifestyle: cost.lifestyle,
          },
          scholarships: schol,
          jobs,
          life,
          network: net,
          alumni,
        },
      };
    });
}

// Same formula the UI uses when the student moves a weight slider.
export function overallScore(components, weights = DEFAULT_WEIGHTS) {
  let sum = 0, total = 0;
  for (const [k, w] of Object.entries(weights)) {
    if (components[k] == null || !w) continue;
    sum += components[k] * w;
    total += w;
  }
  return total ? Math.round(sum / total) : 0;
}

// ------------------------------------------------------------------ stage 3b
const narrativeSchema = {
  type: "object",
  properties: {
    headline: { type: "string", description: "One sentence naming the best-fit country and the main reason" },
    recommendation: { type: "string", description: "3-5 sentences, spoken to the student, consistent with the ranking" },
    countries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          country: { type: "string" },
          whyItFits: { type: "string", description: "2 sentences using numbers from the evidence" },
          watchOuts: { type: "array", items: { type: "string" }, description: "1-3 honest risks" },
          nextSteps: { type: "array", items: { type: "string" }, description: "2-3 concrete actions this month" },
        },
        required: ["country", "whyItFits", "watchOuts", "nextSteps"],
      },
    },
  },
  required: ["headline", "recommendation", "countries"],
};

async function writeNarrative({ user, input, ranking }) {
  const evidenceText = ranking
    .map((r, i) => `#${i + 1} ${r.country} — overall ${r.overall}/100${r.hardBlock ? " (NOT ELIGIBLE by rules)" : ""}
  components: ${truncate(r.components, 400)}
  explain: ${truncate(r.explain, 900)}
  eligibility gaps: ${truncate(r.facts.eligibility?.criteria?.filter((c) => c.severity) ?? [], 600)}
  cost assumptions: ${truncate(r.facts.cost?.assumptions ?? [], 400)}
  top scholarships: ${truncate((r.facts.scholarships?.scholarships ?? []).slice(0, 3).map((s) => `${s.title} (${s.fundingType})`), 400)}
  alumni: ${truncate(r.facts.alumni ?? {}, 300)}`)
    .join("\n\n");

  const prompt = `You are an honest study-abroad advisor for Bangladeshi families.
The ranking below was computed by GradBridge's rules from verified tool results. It is FINAL —
do not reorder it. Use ONLY numbers that appear in the evidence; never invent figures.
Costs are AI estimates; say "estimated". If a country is NOT ELIGIBLE by rules, say what must change first.

Student:
${studentSummary(user, input)}

Ranking and evidence:
${evidenceText}

Write the headline, a recommendation, and for each country (same order): whyItFits, watchOuts, nextSteps.`;
  return generateJSONPatient(prompt, narrativeSchema);
}

// ------------------------------------------------------------------ public
export async function runDecisionReport({ user, input, onProgress }) {
  const started = Date.now();
  const countries = [...new Set((input.countries ?? []).filter((c) => COUNTRIES.includes(c)))].slice(0, MAX_COUNTRIES);
  const clean = {
    countries,
    degreeLevel: input.degreeLevel === "PhD" ? "PhD" : "Masters",
    field: String(input.field || "").trim().slice(0, 60),
    budgetUSD: Number(input.budgetUSD) > 0 ? Math.round(Number(input.budgetUSD)) : null,
    lifestyle: ["frugal", "moderate", "comfortable"].includes(input.lifestyle) ? input.lifestyle : "moderate",
    age: Number(input.age) >= 16 && Number(input.age) <= 60 ? Math.round(Number(input.age)) : null,
    yearsExperience: Math.max(0, Number(input.yearsExperience) || 0),
  };

  const evidence = [];
  const trace = [];
  const ctx = { user, onProgress, evidence, trace };

  // Stage 1 — agent. If the model is unavailable, fall back to the fixed plan.
  let chosen = clean.countries;
  let agentStatus = "completed";
  try {
    onProgress?.({ id: "plan", label: clean.countries.length ? "Planning the research" : "Choosing destinations for you", status: "running", by: "agent" });
    chosen = await gather({ ...ctx, input: clean });
    onProgress?.({ id: "plan", label: "Planning the research", status: "done", by: "agent" });
  } catch (err) {
    agentStatus = `unavailable (${err.message?.slice(0, 80)}) — ran the fixed research plan`;
    onProgress?.({ id: "plan", label: "Agent unavailable, running the fixed plan", status: "failed", by: "agent" });
  }

  if (!chosen.length) {
    // Suggest mode without a usable agent answer: rules pick the shortlist.
    const shortlist =
      evidence.find((e) => e.tool === "shortlist_destinations" && !e.result?.error)?.result ??
      (await execute("shortlist_destinations", { degreeLevel: clean.degreeLevel }, "coverage", ctx));
    chosen = (shortlist.destinations ?? [])
      .map((d) => ({
        country: d.country,
        s: (d.eligibility?.percent ?? 0) * 2 + (d.lifeRatings?.community ?? 50) + d.bangladeshisOnMap * 5,
      }))
      .sort((a, b) => b.s - a.s)
      .slice(0, MAX_COUNTRIES)
      .map((d) => d.country);
  }

  // Stage 2 — coverage guard.
  onProgress?.({ id: "coverage", label: "Checking nothing was missed", status: "running", by: "coverage" });
  await ensureCoverage({ ...ctx, input: clean, chosen });
  onProgress?.({ id: "coverage", label: "Checking nothing was missed", status: "done", by: "coverage" });

  // Stage 3 — rules rank, AI explains.
  const ranking = rankCountries({ user, input: clean, chosen, evidence })
    .map((r) => ({ ...r, overall: overallScore(r.components) }))
    .sort((a, b) => (a.hardBlock - b.hardBlock) || b.overall - a.overall);

  let narrative = null;
  onProgress?.({ id: "write", label: "Writing your recommendation", status: "running", by: "agent" });
  try {
    narrative = await writeNarrative({ user, input: clean, ranking });
    onProgress?.({ id: "write", label: "Writing your recommendation", status: "done", by: "agent" });
  } catch {
    onProgress?.({ id: "write", label: "Recommendation text unavailable (scores are still complete)", status: "failed", by: "agent" });
  }

  const pr = [...evidence].reverse().find((e) => e.tool === "pr_points" && !e.result?.error)?.result ?? null;

  return {
    input: clean,
    mode: clean.countries.length ? "compare" : "suggest",
    chosenCountries: chosen,
    weights: DEFAULT_WEIGHTS,
    ranking,
    pr,
    narrative,
    agent: {
      status: agentStatus,
      toolCalls: trace.length,
      byAgent: trace.filter((t) => t.by === "agent").length,
      byCoverageGuard: trace.filter((t) => t.by === "coverage").length,
      trace,
    },
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
  };
}

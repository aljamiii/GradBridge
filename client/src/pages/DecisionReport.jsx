// Country Decision Report — an AI agent researches 1-3 destinations (or picks
// them) using GradBridge's own tools, then rules rank them and AI explains.
// Progress streams in live over Socket.io while the agent works.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import { useAuth } from "../context/AuthContext";
import CityPhoto from "../components/CityPhoto";
import { Page, PageHeader, Card, CardTitle, Button, Badge, Field, Input, Select, Alert, Spinner, cx } from "../components/ui";
import Icon from "../components/Icon";

const DIMENSIONS = [
  { key: "eligibility", label: "Can I get in?", hint: "Rule-based eligibility score" },
  { key: "affordability", label: "Can I afford it?", hint: "Your budget vs estimated first-year cost" },
  { key: "scholarships", label: "Scholarships", hint: "Verified listings, fully funded weigh most" },
  { key: "jobs", label: "Jobs", hint: "Live open postings in your field" },
  { key: "life", label: "Daily life", hint: "Safety, community and weather fit" },
  { key: "network", label: "People to ask", hint: "Bangladeshis on the map + verified mentors" },
];

const VERDICT_TONE = { eligible: "green", borderline: "amber", "not-eligible": "red" };
const money = (n) => (n == null ? "—" : `USD ${Math.round(n).toLocaleString()}`);
const taka = (n) => (n == null ? null : `৳${Math.round(n).toLocaleString("en-IN")}`);

// Same formula as the server (services/decisionAgent.js → overallScore).
function overall(components, weights) {
  let sum = 0, total = 0;
  for (const [k, w] of Object.entries(weights)) {
    if (components[k] == null || !w) continue;
    sum += components[k] * w;
    total += w;
  }
  return total ? Math.round(sum / total) : 0;
}

function scoreTone(n) {
  if (n == null) return "text-ink-400";
  if (n >= 75) return "text-emerald-700";
  if (n >= 50) return "text-amber-700";
  return "text-red-700";
}

export default function DecisionReport() {
  const { user } = useAuth();
  const p = user.studentProfile ?? {};

  const [options, setOptions] = useState({ countries: [], maxCountries: 3 });
  const [form, setForm] = useState({
    countries: p.preferredCountry ? [p.preferredCountry] : [],
    degreeLevel: "Masters",
    field: p.researchInterest || "",
    budgetUSD: p.budgetUSD ?? "",
    lifestyle: "moderate",
    age: "",
    yearsExperience: "",
  });
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState([]); // live agent progress
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [report, setReport] = useState(null);
  const [weights, setWeights] = useState(null);
  const requestRef = useRef("");

  useEffect(() => {
    api("/api/reports/options")
      .then((d) => {
        setOptions(d);
        // Drop a saved preference the report doesn't cover.
        setForm((f) => ({ ...f, countries: f.countries.filter((c) => d.countries.includes(c)) }));
      })
      .catch(() => {});
  }, []);

  // Live progress from the agent, scoped to this request.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onProgress = (e) => {
      if (e.requestId !== requestRef.current) return;
      setSteps((prev) => {
        const i = prev.findIndex((s) => s.id === e.id);
        if (i === -1) return [...prev, e];
        const next = [...prev];
        next[i] = { ...next[i], ...e };
        return next;
      });
    };
    socket.on("report:progress", onProgress);
    return () => socket.off("report:progress", onProgress);
  }, []);

  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const t = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [running]);

  const toggleCountry = (c) =>
    setForm((f) => ({
      ...f,
      countries: f.countries.includes(c)
        ? f.countries.filter((x) => x !== c)
        : f.countries.length >= options.maxCountries ? f.countries : [...f.countries, c],
    }));

  const generate = async (e) => {
    e.preventDefault();
    setError("");
    setReport(null);
    setSteps([]);
    setElapsed(0);
    setRunning(true);
    requestRef.current = crypto.randomUUID();
    try {
      const data = await api("/api/reports/decision", {
        method: "POST",
        body: {
          ...form,
          budgetUSD: form.budgetUSD === "" ? null : Number(form.budgetUSD),
          age: form.age === "" ? null : Number(form.age),
          yearsExperience: form.yearsExperience === "" ? 0 : Number(form.yearsExperience),
          requestId: requestRef.current,
        },
      });
      setReport(data.report);
      setWeights(data.report.weights);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const ranked = useMemo(() => {
    if (!report || !weights) return [];
    return report.ranking
      .map((r) => ({ ...r, score: overall(r.components, weights) }))
      .sort((a, b) => (a.hardBlock - b.hardBlock) || b.score - a.score);
  }, [report, weights]);

  const narrativeFor = (country) => report?.narrative?.countries?.find((c) => c.country === country);
  const profileIncomplete = p.cgpa == null;

  return (
    <Page width="6xl">
      <PageHeader
        art="decision"
        eyebrow="AI agent"
        title="Country Decision Report"
        description="An agent researches each country with GradBridge's own data: admission rules, costs, scholarships, live jobs, daily life and people already there. Rules rank the countries; AI explains the result."
        actions={report && (
          <Button variant="secondary" onClick={() => window.print()} className="print:hidden">
            Save as PDF
          </Button>
        )}
      />

      {profileIncomplete && (
        <Alert tone="warning" className="mt-6">
          Add your CGPA (and English test, if you have one) to your <Link to="/profile" className="font-semibold underline">profile</Link> first. The report scores eligibility from it.
        </Alert>
      )}

      {/* ---------- Form ---------- */}
      <Card className="mt-6 print:hidden">
        <form onSubmit={generate}>
          <CardTitle right={<span className="text-xs text-ink-400">{form.countries.length}/{options.maxCountries} selected</span>}>
            Countries to compare
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            {options.countries.map((c) => {
              const on = form.countries.includes(c);
              return (
                <button key={c} type="button" onClick={() => toggleCountry(c)} aria-pressed={on}
                  className={cx(
                    "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                    on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-white/70 bg-white/50 text-ink-500 hover:bg-white/80"
                  )}>
                  {c}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-ink-400">
            {form.countries.length === 0
              ? "None selected: the agent will shortlist the 3 best-fit countries for you."
              : "The agent will research these countries in depth."}
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Degree">
              <Select value={form.degreeLevel} onChange={(e) => setForm({ ...form, degreeLevel: e.target.value })}>
                <option>Masters</option>
                <option>PhD</option>
              </Select>
            </Field>
            <Field label="Career field" hint="Used for live job-market data">
              <Input value={form.field} maxLength={60} placeholder="e.g. software engineer"
                onChange={(e) => setForm({ ...form, field: e.target.value })} />
            </Field>
            <Field label="Yearly budget (USD)" hint="Savings + family support + funding">
              <Input type="number" min="0" value={form.budgetUSD} placeholder="e.g. 20000"
                onChange={(e) => setForm({ ...form, budgetUSD: e.target.value })} />
            </Field>
            <Field label="Lifestyle">
              <Select value={form.lifestyle} onChange={(e) => setForm({ ...form, lifestyle: e.target.value })}>
                <option value="frugal">Frugal (shared room, cook at home)</option>
                <option value="moderate">Moderate</option>
                <option value="comfortable">Comfortable (own studio)</option>
              </Select>
            </Field>
            <Field label="Age (optional)" hint="Adds permanent-residency points">
              <Input type="number" min="16" max="60" value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })} />
            </Field>
            <Field label="Work experience, years (optional)">
              <Input type="number" min="0" max="40" value={form.yearsExperience}
                onChange={(e) => setForm({ ...form, yearsExperience: e.target.value })} />
            </Field>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button type="submit" loading={running} disabled={profileIncomplete}>
              <Icon name="sparkles" className="h-4 w-4" />
              {running ? "Agent is researching…" : "Generate my report"}
            </Button>
            <span className="text-xs text-ink-400">Usually 30–90 seconds. Free, and nothing is shared.</span>
          </div>
        </form>
      </Card>

      {error && <Alert tone="error" className="mt-4">{error}</Alert>}

      {/* ---------- Live agent progress ---------- */}
      {(running || (steps.length > 0 && !report)) && (
        <Card className="mt-6 print:hidden">
          <CardTitle right={<span className="text-xs tabular-nums text-ink-400">{elapsed}s</span>}>
            What the agent is doing
          </CardTitle>
          {steps.length === 0 && (
            <p className="flex items-center gap-2 text-sm text-ink-500"><Spinner className="h-4 w-4" /> Starting… (the first request can take ~20 s while the server wakes)</p>
          )}
          <ol className="space-y-1.5">
            {steps.map((s) => (
              <li key={s.id} className="flex items-center gap-2.5 text-sm">
                {s.status === "running" && <Spinner className="h-4 w-4 text-brand-600" />}
                {s.status === "done" && <Icon name="check" className="h-4 w-4 text-emerald-600" />}
                {s.status === "failed" && <Icon name="close" className="h-4 w-4 text-red-500" />}
                <span className={s.status === "failed" ? "text-ink-400" : "text-ink-700"}>{s.label}</span>
                {s.by === "coverage" && <Badge tone="slate">coverage check</Badge>}
              </li>
            ))}
          </ol>
        </Card>
      )}

      {/* ---------- Report ---------- */}
      {report && (
        <div className="mt-6 space-y-6">
          {/* Headline */}
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">{report.mode === "suggest" ? "Countries chosen by the agent" : "Your comparison"}</Badge>
              <Badge tone="slate">
                {report.agent.toolCalls} tool calls · agent {report.agent.byAgent} · coverage check {report.agent.byCoverageGuard}
              </Badge>
              <Badge tone="slate">{Math.round(report.durationMs / 1000)}s</Badge>
            </div>
            {report.narrative ? (
              <>
                <h2 className="mt-3 text-xl font-bold text-ink-900">{report.narrative.headline}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-700">{report.narrative.recommendation}</p>
              </>
            ) : (
              <p className="mt-3 text-sm text-ink-500">
                The written recommendation is unavailable right now (AI service busy), but every score below is complete.
              </p>
            )}
            {!report.agent.status.startsWith("completed") && (
              <p className="mt-3 text-xs text-amber-700">Agent note: {report.agent.status}</p>
            )}
          </Card>

          <FamilyShare key={report.id ?? report.generatedAt} report={report} />

          {/* Ranking + weights */}
          <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
            <Card className="overflow-x-auto">
              <CardTitle>How the countries compare</CardTitle>
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-ink-400">
                    <th className="py-2 pr-3 font-medium">Dimension</th>
                    {ranked.map((r, i) => (
                      <th key={r.country} className="py-2 pr-3 font-medium">
                        <span className="text-ink-900">{i + 1}. {r.country}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/60">
                  <tr className="bg-white/40">
                    <td className="py-2.5 pr-3 font-semibold text-ink-900">Overall fit</td>
                    {ranked.map((r) => (
                      <td key={r.country} className="py-2.5 pr-3">
                        <span className={cx("text-lg font-bold tabular-nums", scoreTone(r.score))}>{r.score}</span>
                        <span className="text-ink-400">/100</span>
                        {r.hardBlock && <div className="text-xs font-medium text-red-700">Not eligible yet</div>}
                      </td>
                    ))}
                  </tr>
                  {DIMENSIONS.map((d) => (
                    <tr key={d.key}>
                      <td className="py-2.5 pr-3 align-top">
                        <div className="font-medium text-ink-900">{d.label}</div>
                        <div className="text-xs text-ink-400">{d.hint}</div>
                      </td>
                      {ranked.map((r) => (
                        <td key={r.country} className="py-2.5 pr-3 align-top">
                          <span className={cx("font-semibold tabular-nums", scoreTone(r.components[d.key]))}>
                            {r.components[d.key] ?? "n/a"}
                          </span>
                          <div className="text-xs text-ink-500">{r.explain[d.key]}</div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-ink-400">
                Scores are computed by rules from the evidence below (0–100). "n/a" means no data, and that dimension is left out rather than guessed.
              </p>
            </Card>

            <Card className="print:hidden">
              <CardTitle>What matters to you?</CardTitle>
              <div className="space-y-3">
                {DIMENSIONS.map((d) => (
                  <label key={d.key} className="block text-sm">
                    <span className="flex justify-between text-ink-700">
                      {d.label}
                      <span className="tabular-nums text-ink-400">{weights[d.key]}</span>
                    </span>
                    <input type="range" min="0" max="50" step="5" value={weights[d.key]}
                      onChange={(e) => setWeights({ ...weights, [d.key]: Number(e.target.value) })}
                      className="w-full accent-brand-600" />
                  </label>
                ))}
              </div>
              <button type="button" onClick={() => setWeights(report.weights)}
                className="mt-3 text-xs font-medium text-brand-600 hover:underline">
                Reset to default weights
              </button>
            </Card>
          </div>

          {/* Per-country detail */}
          {ranked.map((r) => {
            const n = narrativeFor(r.country);
            const f = r.facts;
            return (
              <Card key={r.country}>
                <CityPhoto country={r.country} className="mb-5 h-36 rounded-xl sm:h-48 print:hidden" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-ink-900">{r.country}</h3>
                  <div className="flex flex-wrap gap-2">
                    {f.eligibility && (
                      <Badge tone={VERDICT_TONE[f.eligibility.verdict] ?? "slate"}>
                        {f.eligibility.verdict.replace("-", " ")} · {f.eligibility.score.percent}%
                      </Badge>
                    )}
                    <Badge tone="brand">Fit {r.score}/100</Badge>
                  </div>
                </div>

                {n && (
                  <div className="mt-3 grid gap-4 md:grid-cols-3">
                    <div className="md:col-span-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Why it fits</p>
                      <p className="mt-1 text-sm text-ink-700">{n.whyItFits}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Watch out for</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-ink-700">
                        {n.watchOuts.map((w, i) => <li key={i}>{w}</li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Do this month</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-ink-700">
                        {n.nextSteps.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  </div>
                )}

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {/* Eligibility */}
                  <Section title="Eligibility (rules)">
                    {f.eligibility ? (
                      <ul className="space-y-1 text-sm">
                        {f.eligibility.criteria.map((c) => (
                          <li key={c.label} className="flex justify-between gap-3">
                            <span className="text-ink-700">{c.label}: <span className="text-ink-500">{c.yourStatus}</span></span>
                            <span className={cx("shrink-0 tabular-nums", c.severity ? "text-amber-700" : "text-emerald-700")}>
                              {c.points}/{c.maxPoints}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : <Missing />}
                  </Section>

                  {/* Cost */}
                  <Section title="First-year cost"
                    tag={f.cost && <Badge tone="amber">{f.cost.sources?.breakdown === "baseline-table" ? "baseline table" : "AI estimate"}</Badge>}>
                    {f.cost ? (
                      <>
                        <p className="text-lg font-bold text-ink-900">
                          {money(f.cost.totalUSD)} <span className="text-sm font-medium text-ink-500">{taka(f.cost.totalBDT)}</span>
                        </p>
                        <p className="text-xs text-ink-500">
                          Tuition {money(f.cost.breakdownUSD.tuitionPerYear)} · living {money(f.cost.breakdownUSD.monthlyLiving)}/month · visa {money(f.cost.breakdownUSD.visaFees)}
                        </p>
                        {f.cost.assumptions?.length > 0 && (
                          <p className="mt-1 text-xs text-ink-400">{f.cost.assumptions.join(" ")}</p>
                        )}
                      </>
                    ) : <Missing />}
                  </Section>

                  {/* Scholarships */}
                  <Section title="Scholarships" tag={<Link to="/scholarships" className="text-xs font-medium text-brand-600 hover:underline">Browse all</Link>}>
                    {f.scholarships ? (
                      f.scholarships.total === 0 ? (
                        <p className="text-sm text-ink-500">None in our verified database yet for {r.country}.</p>
                      ) : (
                        <>
                          <p className="text-sm text-ink-700">{f.scholarships.total} found · {f.scholarships.fullyFunded} fully funded</p>
                          <ul className="mt-1 space-y-1 text-sm">
                            {f.scholarships.scholarships.slice(0, 4).map((s, i) => (
                              <li key={i} className="flex items-start justify-between gap-2">
                                {s.link ? (
                                  <a href={s.link} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">{s.title}</a>
                                ) : <span className="text-ink-700">{s.title}</span>}
                                <Badge tone={s.fundingType === "full" ? "green" : "slate"}>{s.fundingType}</Badge>
                              </li>
                            ))}
                          </ul>
                        </>
                      )
                    ) : <Missing />}
                  </Section>

                  {/* Jobs */}
                  <Section title="Job market" tag={f.jobs?.available && <Badge tone="sky">live</Badge>}>
                    {f.jobs?.available ? (
                      <>
                        <p className="text-sm text-ink-700">
                          {f.jobs.openPostings.toLocaleString()} open postings for “{f.jobs.field}”
                          {f.jobs.avgAdvertisedSalary ? ` · avg advertised salary ${f.jobs.avgAdvertisedSalary.toLocaleString()} (local currency)` : ""}
                        </p>
                        <ul className="mt-1 space-y-0.5 text-xs text-ink-500">
                          {f.jobs.sampleJobs.map((j, i) => <li key={i}>{j.title} · {j.company} · {j.location}</li>)}
                        </ul>
                      </>
                    ) : <p className="text-sm text-ink-500">{f.jobs?.reason ?? "No job data."}</p>}
                  </Section>

                  {/* People */}
                  <Section title="Bangladeshis already there" tag={<Link to="/network-map" className="text-xs font-medium text-brand-600 hover:underline">Open map</Link>}>
                    {f.network ? (
                      <>
                        <p className="text-sm text-ink-700">
                          {f.network.studentsOnMap} students on the map · {f.network.verifiedMentors} verified mentors
                        </p>
                        {f.network.cities.length > 0 && (
                          <p className="text-xs text-ink-500">Cities: {f.network.cities.map((c) => `${c.name} (${c.count})`).join(", ")}</p>
                        )}
                        {f.network.helpOffered.length > 0 && (
                          <p className="text-xs text-ink-500">Can help with: {f.network.helpOffered.map((h) => h.name).join(", ")}</p>
                        )}
                      </>
                    ) : <Missing />}
                  </Section>

                  {/* Alumni */}
                  <Section title="Past outcomes" tag={f.alumni && <Badge tone="slate">{f.alumni.provenance}</Badge>}>
                    {f.alumni?.records ? (
                      <p className="text-sm text-ink-700">
                        {f.alumni.admitted} admitted / {f.alumni.rejected} rejected in {f.alumni.records} records
                        {f.alumni.medianAdmittedCgpa != null && ` · median admitted CGPA ${f.alumni.medianAdmittedCgpa}`}
                        {f.alumni.medianAdmittedIelts != null && `, IELTS ${f.alumni.medianAdmittedIelts}`}
                      </p>
                    ) : <p className="text-sm text-ink-500">No past records for {r.country} yet.</p>}
                  </Section>
                </div>

                {/* Daily life passages */}
                {f.life?.passages?.length > 0 && (
                  <details className="mt-4 rounded-xl bg-white/40 p-3">
                    <summary className="cursor-pointer text-sm font-medium text-ink-700">
                      Daily life in {f.life.citiesCovered.join(", ")}: climate, safety, work, halal & community
                    </summary>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {f.life.passages.map((x, i) => (
                        <div key={i} className="text-sm">
                          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">{x.city} · {x.topic.replace("-", " ")}</p>
                          <p className="mt-0.5 text-ink-700">{x.text}</p>
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                <PeopleThere country={r.country} field={report.input?.field} degree={report.input?.degreeLevel} />
              </Card>
            );
          })}

          {/* PR points */}
          {report.pr && (
            <Card>
              <CardTitle>Staying after graduation: permanent-residency points (rules)</CardTitle>
              <div className="grid gap-4 md:grid-cols-2">
                {report.pr.pathways.map((pw) => (
                  <div key={pw.system}>
                    <p className="font-semibold text-ink-900">{pw.system}</p>
                    <p className="text-sm text-ink-700">{pw.total}/{pw.maxTotal} points · {pw.passHint}</p>
                    <p className="text-xs text-ink-500">{pw.verdict}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-ink-400">{report.pr.note}</p>
            </Card>
          )}

          {/* Transparency: what the agent did */}
          <Card className="print:hidden">
            <details>
              <summary className="cursor-pointer text-sm font-medium text-ink-700">
                How this report was made ({report.agent.toolCalls} tool calls)
              </summary>
              <p className="mt-2 text-xs text-ink-500">
                The agent (Gemini function calling) chose which GradBridge tools to call. A coverage check then filled anything it skipped,
                so every country gets every section. Scores come from rules; only the written text is AI-generated.
              </p>
              <ol className="mt-3 space-y-1 text-xs">
                {report.agent.trace.map((t, i) => (
                  <li key={i} className="flex flex-wrap gap-2 text-ink-600">
                    <code className="text-ink-900">{t.tool}</code>
                    <span>{Object.values(t.args ?? {}).filter((v) => typeof v !== "object").join(" · ")}</span>
                    <Badge tone={t.by === "agent" ? "brand" : "slate"}>{t.by}</Badge>
                    {!t.ok && <Badge tone="red">failed</Badge>}
                    <span className="text-ink-400">{t.ms} ms</span>
                  </li>
                ))}
              </ol>
            </details>
          </Card>

          <p className="text-xs text-ink-400">
            Generated {new Date(report.generatedAt).toLocaleString()}. Estimates for orientation, not advice. Confirm requirements and costs on official university and government pages.
          </p>
        </div>
      )}
    </Page>
  );
}

// ---------- Share with family (Bangla) ----------
// Creates a read-only link to a Bangla version for parents. Rules' numbers
// are copied as they are; AI only writes the explanation around them.
function FamilyShare({ report }) {
  const [state, setState] = useState({ busy: false, path: null, error: "", copied: false });
  const url = state.path ? `${window.location.origin}${state.path}` : "";

  const share = async () => {
    setState((s) => ({ ...s, busy: true, error: "" }));
    try {
      const d = await api(`/api/reports/${report.id}/share`, { method: "POST" });
      setState({ busy: false, path: d.path, error: "", copied: false });
    } catch (err) {
      setState((s) => ({ ...s, busy: false, error: err.message }));
    }
  };
  const stop = async () => {
    setState((s) => ({ ...s, busy: true }));
    try {
      await api(`/api/reports/${report.id}/share`, { method: "DELETE" });
      setState({ busy: false, path: null, error: "", copied: false });
    } catch (err) {
      setState((s) => ({ ...s, busy: false, error: err.message }));
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState((s) => ({ ...s, copied: true }));
    } catch { /* the link is visible to copy by hand */ }
  };

  if (!report.id) return null; // report wasn't saved (database busy)

  return (
    <Card className="print:hidden">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h3 className="font-semibold text-ink-900">Share with your family, in Bangla</h3>
          <p className="mt-1 text-sm text-ink-500">
            A simple read-only page for parents: the ranking, estimated costs in লাখ টাকা, and what to discuss together.
            It shows your first name only. No email, CGPA or test scores. You can turn the link off any time.
          </p>
        </div>
        {!state.path && (
          <Button onClick={share} loading={state.busy}>
            <Icon name="users" className="h-4 w-4" /> Create family link
          </Button>
        )}
      </div>
      {state.path && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg bg-white/70 px-3 py-2 text-sm text-ink-700">{url}</code>
          <Button variant="secondary" onClick={copy}>{state.copied ? "Copied" : "Copy link"}</Button>
          <Button variant="secondary" href={`https://wa.me/?text=${encodeURIComponent(`আমার বিদেশে পড়াশোনার পরিকল্পনা: ${url}`)}`} target="_blank" rel="noreferrer">
            WhatsApp
          </Button>
          <Button variant="secondary" href={url} target="_blank" rel="noreferrer">Open</Button>
          <button type="button" onClick={stop} disabled={state.busy} className="text-sm font-medium text-red-600 hover:underline">
            Turn off link
          </button>
        </div>
      )}
      {state.error && <Alert tone="error" className="mt-3">{state.error}</Alert>}
    </Card>
  );
}

// ---------- Talk to someone there ----------
// Real Bangladeshis already in this country who chose to be reachable
// (Network Map opt-in, or approved mentors). One click opens a chat with a
// suggested first message the student can edit before sending.
const HELP_LABEL = { visa: "visa", housing: "housing", funding: "funding", "part-time jobs": "part-time jobs", admissions: "admissions", "settling in": "settling in" };

function PeopleThere({ country, field, degree }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api(`/api/reports/people?country=${encodeURIComponent(country)}&field=${encodeURIComponent(field ?? "")}`)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ students: [], mentors: [], totalStudents: 0 }));
    return () => { alive = false; };
  }, [country, field]);

  const sayHi = async (person, isMentor) => {
    setOpening(person.id);
    setError("");
    try {
      const d = await api("/api/chat/start", { method: "POST", body: { userId: person.id } });
      const first = String(person.name).split(" ")[0];
      const draft = isMentor
        ? `Assalamu alaikum ${first}! I'm planning a ${degree ?? "Masters"}${field ? ` in ${field}` : ""} and ${country} is on my shortlist. Could I ask you a few questions about ${person.university ?? "studying there"}?`
        : `Assalamu alaikum ${first}! I'm from Bangladesh too, planning a ${degree ?? "Masters"}${field ? ` in ${field}` : ""}. ${country} is on my shortlist. How has life at ${person.university ?? "your university"} been so far?`;
      navigate(`/chat?c=${d.conversationId}&draft=${encodeURIComponent(draft)}`);
    } catch (err) {
      setError(err.message);
      setOpening(null);
    }
  };

  if (!data) return null;
  const people = [
    ...data.students.map((p) => ({ ...p, isMentor: false })),
    ...data.mentors.map((p) => ({ ...p, isMentor: true })),
  ];

  return (
    <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/40 p-3.5 print:hidden">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink-900">Talk to someone in {country}</p>
        {data.totalStudents > 3 && (
          <Link to="/network-map" className="text-xs font-medium text-brand-600 hover:underline">
            See all {data.totalStudents} on the map
          </Link>
        )}
      </div>
      {people.length === 0 ? (
        <p className="text-sm text-ink-500">
          No one there has joined GradBridge yet. <Link to="/forum" className="font-medium text-brand-600 hover:underline">Ask in the forum</Link> instead.
        </p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {people.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/70 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink-900">
                  {p.name}{" "}
                  {p.isMentor ? <Badge tone="brand">verified mentor</Badge> : p.sameField && <Badge tone="green">your field</Badge>}
                </p>
                <p className="truncate text-xs text-ink-500">
                  {[p.isMentor ? null : p.subject, p.university, p.city].filter(Boolean).join(" · ")}
                </p>
                {!p.isMentor && p.helpWith?.length > 0 && (
                  <p className="truncate text-xs text-ink-400">Can help with {p.helpWith.map((h) => HELP_LABEL[h] ?? h).join(", ")}</p>
                )}
                {p.isMentor && p.expertise?.length > 0 && (
                  <p className="truncate text-xs text-ink-400">{p.expertise.join(", ")}</p>
                )}
              </div>
              <Button size="sm" variant="secondary" loading={opening === p.id} onClick={() => sayHi(p, p.isMentor)} className="shrink-0 whitespace-nowrap">
                <Icon name="message" className="h-4 w-4" /> Say hi
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}

function Section({ title, tag, children }) {
  return (
    <div className="rounded-xl bg-white/40 p-3.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">{title}</p>
        {tag}
      </div>
      {children}
    </div>
  );
}

function Missing() {
  return <p className="text-sm text-ink-400">Not available right now.</p>;
}

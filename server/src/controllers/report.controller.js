// CONTROLLER: Country Decision Report (agent-driven, see services/decisionAgent.js).
import { runDecisionReport } from "../services/decisionAgent.js";
import { COUNTRIES } from "../services/agentTools.js";
import { getIO } from "../socket.js";

const cache = new Map(); // `${userId}|${input}` → { data, expires }
const TTL_MS = 30 * 60 * 1000;
const running = new Set(); // one report at a time per student (free-tier quota)

// GET /api/reports/options — what the report form can offer
export const getReportOptions = (req, res) => {
  res.json({ success: true, countries: COUNTRIES, maxCountries: 3 });
};

// POST /api/reports/decision
// body: { countries: [], degreeLevel, field, budgetUSD, lifestyle, age, yearsExperience, requestId }
// Progress is pushed live over Socket.io as "report:progress" to the student's
// own room; the HTTP response carries the finished report.
export const createDecisionReport = async (req, res, next) => {
  const userId = String(req.user.id);
  const p = req.user.studentProfile ?? {};
  if (p.cgpa == null) {
    return res.status(400).json({
      success: false,
      message: "Add your CGPA (and English test, if you have one) to your profile first. The report scores eligibility from it.",
    });
  }
  if (running.has(userId)) {
    return res.status(429).json({ success: false, message: "A report is already being prepared for you. Please wait for it to finish." });
  }

  const input = {
    countries: Array.isArray(req.body.countries) ? req.body.countries.map(String) : [],
    degreeLevel: req.body.degreeLevel,
    field: req.body.field,
    budgetUSD: req.body.budgetUSD ?? p.budgetUSD,
    lifestyle: req.body.lifestyle,
    age: req.body.age,
    yearsExperience: req.body.yearsExperience,
  };
  const requestId = String(req.body.requestId || "").slice(0, 64);
  const key = `${userId}|${JSON.stringify(input)}|${p.cgpa}|${p.englishTest?.name}|${p.englishTest?.score}|${p.researchExperience?.months}`;
  const hit = cache.get(key);
  // Drop expired entries so the cache can't grow without bound.
  if (cache.size > 200) for (const [k, v] of cache) if (v.expires <= Date.now()) cache.delete(k);
  if (hit && hit.expires > Date.now()) {
    return res.json({ success: true, cached: true, report: hit.data });
  }

  const room = `user:${userId}`;
  const onProgress = (event) => getIO()?.to(room).emit("report:progress", { requestId, ...event });

  running.add(userId);
  try {
    const report = await runDecisionReport({ user: req.user, input, onProgress });
    cache.set(key, { data: report, expires: Date.now() + TTL_MS });
    res.json({ success: true, cached: false, report });
  } catch (err) {
    next(err);
  } finally {
    running.delete(userId);
  }
};

// SERVICE: rule-based eligibility scoring. ZERO model calls.
//
// The verdict a student sees is computed here from a published-requirements
// table (data/admissionRequirements.js) with fixed, visible weights. Gemini is
// only allowed to EXPLAIN this result afterwards — it can never change it.
// That split is the core design rule of GradBridge: AI retrieves and explains,
// rules decide.
import requirements, {
  getBaseline,
  SELECTIVE_UPLIFT,
  REQUIREMENTS_REVIEWED,
} from "../data/admissionRequirements.js";
import popularUniversities from "../data/popularUniversities.js";

// Points per criterion. Research weighs far more for a PhD.
export const WEIGHTS = {
  Masters: { cgpa: 40, english: 30, research: 10 },
  PhD: { cgpa: 40, english: 30, research: 30 },
};

const ELIGIBLE_AT = 0.8; // ≥ 80% of available points and no critical gap

const norm = (s) => String(s || "").trim().toLowerCase();
const round1 = (n) => Math.round(n * 10) / 10;

// Map free text like "UK", "Canada", "United States of America" to a table key.
const ALIASES = {
  uk: "united kingdom",
  "great britain": "united kingdom",
  england: "united kingdom",
  scotland: "united kingdom",
  us: "united states",
  usa: "united states",
  "united states of america": "united states",
  america: "united states",
  "the netherlands": "netherlands",
  holland: "netherlands",
};

export function resolveCountry(country, university) {
  const c = norm(country);
  if (c) return ALIASES[c] ?? c;
  // No country given: infer it from the curated well-known university list.
  const u = norm(university);
  if (!u) return "";
  for (const [key, names] of Object.entries(popularUniversities)) {
    if (names.some((n) => norm(n) === u)) return key;
  }
  return "";
}

export function isSelective(countryKey, university) {
  const u = norm(university);
  if (!u) return false;
  return (popularUniversities[countryKey] ?? []).some((n) => norm(n) === u);
}

// The requirement set that applies to this exact application.
export function requirementsFor({ country, university, degreeLevel }) {
  const level = degreeLevel === "PhD" ? "PhD" : "Masters";
  const countryKey = resolveCountry(country, university);
  const baseline = getBaseline(countryKey);
  const known = Boolean(requirements[countryKey]);
  const selective = known && isSelective(countryKey, university);
  const b = baseline[level];
  const r = selective
    ? {
        minCgpa: Math.min(4, round1(b.minCgpa + SELECTIVE_UPLIFT.cgpa)),
        competitiveCgpa: Math.min(4, round1(b.competitiveCgpa + SELECTIVE_UPLIFT.cgpa)),
        ielts: b.ielts + SELECTIVE_UPLIFT.ielts,
        toefl: b.toefl + SELECTIVE_UPLIFT.toefl,
        duolingo: b.duolingo == null ? null : b.duolingo + SELECTIVE_UPLIFT.duolingo,
      }
    : { ...b };
  return {
    level,
    countryKey,
    countryLabel: known ? baseline.label : country || "Unknown country",
    tier: selective ? "selective" : "standard",
    knownCountry: known,
    reviewed: REQUIREMENTS_REVIEWED,
    ...r,
  };
}

// ---- Criterion scorers: each returns { points, status, severity?, ... } ----

function scoreCgpa(cgpa, req, max) {
  const requirement = `CGPA ${req.minCgpa}+ (competitive: ${req.competitiveCgpa}+)`;
  const yourStatus = `CGPA ${cgpa}`;
  if (cgpa >= req.competitiveCgpa) {
    return { points: max, status: "strength", requirement, yourStatus };
  }
  if (cgpa >= req.minCgpa) {
    const span = req.competitiveCgpa - req.minCgpa || 1;
    const points = Math.round(max * (0.625 + 0.375 * ((cgpa - req.minCgpa) / span)));
    return { points, status: "met", requirement, yourStatus };
  }
  if (cgpa >= req.minCgpa - 0.2) {
    return { points: Math.round(max * 0.25), status: "gap", severity: "moderate", requirement, yourStatus };
  }
  return { points: 0, status: "gap", severity: "critical", requirement, yourStatus };
}

function scoreEnglish(test, req, max) {
  const name = test?.name && test.name !== "None" ? test.name : null;
  const score = typeof test?.score === "number" ? test.score : null;
  const accepted = [
    `IELTS ${req.ielts}`,
    `TOEFL ${req.toefl}`,
    req.duolingo != null ? `Duolingo ${req.duolingo}` : null,
  ].filter(Boolean).join(" / ");
  const requirement = `${accepted} (minimum overall)`;

  if (!name) {
    return { points: 0, status: "gap", severity: "critical", requirement, yourStatus: "No English test taken yet" };
  }
  if (score == null) {
    return {
      points: Math.round(max / 3), status: "gap", severity: "moderate", requirement,
      yourStatus: `${name} taken, score not entered in profile`,
    };
  }
  const yourStatus = `${name} ${score}`;
  const minFor = { IELTS: req.ielts, TOEFL: req.toefl, Duolingo: req.duolingo }[name];
  if (minFor == null) {
    return {
      points: Math.round(max / 3), status: "gap", severity: "moderate", requirement,
      yourStatus: `${yourStatus} — ${name} is not widely accepted here`,
    };
  }
  if (score >= minFor) return { points: max, status: "met", requirement, yourStatus };
  // "Close" margin: half an IELTS band, or ~10 points on TOEFL / Duolingo.
  const close = name === "IELTS" ? 0.5 : 10;
  if (score >= minFor - close) {
    return { points: Math.round(max / 2), status: "gap", severity: "moderate", requirement, yourStatus };
  }
  return { points: 0, status: "gap", severity: "critical", requirement, yourStatus };
}

function scoreResearch(research, level, max) {
  const r = research ?? {};
  const has = Boolean(r.hasExperience);
  const months = Number(r.months) || 0;
  const pubs = Number(r.publications) || 0;
  const yourStatus = has
    ? `${r.experienceType || "Research"} · ${months} month${months === 1 ? "" : "s"} · ${pubs} publication${pubs === 1 ? "" : "s"}`
    : "No research experience reported";

  if (level === "PhD") {
    const requirement = "Prior research expected (thesis, RA work, or publications)";
    if (has && (months >= 12 || pubs >= 1)) return { points: max, status: "strength", requirement, yourStatus };
    if (has) return { points: Math.round(max * 0.6), status: "gap", severity: "moderate", requirement, yourStatus };
    return { points: 0, status: "gap", severity: "critical", requirement, yourStatus };
  }
  const requirement = "Helpful but not required for most taught Masters";
  if (has) return { points: max, status: "strength", requirement, yourStatus };
  return { points: Math.round(max / 2), status: "gap", severity: "minor", requirement, yourStatus };
}

// ---- Main entry ----
// profile = user.studentProfile; target = { country, university, degreeLevel }
export function scoreEligibility(profile, target) {
  const req = requirementsFor(target);
  const w = WEIGHTS[req.level];
  const p = profile ?? {};

  const criteria = [
    { key: "cgpa", label: "CGPA", maxPoints: w.cgpa, ...scoreCgpa(Number(p.cgpa), req, w.cgpa) },
    { key: "english", label: "English test", maxPoints: w.english, ...scoreEnglish(p.englishTest, req, w.english) },
    { key: "research", label: "Research experience", maxPoints: w.research, ...scoreResearch(p.researchExperience, req.level, w.research) },
  ];

  const earned = criteria.reduce((s, c) => s + c.points, 0);
  const max = criteria.reduce((s, c) => s + c.maxPoints, 0);
  const percent = Math.round((earned / max) * 100);
  const hasCritical = criteria.some((c) => c.severity === "critical");

  const verdict = hasCritical ? "not-eligible" : earned / max >= ELIGIBLE_AT ? "eligible" : "borderline";
  const verdictReason = hasCritical
    ? "At least one requirement is below the published minimum."
    : verdict === "eligible"
      ? `Score ${percent}% meets the ${ELIGIBLE_AT * 100}% threshold with no critical gaps.`
      : `No critical gaps, but score ${percent}% is under the ${ELIGIBLE_AT * 100}% threshold.`;

  return {
    verdict,
    verdictReason,
    score: { earned, max, percent, eligibleAt: ELIGIBLE_AT * 100 },
    criteria,
    gaps: criteria
      .filter((c) => c.status === "gap")
      .map((c) => ({ area: c.label, requirement: c.requirement, yourStatus: c.yourStatus, severity: c.severity })),
    requirements: req,
    method: "rules",
  };
}

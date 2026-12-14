// SERVICE: GradBridge's tool layer — one definition, two consumers.
//
//   • services/decisionAgent.js hands these to Gemini as function declarations
//     (the Decision Report agent decides which ones to call).
//   • mcp/server.js exposes the same tools over the Model Context Protocol, so
//     any MCP client (Claude Desktop, Claude Code, …) can query our data.
//
// Every handler is a thin adapter over an existing service. No tool invents a
// number: scores come from rule engines, costs are labelled AI estimates,
// everything else is a database or live-API lookup.
//
// Handlers receive (args, ctx). ctx.profile is the signed-in student's profile
// when called from the web app; MCP callers pass profile fields as arguments.
import Scholarship from "../models/Scholarship.js";
import User from "../models/User.js";
import { scoreEligibility } from "./eligibilityRules.js";
import { supportedCountries } from "../data/admissionRequirements.js";
import { estimateFirstYearCost } from "./costEstimate.js";
import { getJobStats, adzunaConfigured, ADZUNA_COUNTRIES } from "./adzuna.js";
import { canadaCRS, australiaPoints } from "./prPoints.js";
import { lifeInCountry, searchCorpus } from "./knowledge.js";
import { getAlumniRecords } from "./alumniData.js";

// Destinations every tool understands (the rule table defines the list).
export const COUNTRIES = supportedCountries.map((c) => c.label);

const COUNTRY_ALIASES = {
  "United Kingdom": ["united kingdom", "uk", "england", "scotland", "britain"],
  "United States": ["united states", "usa", "us", "america"],
  Netherlands: ["netherlands", "holland"],
};

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const countryRegex = (country) => {
  const names = COUNTRY_ALIASES[country] ?? [country];
  return new RegExp(`\\b(${names.map(escapeRegex).join("|")})\\b`, "i");
};

function normalizeCountry(value) {
  const v = String(value || "").trim().toLowerCase();
  if (!v) return "";
  for (const label of COUNTRIES) {
    if (label.toLowerCase() === v) return label;
    if ((COUNTRY_ALIASES[label] ?? []).includes(v)) return label;
  }
  return String(value).trim();
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : +((s[m - 1] + s[m]) / 2).toFixed(2);
};

// Profile = web user's saved profile, overridden by any explicit arguments.
function profileFrom(args, ctx) {
  const saved = ctx?.profile ?? {};
  const english =
    args.englishTest
      ? { name: args.englishTest, score: args.englishScore ?? null }
      : saved.englishTest;
  return {
    ...saved,
    cgpa: args.cgpa ?? saved.cgpa,
    englishTest: english,
    researchExperience:
      args.researchMonths != null || args.publications != null
        ? {
            hasExperience: (args.researchMonths ?? 0) > 0 || (args.publications ?? 0) > 0,
            months: args.researchMonths ?? 0,
            publications: args.publications ?? 0,
          }
        : saved.researchExperience,
  };
}

const countryParam = {
  type: "string",
  enum: COUNTRIES,
  description: "Destination country",
};
const profileParams = {
  cgpa: { type: "number", description: "CGPA on a 4.0 scale (defaults to the student's saved profile)" },
  englishTest: { type: "string", enum: ["IELTS", "TOEFL", "Duolingo", "None"], description: "English test taken" },
  englishScore: { type: "number", description: "Overall English test score" },
  researchMonths: { type: "number", description: "Months of research experience" },
  publications: { type: "number", description: "Number of publications" },
};

// ---------------------------------------------------------------- the tools
export const tools = [
  {
    name: "shortlist_destinations",
    label: () => "Ranking all destinations for a first shortlist",
    description:
      "Rule-based first pass over every supported destination: eligibility verdict, editorial life ratings and the size of the Bangladeshi network there. Use when the student has not chosen countries.",
    parameters: {
      type: "object",
      properties: {
        degreeLevel: { type: "string", enum: ["Masters", "PhD"] },
        ...profileParams,
      },
    },
    async handler(args, ctx) {
      const profile = profileFrom(args, ctx);
      const degreeLevel = args.degreeLevel === "PhD" ? "PhD" : "Masters";
      const rows = await Promise.all(
        COUNTRIES.map(async (country) => {
          const elig = profile.cgpa != null ? scoreEligibility(profile, { country, degreeLevel }) : null;
          const life = await lifeInCountry(country);
          const network = await User.countDocuments({
            "studentProfile.abroad.optIn": true,
            "studentProfile.abroad.country": countryRegex(country),
          });
          return {
            country,
            eligibility: elig ? { verdict: elig.verdict, percent: elig.score.percent } : null,
            lifeRatings: life.ratings,
            bangladeshisOnMap: network,
          };
        })
      );
      return { degreeLevel, destinations: rows };
    },
  },

  {
    name: "check_eligibility",
    label: (a) => `Checking admission requirements for ${a.country}`,
    description:
      "Rule-based eligibility verdict (eligible / borderline / not-eligible) against typical published minimums, with points per criterion. Never model-generated.",
    parameters: {
      type: "object",
      properties: {
        country: countryParam,
        degreeLevel: { type: "string", enum: ["Masters", "PhD"] },
        university: { type: "string", description: "Optional university name (well-known ones use stricter thresholds)" },
        ...profileParams,
      },
      required: ["country"],
    },
    async handler(args, ctx) {
      const profile = profileFrom(args, ctx);
      if (profile.cgpa == null) return { error: "CGPA is required (pass cgpa or complete the profile)." };
      const r = scoreEligibility(profile, {
        country: normalizeCountry(args.country),
        university: args.university,
        degreeLevel: args.degreeLevel,
      });
      return {
        verdict: r.verdict,
        verdictReason: r.verdictReason,
        score: r.score,
        criteria: r.criteria.map(({ label, requirement, yourStatus, points, maxPoints, severity }) => ({
          label, requirement, yourStatus, points, maxPoints, severity: severity ?? null,
        })),
        requirements: { country: r.requirements.countryLabel, tier: r.requirements.tier, reviewed: r.requirements.reviewed },
        method: "rules",
      };
    },
  },

  {
    name: "estimate_cost",
    label: (a) => `Estimating first-year cost in ${a.city ? `${a.city}, ` : ""}${a.country}`,
    description:
      "First-year cost (tuition, visa, flight, insurance, deposit, living) in USD and BDT. Line items are an AI estimate (labelled as such); currency conversion is live.",
    parameters: {
      type: "object",
      properties: {
        country: countryParam,
        city: { type: "string", description: "Optional city" },
        lifestyle: { type: "string", enum: ["frugal", "moderate", "comfortable"] },
      },
      required: ["country"],
    },
    async handler(args) {
      const r = await estimateFirstYearCost({
        country: normalizeCountry(args.country),
        city: args.city,
        lifestyle: args.lifestyle,
      });
      return {
        country: r.input.country,
        city: r.input.city,
        lifestyle: r.input.lifestyle,
        breakdownUSD: r.breakdownUSD,
        totalUSD: r.totalUSD,
        totalBDT: r.totalBDT,
        usdToBdt: r.exchange.usdToBdt,
        sources: r.sources,
        assumptions: r.assumptions,
      };
    },
  },

  {
    name: "search_scholarships",
    label: (a) => `Searching scholarships for ${a.country}`,
    description:
      "Search GradBridge's verified, de-duplicated scholarship database (scraped daily, human-reviewed for near-duplicates).",
    parameters: {
      type: "object",
      properties: {
        country: countryParam,
        degreeLevel: { type: "string", enum: ["Masters", "PhD"] },
        fundingType: { type: "string", enum: ["full", "partial", "any"] },
        query: { type: "string", description: "Optional keyword in the title, e.g. 'DAAD'" },
      },
      required: ["country"],
    },
    async handler(args) {
      const country = normalizeCountry(args.country);
      const filter = { status: "approved", country: countryRegex(country) };
      if (args.fundingType && args.fundingType !== "any") filter.fundingType = args.fundingType;
      if (args.query) filter.title = new RegExp(escapeRegex(args.query), "i");
      if (args.degreeLevel) filter.$or = [{ degreeLevels: args.degreeLevel }, { degreeLevels: { $size: 0 } }];

      const [items, total, fullyFunded] = await Promise.all([
        Scholarship.find(filter).sort({ scrapedAt: -1 }).limit(6).lean(),
        Scholarship.countDocuments(filter),
        Scholarship.countDocuments({ ...filter, fundingType: "full" }),
      ]);
      return {
        country,
        total,
        fullyFunded,
        scholarships: items.map((s) => ({
          title: s.title,
          provider: s.provider,
          deadline: s.deadline || null,
          fundingType: s.fundingType,
          degreeLevels: s.degreeLevels,
          link: s.link || null,
        })),
        source: "GradBridge scholarship database (scraped from Scholars4Dev and DAAD, de-duplicated)",
      };
    },
  },

  {
    name: "job_market",
    label: (a) => `Checking the job market for ${a.field || "graduates"} in ${a.country}`,
    description:
      "Live job-market data from Adzuna: number of open postings and the average advertised salary for a field in a country.",
    parameters: {
      type: "object",
      properties: {
        country: countryParam,
        field: { type: "string", description: "Job field, e.g. 'software engineer', 'data analyst'" },
      },
      required: ["country", "field"],
    },
    async handler(args) {
      const country = normalizeCountry(args.country);
      if (!adzunaConfigured()) return { country, available: false, reason: "Job data is not configured on this server." };
      if (!ADZUNA_COUNTRIES[country]) return { country, available: false, reason: `Adzuna has no data for ${country}.` };
      const stats = await getJobStats(country, String(args.field ?? "").slice(0, 60));
      return {
        country,
        field: args.field,
        available: true,
        openPostings: stats.count,
        avgAdvertisedSalary: stats.avgSalary,
        currency: stats.currency ?? null,
        sampleJobs: (stats.sampleJobs ?? []).map(({ title, company, location }) => ({ title, company, location })),
        source: "Adzuna (live)",
      };
    },
  },

  {
    name: "pr_points",
    label: () => "Calculating permanent-residency points",
    description:
      "Rule-based simplified points for Canada Express Entry (CRS) and Australia subclass 189. Only Canada and Australia are covered.",
    parameters: {
      type: "object",
      properties: {
        age: { type: "number" },
        education: { type: "string", enum: ["bachelors", "masters", "phd"] },
        yearsExperience: { type: "number" },
        ielts: { type: "number" },
      },
      required: ["age", "education", "ielts"],
    },
    async handler(args) {
      const input = {
        age: Math.round(Number(args.age)),
        education: ["bachelors", "masters", "phd"].includes(args.education) ? args.education : "masters",
        yearsExperience: Math.max(0, Number(args.yearsExperience) || 0),
        ielts: Number(args.ielts) || 0,
      };
      if (!(input.age >= 16 && input.age <= 60)) return { error: "age must be 16-60" };
      return {
        input,
        pathways: [
          { country: "Canada", ...canadaCRS(input) },
          { country: "Australia", ...australiaPoints(input) },
        ].map(({ country, system, total, maxTotal, passHint, verdict }) => ({ country, system, total, maxTotal, passHint, verdict })),
        method: "rules",
        note: "Simplified estimates of the official points systems.",
      };
    },
  },

  {
    name: "destination_life",
    label: (a) => `Reading about daily life in ${a.country}`,
    description:
      "Curated passages on climate, safety, living & work, and halal/Muslim community for the country's covered cities, plus 0-100 editorial ratings.",
    parameters: {
      type: "object",
      properties: { country: countryParam },
      required: ["country"],
    },
    async handler(args) {
      return lifeInCountry(normalizeCountry(args.country));
    },
  },

  {
    name: "search_destination_corpus",
    label: (a) => `Searching the knowledge base: "${String(a.question || "").slice(0, 48)}"`,
    description:
      "Semantic search (RAG retrieval) over the curated destination corpus. Returns the most relevant passages and which retrieval path served them.",
    parameters: {
      type: "object",
      properties: { question: { type: "string" } },
      required: ["question"],
    },
    async handler(args) {
      return searchCorpus(String(args.question || "").slice(0, 500)); // public via MCP: cap input
    },
  },

  {
    name: "bangladeshi_network",
    label: (a) => `Finding Bangladeshis already in ${a.country}`,
    description:
      "How many Bangladeshi students abroad (opted in to the map) and verified mentors are in a country, which cities, and what they offer help with. Anonymised.",
    parameters: {
      type: "object",
      properties: { country: countryParam },
      required: ["country"],
    },
    async handler(args) {
      const country = normalizeCountry(args.country);
      const re = countryRegex(country);
      const [students, mentors] = await Promise.all([
        User.find({ "studentProfile.abroad.optIn": true, "studentProfile.abroad.country": re })
          .select("studentProfile.abroad.city studentProfile.abroad.helpWith")
          .lean(),
        User.find({
          role: "mentor",
          "mentorProfile.verificationStatus": "approved",
          "mentorProfile.isVisible": true,
          "mentorProfile.country": re,
        })
          .select("mentorProfile.city mentorProfile.university mentorProfile.expertise")
          .limit(20)
          .lean(),
      ]);
      const tally = (xs) =>
        Object.entries(xs.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {}))
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => ({ name, count }));
      return {
        country,
        studentsOnMap: students.length,
        cities: tally(students.map((s) => s.studentProfile?.abroad?.city).filter(Boolean)).slice(0, 5),
        helpOffered: tally(students.flatMap((s) => s.studentProfile?.abroad?.helpWith ?? [])),
        verifiedMentors: mentors.length,
        mentorSamples: mentors.slice(0, 3).map((m) => ({
          city: m.mentorProfile?.city ?? null,
          university: m.mentorProfile?.university ?? null,
          expertise: (m.mentorProfile?.expertise ?? []).slice(0, 3),
        })),
      };
    },
  },

  {
    name: "alumni_outcomes",
    label: (a) => `Looking at past admission outcomes for ${a.country}`,
    description:
      "Past admission outcomes of Bangladeshi applicants (CGPA, IELTS, funding, admitted/rejected). NOTE: the bundled dataset is illustrative sample data unless a university publishes its own sheet.",
    parameters: {
      type: "object",
      properties: {
        country: countryParam,
        field: { type: "string", description: "Optional field filter, e.g. 'Computer Science'" },
      },
      required: ["country"],
    },
    async handler(args) {
      const country = normalizeCountry(args.country);
      const re = countryRegex(country);
      let rows = (await getAlumniRecords()).filter((r) => re.test(r.country));
      if (args.field) {
        const f = String(args.field).toLowerCase();
        const byField = rows.filter((r) => r.field.toLowerCase().includes(f));
        if (byField.length) rows = byField;
      }
      const admitted = rows.filter((r) => r.outcome === "admitted");
      return {
        country,
        records: rows.length,
        admitted: admitted.length,
        rejected: rows.length - admitted.length,
        medianAdmittedCgpa: median(admitted.map((r) => r.cgpa)),
        medianAdmittedIelts: median(admitted.map((r) => r.ielts).filter((x) => x > 0)),
        fundedAdmits: admitted.filter((r) => r.funding === "full" || r.funding === "partial").length,
        provenance: process.env.GOOGLE_SHEET_CSV_URL ? "published alumni sheet" : "illustrative sample dataset",
      };
    },
  },
];

export const toolByName = Object.fromEntries(tools.map((t) => [t.name, t]));

// Run one tool safely: errors become data the caller (or the model) can read.
export async function runTool(name, args = {}, ctx = {}) {
  const tool = toolByName[name];
  if (!tool) return { error: `Unknown tool: ${name}` };
  try {
    return await tool.handler(args ?? {}, ctx);
  } catch (err) {
    return { error: err.message || "Tool failed" };
  }
}

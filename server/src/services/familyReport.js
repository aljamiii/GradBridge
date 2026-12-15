// SERVICE: the family version of a Decision Report, in Bangla.
//
// Parents and guardians usually make (and pay for) this decision, and many
// read Bangla more comfortably than English. Same principle as the report:
// the numbers and the ranking come from the rules and are copied, not
// re-generated; the AI only writes plain-language Bangla around them. If the
// AI is unavailable the page still works: it builds its sentences from the
// numbers alone.
import { generateJSONPatient } from "./gemini.js";

const BN_COUNTRY = {
  Canada: "কানাডা",
  "United States": "যুক্তরাষ্ট্র",
  "United Kingdom": "যুক্তরাজ্য",
  Australia: "অস্ট্রেলিয়া",
  Germany: "জার্মানি",
  Japan: "জাপান",
  Malaysia: "মালয়েশিয়া",
  Sweden: "সুইডেন",
  Netherlands: "নেদারল্যান্ডস",
};

// Only what a family needs. No email, CGPA or test scores, no agent trace.
export function familySnapshot(user, report) {
  const firstName = String(user.name || "").trim().split(/\s+/)[0] || "";
  return {
    studentFirstName: firstName,
    degreeLevel: report.input?.degreeLevel ?? null,
    field: report.input?.field || null,
    budgetUSD: report.input?.budgetUSD ?? null,
    lifestyle: report.input?.lifestyle ?? null,
    generatedAt: report.generatedAt,
    usdToBdt: (() => {
      const c = report.ranking?.find((r) => r.facts?.cost?.totalBDT && r.facts?.cost?.totalUSD)?.facts.cost;
      return c ? c.totalBDT / c.totalUSD : null;
    })(),
    countries: (report.ranking ?? []).map((r, i) => {
      const f = r.facts ?? {};
      const life = f.life?.ratings;
      return {
        country: r.country,
        countryBn: BN_COUNTRY[r.country] ?? r.country,
        rank: i + 1,
        overall: r.overall,
        eligibility: f.eligibility
          ? { verdict: f.eligibility.verdict, percent: f.eligibility.score?.percent ?? null }
          : null,
        costUSD: f.cost?.totalUSD ?? null,
        costBDT: f.cost?.totalBDT ?? null,
        costIsEstimate: true,
        scholarships: f.scholarships ? { total: f.scholarships.total, fullyFunded: f.scholarships.fullyFunded } : null,
        community: f.network ? { students: f.network.studentsOnMap, mentors: f.network.verifiedMentors } : null,
        safety: life?.safety ?? null,
        cities: f.life?.ratings?.cities ?? f.life?.cities ?? [],
      };
    }),
  };
}

const bnSchema = {
  type: "object",
  properties: {
    headline: { type: "string", description: "One short Bangla sentence: the best-fit country and the main reason" },
    summary: { type: "string", description: "4-6 simple Bangla sentences for parents" },
    countries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          country: { type: "string", description: "English country name, exactly as given" },
          note: { type: "string", description: "2 Bangla sentences: the main advantage and the main concern" },
        },
        required: ["country", "note"],
      },
    },
    questions: {
      type: "array",
      items: { type: "string" },
      description: "3 questions the family should discuss together, in Bangla",
    },
  },
  required: ["headline", "summary", "countries", "questions"],
};

const lakh = (bdt) => (bdt ? `${(bdt / 100000).toFixed(1)} লাখ টাকা` : "অজানা");

// Returns the Bangla text, or null if the AI is unavailable.
export async function writeBanglaSummary(snapshot, narrative) {
  const lines = snapshot.countries
    .map(
      (c) =>
        `#${c.rank} ${c.country} — overall ${c.overall}/100; eligibility: ${c.eligibility?.verdict ?? "no data"} (${c.eligibility?.percent ?? "?"}%); estimated first-year cost: ${lakh(c.costBDT)} (USD ${c.costUSD ?? "?"}); scholarships found: ${c.scholarships?.total ?? "?"} (${c.scholarships?.fullyFunded ?? "?"} fully funded); Bangladeshi students there on GradBridge: ${c.community?.students ?? "?"}, verified mentors: ${c.community?.mentors ?? "?"}; safety rating: ${c.safety ?? "?"}/100`
    )
    .join("\n");

  const prompt = `You are writing for the parents of a Bangladeshi student who is planning ${snapshot.degreeLevel ?? "higher"} studies abroad${snapshot.field ? ` in ${snapshot.field}` : ""}.
Write in simple, warm, respectful Bangla (standard Bangladeshi usage, not Kolkata). No English sentences; country names may be in Bangla.

The ranking below was computed by GradBridge's rules. It is FINAL: do not reorder it.
Use ONLY numbers that appear below. Write money in লাখ টাকা as given. Always call costs "আনুমানিক" (estimated).
If a country is "not-eligible", say plainly what that means and that it can change after improving the application.
Do not promise admission, visas or jobs.

${lines}
${narrative?.recommendation ? `\nThe student's English report said: ${narrative.recommendation.slice(0, 800)}` : ""}

Write: headline, summary, one note per country (same order), and 3 questions for the family to discuss.`;

  try {
    return await generateJSONPatient(prompt, bnSchema);
  } catch {
    return null;
  }
}

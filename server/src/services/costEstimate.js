// SERVICE: first-year cost estimate for a destination.
// Used by the Cost Predictor page, the Decision Report agent and the MCP
// server, so all three show the same numbers.
//
// Honesty about provenance: the line items (tuition, rent, fees…) are a
// Gemini ESTIMATE — we label them that way. Only the currency conversion is
// live data (open.er-api.com). The response carries a `sources` map so the UI
// can tag every number with where it came from.
import { generateJSON } from "./gemini.js";
import { getRatesUSD } from "./exchangeRate.js";
import costBaselines, { LIFESTYLE_LIVING_FACTOR, BASELINES_REVIEWED } from "../data/costBaselines.js";

const cache = new Map(); // key → { data, expires }
const TTL_MS = 24 * 60 * 60 * 1000; // costs don't change daily

// The exact JSON shape we force Gemini to return (all amounts in USD).
const costSchema = {
  type: "object",
  properties: {
    tuitionPerYear: { type: "number" },
    visaFees: { type: "number" },
    flightOneWay: { type: "number" },
    healthInsurancePerYear: { type: "number" },
    housingDeposit: { type: "number" },
    monthlyLiving: { type: "number" },
    currencyLocal: { type: "string", description: "ISO code like CAD or GBP" },
    assumptions: {
      type: "array",
      items: { type: "string" },
      description: "2-3 short assumptions behind these numbers (school type, housing type, etc.)",
    },
    notes: {
      type: "array",
      items: { type: "string" },
      description: "3-4 short practical tips specific to this city and lifestyle",
    },
  },
  required: [
    "tuitionPerYear", "visaFees", "flightOneWay", "healthInsurancePerYear",
    "housingDeposit", "monthlyLiving", "currencyLocal", "assumptions", "notes",
  ],
};

export const LIFESTYLES = ["frugal", "moderate", "comfortable"];

export async function estimateFirstYearCost({ country, city = "", lifestyle = "moderate" }) {
  // Length caps: these strings go into a prompt, and the MCP endpoint is public.
  country = String(country || "").trim().slice(0, 60);
  city = String(city || "").trim().slice(0, 80);
  if (!LIFESTYLES.includes(lifestyle)) lifestyle = "moderate";
  if (!country) throw Object.assign(new Error("Please provide a target country."), { statusCode: 400 });

  const key = `${country}|${city}|${lifestyle}`.toLowerCase();
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return { cached: true, ...hit.data };
  if (cache.size > 500) cache.clear(); // bound memory if callers vary inputs

  const prompt = `You are a study-abroad cost advisor for Bangladeshi students starting a Master's degree.

Estimate realistic FIRST-YEAR costs in USD for an international graduate student:
- Destination: ${city ? `${city}, ` : ""}${country}
- Lifestyle: ${lifestyle} (frugal = shared housing & cooking at home, moderate = balanced, comfortable = own studio & eating out)

Rules:
- tuitionPerYear: typical public-university international tuition for that country (use an average, not the most expensive school). Use 0 only if public tuition is genuinely free for internationals.
- monthlyLiving: rent share + food + transport + phone for that lifestyle in that city.
- Use current realistic prices. Be honest, not optimistic.
- assumptions: state what the estimate assumes.
- notes: 3-4 short practical money tips specific to this destination and lifestyle.`;

  // 1) AI estimate + 2) live exchange rates, then convert into BDT.
  // If the model is unavailable, fall back to the baseline table — labelled as
  // such — so a cost never silently disappears from a decision.
  let estimate;
  let breakdownSource = "ai-estimate";
  const [aiResult, rates] = await Promise.all([
    generateJSON(prompt, costSchema).catch((err) => ({ __error: err })),
    getRatesUSD(),
  ]);
  if (!aiResult.__error) {
    estimate = aiResult;
  } else {
    const base = costBaselines[country];
    if (!base) {
      console.error("[cost] AI estimate failed, no baseline for", country, "-", aiResult.__error?.message);
      throw Object.assign(
        new Error(`The cost estimator is busy right now, and ${country} isn't in our baseline table yet. Please try again in a minute.`),
        { statusCode: 503 }
      );
    }
    breakdownSource = "baseline-table";
    estimate = {
      ...base,
      monthlyLiving: Math.round(base.monthlyLiving * (LIFESTYLE_LIVING_FACTOR[lifestyle] ?? 1)),
      assumptions: [
        "Country-level baseline for a public university (not city-specific).",
        `${lifestyle[0].toUpperCase() + lifestyle.slice(1)} lifestyle applied to monthly living costs.`,
        `GradBridge baseline table, reviewed ${BASELINES_REVIEWED}.`,
      ],
      notes: [],
    };
  }

  const yearlyLiving = estimate.monthlyLiving * 12;
  const totalUSD =
    estimate.tuitionPerYear + estimate.visaFees + estimate.flightOneWay +
    estimate.healthInsurancePerYear + estimate.housingDeposit + yearlyLiving;

  const bdtRate = rates.BDT ?? null;
  const localRate = rates[estimate.currencyLocal] ?? null;

  const data = {
    input: { country, city: city || null, lifestyle },
    breakdownUSD: {
      tuitionPerYear: estimate.tuitionPerYear,
      visaFees: estimate.visaFees,
      flightOneWay: estimate.flightOneWay,
      healthInsurancePerYear: estimate.healthInsurancePerYear,
      housingDeposit: estimate.housingDeposit,
      monthlyLiving: estimate.monthlyLiving,
      yearlyLiving,
    },
    totalUSD: Math.round(totalUSD),
    totalBDT: bdtRate ? Math.round(totalUSD * bdtRate) : null,
    exchange: {
      usdToBdt: bdtRate,
      currencyLocal: estimate.currencyLocal,
      usdToLocal: localRate,
      source: "open.er-api.com (live)",
    },
    // Where every number comes from — shown as tags in the UI.
    sources: {
      breakdown: breakdownSource,
      exchange: "live",
      note: breakdownSource === "ai-estimate"
        ? "Line items are an AI estimate of typical costs, not quotes. Currency conversion is live."
        : "AI estimate unavailable — line items come from GradBridge's baseline table (country averages). Currency conversion is live.",
    },
    assumptions: Array.isArray(estimate.assumptions) ? estimate.assumptions : [],
    notes: Array.isArray(estimate.notes) ? estimate.notes : [],
  };

  cache.set(key, { data, expires: Date.now() + (breakdownSource === "ai-estimate" ? TTL_MS : 10 * 60 * 1000) });
  return { cached: false, ...data };
}

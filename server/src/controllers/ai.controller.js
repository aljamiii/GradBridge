// CONTROLLER: AI features powered by Gemini (Module 1 & 2 of the spec).
import { generateJSON, generateText, embedText } from "../services/gemini.js";
import { estimateFirstYearCost } from "../services/costEstimate.js";
import { getWeather } from "../services/weather.js";
import KnowledgeChunk from "../models/KnowledgeChunk.js";
import { scoreEligibility, WEIGHTS } from "../services/eligibilityRules.js";
import { supportedCountries, REQUIREMENTS_REVIEWED } from "../data/admissionRequirements.js";

// ---------- AI Budget & Cost Predictor ----------
// Spec: student inputs target country, city, lifestyle level → AI generates a
// realistic first-year cost breakdown, cross-checked against live exchange
// rates. Results are cached per request to reduce repeated API calls.

// The estimate itself lives in services/costEstimate.js so the Decision Report
// agent and the MCP server use exactly the same numbers.

// POST /api/ai/cost-predictor   body: { country, city, lifestyle }
export const predictCost = async (req, res, next) => {
  try {
    const data = await estimateFirstYearCost({
      country: req.body.country,
      city: req.body.city,
      lifestyle: req.body.lifestyle,
    });
    res.json({ success: true, ...data });
  } catch (err) {
    if (err.statusCode === 400) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// ---------- AI Eligibility & Gap Analyzer ----------
// Spec: compare the student's academic profile against program requirements →
// eligibility verdict + AI explanation of exactly what is missing.

const eligibilityCache = new Map();
const ELIG_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

// GET /api/ai/eligibility/countries — the destinations the rule table covers,
// plus the weights, so the UI can show exactly how a score is built.
export const getEligibilityCountries = (req, res) => {
  res.json({ success: true, countries: supportedCountries, weights: WEIGHTS, reviewed: REQUIREMENTS_REVIEWED });
};

// The model only writes words around the rule result — it never sees a field
// it could use to change the verdict.
const eligibilityExplainSchema = {
  type: "object",
  properties: {
    summary: {
      type: "string",
      description: "2-3 sentence honest assessment spoken to the student, consistent with the given verdict",
    },
    gapAdvice: {
      type: "array",
      items: {
        type: "object",
        properties: {
          area: { type: "string", description: "must exactly match one gap area given" },
          advice: { type: "string", description: "ONE concrete, actionable step to close this gap" },
        },
        required: ["area", "advice"],
      },
    },
    strengths: {
      type: "array",
      items: { type: "string" },
      description: "2-3 things in this profile the student should emphasise",
    },
  },
  required: ["summary", "gapAdvice", "strengths"],
};

// POST /api/ai/eligibility   body: { university, program, degreeLevel, country }
//
// Two stages, deliberately separated:
//   1. RULES decide — scoreEligibility() compares the profile with a published
//      requirements table using fixed weights. Zero model calls.
//   2. AI explains — Gemini gets the rule result and writes the summary, one
//      action per gap, and strengths. The verdict is always taken from stage 1.
export const analyzeEligibility = async (req, res, next) => {
  try {
    const university = (req.body.university || "").trim();
    const program = (req.body.program || "").trim();
    const country = (req.body.country || "").trim();
    const degreeLevel = ["Masters", "PhD"].includes(req.body.degreeLevel)
      ? req.body.degreeLevel
      : "Masters";

    if (!university || !program) {
      return res
        .status(400)
        .json({ success: false, message: "Please provide a university and a program." });
    }

    const p = req.user.studentProfile ?? {};
    if (p.cgpa == null || !p.degree) {
      return res.status(400).json({
        success: false,
        message: "Complete your academic profile first (degree and CGPA) — the analyzer compares it against program requirements.",
      });
    }

    // ---- Stage 1: rules ----
    const ruling = scoreEligibility(p, { country, university, degreeLevel });

    // Cache on everything that can change the answer.
    const key = [
      req.user.id, university, program, degreeLevel, ruling.requirements.countryKey,
      p.degree, p.cgpa, p.englishTest?.name, p.englishTest?.score,
      p.researchExperience?.hasExperience, p.researchExperience?.months,
      p.researchExperience?.publications, p.researchInterest,
    ].join("|").toLowerCase();
    const hit = eligibilityCache.get(key);
    if (hit && hit.expires > Date.now()) {
      return res.json({ success: true, cached: true, ...hit.data });
    }

    // ---- Stage 2: AI explanation of the rule result ----
    const gapLines = ruling.gaps.length
      ? ruling.gaps.map((g) => `- ${g.area} (${g.severity}): requires ${g.requirement}; student has ${g.yourStatus}`).join("\n")
      : "- none";
    const prompt = `You are an honest graduate-admissions advisor for Bangladeshi students.

A rule engine has ALREADY assessed this application. Its verdict is final —
do not contradict it, soften it, or re-score anything. Your job is to explain it.

Application: ${degreeLevel} in ${program} at ${university} (${ruling.requirements.countryLabel}, ${ruling.requirements.tier} tier)
Student: ${p.degree}, CGPA ${p.cgpa}/4.0, research interest: ${p.researchInterest || "not specified"}

Rule-engine verdict: ${ruling.verdict} (${ruling.score.percent}% of points). ${ruling.verdictReason}
Gaps found by the rules:
${gapLines}

Write:
- summary: 2-3 honest sentences to the student that match the verdict above.
- gapAdvice: for EACH gap listed, one concrete step (e.g. "Retake IELTS aiming for 7.0 — tests run twice monthly in Dhaka"). Use the exact area name.
- strengths: 2-3 real strengths from the profile. Never invent achievements.`;

    let explanation = { summary: ruling.verdictReason, gapAdvice: [], strengths: [] };
    let explainedBy = "rules-only";
    try {
      explanation = await generateJSON(prompt, eligibilityExplainSchema);
      explainedBy = "gemini";
    } catch (err) {
      // Fail soft: the verdict never depended on the model, so it still ships.
      console.warn("[eligibility] explanation unavailable:", err.message);
    }

    const adviceFor = new Map(
      (explanation.gapAdvice ?? []).map((g) => [String(g.area).toLowerCase(), g.advice])
    );

    const data = {
      input: { university, program, degreeLevel, country: ruling.requirements.countryLabel },
      profileUsed: {
        degree: p.degree,
        cgpa: p.cgpa,
        english: p.englishTest?.name && p.englishTest.name !== "None"
          ? `${p.englishTest.name} ${p.englishTest.score ?? "(score not given)"}`
          : "No English test taken yet",
      },
      // Decided by rules:
      verdict: ruling.verdict,
      verdictReason: ruling.verdictReason,
      score: ruling.score,
      criteria: ruling.criteria,
      requirements: ruling.requirements,
      // Explained by AI:
      summary: explanation.summary,
      gaps: ruling.gaps.map((g) => ({
        ...g,
        advice: adviceFor.get(g.area.toLowerCase()) ?? "Check the program page for how to meet this requirement.",
      })),
      strengths: Array.isArray(explanation.strengths) ? explanation.strengths : [],
      method: { verdict: "rules", explanation: explainedBy },
    };

    eligibilityCache.set(key, { data, expires: Date.now() + ELIG_CACHE_TTL_MS });
    res.json({ success: true, cached: false, ...data });
  } catch (err) {
    next(err);
  }
};

// ---------- AI Destination Advisor (RAG) ----------
// Spec: free-form questions about a city/country → the AI retrieves live
// weather data and a curated knowledge base to generate accurate,
// location-specific answers.
//
// The RAG loop:
//   1. EMBED the question into a vector
//   2. RETRIEVE the most similar knowledge chunks — Atlas Vector Search
//      ($vectorSearch), with an in-memory cosine scan as automatic fallback
//   3. AUGMENT the prompt with those chunks + live weather
//   4. GENERATE an answer grounded ONLY in that context

// Cosine similarity: 1 = same meaning, 0 = unrelated.
const cosine = (a, b) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
};

// FALLBACK path only: keep all chunks in memory and compare in-app.
// Reload every 10 minutes so a re-seed is picked up without restarting.
let chunkCache = null;
let chunkCacheExpires = 0;
const loadChunks = async () => {
  if (chunkCache && chunkCacheExpires > Date.now()) return chunkCache;
  chunkCache = await KnowledgeChunk.find({}).lean();
  chunkCacheExpires = Date.now() + 10 * 60 * 1000;
  return chunkCache;
};

const TOP_K = 4;             // how many chunks to hand to Gemini
const MIN_SIMILARITY = 0.45; // raw cosine — below this, a chunk is probably irrelevant
const VECTOR_INDEX = "knowledge_vector_index"; // created by scripts/createVectorIndex.js

// Detect whether the student's question explicitly mentions
// one of the destinations covered by our knowledge base.
const findMentionedDestination = async (text) => {
  const chunks = await loadChunks();

  const destinations = [
    ...new Map(
      chunks.map((c) => [
        `${c.city}|${c.country}`,
        { city: c.city, country: c.country },
      ])
    ).values(),
  ];

  const lower = text.toLowerCase();

  return (
    destinations.find(
      (d) =>
        lower.includes(d.city.toLowerCase()) ||
        lower.includes(d.country.toLowerCase())
    ) || null
  );
};

// Retrieval has two paths:
//   PRIMARY  — Atlas Vector Search: the DB's own vector index finds the nearest
//              chunks, like any other indexed query. Scales past a for-loop.
//   FALLBACK — the original in-memory cosine scan, used automatically when the
//              index doesn't exist yet or we're on non-Atlas MongoDB, so the
//              feature never breaks (fail-soft, same pattern as weather).
// Returns { scored, retrieval } — `retrieval` names the path that ran.
const retrieveChunks = async (qVector) => {
  try {
    const results = await KnowledgeChunk.aggregate([
      {
        $vectorSearch: {
          index: VECTOR_INDEX,
          path: "embedding",
          queryVector: qVector,
          numCandidates: 100, // entries considered before ranking (>= limit)
          limit: TOP_K,
        },
      },
      { $project: { city: 1, country: 1, topic: 1, text: 1, score: { $meta: "vectorSearchScore" } } },
    ]);
    if (results.length > 0) {
      return {
        // Atlas reports cosine normalized to (1 + cos) / 2 — convert back to
        // raw cosine so the 0.45 threshold and the similarity % shown in the
        // UI mean exactly what they did before.
        scored: results
          .map((c) => ({ ...c, score: c.score * 2 - 1 }))
          .filter((c) => c.score >= MIN_SIMILARITY),
        retrieval: "atlas-vector-search",
      };
    }
    // Zero results usually means the index doesn't exist — $vectorSearch
    // returns nothing (not an error) for a missing index → fall through.
  } catch {
    // Non-Atlas MongoDB rejects the $vectorSearch stage → fall through.
  }

  const chunks = await loadChunks();
  return {
    scored: chunks
      .map((c) => ({ ...c, score: cosine(qVector, c.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP_K)
      .filter((c) => c.score >= MIN_SIMILARITY),
    retrieval: "in-memory-cosine",
  };
};

// POST /api/ai/destination-advisor   body: { question }
export const askDestinationAdvisor = async (req, res, next) => {
  try {
    const question = (req.body.question || "").trim();

    const history = Array.isArray(req.body.history)  // add history handling (follow up questions), like- is toronto safe? how safe is it? (here, "it" will mean "toronto")
      ? req.body.history.slice(-3)  
      : [];

    if (question.length < 5) {
      return res.status(400).json({ success: false, message: "Please ask a full question." });
    }

    // 1. EMBED the question
    const historyText = history
      .map(
        (item) =>
          `Previous question: ${item.question || ""}\nPrevious answer: ${item.answer || ""}`
      )
      .join("\n\n");

    const retrievalQuery = historyText
      ? `${historyText}\n\nCurrent question: ${question}`
      : question;
    
    // First give priority to a destination explicitly mentioned
    // in the CURRENT question.
    let mentionedDestination =
      await findMentionedDestination(question);

    // If no destination is mentioned, look through conversation
    // history from newest → oldest.  
    if (!mentionedDestination && history.length > 0) {
      // Search history from newest → oldest so follow-up questions
      // refer to the most recently discussed destination.
      for (let i = history.length - 1; i >= 0; i--) {
        const recentContext =
          `${history[i].question || ""} ${history[i].answer || ""}`;

        mentionedDestination =
          await findMentionedDestination(recentContext);

        if (mentionedDestination) {
          break;
        }
      }
    }

    const qVector = await embedText(retrievalQuery);

    // 2. RETRIEVE top-K most similar chunks (vector index, or in-memory fallback)
    const retrievalResult = await retrieveChunks(qVector);

    let scored = retrievalResult.scored;
    const retrieval = retrievalResult.retrieval;

    // KEEP RESULTS IN THE CORRECT CITY
    if (mentionedDestination) {
      scored = scored.filter(
        (c) =>
          c.city.toLowerCase() ===
          mentionedDestination.city.toLowerCase()
      );

      // If Atlas top results missed the intended city,
      // do a focused cosine search over that city's chunks.
      if (scored.length === 0) {
        const chunks = await loadChunks();

        scored = chunks
          .filter(
            (c) =>
              c.city.toLowerCase() ===
              mentionedDestination.city.toLowerCase()
          )
          .map((c) => ({
            ...c,
            score: cosine(qVector, c.embedding),
          }))
          .sort((a, b) => b.score - a.score)
          .slice(0, TOP_K)
          .filter((c) => c.score >= MIN_SIMILARITY);
      }
    }

    if (scored.length === 0 && (await KnowledgeChunk.estimatedDocumentCount()) === 0) {
      return res.status(503).json({
        success: false,
        message: "Knowledge base is empty — run: node src/scripts/seedKnowledge.js",
      });
    }

    // 3. AUGMENT: live weather for the city the best chunks are about
    const topCity = mentionedDestination
      ? mentionedDestination
      : scored[0]
        ? {
            city: scored[0].city,
            country: scored[0].country,
          }
        : null;
    const weather = topCity ? await getWeather(topCity.city) : null;

    const context = scored
      .map((c, i) => `[Source ${i + 1}: ${c.city}, ${c.country} — ${c.topic}]\n${c.text}`)
      .join("\n\n");

    const weatherLine = weather
      ? `\n\nLIVE WEATHER RIGHT NOW in ${weather.city}: ${weather.tempC}°C (feels like ${weather.feelsLikeC}°C), ${weather.description}, humidity ${weather.humidity}%.`
      : "";

    const conversationContext = history.length
      ? history
          .map(
            (item) =>
              `Student: ${item.question || ""}\nAdvisor: ${item.answer || ""}`
          )
          .join("\n\n")
      : "(no previous conversation)";

    const prompt = `You are GradBridge's destination advisor for Bangladeshi students planning to study abroad.

Answer the student's current question using ONLY the retrieved context below.

Rules:
- The conversation history may help you understand references such as "it", "there", "that place", "what about rent?", or other follow-up wording.
- Conversation history is ONLY for understanding what the student means.
- Factual claims must still come from the retrieved context or live weather.
- If the retrieved context doesn't contain the answer, say honestly that your guide doesn't cover it yet and suggest asking a country ambassador — DO NOT invent facts.
- Be specific and practical; write 1 short paragraph or a few bullet points, not an essay.
- If live weather is provided and relevant, weave it in naturally.
- Answer in the same language the student asked in (English or Bangla).

RECENT CONVERSATION:
${conversationContext}

RETRIEVED CONTEXT:
${context || "(no relevant guide sections found)"}${weatherLine}

CURRENT STUDENT QUESTION:
${question}`;

    // 4. GENERATE
    const answer = await generateText(prompt);

    res.json({
      success: true,
      answer,
      retrieval, // "atlas-vector-search" or "in-memory-cosine" — proof of path
      sources: scored.map((c) => ({
        city: c.city,
        country: c.country,
        topic: c.topic,
        similarity: Math.round(c.score * 100) / 100,
      })),
      weather,
    });
  } catch (err) {
    next(err);
  }
};

// ---------- AI Visa & Document Checklist Generator ----------
// Spec (Module 2 #4): personalized checklist from nationality (Bangladeshi),
// target country, and program type + reminder draft content.

const visaCache = new Map();
const VISA_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // visa rules change slowly

const visaSchema = {
  type: "object",
  properties: {
    visaType: { type: "string", description: "official visa name, e.g. Canada Study Permit (SDS)" },
    processingTimeWeeks: { type: "string", description: "typical range, e.g. '4-8'" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          document: { type: "string" },
          category: {
            type: "string",
            enum: ["identity", "academic", "financial", "medical", "visa-forms"],
          },
          details: { type: "string", description: "one sentence: what exactly, from where" },
          urgency: {
            type: "string",
            enum: ["start-now", "before-applying", "after-admission"],
            description: "start-now = takes weeks (police clearance, IELTS); after-admission = needs the offer letter",
          },
        },
        required: ["document", "category", "details", "urgency"],
      },
    },
    reminderDraft: {
      type: "string",
      description: "a short friendly reminder message we can email the student as deadlines approach",
    },
    tips: { type: "array", items: { type: "string" }, description: "2-3 Bangladesh-specific tips" },
  },
  required: ["visaType", "processingTimeWeeks", "items", "reminderDraft", "tips"],
};

// POST /api/ai/visa-checklist   body: { country, degreeLevel }
export const generateVisaChecklist = async (req, res, next) => {
  try {
    const country = (req.body.country || "").trim();
    const degreeLevel = ["Masters", "PhD"].includes(req.body.degreeLevel)
      ? req.body.degreeLevel
      : "Masters";
    if (!country) {
      return res.status(400).json({ success: false, message: "Please provide a target country." });
    }

    const key = `${country}|${degreeLevel}`.toLowerCase();
    const hit = visaCache.get(key);
    if (hit && hit.expires > Date.now()) {
      return res.json({ success: true, cached: true, ...hit.data });
    }

    const prompt = `You are a study-visa advisor for BANGLADESHI students.

Build the complete document checklist for a Bangladeshi citizen applying for a
student visa to study a ${degreeLevel} in ${country}.

Rules:
- Use the correct current visa name and typical processing time for Bangladeshi applicants.
- Include Bangladesh-specific documents where relevant (police clearance from
  Bangladesh Police, notarized bank solvency certificates, sponsor affidavits).
- urgency "start-now" for anything that takes weeks to obtain in Bangladesh.
- reminderDraft: a short, friendly reminder message (2-3 sentences) addressed to
  the student about upcoming deadlines, with a placeholder {DEADLINE_DATE}.
- tips: practical, Bangladesh-specific (embassy/VFS location, common rejection reasons).`;

    const checklist = await generateJSON(prompt, visaSchema);

    const data = { input: { country, degreeLevel, nationality: "Bangladeshi" }, ...checklist };
    visaCache.set(key, { data, expires: Date.now() + VISA_CACHE_TTL_MS });

    res.json({ success: true, cached: false, ...data });
  } catch (err) {
    next(err);
  }
};

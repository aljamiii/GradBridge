// SERVICE: one shared wrapper around the Gemini API.
// Every AI feature (cost predictor, eligibility, RAG advisor...) uses this
// instead of talking to the SDK directly — if Google changes something,
// we fix it in exactly one file.
import { GoogleGenAI } from "@google/genai";

// Free-tier friendly default; override with GEMINI_MODEL in .env if needed.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";
// Tried when the primary model is overloaded (503), rate-limited (429) or
// too slow. Free-tier capacity varies by model, so a second model keeps every
// AI feature working during demand spikes. Set to "none" to disable.
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || "gemini-2.5-flash";
// Last resort: a "lite" model with its own, larger free quota. Answers are a
// little plainer, but the feature keeps working when both models above are
// out of quota or overloaded. Set to "none" to disable.
const LAST_RESORT_MODEL = process.env.GEMINI_LAST_RESORT_MODEL || "gemini-3.5-flash-lite";
// An overloaded model can take a minute just to say 503 — give up sooner.
const CALL_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 25_000;

let client = null;
const getClient = () => {
  if (!process.env.GEMINI_API_KEY) {
    const err = new Error(
      "GEMINI_API_KEY is missing in server/.env — get a free key at https://aistudio.google.com/apikey"
    );
    err.statusCode = 503;
    throw err;
  }
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
};

// Circuit breaker: once a model fails with a capacity error, skip it for a
// couple of minutes instead of making every request wait for it to time out.
const COOLDOWN_MS = 2 * 60 * 1000;
const coolingUntil = new Map(); // model → timestamp

const models = () => {
  const all = [MODEL, FALLBACK_MODEL, LAST_RESORT_MODEL].filter((m, i, list) => m && m !== "none" && list.indexOf(m) === i);
  const ready = all.filter((m) => (coolingUntil.get(m) ?? 0) < Date.now());
  return ready.length ? ready : all; // everything cooling → try them all anyway
};

// Worth trying another model for: capacity, quota and timeouts. Not for bad
// requests — those would fail on every model.
const isTransient = (err) => {
  const status = err?.status ?? err?.code;
  return status === 429 || status === 503 || status === 500 || err?.name === "AbortError" || err?.name === "TimeoutError";
};

// generateContent with model fallback + per-call timeout.
// Returns the SDK response with `.modelUsed` attached so callers can report it.
async function generate({ contents, config = {}, only }) {
  let lastErr;
  for (const model of only ? [only] : models()) {
    try {
      const response = await getClient().models.generateContent({
        model,
        contents,
        config: { ...config, abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS) },
      });
      response.modelUsed = model;
      return response;
    } catch (err) {
      lastErr = err;
      if (!isTransient(err)) break;
      coolingUntil.set(model, Date.now() + COOLDOWN_MS);
      console.warn(`[gemini] ${model} unavailable (${err.status ?? err.name}) — trying next model`);
    }
  }
  throw lastErr;
}

// Ask Gemini a question, get plain text back.
export async function generateText(prompt) {
  const response = await generate({ contents: prompt });
  return response.text;
}

// Ask Gemini for STRUCTURED data: returns parsed JSON matching your schema.
// JSON mode means no "Sure! Here's your JSON:" chatter to clean up.
export async function generateJSON(prompt, schema) {
  const response = await generate({
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      // Deterministic output: same input → same fields. Matters for the
      // scraper's duplicate detection (paraphrased titles break fingerprints).
      temperature: 0,
      ...(schema ? { responseSchema: schema } : {}),
    },
  });
  return JSON.parse(response.text);
}

// ---- Embeddings (for RAG) ----
// Turns text into a vector of numbers where similar meanings sit close
// together. 768 dimensions is plenty for our knowledge base and keeps
// documents small.
const EMBED_MODEL = process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";
const EMBED_DIMS = 768;

export async function embedText(text) {
  const response = await getClient().models.embedContent({
    model: EMBED_MODEL,
    contents: text,
    config: { outputDimensionality: EMBED_DIMS, abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS) },
  });
  return response.embeddings[0].values;
}

// ---- Function calling (for the Decision Report agent) ----
// One model turn with tools attached. The caller owns the loop: it runs the
// returned functionCalls and appends the results to `contents`.
// Free-tier quotas are per-minute, so a 429 on every model waits and retries
// rather than failing the whole report.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function patiently(fn, attempts = 2) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i >= attempts || !isTransient(err)) throw err;
      await sleep(5000 * i);
    }
  }
}

// Pass `model` (the previous turn's response.modelUsed) to keep a multi-turn
// tool conversation on one model — tool-call history doesn't move between models.
export function generateWithTools({ contents, tools, systemInstruction, model }) {
  return patiently(() =>
    generate({
      only: model,
      contents,
      config: {
        systemInstruction,
        temperature: 0,
        tools: [{
          functionDeclarations: tools.map((t) => ({
            name: t.name,
            description: t.description,
            parametersJsonSchema: t.parameters,
          })),
        }],
      },
    })
  );
}

// generateJSON with the same rate-limit patience, for long multi-call jobs.
export function generateJSONPatient(prompt, schema) {
  return patiently(() => generateJSON(prompt, schema));
}

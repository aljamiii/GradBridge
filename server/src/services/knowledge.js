// SERVICE: read access to the curated destination knowledge base (the RAG
// corpus) for the Decision Report agent and the MCP server.
//
// Two ways in:
//   lifeInCountry(country)  — every chunk for that country's cities, grouped by
//                              topic. No model call: the corpus is small and
//                              curated, so a report can show all of it.
//   searchCorpus(question)  — semantic retrieval: embed the question, rank by
//                              Atlas Vector Search, in-memory cosine fallback.
import KnowledgeChunk from "../models/KnowledgeChunk.js";
import { embedText } from "./gemini.js";
import destinations from "../data/destinations.js";

const VECTOR_INDEX = "knowledge_vector_index";
const MIN_SIMILARITY = 0.45;

let cached = null;
let expires = 0;
async function allChunks() {
  if (cached && expires > Date.now()) return cached;
  cached = await KnowledgeChunk.find({}).lean();
  expires = Date.now() + 10 * 60 * 1000;
  return cached;
}

const cosine = (a, b) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
};

const same = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();

// Corpus passages + editorial destination ratings (0-100) for one country.
export async function lifeInCountry(country) {
  const chunks = (await allChunks()).filter((c) => same(c.country, country));
  const ratings = destinations.filter((d) => same(d.country, country));
  const avg = (k) =>
    ratings.length ? Math.round(ratings.reduce((s, d) => s + d[k], 0) / ratings.length) : null;

  return {
    country,
    citiesCovered: [...new Set(chunks.map((c) => c.city))],
    passages: chunks.map((c) => ({ city: c.city, topic: c.topic, text: c.text })),
    ratings: ratings.length
      ? {
          cities: ratings.map((d) => d.city),
          affordability: avg("affordability"),
          warmth: avg("warmth"),
          community: avg("community"),
          safety: avg("safety"),
          source: "GradBridge editorial ratings (data/destinations.js), 0-100",
        }
      : null,
    coverage: chunks.length ? "corpus" : ratings.length ? "ratings-only" : "none",
  };
}

// Semantic search over the whole corpus. Returns passages + which path ran.
export async function searchCorpus(question, { limit = 4 } = {}) {
  const qVector = await embedText(question);
  try {
    const results = await KnowledgeChunk.aggregate([
      {
        $vectorSearch: {
          index: VECTOR_INDEX,
          path: "embedding",
          queryVector: qVector,
          numCandidates: 100,
          limit,
        },
      },
      { $project: { city: 1, country: 1, topic: 1, text: 1, score: { $meta: "vectorSearchScore" } } },
    ]);
    if (results.length) {
      return {
        retrieval: "atlas-vector-search",
        passages: results
          .map((c) => ({ city: c.city, country: c.country, topic: c.topic, text: c.text, similarity: +(c.score * 2 - 1).toFixed(3) }))
          .filter((c) => c.similarity >= MIN_SIMILARITY),
      };
    }
  } catch {
    // Non-Atlas MongoDB or missing index → fall through to the in-memory scan.
  }
  return {
    retrieval: "in-memory-cosine",
    passages: (await allChunks())
      .map((c) => ({ city: c.city, country: c.country, topic: c.topic, text: c.text, similarity: +cosine(qVector, c.embedding).toFixed(3) }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit)
      .filter((c) => c.similarity >= MIN_SIMILARITY),
  };
}

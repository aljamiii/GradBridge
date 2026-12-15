// SERVICE: search-as-you-type suggestions for universities and places.
//
// 1. Our own campus list (data/campuses.js), matched in memory: ignores
//    capital letters, accents and punctuation, accepts prefixes ("univ tor")
//    and tolerates typos ("univeristy of toronot").
// 2. Photon (photon.komoot.io): free OpenStreetMap search built for
//    autocomplete, also typo-tolerant. Covers every other campus or address.
//    (Nominatim's usage policy forbids autocomplete, so it isn't used here.)
import { CAMPUSES } from "../data/campuses.js";

const USER_AGENT = "GradBridge/1.0 (study-abroad student tool)";

// "Technische Universität München" → "technische universitat munchen"
export const normalize = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Common short forms students type.
const EXPAND = { uni: "university", univ: "university", universiti: "university", tech: "technology", inst: "institute", st: "saint" };
const tokens = (s) => normalize(s).split(" ").filter(Boolean).map((t) => EXPAND[t] ?? t);

function levenshtein(a, b) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

// How well one typed word matches one word of a name, 0..1.
function wordScore(typed, word) {
  if (word === typed) return 1;
  if (typed.length >= 2 && word.startsWith(typed)) return 0.92; // still typing
  if (typed.length < 3) return 0;
  // Typo tolerance: compare against the same-length start of the word too,
  // so "univeri" (unfinished + typo) still matches "university".
  const head = word.slice(0, typed.length);
  const dist = Math.min(levenshtein(typed, word), levenshtein(typed, head));
  const allowed = typed.length <= 4 ? 1 : typed.length <= 8 ? 2 : 3;
  return dist <= allowed ? 0.85 - 0.15 * dist : 0;
}

// Average of each typed word's best match among the name's words.
// Small words ("of", "the") count for less.
function matchScore(query, candidateText) {
  const q = tokens(query);
  const words = tokens(candidateText);
  if (!q.length || !words.length) return 0;
  let total = 0, weight = 0;
  for (const t of q) {
    const w = ["of", "the", "and", "at", "de", "in"].includes(t) ? 0.3 : 1;
    total += w * Math.max(...words.map((word) => wordScore(t, word)));
    weight += w;
  }
  return total / weight;
}

function suggestLocal(query, limit) {
  // One-word queries ("tum") need a closer match, or typo tolerance makes noise.
  const minScore = tokens(query).length === 1 ? 0.75 : 0.6;
  return CAMPUSES.map((c) => {
    // Name, aliases, city and country together: "tu munchen" matches through
    // the alias "TU Munich" and the German name "Technische Universität München".
    const text = [c.name, ...(c.aka ?? []), c.city, c.country].join(" ");
    return { c, score: matchScore(query, text) };
  })
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ c, score }) => ({
      name: c.name,
      city: c.city,
      country: c.country,
      lat: c.lat,
      lng: c.lng,
      label: `${c.name}, ${c.city}, ${c.country}`,
      score: Math.round(score * 100) / 100,
      source: "campus-list",
    }));
}

// Photon results worth suggesting: campuses, places and addresses — not bus
// stops, lakes or shops that merely contain the word.
const PLACE_TYPES = new Set(["city", "town", "village", "district", "locality", "street", "house"]);
const CAMPUS_VALUES = new Set(["university", "college", "research_institute"]);

const photonCache = new Map(); // normalized query → { data, expires }

async function suggestPhoton(query, limit) {
  const key = normalize(query);
  const hit = photonCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;
  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=${limit + 10}&lang=en`,
      { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(4_000) }
    );
    if (!res.ok) return [];
    const { features = [] } = await res.json();
    const data = features
      .filter((f) => CAMPUS_VALUES.has(f.properties?.osm_value) || PLACE_TYPES.has(f.properties?.type))
      .map((f) => {
        const p = f.properties;
        const city = p.city || (p.type === "city" ? "" : p.county) || "";
        const parts = [p.name || p.street, city && city !== p.name ? city : "", p.country].filter(Boolean);
        return {
          name: p.name || p.street || "",
          city,
          country: p.country ?? "",
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0],
          label: parts.join(", "),
          source: "openstreetmap",
        };
      })
      .filter((s) => s.name)
      .slice(0, limit);
    if (photonCache.size > 1000) photonCache.clear();
    photonCache.set(key, { data, expires: Date.now() + 24 * 60 * 60 * 1000 });
    return data;
  } catch {
    return []; // suggestions are a convenience — never fail the request
  }
}

// Best suggestions for what the student has typed so far.
export async function suggestPlaces(query, limit = 6) {
  const q = String(query ?? "").trim().slice(0, 120);
  if (normalize(q).length < 2) return [];
  const local = suggestLocal(q, limit);
  // A strong match on our own list is enough; otherwise ask Photon too.
  let remote = local[0]?.score >= 0.9 && local.length >= 3 ? [] : await suggestPhoton(q, limit);
  // Under a good match from our own list, keep only OpenStreetMap results that
  // also resemble what was typed (drops loose look-alikes from other countries).
  if (local.length) remote = remote.filter((s) => matchScore(q, s.label) >= 0.6);
  const seen = new Set();
  return [...local, ...remote]
    .filter((s) => {
      const k = `${normalize(s.name)}|${normalize(s.country)}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, limit);
}

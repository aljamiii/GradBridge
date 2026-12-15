// SERVICE: free geocoding via OpenStreetMap's Nominatim.
// Usage policy: identify yourself with a User-Agent and max 1 request/sec,
// and no search-as-you-type (suggestions use Photon instead, see
// placeSuggest.js). Every call goes through nominatimFetch(), which spaces
// requests out, and results are cached.

const USER_AGENT = "GradBridge/1.0 (study-abroad student tool)";
const cache = new Map(); // query → { lat, lng } | null

// One Nominatim request at a time, at least 1.1 s apart, across the server.
let queue = Promise.resolve();
let lastCall = 0;
export function nominatimFetch(path) {
  const run = async () => {
    const wait = lastCall + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    const res = await fetch(`https://nominatim.openstreetmap.org${path}`, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`Nominatim responded ${res.status}`);
    return res.json();
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

export async function geocode(query) {
  if (!query?.trim()) return null;

  // Case and extra spaces don't matter: "kyoto university" = "Kyoto  University".
  const key = query.trim().replace(/\s+/g, " ").toLowerCase();
  if (cache.has(key)) return cache.get(key);

  try {
    const results = await nominatimFetch(`/search?format=json&limit=1&q=${encodeURIComponent(key)}`);
    const hit = results?.[0]
      ? { lat: Number(results[0].lat), lng: Number(results[0].lon) }
      : null;
    cache.set(key, hit);
    return hit;
  } catch {
    return null; // fail-soft: profile saves fine, pin just won't plot yet
  }
}

// Try the most specific query first, then fall back to the city.
export async function geocodePlace({ university, city, country }) {
  return (
    (await geocode([university, city, country].filter(Boolean).join(", "))) ??
    (await geocode([city, country].filter(Boolean).join(", ")))
  );
}

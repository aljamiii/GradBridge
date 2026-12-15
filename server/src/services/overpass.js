// SERVICE: nearby points of interest from OpenStreetMap (free, no key).
// Finds what a Bangladeshi student needs on day one: mosques, halal food,
// hospitals, and transit stops around campus.
//
// Primary source: the Overpass API (one rich query). The public Overpass
// servers are often overloaded or down, so if every one fails we fall back
// to Nominatim keyword searches inside a box around campus — fewer results,
// but the student still gets an answer instead of an error.
import { nominatimFetch } from "./geocode.js";

// Public Overpass instances — if the first is busy (it often is), try the next.
const OVERPASS_INSTANCES = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

// Straight-line distance between two coordinates, in km (haversine formula).
export const distanceKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Decide which of our categories an OSM element belongs to.
const categorize = (tags) => {
  if (tags.amenity === "place_of_worship" && tags.religion === "muslim") return "mosques";
  if (/yes|only/.test(tags["diet:halal"] ?? "")) return "halal";
  if (tags.amenity === "hospital") return "hospitals";
  if (tags.public_transport === "station" || tags.railway === "station" || tags.highway === "bus_stop")
    return "transit";
  return null;
};

const CATEGORY_LIMIT = 8; // closest N per category

// Returns { places, source }. Throws only if BOTH sources fail.
export async function findNearbyEssentials(lat, lng) {
  try {
    return { places: await viaOverpass(lat, lng), source: "overpass" };
  } catch (err) {
    console.error("[survival] Overpass unavailable, using Nominatim fallback:", err.message);
    return { places: await viaNominatim(lat, lng), source: "nominatim" };
  }
}

async function viaOverpass(lat, lng) {
  // One combined query: 3km for mosques/halal/hospitals, 1.2km for transit
  // (cities have hundreds of bus stops — only very nearby ones matter).
  const query = `
[out:json][timeout:25];
(
  nwr(around:3000,${lat},${lng})["amenity"="place_of_worship"]["religion"="muslim"];
  nwr(around:3000,${lat},${lng})["diet:halal"~"yes|only"];
  nwr(around:3000,${lat},${lng})["amenity"="hospital"];
  nwr(around:1200,${lat},${lng})["public_transport"="station"];
  nwr(around:1200,${lat},${lng})["railway"="station"];
  nwr(around:800,${lat},${lng})["highway"="bus_stop"];
);
out center 250;`;

  let data = null;
  let lastStatus = null;
  for (const instance of OVERPASS_INSTANCES) {
    try {
      const res = await fetch(instance, {
        method: "POST",
        headers: {
          // Overpass blocks anonymous default agents — identify ourselves.
          "User-Agent": "GradBridge/1.0 (university course project)",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(15_000),
      });
      // Broken instances answer 200 with an HTML/XML error page, so only
      // accept a body that really parses as Overpass JSON.
      const parsed = res.ok ? await res.json().catch(() => null) : null;
      if (parsed?.elements) {
        data = parsed;
        break;
      }
      lastStatus = res.ok ? "non-JSON reply" : res.status;
    } catch {
      lastStatus = "timeout";
    }
  }
  if (!data) throw new Error(`All Overpass instances busy (last: ${lastStatus})`);

  const results = { mosques: [], halal: [], hospitals: [], transit: [] };

  for (const el of data.elements ?? []) {
    const tags = el.tags ?? {};
    const category = categorize(tags);
    if (!category) continue;

    // Nodes carry lat/lon directly; ways/relations carry a computed "center".
    const pLat = el.lat ?? el.center?.lat;
    const pLng = el.lon ?? el.center?.lon;
    if (pLat == null) continue;

    results[category].push({
      name: tags.name || tags["name:en"] || "(unnamed)",
      lat: pLat,
      lng: pLng,
      distanceKm: Math.round(distanceKm(lat, lng, pLat, pLng) * 100) / 100,
      detail:
        tags["addr:street"] ||
        tags.cuisine?.replaceAll(";", ", ") ||
        tags.operator ||
        "",
    });
  }

  return tidy(results);
}

// Sort each category by distance (spec), dedupe by name, cap the list.
function tidy(results) {
  for (const key of Object.keys(results)) {
    const seen = new Set();
    results[key] = results[key]
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .filter((p) => {
        const k = p.name.toLowerCase();
        if (p.name !== "(unnamed)" && seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, CATEGORY_LIMIT);
  }

  return results;
}

// ---------- Fallback: Nominatim keyword search around campus ----------
// One request per category, spaced 1.1 s apart by nominatimFetch (usage policy).
const FALLBACK = [
  { key: "mosques", q: "mosque", radiusKm: 3, keep: (x) => x.type === "place_of_worship" || /mosque|masjid|islamic/i.test(x.name) },
  { key: "halal", q: "halal", radiusKm: 3, keep: () => true },
  { key: "hospitals", q: "hospital", radiusKm: 3, keep: (x) => ["hospital", "clinic"].includes(x.type) },
  { key: "transit", q: "station", radiusKm: 2.5, keep: (x) => ["railway", "public_transport"].includes(x.category) || x.type === "station" },
];

async function viaNominatim(lat, lng) {
  const results = { mosques: [], halal: [], hospitals: [], transit: [] };
  let anySucceeded = false;
  for (const { key, q, radiusKm, keep } of FALLBACK) {
    const dLat = radiusKm / 111;
    const dLng = radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
    const viewbox = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].join(",");
    try {
      const rows = await nominatimFetch(
        `/search?format=jsonv2&limit=15&bounded=1&viewbox=${viewbox}&q=${encodeURIComponent(q)}`
      );
      anySucceeded = true;
      for (const x of rows) {
        // No name in OpenStreetMap: say what it is, not the street it's on.
        const name = x.name || `Unnamed ${String(x.type || q).replace(/_/g, " ")}`;
        if (!keep({ ...x, name })) continue;
        const pLat = Number(x.lat), pLng = Number(x.lon);
        const d = distanceKm(lat, lng, pLat, pLng);
        if (d > radiusKm) continue;
        results[key].push({
          name,
          lat: pLat,
          lng: pLng,
          distanceKm: Math.round(d * 100) / 100,
          detail: x.display_name?.split(",").slice(1, 3).join(",").trim() ?? "",
        });
      }
    } catch {
      /* one category failing shouldn't sink the others */
    }
  }
  if (!anySucceeded) throw new Error("Both Overpass and Nominatim are unavailable");
  return tidy(results);
}

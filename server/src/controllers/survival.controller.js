// CONTROLLER: Housing & Survival Guide (Module 1 #4).
// Given a university address → nearby mosques, halal food, hospitals,
// and transit stops, sorted by distance.
import { geocode } from "../services/geocode.js";
import { findNearbyEssentials } from "../services/overpass.js";
import { suggestPlaces, normalize } from "../services/placeSuggest.js";
import PoiCache from "../models/PoiCache.js";

const DAY = 24 * 60 * 60 * 1000;
// Overpass results are complete: keep a month. Fallback results are partial:
// keep 3 days, then try Overpass again.
const TTL = { overpass: 30 * DAY, nominatim: 3 * DAY };

const validCoord = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

// GET /api/survival-guide/suggest?q=kyoto univ
// Search-as-you-type: tolerant of capital letters and typos.
export const suggest = async (req, res, next) => {
  try {
    const suggestions = await suggestPlaces(req.query.q, 6);
    res.json({ success: true, suggestions });
  } catch (err) {
    next(err);
  }
};

// GET /api/survival-guide?q=University of Toronto
//     /api/survival-guide?q=Kyoto University&lat=35.02&lng=135.78  (picked suggestion)
export const getSurvivalGuide = async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim().replace(/\s+/g, " ").slice(0, 200);
    let label = q;
    let correctedFrom = null;
    let coords = null;

    // A picked suggestion already carries coordinates: no geocoding needed.
    const lat = Number(req.query.lat), lng = Number(req.query.lng);
    if (req.query.lat != null && validCoord(lat, lng)) coords = { lat, lng };

    let suggestions = null;
    if (!coords) {
      if (q.length < 3) {
        return res.status(400).json({ success: false, message: "Enter a university name or address." });
      }
      // 1) A close match on our own campus list wins: it fixes typos and
      //    capital letters, and gives the official name and main campus.
      suggestions = await suggestPlaces(q, 5);
      const top = suggestions[0];
      if (top?.source === "campus-list" && top.score >= 0.75) {
        coords = { lat: top.lat, lng: top.lng };
        label = top.label;
        if (!normalize(q).includes(normalize(top.name))) correctedFrom = q;
        res.locals.alternatives = suggestions.slice(1);
      } else {
        // 2) Otherwise geocode exactly what was typed (addresses, other campuses).
        coords = await geocode(q);
      }
    }

    // 3) Still not found (often a misspelling): use the closest suggestion,
    //    and say so, like a search engine's "showing results for".
    if (!coords) {
      suggestions ??= await suggestPlaces(q, 5);
      if (!suggestions.length) {
        return res.status(404).json({
          success: false,
          message: `Couldn't find "${q}". Check the spelling, or add the city (e.g., "University of Toronto, Canada").`,
          suggestions: [],
        });
      }
      const best = suggestions[0];
      coords = { lat: best.lat, lng: best.lng };
      correctedFrom = q;
      label = best.label;
      res.locals.alternatives = suggestions.slice(1);
    }

    // Round coordinates so tiny geocode differences share one cache entry.
    const key = `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;
    const cached = await PoiCache.findOne({ key }).lean().catch(() => null);
    let places, source, fromCache = false;
    if (cached) {
      ({ places, source } = cached);
      fromCache = true;
    } else {
      try {
        ({ places, source } = await findNearbyEssentials(coords.lat, coords.lng));
      } catch {
        return res.status(503).json({
          success: false,
          message: "The free map services we use (OpenStreetMap) are overloaded right now. Please try again in a few minutes.",
          center: coords,
        });
      }
      await PoiCache.updateOne(
        { key },
        { key, places, source, expiresAt: new Date(Date.now() + TTL[source]) },
        { upsert: true }
      ).catch(() => {}); // caching is best-effort
    }

    res.json({
      success: true,
      cached: fromCache,
      query: label,
      correctedFrom,
      alternatives: res.locals.alternatives ?? [],
      center: coords,
      places,
      source,
    });
  } catch (err) {
    next(err);
  }
};

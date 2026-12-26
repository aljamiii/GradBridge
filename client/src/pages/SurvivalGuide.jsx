import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api } from "../lib/api";
import { PageHeader } from "../components/ui";
import ScenePhoto from "../components/ScenePhoto";

const CATEGORIES = {
  mosques: { label: "Mosques", emoji: "🕌", photo: "mosque", color: "#16a34a" },
  halal: { label: "Halal Food & Groceries", emoji: "🥘", photo: "biryani", color: "#ea580c" },
  hospitals: { label: "Hospitals", emoji: "🏥", photo: "hospital", color: "#dc2626" },
  transit: { label: "Transit Stops", emoji: "🚇", photo: "tram", color: "#2563eb" },
};

const dot = (color) =>
  L.divIcon({
    className: "",
    html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};
      border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,.5)"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });

const campusIcon = L.divIcon({
  className: "",
  html: `<div style="font-size:26px;line-height:1;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))">🎓</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

// Same green teardrop as the Network Map — "a GradBridge person lives here".
const studentPin = L.divIcon({
  className: "",
  html: `<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
    background:#16a34a;border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 22],
  popupAnchor: [0, -20],
});

export default function SurvivalGuide() {
  const [q, setQ] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const mapDivRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null); // group holding amenity markers
  const studentLayerRef = useRef(null); // group holding nearby-student pins

  // Create the map once.
  useEffect(() => {
    if (mapRef.current || !mapDivRef.current) return;
    const map = L.map(mapDivRef.current).setView([23.78, 90.4], 3); // Dhaka-ish start
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    studentLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
  }, []);

  // Redraw markers whenever a new result arrives.
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer || !result) return;

    layer.clearLayers();

    L.marker([result.center.lat, result.center.lng], { icon: campusIcon })
      .addTo(layer)
      .bindPopup(`<strong>${result.query}</strong><br/>your campus`);

    const bounds = [[result.center.lat, result.center.lng]];
    for (const [key, cat] of Object.entries(CATEGORIES)) {
      for (const p of result.places[key] ?? []) {
        L.marker([p.lat, p.lng], { icon: dot(cat.color) })
          .addTo(layer)
          .bindPopup(
            `${cat.emoji} <strong>${p.name}</strong><br/>${p.distanceKm} km away${
              p.detail ? `<br/>${p.detail}` : ""
            }`
          );
        bounds.push([p.lat, p.lng]);
      }
    }

    // Re-measure the container before zooming — cures white/unrendered tiles
    // if anything about the layout shifted since the map was created.
    map.invalidateSize();
    map.fitBounds(L.latLngBounds(bounds).pad(0.15), { maxZoom: 15 });
  }, [result]);

  // ---- Search-as-you-type suggestions (typo- and case-tolerant, server side) ----
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const suggestAbort = useRef(null);
  const skipSuggest = useRef(false); // don't re-open the list after picking

  useEffect(() => {
    if (skipSuggest.current) { skipSuggest.current = false; return; }
    const text = q.trim();
    if (text.length < 2) { setSuggestions([]); return; }
    const t = setTimeout(() => {
      suggestAbort.current?.abort();
      const ctrl = new AbortController();
      suggestAbort.current = ctrl;
      api(`/api/survival-guide/suggest?q=${encodeURIComponent(text)}`, { signal: ctrl.signal })
        .then((d) => { setSuggestions(d.suggestions ?? []); setActive(-1); setOpen(true); })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  // place: a picked suggestion (has coordinates) or null to search the typed text.
  const search = async (e, preset, place = null) => {
    e?.preventDefault();
    const query = (place?.label ?? preset ?? q).trim();
    if (!query) return;
    setOpen(false);
    suggestAbort.current?.abort();
    setLoading(true);
    setError("");
    try {
      const coords = place ? `&lat=${place.lat}&lng=${place.lng}` : "";
      const data = await api(`/api/survival-guide?q=${encodeURIComponent(query)}${coords}`);
      setResult(data);
      skipSuggest.current = true;
      setQ(data.query); // show the corrected, properly capitalised name
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const pick = (s) => {
    skipSuggest.current = true;
    setQ(s.label);
    search(null, null, s);
  };

  const onKeyDown = (e) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % suggestions.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1)); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(suggestions[active]); }
    else if (e.key === "Escape") setOpen(false);
  };

  // Deep link from the Network Map: /survival-guide?q=… auto-runs the search.
  const [searchParams] = useSearchParams();
  useEffect(() => {
    const qp = searchParams.get("q");
    if (qp) {
      setQ(qp);
      search(null, qp);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cross-link back: ask the network map's geospatial endpoint which
  // GradBridge students live near this campus (server-side $geoNear —
  // matched by distance, not name, and it excludes the current user).
  const [nearby, setNearby] = useState([]);
  useEffect(() => {
    if (!result) return;
    setNearby([]);
    api(
      `/api/users/network-map/nearby?lat=${result.center.lat}&lng=${result.center.lng}&radiusKm=10`
    )
      .then((d) => setNearby(d.students ?? []))
      .catch(() => {}); // enrichment only — never block the guide itself
  }, [result]);

  // Plot the nearby students on the map with the Network Map's green pin,
  // so "your people" appear right next to the mosques and halal shops.
  useEffect(() => {
    const layer = studentLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    for (const s of nearby) {
      if (s.lat == null || s.lng == null) continue;
      L.marker([s.lat, s.lng], { icon: studentPin })
        .addTo(layer)
        .bindPopup(
          `<strong>${s.name}</strong><br/>
           ${s.degreeLevel ?? "Student"}${s.subject ? ` in ${s.subject}` : ""}<br/>
           🎓 ${s.university ?? "—"}<br/>
           ~${s.distanceKm} km from campus`
        );
    }
  }, [nearby]);

  // One-click shortcut using the student's saved favorites.
  const [favorites, setFavorites] = useState([]);
  useEffect(() => {
    api("/api/favorites").then((d) => setFavorites(d.favorites)).catch(() => {});
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        art="survival"
        title="Housing &amp; Survival Guide"
        description={
          <>
            Everything you need near campus before you even land: mosques, halal food,
            hospitals, and transit — sorted by distance.
          </>
        }
      />

      <form onSubmit={search} className="relative z-[1100] mt-5 flex flex-wrap gap-2">
        <div className="relative min-w-64 flex-1">
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKeyDown}
            onFocus={() => suggestions.length && setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            role="combobox" aria-expanded={open && suggestions.length > 0} aria-controls="place-suggestions"
            aria-autocomplete="list" aria-activedescendant={active >= 0 ? `place-sug-${active}` : undefined}
            aria-label="University or address to explore" autoComplete="off"
            placeholder='University or address (e.g., "University of Toronto, Canada")'
            className="w-full rounded-xl border border-white/70 bg-white/60 backdrop-blur-sm px-3.5 py-2.5 text-ink-900 placeholder-slate-400 transition-colors hover:border-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10" />
          {open && suggestions.length > 0 && (
            <ul id="place-suggestions" role="listbox"
              className="absolute left-0 right-0 top-full mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {suggestions.map((s, i) => (
                <li key={`${s.label}-${i}`} id={`place-sug-${i}`} role="option" aria-selected={i === active}
                  onMouseDown={(e) => { e.preventDefault(); pick(s); }}
                  onMouseEnter={() => setActive(i)}
                  className={`flex cursor-pointer items-baseline justify-between gap-3 px-3.5 py-2 text-sm ${i === active ? "bg-brand-50" : ""}`}>
                  <span>
                    <span className="font-medium text-ink-900">{s.name}</span>
                    <span className="text-ink-500">{[s.city, s.country].filter(Boolean).length ? ` · ${[s.city, s.country].filter(Boolean).join(", ")}` : ""}</span>
                  </span>
                  {s.source === "campus-list" && <span className="shrink-0 text-xs text-ink-400">main campus</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit" disabled={loading}
          className="rounded-xl bg-brand-600 px-5 py-2.5 font-semibold text-white shadow-[var(--shadow-brand)] transition-all hover:bg-brand-700 active:scale-[0.98] disabled:opacity-50">
          {loading ? "Searching…" : "Explore"}
        </button>
      </form>

      {loading && (
        <p className="mt-3 text-sm text-ink-500" role="status">
          Looking up places near campus… If the map service is busy this can take up to 20 seconds.
        </p>
      )}

      {favorites.length > 0 && !result && (
        <div className="mt-3 flex flex-wrap gap-2">
          {favorites.slice(0, 4).map((f) => (
            <button key={f._id} onClick={(e) => { setQ(`${f.name}, ${f.country ?? ""}`); search(e, `${f.name}, ${f.country ?? ""}`); }}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-600 hover:border-brand-400 hover:text-brand-600">
              ★ {f.name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {result?.correctedFrom && (
        <div className="mt-4 rounded-lg bg-brand-50 px-4 py-3 text-sm text-ink-700">
          Showing results for <strong>{result.query}</strong>. You typed “{result.correctedFrom}”.
          {result.alternatives?.length > 0 && (
            <span className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-ink-500">Did you mean:</span>
              {result.alternatives.slice(0, 3).map((s) => (
                <button key={s.label} type="button" onClick={() => pick(s)}
                  className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
                  {s.label}
                </button>
              ))}
            </span>
          )}
        </div>
      )}

      {result && nearby.length > 0 && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          🎓 {nearby.length} GradBridge student{nearby.length !== 1 && "s"} near this
          campus — green pin{nearby.length !== 1 && "s"} on the map.{" "}
          <Link
            to={`/network-map?country=${encodeURIComponent(nearby[0]?.country ?? "")}`}
            className="font-medium text-emerald-700 underline hover:text-emerald-900"
          >
            See their profiles on the Network Map →
          </Link>
        </div>
      )}

      {/* Fixed height: resizing a live Leaflet map leaves unrendered white
          areas unless invalidateSize() is called — simplest is not to resize. */}
      <div ref={mapDivRef}
        className="mt-5 h-[50vh] w-full rounded-xl border border-slate-200 shadow-[var(--shadow-card)]" />

      {/* Before a search: what the guide will find */}
      {!result && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Object.entries(CATEGORIES).map(([key, cat]) => (
            <ScenePhoto key={key} name={cat.photo} className="h-36 rounded-2xl shadow-[var(--shadow-card)] sm:h-44">
              <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 p-4 pb-6 text-sm font-bold text-white">{cat.label}</span>
            </ScenePhoto>
          ))}
        </div>
      )}

      {/* Category lists */}
      {result && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {Object.entries(CATEGORIES).map(([key, cat]) => {
            const items = result.places[key] ?? [];
            return (
              <div key={key} className="glass-card overflow-hidden rounded-2xl p-5 shadow-[var(--shadow-card)]">
                <ScenePhoto name={cat.photo} className="-mx-5 -mt-5 mb-4 h-32" />
                <h2 className="flex items-center gap-2 font-semibold text-ink-900">
                  <span style={{ color: cat.color }}>●</span> {cat.emoji} {cat.label}
                  <span className="ml-auto text-xs font-normal text-ink-400">
                    {items.length} found
                  </span>
                </h2>
                {items.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-400">
                    Nothing mapped within range — a country ambassador may know unlisted options.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {items.map((p, i) => (
                      <li key={`${p.name}-${i}`} className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="text-ink-700">
                          {p.name}
                          {p.detail && <span className="text-ink-400"> · {p.detail}</span>}
                        </span>
                        <span className="shrink-0 font-medium text-ink-500">{p.distanceKm} km</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {result && (
        <p className="mt-4 text-xs text-ink-400">
          Data from OpenStreetMap contributors — coverage varies by city; unlisted
          places may exist. Distances are straight-line.
          {result.source === "nominatim" && " The main map service was busy, so this is a shorter list from a backup search; it fills in fully later."}
        </p>
      )}
    </div>
  );
}

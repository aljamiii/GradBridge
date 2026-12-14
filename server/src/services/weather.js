// SERVICE: live weather from Open-Meteo (free, no API key).
// Two calls: Open-Meteo geocoding (city → coordinates), then current weather.
// FAIL-SOFT by design: if either call fails we return null and the
// destination advisor simply answers without live weather — never crash a
// whole answer over a weather chip.

const cache = new Map(); // city → { data, expires }
const TTL_MS = 30 * 60 * 1000;

// WMO weather codes → short descriptions (subset Open-Meteo returns).
const WMO = {
  0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "freezing fog",
  51: "light drizzle", 53: "drizzle", 55: "heavy drizzle",
  56: "freezing drizzle", 57: "freezing drizzle",
  61: "light rain", 63: "rain", 65: "heavy rain",
  66: "freezing rain", 67: "freezing rain",
  71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains",
  80: "rain showers", 81: "rain showers", 82: "violent rain showers",
  85: "snow showers", 86: "heavy snow showers",
  95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail",
};

export async function getWeather(city) {
  if (!city) return null;
  const key = city.toLowerCase();
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;

  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(6_000) }
    );
    const place = (await geoRes.json()).results?.[0];
    if (!place) return null;

    const params = new URLSearchParams({
      latitude: place.latitude,
      longitude: place.longitude,
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code",
    });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
      signal: AbortSignal.timeout(6_000),
    });
    const current = (await res.json()).current;
    if (!current) return null;

    const data = {
      city: place.name,
      tempC: Math.round(current.temperature_2m),
      feelsLikeC: Math.round(current.apparent_temperature),
      description: WMO[current.weather_code] ?? "",
      humidity: current.relative_humidity_2m,
      source: "Open-Meteo (live)",
    };
    cache.set(key, { data, expires: Date.now() + TTL_MS });
    return data;
  } catch {
    return null; // fail-soft
  }
}

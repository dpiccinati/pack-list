// Weather and place search from Open-Meteo (https://open-meteo.com).
// No API key needed. Their free tier is for non-commercial use; an App Store
// release would need their commercial plan or another provider.

const FORECAST_TTL = 60 * 60 * 1000;
const cache = new Map();

export async function geocode(query) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Place search failed');
  const j = await res.json();
  return (j.results || []).map((x) => ({
    name: x.name, lat: x.latitude, lon: x.longitude,
    label: [x.name, x.admin1, x.country_code || x.country].filter(Boolean).join(', '),
  }));
}

// Returns { status: 'loading' | 'ok' | 'error', days } immediately and calls
// onUpdate() once a fetch finishes.
export function getForecast(place, onUpdate) {
  const key = `${place.lat.toFixed(3)},${place.lon.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit && (hit.status === 'loading' || Date.now() - hit.at < FORECAST_TTL)) return hit;
  const entry = { status: 'loading', at: Date.now(), days: hit?.days || [] };
  cache.set(key, entry);
  const url = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
    latitude: place.lat, longitude: place.lon, timezone: 'auto', forecast_days: '16',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,snowfall_sum',
    temperature_unit: 'fahrenheit', precipitation_unit: 'inch',
  });
  fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((j) => {
    const d = j.daily || {};
    const codes = d.weather_code || d.weathercode || [];
    entry.days = (d.time || []).map((date, i) => ({
      date, code: codes[i], hi: Math.round(d.temperature_2m_max?.[i]), lo: Math.round(d.temperature_2m_min?.[i]),
      pop: d.precipitation_probability_max?.[i] ?? null, snow: d.snowfall_sum?.[i] ?? 0,
    }));
    entry.status = 'ok';
    entry.at = Date.now();
  }).catch(() => { entry.status = 'error'; entry.at = Date.now() - FORECAST_TTL + 5 * 60 * 1000; })
    .finally(() => onUpdate?.());
  return entry;
}

export function wxInfo(code) {
  if (code == null) return { label: '', icon: 'cloud' };
  if (code === 0) return { label: 'Clear', icon: 'sun' };
  if (code <= 2) return { label: 'Partly cloudy', icon: 'cloudsun' };
  if (code === 3) return { label: 'Overcast', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Fog', icon: 'fog' };
  if (code >= 71 && code <= 77) return { label: 'Snow', icon: 'snow' };
  if (code === 85 || code === 86) return { label: 'Snow showers', icon: 'snow' };
  if (code >= 95) return { label: 'Thunderstorms', icon: 'storm' };
  if (code >= 51) return { label: 'Rain', icon: 'rain' };
  return { label: '', icon: 'cloud' };
}

import { getJson } from './http.js';

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';

const str = (v) => (v === undefined || v === null ? '' : String(v).slice(0, 80));

/**
 * Look up places by name (Open-Meteo geocoding, no API key needed).
 * Returns at most `count` normalised results.
 */
export async function searchPlaces(query, { fetchImpl = fetch, count = 5, timeoutMs = 6000 } = {}) {
  const params = new URLSearchParams({ name: query, count: String(count), language: 'en', format: 'json' });
  const data = await getJson(`${GEOCODE_URL}?${params}`, {
    fetchImpl,
    timeoutMs,
    errorCode: 'GEOCODER_UNAVAILABLE',
  });
  const results = Array.isArray(data?.results) ? data.results : [];
  return results
    .filter((r) => Number.isFinite(r?.latitude) && Number.isFinite(r?.longitude))
    .slice(0, count)
    .map((r) => ({
      name: str(r.name),
      admin1: str(r.admin1),
      country: str(r.country),
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone ? str(r.timezone) : null,
    }));
}

import { getJson } from './http.js';

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';

const str = (v) => (v === undefined || v === null ? '' : String(v).slice(0, 80));

/**
 * Look up places by name using Open-Meteo geocoding.
 * Returns at most `count` normalised geographic results with coordinates.
 *
 * @param {string} query Search terms (e.g. "Delhi", "Mumbai")
 * @param {Object} [options]
 * @param {typeof fetch} [options.fetchImpl=fetch] Injectable HTTP client
 * @param {number} [options.count=5] Max results returned
 * @param {number} [options.timeoutMs=6000] Upstream timeout
 * @throws {HttpError} Throws 502 with GEOCODER_UNAVAILABLE on failure
 * @returns {Promise<Array<{ name: string, admin1: string, country: string, latitude: number, longitude: number, timezone: string|null }>>}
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

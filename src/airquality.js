import { HttpError } from './errors.js';
import { getJson } from './http.js';

const AQ_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Local "now" as YYYY-MM-DDTHH:mm using the offset the API reports for the location. */
function localNow(offsetSeconds, now) {
  return new Date(now + (Number.isFinite(offsetSeconds) ? offsetSeconds : 0) * 1000).toISOString().slice(0, 16);
}

/**
 * Normalise an Open-Meteo air-quality response into
 * `{ current, hourly, nowTime, timezone }`. Defensive on purpose: a missing `current`
 * block falls back to the hourly value for the current local hour.
 */
export function parseAirQuality(data, { now = Date.now() } = {}) {
  const times = data?.hourly?.time;
  if (!Array.isArray(times) || times.length === 0) {
    throw new HttpError(502, 'AQ_NO_DATA', 'No air-quality data is available for this location.');
  }
  const pm25s = data.hourly.pm2_5 ?? [];
  const pm10s = data.hourly.pm10 ?? [];
  const hourly = times.map((time, i) => ({ time, pm25: num(pm25s[i]), pm10: num(pm10s[i]) }));

  const nowTime = typeof data?.current?.time === 'string' ? data.current.time : localNow(data?.utc_offset_seconds, now);
  const hourKey = `${nowTime.slice(0, 13)}:00`;
  const atNow = hourly.find((h) => h.time === hourKey) ?? hourly.find((h) => h.time >= hourKey) ?? null;

  const current = {
    time: nowTime,
    pm25: num(data?.current?.pm2_5) ?? atNow?.pm25 ?? null,
    pm10: num(data?.current?.pm10) ?? atNow?.pm10 ?? null,
  };
  if (current.pm25 === null && current.pm10 === null) {
    throw new HttpError(502, 'AQ_NO_DATA', 'No air-quality data is available for this location.');
  }
  return { current, hourly, nowTime, timezone: typeof data.timezone === 'string' ? data.timezone : null };
}

export async function fetchAirQuality({ lat, lon }, { fetchImpl = fetch, timeoutMs = 8000, now = Date.now() } = {}) {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'pm10,pm2_5',
    hourly: 'pm10,pm2_5',
    forecast_days: '2',
    timezone: 'auto',
  });
  const data = await getJson(`${AQ_URL}?${params}`, { fetchImpl, timeoutMs, errorCode: 'AQ_UNAVAILABLE' });
  return parseAirQuality(data, { now });
}

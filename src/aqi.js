/**
 * Air-quality maths.
 *
 * AQI follows India's CPCB National AQI breakpoints for PM2.5 and PM10
 * (the overall AQI is the worst sub-index). This is a simplified computation that
 * treats the modelled hourly value as a 24-hour-style concentration, so it should
 * be read as an indicative index, not an official reading.
 */

const CATEGORIES = [
  { level: 0, key: 'good', max: 50 },
  { level: 1, key: 'satisfactory', max: 100 },
  { level: 2, key: 'moderate', max: 200 },
  { level: 3, key: 'poor', max: 300 },
  { level: 4, key: 'very_poor', max: 400 },
  { level: 5, key: 'severe', max: 500 },
];

// [concentrationLow, concentrationHigh, indexLow, indexHigh]
const PM25_BANDS = [
  [0, 30, 0, 50],
  [31, 60, 51, 100],
  [61, 90, 101, 200],
  [91, 120, 201, 300],
  [121, 250, 301, 400],
  [251, 380, 401, 500],
];
const PM10_BANDS = [
  [0, 50, 0, 50],
  [51, 100, 51, 100],
  [101, 250, 101, 200],
  [251, 350, 201, 300],
  [351, 430, 301, 400],
  [431, 600, 401, 500],
];

/** Berkeley Earth rule of thumb: about 22 ug/m3 of PM2.5 over 24 h is roughly one cigarette. */
export const CIGARETTE_PM25 = 22;

/**
 * Computes a piecewise linear sub-index across CPCB breakpoint bands.
 *
 * @param {number|null} value Pollutant concentration (ug/m3)
 * @param {number[][]} bands Range mapping array
 * @returns {number|null} Interpolated integer sub-index (0-500) or null if invalid
 */
export function subIndex(value, bands) {
  if (!Number.isFinite(value) || value < 0) return null;
  const v = Math.round(value);
  for (const [lo, hi, iLo, iHi] of bands) {
    if (v <= hi) return Math.round(((iHi - iLo) / (hi - lo)) * (v - lo) + iLo);
  }
  return 500;
}

export const pm25SubIndex = (v) => subIndex(v, PM25_BANDS);
export const pm10SubIndex = (v) => subIndex(v, PM10_BANDS);

export function categoryFor(aqi) {
  return CATEGORIES.find((c) => aqi <= c.max) ?? CATEGORIES[CATEGORIES.length - 1];
}

/**
 * Computes official CPCB AQI from available particulate concentrations.
 *
 * @param {{ pm25?: number|null, pm10?: number|null }} concentrations Input particle concentrations
 * @returns {{ aqi: number, level: number, category: string, dominant: 'pm25'|'pm10', subIndices: { pm25: number|null, pm10: number|null } } | null}
 */
export function computeAqi({ pm25, pm10 }) {
  const s25 = pm25SubIndex(pm25);
  const s10 = pm10SubIndex(pm10);
  if (s25 === null && s10 === null) return null;
  const aqi = Math.max(s25 ?? 0, s10 ?? 0);
  const category = categoryFor(aqi);
  return {
    aqi,
    level: category.level,
    category: category.key,
    dominant: (s25 ?? -1) >= (s10 ?? -1) ? 'pm25' : 'pm10',
    subIndices: { pm25: s25, pm10: s10 },
  };
}

export function levelForPm25(pm25) {
  const idx = pm25SubIndex(pm25);
  return idx === null ? null : categoryFor(idx).level;
}

/**
 * Translates 24-hour PM2.5 exposure into an intuitive cigarette-equivalent.
 *
 * @param {number} pm25 Average 24-hour PM2.5 concentration (ug/m3)
 * @returns {number} Equivalent cigarettes per day (rounded to 1 decimal place)
 */
export function cigarettesPerDay(pm25) {
  if (!Number.isFinite(pm25) || pm25 < 0) return 0;
  return Math.round((pm25 / CIGARETTE_PM25) * 10) / 10;
}

const floorHour = (time) => `${time.slice(0, 13)}:00`;
const hourOf = (time) => Number(time.slice(11, 13));

/** Hours from the current local hour onward, up to `horizon` entries. */
export function hoursFrom(hourly, nowTime, horizon = 24) {
  if (!Array.isArray(hourly) || hourly.length === 0) return [];
  const start = nowTime ? hourly.findIndex((h) => h.time >= floorHour(nowTime)) : 0;
  if (start < 0) return [];
  return hourly.slice(start, start + horizon);
}

export function meanPm25(hours) {
  const values = hours.map((h) => h.pm25).filter(Number.isFinite);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Cleanest daytime window (default 2 hours between 06:00 and 20:00 local time)
 * within the next `horizon` hours. Ties resolve to the earliest window.
 *
 * @param {Array<{ time: string, pm25: number|null }>} hourly Forecast records
 * @param {string} nowTime Local ISO timestamp (e.g. YYYY-MM-DDTHH:mm)
 * @param {Object} [options] Evaluation window options
 * @param {number} [options.windowHours=2] Duration of window
 * @param {number} [options.dayStart=6] Earliest permitted hour
 * @param {number} [options.dayEnd=20] Latest permitted hour
 * @param {number} [options.horizon=30] Forecast forward limit in hours
 * @returns {{ date: string, start: string, end: string, avgPm25: number } | null}
 */
export function bestWindow(hourly, nowTime, { windowHours = 2, dayStart = 6, dayEnd = 20, horizon = 30 } = {}) {
  const hours = hoursFrom(hourly, nowTime, horizon);
  let best = null;
  for (let i = 0; i + windowHours <= hours.length; i += 1) {
    const slice = hours.slice(i, i + windowHours);
    const startHour = hourOf(slice[0].time);
    const sameDay = slice.every((h) => h.time.slice(0, 10) === slice[0].time.slice(0, 10));
    if (!sameDay || startHour < dayStart || startHour + windowHours > dayEnd) continue;
    if (slice.some((h) => !Number.isFinite(h.pm25))) continue;
    const avg = meanPm25(slice);
    if (best === null || avg < best.avgPm25) {
      best = {
        date: slice[0].time.slice(0, 10),
        start: slice[0].time.slice(11, 16),
        end: `${String(startHour + windowHours).padStart(2, '0')}:00`,
        avgPm25: avg,
      };
    }
  }
  if (best) best.avgPm25 = Math.round(best.avgPm25 * 10) / 10;
  return best;
}

/**
 * Prepares the next 24 hours of particulate forecast as a compact series for charting.
 *
 * @param {Array<{ time: string, pm25: number|null }>} hourly Full hourly series
 * @param {string} nowTime Current local ISO timestamp
 * @returns {Array<{ time: string, pm25: number|null, level: number|null }>}
 */
export function forecast24(hourly, nowTime) {
  return hoursFrom(hourly, nowTime, 24).map((h) => ({
    time: h.time,
    pm25: Number.isFinite(h.pm25) ? Math.round(h.pm25 * 10) / 10 : null,
    level: Number.isFinite(h.pm25) ? levelForPm25(h.pm25) : null,
  }));
}

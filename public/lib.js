/**
 * Pure, DOM-free mathematical and geometric helpers shared by the UI and the unit tests.
 */
import { fmt } from './i18n.js';

/**
 * Geometry calculation for the 24-hour PM2.5 SVG bar chart (all numbers, no DOM).
 *
 * @param {Array<{ time: string, pm25: number|null, level?: number }>} forecast
 * @param {{ start: string, end: string, date: string }|null} best Cleanest window
 * @param {Object} [options] Dimensions
 * @returns {{ bars: Array<Object>, xTicks: Array<Object>, yTicks: Array<Object>, max: number, bestRect: Object|null, width: number, height: number }}
 */
export function barGeometry(forecast, best, { width = 720, height = 200, padL = 36, padR = 6, padT = 10, padB = 24 } = {}) {
  const n = forecast.length;
  if (n === 0) return { bars: [], xTicks: [], yTicks: [], max: 0, bestRect: null, width, height };

  const values = forecast.map((f) => (Number.isFinite(f.pm25) ? f.pm25 : 0));
  const max = Math.max(50, Math.ceil(Math.max(...values) / 50) * 50);
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slot = plotW / n;
  const barW = slot * 0.72;

  const bars = forecast.map((f, i) => {
    const h = (values[i] / max) * plotH;
    return { x: padL + i * slot + (slot - barW) / 2, y: padT + plotH - h, width: barW, height: h, level: f.level ?? 0, value: values[i], time: f.time };
  });

  const xTicks = forecast
    .map((f, i) => ({ i, label: f.time.slice(11, 13), x: padL + i * slot + slot / 2 }))
    .filter((t) => t.i % 3 === 0);

  const yTicks = [0, max / 2, max].map((v) => ({ value: v, y: padT + plotH - (v / max) * plotH }));

  let bestRect = null;
  if (best) {
    const startH = Number(best.start.slice(0, 2));
    const endH = Number(best.end.slice(0, 2));
    const idx = forecast
      .map((f, i) => ({ f, i }))
      .filter(({ f }) => f.time.slice(0, 10) === best.date && Number(f.time.slice(11, 13)) >= startH && Number(f.time.slice(11, 13)) < endH)
      .map(({ i }) => i);
    if (idx.length) {
      bestRect = { x: padL + idx[0] * slot, y: padT, width: (idx[idx.length - 1] - idx[0] + 1) * slot, height: plotH };
    }
  }
  return { bars, xTicks, yTicks, max, bestRect, width, height };
}

/**
 * Maps raw client form state into the normalized POST /api/advice payload schema.
 *
 * @param {Object} v Form field values
 * @param {'en'|'hi'|'mr'} lang Active UI language
 * @throws {Error & { key: string }} Throws localized UI error when no location or manual reading exists
 * @returns {Object} Validated API payload
 */
export function buildAdviceRequest(v, lang) {
  const manualRaw = String(v.manualPm25 ?? '').trim();
  const hasManual = manualRaw !== '';
  const query = String(v.placeQuery ?? '').trim();

  let location;
  if (v.selected && Number.isFinite(v.selected.lat) && Number.isFinite(v.selected.lon)) {
    location = { lat: v.selected.lat, lon: v.selected.lon, name: v.selected.name || '' };
  } else if (query.length >= 2) {
    location = { query };
  }
  if (!location && !hasManual) throw Object.assign(new Error('need location'), { key: 'errNeedLocation' });

  const body = {
    lang,
    profile: {
      sensitive: v.sensitive ?? [],
      commute: { mode: v.commuteMode, km: Number(v.commuteKm) || 0, days: Number(v.commuteDays) || 0 },
      cooking: v.cooking,
      heating: v.heating,
      sealing: v.sealing,
      purifier: Boolean(v.purifier),
      outdoorExercise: Boolean(v.outdoorExercise),
      wasteBurningNearby: Boolean(v.wasteBurning),
    },
  };
  if (location) body.location = location;
  if (hasManual) body.manual = { pm25: Number(manualRaw) };
  return body;
}

/**
 * Formats plain-text daily summary for sharing across family messaging platforms.
 *
 * @param {Object} advice Complete advice object
 * @param {Object} ui Localized dictionary
 * @returns {string} Multiline shareable summary
 */
export function shareText(advice, ui) {
  const place = advice.place || '';
  const lines = [fmt(ui.shareHead, { place, aqi: advice.current.aqi, cat: advice.current.categoryLabel }).replace(/\s+/g, ' ').trim()];
  advice.actions.slice(0, 3).forEach((a, i) => lines.push(`${i + 1}. ${a.title}`));
  lines.push('', advice.disclaimer);
  return lines.join('\n');
}

export const formatNumber = (n) => (Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toFixed(1));

const AQI_BOUNDS = [0, 50, 100, 200, 300, 400, 500];
const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Geometry for the semicircle AQI gauge: six coloured arcs and the needle angle in degrees.
 *
 * @param {number} aqi Air quality index (0-500)
 * @param {Object} [options] Layout parameters
 * @returns {{ segments: Array<{ level: number, d: string }>, needleAngle: number, cx: number, cy: number, r: number }}
 */
export function gaugeGeometry(aqi, { cx = 120, cy = 120, r = 100, max = 500, inset = 2 } = {}) {
  const clamp = (v) => Math.min(Math.max(Number.isFinite(v) ? v : 0, 0), max);
  const pt = (v) => {
    const theta = Math.PI * (1 - clamp(v) / max);
    return [r2(cx + r * Math.cos(theta)), r2(cy - r * Math.sin(theta))];
  };
  const segments = AQI_BOUNDS.slice(0, -1).map((from, level) => {
    const to = AQI_BOUNDS[level + 1];
    const [x1, y1] = pt(level === 0 ? from : from + inset);
    const [x2, y2] = pt(level === AQI_BOUNDS.length - 2 ? to : to - inset);
    return { level, d: `M${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}` };
  });
  return { segments, needleAngle: r2(-90 + (clamp(aqi) / max) * 180), cx, cy, r };
}

/**
 * Stroke-dash geometry for the SVG circular exposure reduction progress donut.
 *
 * @param {number} pct Percentage reduction (0-100)
 * @param {number} [r=42] Radius
 * @returns {{ r: number, circumference: number, dash: number, gap: number, pct: number }}
 */
export function donutGeometry(pct, r = 42) {
  const circumference = 2 * Math.PI * r;
  const p = Math.min(Math.max(Number.isFinite(pct) ? pct : 0, 0), 100);
  const dash = (p / 100) * circumference;
  return { r, circumference: r2(circumference), dash: r2(dash), gap: r2(circumference - dash), pct: p };
}

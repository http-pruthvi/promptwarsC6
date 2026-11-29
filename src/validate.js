import { HttpError } from './errors.js';

export const LANGS = ['en', 'hi', 'mr'];
export const COMMUTE_MODES = ['car', 'two_wheeler', 'auto_rickshaw', 'bus', 'metro', 'walk', 'cycle', 'wfh'];
export const COOKING = ['lpg', 'png', 'electric', 'biomass'];
export const HEATING = ['none', 'electric', 'biomass_coal'];
export const SEALING = ['good', 'average', 'poor'];
export const SENSITIVE = ['children', 'elderly', 'respiratory', 'pregnancy'];

const fail = (field, message) => {
  throw new HttpError(400, 'INVALID_INPUT', `${field}: ${message}`, { field });
};

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Strip control characters and angle brackets, collapse whitespace, cap length.
 * Prevents prompt injection and HTML injection.
 *
 * @param {*} value Raw user string
 * @param {number} max Maximum character length
 * @returns {string} Sanitized string
 */
export function cleanText(value, max) {
  return String(value)
    .replace(/[\u0000-\u001f\u007f<>`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function oneOf(value, list, field, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (!list.includes(value)) fail(field, `must be one of ${list.join(', ')}`);
  return value;
}

function bool(value, field, fallback = false) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'boolean') fail(field, 'must be true or false');
  return value;
}

function number(value, field, { min, max, fallback }) {
  if (value === undefined || value === null || value === '') {
    if (fallback === undefined) fail(field, 'is required');
    return fallback;
  }
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) fail(field, 'must be a number');
  if (n < min || n > max) fail(field, `must be between ${min} and ${max}`);
  return n;
}

function validateLocation(loc) {
  if (loc === undefined || loc === null) return null;
  if (!isObject(loc)) fail('location', 'must be an object');
  const hasLat = loc.lat !== undefined && loc.lat !== null && loc.lat !== '';
  const hasLon = loc.lon !== undefined && loc.lon !== null && loc.lon !== '';
  if (hasLat !== hasLon) fail('location', 'lat and lon must be provided together');
  if (hasLat) {
    return {
      lat: number(loc.lat, 'location.lat', { min: -90, max: 90 }),
      lon: number(loc.lon, 'location.lon', { min: -180, max: 180 }),
      name: loc.name ? cleanText(loc.name, 80) : '',
    };
  }
  if (loc.query !== undefined && loc.query !== null && String(loc.query).trim() !== '') {
    if (typeof loc.query !== 'string') fail('location.query', 'must be text');
    const query = cleanText(loc.query, 80);
    if (query.length < 2) fail('location.query', 'must be at least 2 characters');
    return { query };
  }
  return null;
}

function validateManual(manual) {
  if (manual === undefined || manual === null) return null;
  if (!isObject(manual)) fail('manual', 'must be an object');
  const hasPm25 = manual.pm25 !== undefined && manual.pm25 !== null && manual.pm25 !== '';
  const hasPm10 = manual.pm10 !== undefined && manual.pm10 !== null && manual.pm10 !== '';
  if (!hasPm25 && !hasPm10) return null;
  return {
    pm25: hasPm25 ? number(manual.pm25, 'manual.pm25', { min: 0, max: 1000 }) : null,
    pm10: hasPm10 ? number(manual.pm10, 'manual.pm10', { min: 0, max: 2000 }) : null,
  };
}

function validateProfile(profile) {
  if (!isObject(profile)) fail('profile', 'must be an object');
  let sensitive = [];
  if (profile.sensitive !== undefined && profile.sensitive !== null) {
    if (!Array.isArray(profile.sensitive)) fail('profile.sensitive', 'must be a list');
    for (const s of profile.sensitive) {
      if (!SENSITIVE.includes(s)) fail('profile.sensitive', `unknown value; allowed: ${SENSITIVE.join(', ')}`);
    }
    sensitive = [...new Set(profile.sensitive)];
  }
  const commuteIn = profile.commute ?? {};
  if (!isObject(commuteIn)) fail('profile.commute', 'must be an object');
  const mode = oneOf(commuteIn.mode, COMMUTE_MODES, 'profile.commute.mode', 'bus');
  const commute = {
    mode,
    km: number(commuteIn.km, 'profile.commute.km', { min: 0, max: 300, fallback: 0 }),
    days: number(commuteIn.days, 'profile.commute.days', { min: 0, max: 7, fallback: 0 }),
  };
  if (mode === 'wfh') {
    commute.km = 0;
    commute.days = 0;
  }
  return {
    sensitive,
    commute,
    cooking: oneOf(profile.cooking, COOKING, 'profile.cooking', 'lpg'),
    heating: oneOf(profile.heating, HEATING, 'profile.heating', 'none'),
    sealing: oneOf(profile.sealing, SEALING, 'profile.sealing', 'average'),
    purifier: bool(profile.purifier, 'profile.purifier'),
    outdoorExercise: bool(profile.outdoorExercise, 'profile.outdoorExercise'),
    wasteBurningNearby: bool(profile.wasteBurningNearby, 'profile.wasteBurningNearby'),
  };
}

/**
 * Validates and normalizes an incoming POST /api/advice request payload.
 *
 * @param {*} body Raw parsed JSON payload
 * @throws {HttpError} Throws 400 with code INVALID_INPUT on validation failure
 * @returns {{ lang: 'en'|'hi'|'mr', location: Object|null, manual: Object|null, profile: Object }}
 */
export function validateAdviceRequest(body) {
  if (!isObject(body)) fail('body', 'must be a JSON object');
  const lang = oneOf(body.lang, LANGS, 'lang', 'en');
  const location = validateLocation(body.location);
  const manual = validateManual(body.manual);
  if (!location && !manual) fail('location', 'provide a place name, coordinates, or a manual PM2.5 reading');
  const profile = validateProfile(body.profile ?? {});
  return { lang, location, manual, profile };
}

/**
 * Validates and sanitizes a geocoding query string.
 *
 * @param {*} q Raw search query string
 * @throws {HttpError} Throws 400 if query is missing or fewer than 2 characters
 * @returns {string} Sanitized query string
 */
export function validateGeocodeQuery(q) {
  if (typeof q !== 'string') fail('q', 'is required');
  const query = cleanText(q, 80);
  if (query.length < 2) fail('q', 'must be at least 2 characters');
  return query;
}

/**
 * Validates and sanitizes a POST /api/ask user question.
 *
 * @param {*} body Raw parsed JSON payload
 * @throws {HttpError} Throws 400 if body is malformed or question is under 3 characters
 * @returns {{ lang: 'en'|'hi'|'mr', question: string, context: Object|null }}
 */
export function validateAskRequest(body) {
  if (!isObject(body)) fail('body', 'must be a JSON object');
  const lang = oneOf(body.lang, LANGS, 'lang', 'en');
  if (typeof body.question !== 'string') fail('question', 'is required');
  const question = cleanText(body.question, 300);
  if (question.length < 3) fail('question', 'must be at least 3 characters');
  let context = null;
  if (body.context !== undefined && body.context !== null) {
    if (!isObject(body.context)) fail('context', 'must be an object');
    const c = body.context;
    context = {
      place: c.place ? cleanText(c.place, 80) : '',
      aqi: number(c.aqi, 'context.aqi', { min: 0, max: 500, fallback: 0 }),
      pm25: number(c.pm25, 'context.pm25', { min: 0, max: 1000, fallback: 0 }),
      level: number(c.level, 'context.level', { min: 0, max: 5, fallback: 0 }),
    };
  }
  return { lang, question, context };
}

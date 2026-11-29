import { HttpError } from './errors.js';
import { bestWindow, cigarettesPerDay, computeAqi, forecast24 } from './aqi.js';
import {
  ACTIONS, BRIEF, CATEGORY_LABELS, DAY_PLAN, DISCLAIMER, HEADLINES, MODE_LABELS, WORDS, fmt, pickLang,
} from './i18n.js';

/**
 * Rule-based advice engine.
 *
 * Every recommendation is computed from the live reading plus the household profile, and every
 * impact figure comes from the transparent model below. The GenAI layer only rewrites and explains
 * this output; it never invents numbers. All factors are indicative, simple assumptions.
 */

/**
 * @typedef {Object} CommuteProfile
 * @property {'car'|'two_wheeler'|'auto_rickshaw'|'bus'|'metro'|'walk'|'cycle'|'wfh'} mode Transport mode
 * @property {number} km One-way commute distance in kilometers
 * @property {number} days Days commuted per week (0-7)
 */

/**
 * @typedef {Object} HouseholdProfile
 * @property {Array<'children'|'elderly'|'respiratory'|'pregnancy'>} sensitive Vulnerable members
 * @property {CommuteProfile} commute Household commute profile
 * @property {'lpg'|'png'|'electric'|'biomass'} cooking Cooking fuel source
 * @property {'electric'|'biomass_coal'|'none'} heating Winter heating source
 * @property {'good'|'average'|'poor'} sealing Level of home draft sealing
 * @property {boolean} purifier Whether household already owns an air purifier
 * @property {boolean} outdoorExercise Whether any member exercises outdoors
 * @property {boolean} wasteBurningNearby Whether waste is burned in the vicinity
 */

/**
 * @typedef {Object} ActionImpact
 * @property {number|null} exposurePct Estimated reduction in 24h particulate exposure (%)
 * @property {number|null} co2KgWeek Estimated carbon dioxide emissions avoided (kg CO2/week)
 */

/**
 * @typedef {Object} ActionItem
 * @property {string} id Unique action identifier
 * @property {'routine'|'indoor'|'sustainable'|'community'|'health'} category Action domain
 * @property {number} priority Recommended order of implementation (1 = immediate, 3 = secondary)
 * @property {'low'|'medium'|'high'} effort User effort required
 * @property {'free'|'low'|'medium'|'high'} cost Economic cost
 * @property {string} title Localized action heading
 * @property {string} tip Localized practical advice
 * @property {ActionImpact} impact Quantified benefits
 * @property {Object|null} [apply] Internal mitigation factors
 */

/**
 * Physical assumptions and impact planning factors for air exposure and emissions.
 * @readonly
 */
export const MODEL = Object.freeze({
  speedKmh: { car: 25, two_wheeler: 25, auto_rickshaw: 20, bus: 18, metro: 30, walk: 5, cycle: 14, wfh: 0 },
  co2KgPerKm: { car: 0.17, two_wheeler: 0.04, auto_rickshaw: 0.08, bus: 0.03, metro: 0.03, walk: 0, cycle: 0, wfh: 0 },
  inVehicleFactor: { car: 0.6, metro: 0.5 },
  infiltration: { good: 0.4, average: 0.6, poor: 0.8 },
  purifierFactor: 0.4,
  maskFactor: 0.4,
  cookingSource: { biomass: 35, lpg: 6, png: 4, electric: 0 },
  heatingSource: { biomass_coal: 25, electric: 0, none: 0 },
  baseOutdoorHours: 1,
  exerciseHours: 0.75,
  exerciseVentilation: 2,
  pm25FromPm10: 0.5,
});

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Ventilation-weighted average PM2.5 a person breathes over 24 h, given outdoor PM2.5,
 * the household profile and optional mitigations `m`.
 *
 * @param {HouseholdProfile} profile User household characteristics
 * @param {number} outdoor Ambient outdoor PM2.5 concentration (ug/m3)
 * @param {Object} [m] Mitigations to simulate
 * @returns {number} Ventilation-weighted PM2.5 dose (ug/m3)
 */
export function estimateExposure(profile, outdoor, m = {}) {
  const purifier = m.purifier ?? profile.purifier;
  const sealing = m.sealing ?? profile.sealing;
  const cooking = m.cooking ?? profile.cooking;
  const heating = m.heating ?? profile.heating;
  const mode = profile.commute.mode;

  const indoor = (outdoor * MODEL.infiltration[sealing] + MODEL.cookingSource[cooking] + MODEL.heatingSource[heating])
    * (purifier ? MODEL.purifierFactor : 1);

  const mask = m.mask ? MODEL.maskFactor : 1;
  const errandsConc = outdoor * mask;

  const speed = MODEL.speedKmh[mode];
  const commuteH = profile.commute.km > 0 && speed > 0 ? ((2 * profile.commute.km) / speed) * (profile.commute.days / 7) : 0;
  const vehicle = MODEL.inVehicleFactor[mode];
  const commuteConc = vehicle !== undefined ? outdoor * vehicle : outdoor * mask;

  const exH = profile.outdoorExercise ? MODEL.exerciseHours : 0;
  let exConc = outdoor;
  if (m.exercise === 'best' && Number.isFinite(m.bestPm25)) exConc = Math.min(outdoor, m.bestPm25);
  if (m.exercise === 'indoor') exConc = indoor;
  if (m.mask && m.exercise !== 'indoor') exConc *= MODEL.maskFactor;

  const baseH = MODEL.baseOutdoorHours;
  const outdoorH = Math.min(20, baseH + commuteH + exH);
  const indoorH = Math.max(0, 24 - outdoorH);
  const dose = baseH * errandsConc + commuteH * commuteConc + exH * MODEL.exerciseVentilation * exConc + indoorH * indoor;
  const weight = baseH + commuteH + exH * MODEL.exerciseVentilation + indoorH;
  return dose / weight;
}

const bandOf = (level) => (level <= 1 ? 'ok' : level === 2 ? 'caution' : 'avoid');

/**
 * Generates an end-to-end personalized air quality plan, schedule, and ranked mitigations.
 *
 * @param {Object} options Input parameters
 * @param {Object|null} [options.aq] Normalized Open-Meteo air quality data
 * @param {{ pm25?: number|null, pm10?: number|null }|null} [options.manual] Manual sensor input
 * @param {HouseholdProfile} options.profile Validated household profile
 * @param {'en'|'hi'|'mr'} [options.lang='en'] Output language code
 * @param {string} [options.place=''] Display name for the resolved location
 * @throws {HttpError} Throws 422 if neither sensor nor manual reading exists
 * @returns {Object} Comprehensive advice payload with actions, impact metrics, and day plan
 */
export function buildAdvice({ aq = null, manual = null, profile, lang = 'en', place = '' }) {
  const L = pickLang(lang);
  const cur = aq?.current ?? {};
  const pm25Raw = manual?.pm25 ?? cur.pm25 ?? null;
  const pm10 = manual?.pm10 ?? cur.pm10 ?? null;
  const index = computeAqi({ pm25: pm25Raw, pm10 });
  if (!index) throw new HttpError(422, 'NO_POLLUTION_DATA', 'No PM2.5 or PM10 reading is available.');

  const pm25Estimated = pm25Raw === null;
  const pm25 = pm25Estimated ? pm10 * MODEL.pm25FromPm10 : pm25Raw;
  const level = index.level;
  const band = bandOf(level);

  const hourly = manual ? [] : aq?.hourly ?? [];
  const bw = bestWindow(hourly, aq?.nowTime);
  const forecast = forecast24(hourly, aq?.nowTime);
  const base = estimateExposure(profile, pm25);

  const mode = profile.commute.mode;
  const windowText = bw ? `${bw.start}–${bw.end}` : WORDS[L].midday;
  const actions = [];

  const add = (id, { category, priority, effort, cost, params = {}, apply = null, co2KgWeek = null }) => {
    let exposurePct = null;
    if (apply && base > 0) {
      const after = estimateExposure(profile, pm25, apply);
      const pct = Math.round(((base - after) / base) * 100);
      // A standalone effect of 0% is not worth showing (it only pays off together with other steps).
      exposurePct = pct > 0 ? pct : null;
    }
    const copy = ACTIONS[id][L];
    actions.push({
      id,
      category,
      priority,
      effort,
      cost,
      title: fmt(copy.title, params),
      tip: fmt(copy.tip, params),
      impact: { exposurePct, co2KgWeek },
      apply,
    });
  };

  // Routines
  if (profile.outdoorExercise) {
    if (level >= 4) {
      add('exercise_indoors', { category: 'routine', priority: 1, effort: 'low', cost: 'free', apply: { exercise: 'indoor' } });
    } else if (level >= 2 && bw && bw.avgPm25 < pm25 * 0.85) {
      add('shift_exercise', {
        category: 'routine', priority: level >= 3 ? 1 : 2, effort: 'low', cost: 'free',
        params: { start: bw.start, end: bw.end, avg: bw.avgPm25 },
        apply: { exercise: 'best', bestPm25: bw.avgPm25 },
      });
    }
  }
  if (level >= 3) {
    add('n95_mask', { category: 'routine', priority: 1, effort: 'low', cost: 'low', apply: { mask: true } });
  }

  // Sustainable alternatives
  if (['car', 'auto_rickshaw', 'two_wheeler'].includes(mode) && profile.commute.km > 0 && profile.commute.days > 0) {
    const saved = (MODEL.co2KgPerKm[mode] - MODEL.co2KgPerKm.bus) * profile.commute.km * 2 * profile.commute.days;
    if (saved >= 0.5) {
      add('switch_commute', {
        category: 'sustainable', priority: 3, effort: 'medium', cost: 'free',
        params: { mode: MODE_LABELS[L][mode], alt: WORDS[L].altTransit, days: profile.commute.days, km: profile.commute.km, co2: round1(saved) },
        co2KgWeek: round1(saved),
      });
    }
  }

  // Indoor air
  if (!profile.purifier && level >= 2) {
    add('run_purifier', { category: 'indoor', priority: level >= 3 ? 1 : 2, effort: 'medium', cost: 'medium', apply: { purifier: true } });
  } else if (profile.purifier && level >= 3) {
    add('purifier_care', { category: 'indoor', priority: 2, effort: 'low', cost: 'free' });
  }
  if (profile.sealing !== 'good' && level >= 2) {
    add('seal_gaps', { category: 'indoor', priority: 2, effort: 'low', cost: 'low', apply: { sealing: 'good' } });
  }
  if (level >= 2) {
    add('smart_ventilation', { category: 'indoor', priority: 2, effort: 'low', cost: 'free', params: { window: windowText } });
  }
  if (profile.cooking === 'biomass') {
    add('clean_cooking', {
      category: 'indoor', priority: level >= 2 ? 1 : 2, effort: 'high', cost: 'medium', apply: { cooking: 'lpg' },
    });
  } else if ((profile.cooking === 'lpg' || profile.cooking === 'png') && level >= 2) {
    add('kitchen_vent', { category: 'indoor', priority: 3, effort: 'low', cost: 'free' });
  }
  if (profile.heating === 'biomass_coal') {
    add('warm_without_burning', {
      category: 'indoor', priority: 1, effort: 'medium', cost: 'low', apply: { heating: 'electric' },
    });
  }
  if (level >= 2) add('wet_clean', { category: 'indoor', priority: 3, effort: 'low', cost: 'free' });

  // Community
  if (profile.wasteBurningNearby) {
    add('stop_waste_burning', { category: 'community', priority: 2, effort: 'medium', cost: 'free' });
  }
  add('community_share', { category: 'community', priority: 3, effort: 'low', cost: 'free' });

  // Sensitive groups
  if (level >= 2) {
    const sens = profile.sensitive;
    const hp = level >= 3 ? 1 : 2;
    if (sens.includes('children')) add('protect_children', { category: 'health', priority: hp, effort: 'low', cost: 'free' });
    if (sens.includes('elderly')) add('protect_elderly', { category: 'health', priority: hp, effort: 'low', cost: 'free' });
    if (sens.includes('respiratory')) add('protect_respiratory', { category: 'health', priority: 1, effort: 'low', cost: 'free' });
    if (sens.includes('pregnancy')) add('protect_pregnancy', { category: 'health', priority: hp, effort: 'low', cost: 'free' });
    add('myth_plants', { category: 'indoor', priority: 3, effort: 'low', cost: 'free' });
  }

  actions.sort((a, b) => a.priority - b.priority || (b.impact.exposurePct ?? 0) - (a.impact.exposurePct ?? 0));

  // Whole-plan impact: apply every mitigation together. Indoor exercise beats shifting the hour.
  const combined = Object.assign({}, ...actions.map((a) => a.apply ?? {}));
  if (actions.some((a) => a.id === 'exercise_indoors')) combined.exercise = 'indoor';
  const withPlan = estimateExposure(profile, pm25, combined);
  const reductionPct = base > 0 ? Math.max(0, Math.round(((base - withPlan) / base) * 100)) : 0;
  const co2KgPerWeek = round1(actions.reduce((sum, a) => sum + (a.impact.co2KgWeek ?? 0), 0));

  const impact = {
    baselinePm25: round1(base),
    withPlanPm25: round1(withPlan),
    reductionPct,
    cigarettesBaseline: cigarettesPerDay(base),
    cigarettesWithPlan: cigarettesPerDay(withPlan),
    co2KgPerWeek,
  };

  const headline = HEADLINES[L][band];
  const brief = fmt(BRIEF[L], {
    headline,
    pm25: round1(pm25),
    aqi: index.aqi,
    cigs: cigarettesPerDay(pm25),
    top: actions[0]?.title ?? '',
    pct: reductionPct,
  });

  return {
    place: place || '',
    source: manual ? 'manual' : 'open-meteo',
    observedAt: manual ? null : cur.time ?? null,
    current: {
      pm25: round1(pm25),
      pm25Estimated,
      pm10: pm10 === null ? null : round1(pm10),
      aqi: index.aqi,
      level,
      category: index.category,
      categoryLabel: CATEGORY_LABELS[L][index.category],
      dominant: index.dominant,
      cigarettesPerDay: cigarettesPerDay(pm25),
    },
    band,
    headline,
    brief,
    bestWindow: bw,
    forecast,
    dayPlan: ['morning', 'midday', 'evening'].map((slot) => ({ slot, text: DAY_PLAN[L][slot][band] })),
    actions: actions.map(({ apply, ...rest }) => rest),
    impact,
    disclaimer: DISCLAIMER[L],
    lang: L,
  };
}

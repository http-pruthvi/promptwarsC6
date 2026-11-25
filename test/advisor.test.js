import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdvice, estimateExposure } from '../src/advisor.js';
import { validateAdviceRequest } from '../src/validate.js';
import { ACTIONS, CATEGORY_LABELS, DAY_PLAN, HEADLINES } from '../src/i18n.js';

const profileOf = (overrides = {}) => validateAdviceRequest({ manual: { pm25: 50 }, profile: overrides }).profile;
const advise = (pm25, profile = {}, lang = 'en') =>
  buildAdvice({ manual: { pm25 }, profile: profileOf(profile), lang });
const ids = (a) => a.actions.map((x) => x.id);

test('clean air gives a light plan without alarm actions', () => {
  const a = advise(15);
  assert.equal(a.band, 'ok');
  assert.ok(!ids(a).includes('n95_mask'));
  assert.ok(!ids(a).includes('run_purifier'));
  assert.ok(ids(a).includes('community_share'));
});

test('severe smog triggers the urgent actions', () => {
  const a = advise(260, { outdoorExercise: true });
  assert.equal(a.current.category, 'severe');
  for (const id of ['n95_mask', 'run_purifier', 'exercise_indoors', 'seal_gaps', 'smart_ventilation']) {
    assert.ok(ids(a).includes(id), `expected ${id}`);
  }
});

test('actions are sorted by priority first', () => {
  const a = advise(200, { cooking: 'biomass', heating: 'biomass_coal', sensitive: ['children'] });
  const priorities = a.actions.map((x) => x.priority);
  assert.deepEqual(priorities, [...priorities].sort((x, y) => x - y));
});

test('biomass cooking and heating are flagged with measurable exposure impact', () => {
  const a = advise(150, { cooking: 'biomass', heating: 'biomass_coal' });
  assert.ok(a.actions.find((x) => x.id === 'clean_cooking').impact.exposurePct > 0);
  assert.ok(a.actions.find((x) => x.id === 'warm_without_burning').impact.exposurePct > 0);
});

test('clean-fuel kitchens get ventilation advice instead', () => {
  const a = advise(150, { cooking: 'lpg' });
  assert.ok(ids(a).includes('kitchen_vent'));
  assert.ok(!ids(a).includes('clean_cooking'));
});

test('a household that already has a purifier gets care advice, not a purchase', () => {
  const a = advise(180, { purifier: true });
  assert.ok(ids(a).includes('purifier_care'));
  assert.ok(!ids(a).includes('run_purifier'));
});

test('car commute yields CO2 savings that match the model', () => {
  const a = advise(120, { commute: { mode: 'car', km: 10, days: 5 } });
  const swap = a.actions.find((x) => x.id === 'switch_commute');
  assert.equal(swap.impact.co2KgWeek, 14); // (0.17 - 0.03) * 10 km * 2 * 5 days
  assert.equal(a.impact.co2KgPerWeek, 14);
});

test('no commute swap for people who already walk, cycle, or work from home', () => {
  for (const mode of ['walk', 'cycle', 'wfh', 'metro', 'bus']) {
    const a = advise(150, { commute: { mode, km: 10, days: 5 } });
    assert.ok(!ids(a).includes('switch_commute'), mode);
  }
});

test('sensitive groups get their own protections only when air is not good', () => {
  const bad = advise(150, { sensitive: ['children', 'elderly', 'respiratory', 'pregnancy'] });
  for (const id of ['protect_children', 'protect_elderly', 'protect_respiratory', 'protect_pregnancy']) assert.ok(ids(bad).includes(id));
  const good = advise(10, { sensitive: ['children'] });
  assert.ok(!ids(good).includes('protect_children'));
});

test('waste burning triggers a community action', () => {
  assert.ok(ids(advise(150, { wasteBurningNearby: true })).includes('stop_waste_burning'));
  assert.ok(!ids(advise(150)).includes('stop_waste_burning'));
});

test('exposure model: each mitigation lowers exposure and a purifier helps most indoors', () => {
  const p = profileOf({ cooking: 'biomass', sealing: 'poor', outdoorExercise: true, commute: { mode: 'bus', km: 8, days: 5 } });
  const base = estimateExposure(p, 200);
  assert.ok(estimateExposure(p, 200, { purifier: true }) < base);
  assert.ok(estimateExposure(p, 200, { sealing: 'good' }) < base);
  assert.ok(estimateExposure(p, 200, { cooking: 'lpg' }) < base);
  assert.ok(estimateExposure(p, 200, { mask: true }) < base);
  assert.ok(estimateExposure(p, 200, { exercise: 'best', bestPm25: 80 }) < base);
});

test('whole-plan reduction is bounded and consistent with its parts', () => {
  const a = advise(220, { cooking: 'biomass', sealing: 'poor', outdoorExercise: true });
  assert.ok(a.impact.reductionPct > 0 && a.impact.reductionPct < 100);
  assert.ok(a.impact.withPlanPm25 < a.impact.baselinePm25);
  assert.ok(a.impact.cigarettesWithPlan < a.impact.cigarettesBaseline);
});

test('zero pollution does not divide by zero', () => {
  const a = advise(0);
  assert.equal(a.impact.reductionPct >= 0, true);
  assert.ok(Number.isFinite(a.impact.baselinePm25));
});

test('PM10-only input estimates PM2.5 and says so', () => {
  const a = buildAdvice({ manual: { pm25: null, pm10: 300 }, profile: profileOf() });
  assert.equal(a.current.pm25Estimated, true);
  assert.equal(a.current.pm25, 150);
});

test('throws a 422 when no reading exists', () => {
  assert.throws(() => buildAdvice({ aq: { current: {}, hourly: [] }, profile: profileOf() }), (e) => e.status === 422);
});

test('uses the forecast to recommend a cleaner exercise window', () => {
  const hourly = Array.from({ length: 24 }, (_, h) => ({ time: `2026-11-21T${String(h).padStart(2, '0')}:00`, pm25: h >= 13 && h <= 15 ? 45 : 100, pm10: null }));
  const aq = { current: { time: '2026-11-21T08:00', pm25: 100, pm10: null }, hourly, nowTime: '2026-11-21T08:00' };
  const a = buildAdvice({ aq, profile: profileOf({ outdoorExercise: true }), lang: 'en' });
  const shift = a.actions.find((x) => x.id === 'shift_exercise');
  assert.ok(shift, 'expected shift_exercise');
  assert.match(shift.tip, /13:00/);
  assert.equal(a.bestWindow.start, '13:00');
  assert.equal(a.forecast.length, 16);
});

test('every language has copy for every action and plan slot', () => {
  for (const lang of ['en', 'hi', 'mr']) {
    for (const [id, copy] of Object.entries(ACTIONS)) {
      assert.ok(copy[lang]?.title && copy[lang]?.tip, `${id}/${lang}`);
    }
    assert.ok(HEADLINES[lang].ok && HEADLINES[lang].caution && HEADLINES[lang].avoid);
    assert.equal(Object.keys(CATEGORY_LABELS[lang]).length, 6);
    for (const slot of ['morning', 'midday', 'evening']) {
      for (const band of ['ok', 'caution', 'avoid']) assert.ok(DAY_PLAN[lang][slot][band]);
    }
  }
});

test('translated output has no unreplaced placeholders', () => {
  for (const lang of ['en', 'hi', 'mr']) {
    const a = advise(220, { outdoorExercise: true, commute: { mode: 'car', km: 12, days: 5 }, cooking: 'biomass', sensitive: ['children'] }, lang);
    const text = JSON.stringify([a.actions, a.brief, a.dayPlan, a.headline]);
    assert.ok(!/\{\w+\}/.test(text), `${lang}: ${text.match(/\{\w+\}/)}`);
  }
});

test('Hindi and Marathi output is actually translated', () => {
  const hi = advise(200, {}, 'hi');
  const mr = advise(200, {}, 'mr');
  assert.match(hi.headline, /[ऀ-ॿ]/);
  assert.match(mr.headline, /[ऀ-ॿ]/);
  assert.notEqual(hi.headline, mr.headline);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { TtlCache } from '../src/cache.js';
import { createRateLimiter } from '../src/ratelimit.js';
import { parseAirQuality } from '../src/airquality.js';
import { searchPlaces } from '../src/geo.js';
import { getJson } from '../src/http.js';
import { HttpError } from '../src/errors.js';
import { barGeometry, buildAdviceRequest, shareText, formatNumber, gaugeGeometry, donutGeometry } from '../public/lib.js';
import { UI, detectLang, fmt } from '../public/i18n.js';

test('TtlCache expires entries and evicts the oldest past the cap', () => {
  let t = 0;
  const c = new TtlCache({ ttlMs: 100, max: 2, now: () => t });
  c.set('a', 1); c.set('b', 2); c.set('c', 3);
  assert.equal(c.get('a'), undefined);
  assert.equal(c.get('b'), 2);
  assert.equal(c.size, 2);
  t = 101;
  assert.equal(c.get('b'), undefined);
  assert.equal(c.size, 1);
});

test('rate limiter allows up to max per window then resets', () => {
  let t = 0;
  const rl = createRateLimiter({ windowMs: 1000, max: 2, now: () => t });
  assert.equal(rl.check('ip').allowed, true);
  assert.equal(rl.check('ip').allowed, true);
  const blocked = rl.check('ip');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  assert.equal(rl.check('other').allowed, true);
  assert.equal(rl.size, 2);
  t = 1001;
  assert.equal(rl.check('ip').allowed, true);
  rl.sweep();
  assert.equal(rl.size, 1);
});

test('parseAirQuality normalises data and falls back to the hourly value when `current` is missing', () => {
  const data = {
    timezone: 'Asia/Kolkata', utc_offset_seconds: 19800,
    hourly: { time: ['2026-11-21T08:00', '2026-11-21T09:00'], pm2_5: [90, 95], pm10: [150, null] },
  };
  const now = Date.parse('2026-11-21T03:30:00Z'); // 09:00 IST
  const r = parseAirQuality(data, { now });
  assert.equal(r.nowTime, '2026-11-21T09:00');
  assert.equal(r.current.pm25, 95);
  assert.equal(r.current.pm10, null);
});

test('parseAirQuality rejects empty or all-null data with a 502', () => {
  assert.throws(() => parseAirQuality({}), (e) => e instanceof HttpError && e.code === 'AQ_NO_DATA');
  assert.throws(() => parseAirQuality({ hourly: { time: ['2026-11-21T08:00'], pm2_5: [null], pm10: [null] } }, { now: Date.parse('2026-11-21T02:30:00Z') }), (e) => e.status === 502);
});

test('searchPlaces normalises results and drops entries without coordinates', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ results: [{ name: 'A', latitude: 1, longitude: 2, country: 'India' }, { name: 'bad' }] }), { status: 200 });
  const r = await searchPlaces('A', { fetchImpl });
  assert.equal(r.length, 1);
  assert.equal(r[0].admin1, '');
  const none = await searchPlaces('A', { fetchImpl: async () => new Response('{}', { status: 200 }) });
  assert.deepEqual(none, []);
});

test('getJson converts HTTP errors, network errors and timeouts into HttpError', async () => {
  await assert.rejects(getJson('http://x', { fetchImpl: async () => new Response('', { status: 503 }) }), (e) => e.status === 502);
  await assert.rejects(getJson('http://x', { fetchImpl: async () => { throw new Error('down'); } }), (e) => e.code === 'UPSTREAM_UNAVAILABLE');
  await assert.rejects(
    getJson('http://x', { timeoutMs: 10, fetchImpl: (u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('aborted')))) }),
    (e) => e instanceof HttpError,
  );
});

test('barGeometry scales bars, marks the best window and handles empty input', () => {
  const fc = Array.from({ length: 24 }, (_, h) => ({ time: `2026-11-21T${String(h).padStart(2, '0')}:00`, pm25: h === 14 ? 40 : 100, level: h === 14 ? 1 : 3 }));
  const g = barGeometry(fc, { date: '2026-11-21', start: '14:00', end: '16:00', avgPm25: 40 });
  assert.equal(g.bars.length, 24);
  assert.equal(g.max, 100);
  assert.ok(g.bars[14].height < g.bars[13].height);
  assert.ok(g.bestRect && g.bestRect.width > 0);
  assert.equal(g.xTicks.length, 8);
  assert.deepEqual(barGeometry([], null).bars, []);
});

test('buildAdviceRequest maps the form and enforces a location', () => {
  const base = { sensitive: ['children'], commuteMode: 'bus', commuteKm: '8', commuteDays: '5', cooking: 'lpg', heating: 'none', sealing: 'average', purifier: false, outdoorExercise: true, wasteBurning: false };
  assert.throws(() => buildAdviceRequest({ ...base, placeQuery: '', manualPm25: '' }, 'en'), (e) => e.key === 'errNeedLocation');
  const a = buildAdviceRequest({ ...base, selected: { lat: 1, lon: 2, name: 'X' }, placeQuery: 'ignored', manualPm25: '' }, 'hi');
  assert.deepEqual(a.location, { lat: 1, lon: 2, name: 'X' });
  assert.equal(a.lang, 'hi');
  assert.equal(a.profile.commute.km, 8);
  const b = buildAdviceRequest({ ...base, selected: null, placeQuery: 'Pune', manualPm25: '140' }, 'en');
  assert.deepEqual(b.location, { query: 'Pune' });
  assert.deepEqual(b.manual, { pm25: 140 });
  const c = buildAdviceRequest({ ...base, placeQuery: '', manualPm25: '90' }, 'en');
  assert.equal(c.location, undefined);
});

test('shareText lists the top three actions', () => {
  const advice = {
    place: 'Pune', disclaimer: 'Indicative.',
    current: { aqi: 220, categoryLabel: 'Poor' },
    actions: [{ title: 'One' }, { title: 'Two' }, { title: 'Three' }, { title: 'Four' }],
  };
  const text = shareText(advice, UI.en);
  assert.match(text, /Pune: AQI 220 \(Poor\)/);
  assert.match(text, /3\. Three/);
  assert.ok(!text.includes('Four'));
});

test('i18n helpers', () => {
  assert.equal(fmt('a {x} b {y}', { x: 1 }), 'a 1 b {y}');
  assert.equal(detectLang('mr'), 'mr');
  assert.equal(detectLang('zz'), 'en');
  assert.equal(formatNumber(3), '3');
  assert.equal(formatNumber(3.14159), '3.1');
  for (const lang of ['hi', 'mr']) assert.deepEqual(Object.keys(UI[lang]).sort(), Object.keys(UI.en).sort());
});

test('gaugeGeometry draws six arcs and points the needle proportionally', () => {
  assert.equal(gaugeGeometry(0).segments.length, 6);
  assert.equal(gaugeGeometry(0).needleAngle, -90);
  assert.equal(gaugeGeometry(250).needleAngle, 0);
  assert.equal(gaugeGeometry(500).needleAngle, 90);
  assert.equal(gaugeGeometry(9999).needleAngle, 90);
  assert.equal(gaugeGeometry(NaN).needleAngle, -90);
  assert.deepEqual(gaugeGeometry(100).segments.map((x) => x.level), [0, 1, 2, 3, 4, 5]);
  assert.ok(gaugeGeometry(100).segments.every((x) => /^M[\d.-]+ [\d.-]+A100 100 0 0 1 [\d.-]+ [\d.-]+$/.test(x.d)));
});

test('donutGeometry converts a percentage into stroke dashes', () => {
  const half = donutGeometry(50);
  assert.equal(Math.round(half.dash * 2), Math.round(half.circumference));
  assert.equal(donutGeometry(0).dash, 0);
  assert.equal(donutGeometry(100).gap, 0);
  assert.equal(donutGeometry(250).pct, 100);
  assert.equal(donutGeometry(-4).pct, 0);
  assert.equal(donutGeometry(undefined).pct, 0);
});

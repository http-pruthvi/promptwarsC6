import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pm25SubIndex, pm10SubIndex, computeAqi, categoryFor, cigarettesPerDay, bestWindow, forecast24, levelForPm25,
} from '../src/aqi.js';

test('PM2.5 sub-index follows CPCB breakpoints', () => {
  assert.equal(pm25SubIndex(0), 0);
  assert.equal(pm25SubIndex(30), 50);
  assert.equal(pm25SubIndex(60), 100);
  assert.equal(pm25SubIndex(90), 200);
  assert.equal(pm25SubIndex(120), 300);
  assert.equal(pm25SubIndex(250), 400);
  assert.equal(pm25SubIndex(380), 500);
  assert.equal(pm25SubIndex(900), 500);
});

test('PM10 sub-index follows CPCB breakpoints', () => {
  assert.equal(pm10SubIndex(50), 50);
  assert.equal(pm10SubIndex(100), 100);
  assert.equal(pm10SubIndex(250), 200);
  assert.equal(pm10SubIndex(430), 400);
});

test('invalid concentrations yield null', () => {
  assert.equal(pm25SubIndex(-1), null);
  assert.equal(pm25SubIndex(NaN), null);
  assert.equal(pm25SubIndex(null), null);
});

test('overall AQI is the worst sub-index and names the dominant pollutant', () => {
  const r = computeAqi({ pm25: 40, pm10: 300 });
  assert.equal(r.dominant, 'pm10');
  assert.equal(r.aqi, Math.max(r.subIndices.pm25, r.subIndices.pm10));
  assert.equal(computeAqi({ pm25: 150, pm10: 50 }).dominant, 'pm25');
});

test('AQI works with only one pollutant and returns null with none', () => {
  assert.ok(computeAqi({ pm25: 80, pm10: null }).aqi > 100);
  assert.ok(computeAqi({ pm25: null, pm10: 200 }).aqi > 100);
  assert.equal(computeAqi({ pm25: null, pm10: null }), null);
});

test('categories and levels', () => {
  assert.equal(categoryFor(50).key, 'good');
  assert.equal(categoryFor(51).key, 'satisfactory');
  assert.equal(categoryFor(250).key, 'poor');
  assert.equal(categoryFor(450).key, 'severe');
  assert.equal(levelForPm25(15), 0);
  assert.equal(levelForPm25(150), 4);
  assert.equal(levelForPm25(undefined), null);
});

test('cigarette equivalent uses 22 ug/m3 per cigarette', () => {
  assert.equal(cigarettesPerDay(22), 1);
  assert.equal(cigarettesPerDay(44), 2);
  assert.equal(cigarettesPerDay(0), 0);
  assert.equal(cigarettesPerDay(-5), 0);
});

const day = (date, values) => values.map((pm25, h) => ({ time: `${date}T${String(h).padStart(2, '0')}:00`, pm25, pm10: null }));

test('bestWindow picks the cleanest daytime window and ignores night hours', () => {
  const values = Array(24).fill(200);
  values[3] = 5; values[4] = 5; // very clean at night: must be ignored
  values[13] = 60; values[14] = 70;
  const w = bestWindow(day('2026-11-21', values), '2026-11-21T08:30');
  assert.deepEqual({ start: w.start, end: w.end }, { start: '13:00', end: '15:00' });
  assert.equal(w.avgPm25, 65);
});

test('bestWindow only looks forward from now and returns null when nothing fits', () => {
  const hourly = day('2026-11-21', Array(24).fill(100));
  assert.equal(bestWindow(hourly, '2026-11-21T20:00'), null);
  assert.equal(bestWindow([], '2026-11-21T08:00'), null);
  assert.equal(bestWindow(undefined, '2026-11-21T08:00'), null);
});

test('bestWindow skips windows with missing data', () => {
  const values = Array(24).fill(100);
  values[10] = null; values[11] = null;
  values[16] = 50; values[17] = 52;
  const w = bestWindow(day('2026-11-21', values), '2026-11-21T06:00');
  assert.equal(w.start, '16:00');
});

test('forecast24 returns up to 24 rounded hours from now with levels', () => {
  const hourly = [...day('2026-11-21', Array(24).fill(100.46)), ...day('2026-11-22', Array(24).fill(10))];
  const f = forecast24(hourly, '2026-11-21T10:20');
  assert.equal(f.length, 24);
  assert.equal(f[0].time, '2026-11-21T10:00');
  assert.equal(f[0].pm25, 100.5);
  assert.equal(f[0].level, 3);
});

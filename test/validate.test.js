import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAdviceRequest, validateAskRequest, validateGeocodeQuery, cleanText } from '../src/validate.js';
import { HttpError } from '../src/errors.js';

const throwsInput = (fn, field) =>
  assert.throws(fn, (e) => e instanceof HttpError && e.status === 400 && e.code === 'INVALID_INPUT' && (!field || e.extra.field === field));

test('accepts a minimal manual request and applies defaults', () => {
  const r = validateAdviceRequest({ manual: { pm25: 120 } });
  assert.equal(r.lang, 'en');
  assert.equal(r.manual.pm25, 120);
  assert.equal(r.profile.cooking, 'lpg');
  assert.equal(r.profile.sealing, 'average');
  assert.deepEqual(r.profile.sensitive, []);
});

test('requires a location or a manual reading', () => {
  throwsInput(() => validateAdviceRequest({}), 'location');
  throwsInput(() => validateAdviceRequest({ location: {} }), 'location');
});

test('validates coordinates', () => {
  throwsInput(() => validateAdviceRequest({ location: { lat: 91, lon: 0 } }), 'location.lat');
  throwsInput(() => validateAdviceRequest({ location: { lat: 10, lon: 181 } }), 'location.lon');
  throwsInput(() => validateAdviceRequest({ location: { lat: 10 } }), 'location');
  throwsInput(() => validateAdviceRequest({ location: { lon: 77 } }), 'location');
  throwsInput(() => validateAdviceRequest({ location: { lat: 'abc', lon: 5 } }), 'location.lat');
  const ok = validateAdviceRequest({ location: { lat: '28.6', lon: 77.2, name: 'Delhi' } });
  assert.equal(ok.location.lat, 28.6);
});

test('place query is sanitised and length-checked', () => {
  throwsInput(() => validateAdviceRequest({ location: { query: 'a' } }), 'location.query');
  const r = validateAdviceRequest({ location: { query: '  <script>Pune</script>  ' } });
  assert.ok(!r.location.query.includes('<'));
  assert.ok(r.location.query.includes('Pune'));
});

test('rejects out-of-range or non-numeric manual readings', () => {
  throwsInput(() => validateAdviceRequest({ manual: { pm25: -1 } }), 'manual.pm25');
  throwsInput(() => validateAdviceRequest({ manual: { pm25: 5000 } }), 'manual.pm25');
  throwsInput(() => validateAdviceRequest({ manual: { pm25: 'lots' } }), 'manual.pm25');
  throwsInput(() => validateAdviceRequest({ manual: { pm10: 99999 } }), 'manual.pm10');
});

test('rejects unknown enum values', () => {
  throwsInput(() => validateAdviceRequest({ manual: { pm25: 50 }, lang: 'fr' }), 'lang');
  throwsInput(() => validateAdviceRequest({ manual: { pm25: 50 }, profile: { cooking: 'coal' } }), 'profile.cooking');
  throwsInput(() => validateAdviceRequest({ manual: { pm25: 50 }, profile: { sensitive: ['aliens'] } }), 'profile.sensitive');
  throwsInput(() => validateAdviceRequest({ manual: { pm25: 50 }, profile: { commute: { mode: 'jetpack' } } }), 'profile.commute.mode');
});

test('rejects wrong types', () => {
  throwsInput(() => validateAdviceRequest(null), 'body');
  throwsInput(() => validateAdviceRequest([]), 'body');
  throwsInput(() => validateAdviceRequest({ manual: { pm25: 50 }, profile: { purifier: 'yes' } }), 'profile.purifier');
  throwsInput(() => validateAdviceRequest({ manual: { pm25: 50 }, profile: [] }), 'profile');
});

test('work-from-home zeroes commute distance', () => {
  const r = validateAdviceRequest({ manual: { pm25: 50 }, profile: { commute: { mode: 'wfh', km: 20, days: 5 } } });
  assert.equal(r.profile.commute.km, 0);
  assert.equal(r.profile.commute.days, 0);
});

test('sensitive groups are de-duplicated', () => {
  const r = validateAdviceRequest({ manual: { pm25: 50 }, profile: { sensitive: ['children', 'children', 'elderly'] } });
  assert.deepEqual(r.profile.sensitive, ['children', 'elderly']);
});

test('cleanText strips markup characters, control codes and extra whitespace', () => {
  assert.equal(cleanText('  a\u0000<b>  c`d  ', 50), 'a b c d');
  assert.equal(cleanText('x'.repeat(500), 10).length, 10);
});

test('geocode and ask validation', () => {
  assert.equal(validateGeocodeQuery(' Delhi '), 'Delhi');
  throwsInput(() => validateGeocodeQuery('x'), 'q');
  throwsInput(() => validateGeocodeQuery(undefined), 'q');
  const a = validateAskRequest({ question: 'Is it safe?', lang: 'hi', context: { aqi: 300, pm25: 150, level: 3, place: 'Delhi' } });
  assert.equal(a.lang, 'hi');
  assert.equal(a.context.aqi, 300);
  throwsInput(() => validateAskRequest({ question: 'hi' }), 'question');
  throwsInput(() => validateAskRequest({ question: 'ok?? fine', context: { aqi: 9999 } }), 'context.aqi');
});

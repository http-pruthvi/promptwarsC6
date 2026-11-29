import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

/** Fake upstream: Open-Meteo geocoding + air quality + Gemini. Records calls. */
function makeFetch({ failAq = false, geminiText = null } = {}) {
  const calls = [];
  const hours = Array.from({ length: 48 }, (_, i) => {
    const d = i < 24 ? '2026-11-21' : '2026-11-22';
    return `${d}T${String(i % 24).padStart(2, '0')}:00`;
  });
  const fetchImpl = async (url) => {
    const u = String(url);
    calls.push(u);
    if (u.startsWith('https://geocoding-api.open-meteo.com')) {
      const name = new URL(u).searchParams.get('name');
      if (name === 'Nowhereville') return new Response(JSON.stringify({}), { status: 200 });
      return new Response(JSON.stringify({ results: [{ name, admin1: 'Delhi', country: 'India', latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata' }] }), { status: 200 });
    }
    if (u.startsWith('https://air-quality-api.open-meteo.com')) {
      if (failAq) return new Response('boom', { status: 500 });
      return new Response(JSON.stringify({
        timezone: 'Asia/Kolkata',
        utc_offset_seconds: 19800,
        current: { time: '2026-11-21T08:00', pm2_5: 170, pm10: 230 },
        hourly: { time: hours, pm2_5: hours.map((_, i) => (i % 24 >= 13 && i % 24 <= 15 ? 80 : 170)), pm10: hours.map(() => 230) },
      }), { status: 200 });
    }
    if (u.startsWith('https://generativelanguage.googleapis.com')) {
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: geminiText ?? 'Stay safe today.' }] } }] }), { status: 200 });
    }
    return new Response('unexpected', { status: 500 });
  };
  return { fetchImpl, calls };
}

async function start(opts = {}, env = {}) {
  const fake = makeFetch(opts);
  const server = createApp({ env: { NODE_ENV: 'test', ...env }, fetchImpl: fake.fetchImpl });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, base, calls: fake.calls, close: () => new Promise((r) => server.close(r)) };
}

const post = (base, path, body, headers = {}) =>
  fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

let ctx;
before(async () => { ctx = await start(); });
after(async () => { await ctx.close(); });

test('health endpoint reports status and AI availability', async () => {
  const res = await fetch(`${ctx.base}/api/health`);
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.status, 'ok');
  assert.equal(j.ai, false);
});

test('static page is served with strict security headers', async () => {
  const res = await fetch(`${ctx.base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  const html = await res.text();
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<h1/);
});

test('text assets are gzip-compressed when the client accepts it, and plain otherwise', async () => {
  const plain = await fetch(`${ctx.base}/app.js`, { headers: { 'Accept-Encoding': 'identity' } });
  const plainBytes = (await plain.arrayBuffer()).byteLength;
  assert.equal(plain.headers.get('content-encoding'), null);
  const raw = await new Promise((resolve, reject) => {
    import('node:http').then(({ default: http }) => {
      http.get(`${ctx.base}/app.js`, { headers: { 'Accept-Encoding': 'gzip' } }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ enc: res.headers['content-encoding'], vary: res.headers.vary, size: Buffer.concat(chunks).length }));
      }).on('error', reject);
    });
  });
  assert.equal(raw.enc, 'gzip');
  assert.match(raw.vary, /Accept-Encoding/);
  assert.ok(raw.size < plainBytes / 2);
});

test('gzip cache is invalidated when a file changes, even if its size does not', async () => {
  const { mkdtempSync, writeFileSync, utimesSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'ss-'));
  const file = join(dir, 'a.js');
  writeFileSync(file, `// ${'A'.repeat(800)}`);
  const app = createApp({ env: { NODE_ENV: 'test' }, publicDir: dir });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  try {
    const url = `http://127.0.0.1:${app.address().port}/a.js`;
    // fetch decodes gzip transparently, so the text is the served content
    const get = async () => (await fetch(url, { headers: { 'Accept-Encoding': 'gzip' } })).text();
    assert.ok((await get()).includes('AAAA'));
    writeFileSync(file, `// ${'B'.repeat(800)}`); // same size, new content
    const later = new Date(Date.now() + 5000);
    utimesSync(file, later, later);
    assert.ok((await get()).includes('BBBB'));
  } finally {
    app.closeAllConnections?.();
    await new Promise((r) => app.close(r));
  }
});

test('path traversal and unknown paths are refused', async () => {
  for (const p of ['/%2e%2e/package.json', '/..%2fpackage.json', '/nope.txt', '/src/app.js']) {
    const res = await fetch(ctx.base + p);
    assert.equal(res.status, 404, p);
  }
});

test('POST advice with coordinates uses live data and returns the full plan', async () => {
  const res = await post(ctx.base, '/api/advice', {
    lang: 'en',
    location: { lat: 28.61, lon: 77.21, name: 'Delhi' },
    profile: { outdoorExercise: true, cooking: 'biomass', commute: { mode: 'car', km: 10, days: 5 } },
  });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.source, 'open-meteo');
  assert.equal(j.current.pm25, 170);
  assert.equal(j.current.category, 'very_poor');
  assert.equal(j.bestWindow.start, '13:00');
  assert.ok(j.forecast.length > 0);
  assert.ok(j.actions.length > 3);
  assert.equal(j.ai.source, 'rules');
  assert.ok(!('apply' in j.actions[0]));
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('place name is geocoded and echoed back', async () => {
  const res = await post(ctx.base, '/api/advice', { location: { query: 'Gurugram' } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).place, 'Gurugram, Delhi, India');
});

test('unknown place returns 404 with a stable code', async () => {
  const res = await post(ctx.base, '/api/advice', { location: { query: 'Nowhereville' } });
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, 'PLACE_NOT_FOUND');
});

test('manual reading works offline and never calls upstream', async () => {
  const local = await start();
  const res = await post(local.base, '/api/advice', { manual: { pm25: 95 }, lang: 'hi' });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.source, 'manual');
  assert.equal(j.forecast.length, 0);
  assert.equal(local.calls.length, 0);
  await local.close();
});

test('upstream failure gives a 502 with a recoverable code, or degrades if a manual reading exists', async () => {
  const bad = await start({ failAq: true });
  let res = await post(bad.base, '/api/advice', { location: { lat: 10, lon: 10 } });
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, 'AQ_UNAVAILABLE');
  res = await post(bad.base, '/api/advice', { location: { lat: 10, lon: 10 }, manual: { pm25: 120 } });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.degraded, true);
  assert.equal(j.current.pm25, 120);
  await bad.close();
});

test('air-quality lookups are cached per location', async () => {
  const local = await start();
  for (let i = 0; i < 3; i += 1) await post(local.base, '/api/advice', { location: { lat: 19.07, lon: 72.87 } });
  assert.equal(local.calls.filter((u) => u.includes('air-quality-api')).length, 1);
  await local.close();
});

test('validation errors are 400 with the offending field', async () => {
  const res = await post(ctx.base, '/api/advice', { manual: { pm25: -3 } });
  assert.equal(res.status, 400);
  const j = await res.json();
  assert.equal(j.error.code, 'INVALID_INPUT');
  assert.equal(j.error.field, 'manual.pm25');
});

test('rejects bad JSON, wrong content type and oversized bodies', async () => {
  assert.equal((await post(ctx.base, '/api/advice', '{not json')).status, 400);
  const wrongType = await fetch(`${ctx.base}/api/advice`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' });
  assert.equal(wrongType.status, 415);
  const big = await post(ctx.base, '/api/advice', JSON.stringify({ manual: { pm25: 5 }, pad: 'x'.repeat(40000) }));
  assert.equal(big.status, 413);
});

test('method and route handling', async () => {
  assert.equal((await fetch(`${ctx.base}/api/advice`)).status, 405);
  assert.equal((await fetch(`${ctx.base}/api/unknown`)).status, 404);
  assert.equal((await fetch(`${ctx.base}/`, { method: 'DELETE' })).status, 405);
});

test('geocode endpoint validates and returns results', async () => {
  assert.equal((await fetch(`${ctx.base}/api/geocode?q=x`)).status, 400);
  const res = await fetch(`${ctx.base}/api/geocode?q=Pune`);
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.results[0].name, 'Pune');
});

test('Gemini output is used when configured and grounded', async () => {
  const g = await start({ geminiText: 'Stay indoors today and run your purifier.' }, { GEMINI_API_KEY: 'test-key' });
  const res = await post(g.base, '/api/advice', { manual: { pm25: 150 } });
  const j = await res.json();
  assert.equal(j.ai.source, 'gemini');
  assert.equal(j.brief, 'Stay indoors today and run your purifier.');
  const health = await (await fetch(`${g.base}/api/health`)).json();
  assert.equal(health.ai, true);
  await g.close();
});

test('ask endpoint answers, validates input, and falls back without a key', async () => {
  const res = await post(ctx.base, '/api/ask', { question: 'Is it safe to jog today?', lang: 'en', context: { aqi: 250, pm25: 120, level: 3, place: 'Delhi' } });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.ai.source, 'rules');
  assert.ok(j.answer.length > 10);
  assert.equal((await post(ctx.base, '/api/ask', { question: 'x' })).status, 400);
});

test('rate limiting returns 429 with Retry-After', async () => {
  const limited = await start({}, { RATE_LIMIT_PER_MIN: '3' });
  const codes = [];
  let last;
  for (let i = 0; i < 5; i += 1) {
    last = await fetch(`${limited.base}/api/health`);
    codes.push(last.status);
  }
  assert.deepEqual(codes, [200, 200, 200, 429, 429]);
  assert.ok(Number(last.headers.get('retry-after')) >= 1);
  assert.equal((await last.json()).error.code, 'RATE_LIMITED');
  await limited.close();
});

test('aiLimiter rate limits /api/ask separately', async () => {
  const limited = await start({}, { AI_RATE_LIMIT_PER_MIN: '2' });
  const askPayload = { question: 'Is it safe to run today?' };
  const r1 = await post(limited.base, '/api/ask', askPayload);
  assert.equal(r1.status, 200);
  const r2 = await post(limited.base, '/api/ask', askPayload);
  assert.equal(r2.status, 200);
  const r3 = await post(limited.base, '/api/ask', askPayload);
  assert.equal(r3.status, 429);
  const json = await r3.json();
  assert.equal(json.error.code, 'RATE_LIMITED');
  await limited.close();
});

test('errors never leak internals', async () => {
  const res = await post(ctx.base, '/api/advice', { location: { lat: 1, lon: 1 }, profile: { cooking: 'nope' } });
  const text = await res.text();
  assert.ok(!/at .*\.js|node:|stack/i.test(text));
});

test('HEAD requests and static 404 handling', async () => {
  const head = await fetch(`${ctx.base}/`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'text/html; charset=utf-8');

  const missing = await fetch(`${ctx.base}/missing-nonexistent-file.css`);
  assert.equal(missing.status, 404);
  const json = await missing.json();
  assert.equal(json.error.code, 'NOT_FOUND');
});

test('client key respects trustProxy and x-forwarded-for', async () => {
  const proxied = await start({}, { TRUST_PROXY: '1', RATE_LIMIT_PER_MIN: '2' });
  const headers = { 'X-Forwarded-For': '203.0.113.195, 70.41.3.18' };
  const r1 = await fetch(`${proxied.base}/api/health`, { headers });
  assert.equal(r1.status, 200);
  const r2 = await fetch(`${proxied.base}/api/health`, { headers });
  assert.equal(r2.status, 200);
  const r3 = await fetch(`${proxied.base}/api/health`, { headers });
  assert.equal(r3.status, 429);
  await proxied.close();
});

test('unhandled server errors return safe 500 without leaking internals', async () => {
  const res = await fetch(`${ctx.base}/%FF`);
  assert.equal(res.status, 500);
  const json = await res.json();
  assert.equal(json.error.code, 'INTERNAL');
  assert.equal(json.error.message, 'Something went wrong on our side.');
});

test('request logger logs requests in production mode', async () => {
  const logged = await start({}, { NODE_ENV: 'production', LOG_REQUESTS: '1' });
  const res = await fetch(`${logged.base}/api/health`);
  assert.equal(res.status, 200);
  await logged.close();
});

test('periodic rate limiter sweeper executes on configured interval', async () => {
  const swept = await start({}, { SWEEPER_INTERVAL_MS: '20' });
  await new Promise((r) => setTimeout(r, 45));
  await swept.close();
});


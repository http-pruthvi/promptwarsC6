import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

import { HttpError } from './errors.js';
import { TtlCache } from './cache.js';
import { createRateLimiter } from './ratelimit.js';
import { searchPlaces } from './geo.js';
import { fetchAirQuality } from './airquality.js';
import { buildAdvice } from './advisor.js';
import { createAssistant, DEFAULT_MODEL } from './assistant.js';
import { validateAdviceRequest, validateAskRequest, validateGeocodeQuery } from './validate.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MAX_BODY_BYTES = 16 * 1024;
const VERSION = '1.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt', '.webmanifest']);
const gzipCache = new Map();

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const type = String(req.headers['content-type'] ?? '');
    if (!type.toLowerCase().startsWith('application/json')) {
      reject(new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the request as application/json.'));
      return;
    }
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    // Past the limit we stop buffering (memory stays bounded) but let the request finish,
    // so the client receives a clean 413 instead of a connection reset.
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.'));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new HttpError(400, 'INVALID_JSON', 'Request body is not valid JSON.'));
      }
    });
    req.on('error', () => reject(new HttpError(400, 'BAD_REQUEST', 'Could not read the request.')));
  });
}

function clientKey(req, trustProxy) {
  if (trustProxy) {
    const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

const placeLabel = (p) => [p.name, p.admin1, p.country].filter(Boolean).join(', ');

/**
 * Creates and configures the HTTP server instance.
 * All external dependencies (networking, clocks, environment) are injectable for offline testing.
 *
 * @param {Object} [options] Server options
 * @param {NodeJS.ProcessEnv} [options.env=process.env] Environment configuration
 * @param {typeof fetch} [options.fetchImpl=fetch] Injectable HTTP client
 * @param {() => number} [options.now] Epoch provider
 * @param {string} [options.publicDir=PUBLIC_DIR] Directory containing static client assets
 * @returns {import('node:http').Server} Configured Node.js HTTP server instance
 */
export function createApp({ env = process.env, fetchImpl = fetch, now = () => Date.now(), publicDir = PUBLIC_DIR } = {}) {
  const assistant = createAssistant({
    apiKey: env.GEMINI_API_KEY ?? '',
    model: env.GEMINI_MODEL || DEFAULT_MODEL,
    fetchImpl,
  });
  const aqCache = new TtlCache({ ttlMs: 10 * 60 * 1000, max: 200, now });
  const trustProxy = env.TRUST_PROXY === '1';
  const apiLimiter = createRateLimiter({ windowMs: 60_000, max: Number(env.RATE_LIMIT_PER_MIN) || 40, now });
  const aiLimiter = createRateLimiter({ windowMs: 60_000, max: Number(env.AI_RATE_LIMIT_PER_MIN) || 10, now });

  async function loadAirQuality(lat, lon) {
    const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const hit = aqCache.get(key);
    if (hit) return hit;
    const fresh = await fetchAirQuality({ lat, lon }, { fetchImpl, now: now() });
    aqCache.set(key, fresh);
    return fresh;
  }

  async function handleAdvice(req) {
    const input = validateAdviceRequest(await readJsonBody(req));
    let place = input.location?.name ?? '';
    let coords = input.location && 'lat' in input.location ? input.location : null;

    if (input.location && 'query' in input.location) {
      const [first] = await searchPlaces(input.location.query, { fetchImpl });
      if (!first) {
        if (!input.manual) throw new HttpError(404, 'PLACE_NOT_FOUND', 'We could not find that place. Try a nearby city or enter a PM2.5 reading.');
      } else {
        coords = { lat: first.latitude, lon: first.longitude };
        place = placeLabel(first);
      }
    }

    let aq = null;
    let degraded = false;
    if (coords && !input.manual) {
      aq = await loadAirQuality(coords.lat, coords.lon);
    } else if (coords && input.manual) {
      try {
        aq = await loadAirQuality(coords.lat, coords.lon);
      } catch {
        degraded = true;
      }
    }

    const advice = buildAdvice({ aq, manual: input.manual, profile: input.profile, lang: input.lang, place });
    const ai = await assistant.brief(advice, input.profile);
    return {
      ...advice,
      brief: ai.text,
      ai: { source: ai.source, model: ai.source === 'gemini' ? assistant.model : null },
      degraded,
    };
  }

  async function handleAsk(req) {
    const input = validateAskRequest(await readJsonBody(req));
    const answer = await assistant.ask(input);
    return { answer: answer.text, ai: { source: answer.source, model: answer.source === 'gemini' ? assistant.model : null } };
  }

  async function serveStatic(req, res, pathname) {
    const rel = pathname === '/' ? '/index.html' : pathname;
    const file = path.normalize(path.join(publicDir, rel));
    if (!file.startsWith(publicDir + path.sep) && file !== publicDir) {
      return sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'Not found.' } });
    }
    try {
      const [info, raw] = await Promise.all([stat(file), readFile(file)]);
      let data = raw;
      const version = `${info.mtimeMs}:${info.size}`;
      const ext = path.extname(file).toLowerCase();
      const headers = {
        ...SECURITY_HEADERS,
        'Content-Type': MIME[ext] ?? 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        Vary: 'Accept-Encoding',
      };
      if (COMPRESSIBLE.has(ext) && data.length > 512 && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
        let packed = gzipCache.get(file);
        if (!packed || packed.version !== version) {
          packed = { version, body: gzipSync(data, { level: 9 }) };
          gzipCache.set(file, packed);
        }
        data = packed.body;
        headers['Content-Encoding'] = 'gzip';
      }
      headers['Content-Length'] = data.length;
      res.writeHead(200, headers);
      return res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      return sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'Not found.' } });
    }
  }

  const server = http.createServer(async (req, res) => {
    const started = now();
    const url = new URL(req.url ?? '/', 'http://localhost');
    const { pathname } = url;
    try {
      if (pathname.startsWith('/api/')) {
        const key = clientKey(req, trustProxy);
        const limit = apiLimiter.check(key);
        if (!limit.allowed) {
          throw new HttpError(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.', { retryAfterSec: limit.retryAfterSec });
        }

        if (pathname === '/api/health' && req.method === 'GET') {
          sendJson(res, 200, { status: 'ok', version: VERSION, ai: assistant.enabled });
        } else if (pathname === '/api/geocode' && req.method === 'GET') {
          const q = validateGeocodeQuery(url.searchParams.get('q'));
          sendJson(res, 200, { results: await searchPlaces(q, { fetchImpl }) });
        } else if (pathname === '/api/advice' && req.method === 'POST') {
          sendJson(res, 200, await handleAdvice(req));
        } else if (pathname === '/api/ask' && req.method === 'POST') {
          const ai = aiLimiter.check(key);
          if (!ai.allowed) {
            throw new HttpError(429, 'RATE_LIMITED', 'Too many questions. Please wait a moment and try again.', { retryAfterSec: ai.retryAfterSec });
          }
          sendJson(res, 200, await handleAsk(req));
        } else if (pathname.startsWith('/api/')) {
          const known = ['/api/health', '/api/geocode', '/api/advice', '/api/ask'];
          if (known.includes(pathname)) throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
          throw new HttpError(404, 'NOT_FOUND', 'Unknown endpoint.');
        }
      } else if (req.method === 'GET' || req.method === 'HEAD') {
        await serveStatic(req, res, decodeURIComponent(pathname));
      } else {
        throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
      }
    } catch (err) {
      if (err instanceof HttpError) {
        const headers = err.extra?.retryAfterSec ? { 'Retry-After': String(err.extra.retryAfterSec) } : {};
        sendJson(res, err.status, { error: { code: err.code, message: err.message, ...err.extra } }, headers);
      } else {
        console.error(JSON.stringify({ level: 'error', msg: 'unhandled', name: err?.name }));
        sendJson(res, 500, { error: { code: 'INTERNAL', message: 'Something went wrong on our side.' } });
      }
    } finally {
      if (env.LOG_REQUESTS !== '0' && env.NODE_ENV !== 'test') {
        console.log(JSON.stringify({ level: 'info', method: req.method, path: pathname, status: res.statusCode, ms: now() - started }));
      }
    }
  });

  server.requestTimeout = 20_000;
  server.headersTimeout = 10_000;
  const sweepIntervalMs = Number(env.SWEEPER_INTERVAL_MS) || 60_000;
  const sweeper = setInterval(() => {
    apiLimiter.sweep();
    aiLimiter.sweep();
  }, sweepIntervalMs);
  sweeper.unref();
  server.on('close', () => clearInterval(sweeper));

  return server;
}

import { HttpError } from './errors.js';

/**
 * GET a JSON document with a hard timeout. Upstream failures become a 502 HttpError
 * with a stable code so callers can degrade gracefully (for example manual PM2.5 entry).
 */
export async function getJson(url, { fetchImpl = fetch, timeoutMs = 8000, errorCode = 'UPSTREAM_UNAVAILABLE' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new HttpError(502, errorCode, 'An upstream data service returned an error.');
    }
    return await res.json();
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(502, errorCode, 'An upstream data service could not be reached.');
  } finally {
    clearTimeout(timer);
  }
}

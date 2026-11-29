/**
 * Fixed-window, in-memory rate limiter keyed by client identifier.
 * Prevents denial of service and API abuse.
 *
 * @param {Object} [options]
 * @param {number} [options.windowMs=60000] Rate window duration in milliseconds
 * @param {number} [options.max=30] Maximum allowed requests per window
 * @param {() => number} [options.now] Epoch provider
 * @returns {{ check: (key: string) => { allowed: boolean, remaining: number, retryAfterSec: number }, sweep: () => void, size: number }}
 */
export function createRateLimiter({ windowMs = 60_000, max = 30, now = () => Date.now() } = {}) {
  const hits = new Map();

  function check(key) {
    const t = now();
    const entry = hits.get(key);
    if (!entry || entry.reset <= t) {
      hits.set(key, { count: 1, reset: t + windowMs });
      return { allowed: true, remaining: max - 1, retryAfterSec: 0 };
    }
    entry.count += 1;
    const retryAfterSec = Math.max(1, Math.ceil((entry.reset - t) / 1000));
    return { allowed: entry.count <= max, remaining: Math.max(0, max - entry.count), retryAfterSec };
  }

  function sweep() {
    const t = now();
    for (const [k, v] of hits) if (v.reset <= t) hits.delete(k);
  }

  return { check, sweep, get size() { return hits.size; } };
}

/**
 * In-memory TTL cache with LRU-style oldest entry eviction and size bounding.
 * @template T
 */
export class TtlCache {
  /**
   * @param {Object} [options]
   * @param {number} [options.ttlMs=600000] Time-to-live per entry in milliseconds
   * @param {number} [options.max=200] Maximum entries retained
   * @param {() => number} [options.now] Epoch provider
   */
  constructor({ ttlMs = 10 * 60 * 1000, max = 200, now = () => Date.now() } = {}) {
    this.ttlMs = ttlMs;
    this.max = max;
    this.now = now;
    this.map = new Map();
  }

  /**
   * Retrieves a non-expired entry by key.
   * @param {string} key
   * @returns {T|undefined}
   */
  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }

  /**
   * Stores an entry with a fresh expiration and enforces max capacity.
   * @param {string} key
   * @param {T} value
   */
  set(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { value, expires: this.now() + this.ttlMs });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }

  /**
   * Returns current count of stored entries.
   * @returns {number}
   */
  get size() {
    return this.map.size;
  }
}

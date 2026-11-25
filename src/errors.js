/**
 * Error type that carries an HTTP status and a stable machine-readable code.
 * The API never leaks stack traces or upstream details; clients get `code` + `message`.
 */
export class HttpError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} code Stable error code, e.g. INVALID_INPUT
   * @param {string} message Safe, human-readable message
   * @param {object} [extra] Extra safe fields (for example `field`)
   */
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

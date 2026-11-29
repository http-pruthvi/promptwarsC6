/**
 * @fileoverview Production entry point for Saans Saathi.
 * Loads local environment variables if available, instantiates the HTTP server application,
 * binds to the configured port, and manages graceful process termination.
 */

import { existsSync } from 'node:fs';
import { createApp } from './src/app.js';

// Load .env for local development (Node 20.12+). Real environment variables win.
if (existsSync('.env') && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile('.env');
  } catch {
    /* ignore a malformed .env */
  }
}

/** @type {number} Listening port */
const port = Number(process.env.PORT) || 3000;

/** @type {import('node:http').Server} Application server instance */
const server = createApp();

server.listen(port, '0.0.0.0', () => {
  console.log(JSON.stringify({ level: 'info', msg: 'listening', port, ai: Boolean(process.env.GEMINI_API_KEY) }));
});

/**
 * Handles graceful process shutdown on SIGTERM / SIGINT signals.
 */
function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

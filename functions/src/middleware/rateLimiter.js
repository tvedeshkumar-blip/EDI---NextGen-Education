"use strict";

const {rateLimited} = require("../utils/errors");

/**
 * Per-instance in-memory sliding window store: Map<key, Array<number>>.
 *
 * Limitations of per-instance rate limiting:
 * - Counters reset on Cloud Function cold starts or container restarts.
 * - With maxInstances > 1, each instance tracks its own independent window,
 *   so effective burst capacity scales with active instances.
 * - Rate limiting complements (never replaces) requireAuth / requireAdmin.
 */
const rateLimitStore = new Map();
const CLEANUP_MAX_AGE_MS = 300000;
const MAX_STORE_KEYS = 10000;

/**
 * Removes expired timestamp entries from the in-memory store.
 * @param {number} [now] - Current epoch time in ms (for deterministic testing).
 * @return {number} Number of keys removed.
 */
function cleanupRateLimitStore(now = Date.now()) {
  let removed = 0;
  for (const [key, timestamps] of rateLimitStore.entries()) {
    const valid = timestamps.filter((t) => now - t < CLEANUP_MAX_AGE_MS);
    if (valid.length === 0) {
      rateLimitStore.delete(key);
      removed += 1;
    } else {
      rateLimitStore.set(key, valid);
    }
  }
  return removed;
}

// Periodic cleanup every 5 minutes to prevent memory leaks
setInterval(() => {
  cleanupRateLimitStore();
}, CLEANUP_MAX_AGE_MS).unref();

/**
 * Extracts a trustworthy server-observed client IP for unauthenticated callers.
 * Uses request.rawRequest.ip (set by Cloud Run / Express) and does not blindly
 * trust raw client-supplied X-Forwarded-For headers.
 *
 * @param {object} request - Firebase Functions v2 CallableRequest.
 * @return {string|null} Normalized client IP or null if unavailable.
 */
function extractClientIp(request) {
  const rawIp = request && request.rawRequest && request.rawRequest.ip;
  if (typeof rawIp === "string") {
    const trimmed = rawIp.trim();
    if (trimmed.length > 0) {
      return trimmed.slice(0, 64);
    }
  }
  return null;
}

/**
 * Builds an endpoint-namespaced rate-limit key that isolates:
 * - Different endpoints/functions from exhausting each other's quotas.
 * - Authenticated callers (uid:) from unauthenticated callers (ip: / anon:).
 *
 * @param {string} endpoint - Cloud Function name (e.g. "submitQuizAnswers").
 * @param {object} request - Firebase Functions v2 CallableRequest.
 * @return {string} Namespaced rate-limit key.
 */
function buildRateLimitKey(endpoint, request) {
  const safeEndpoint =
    typeof endpoint === "string" && endpoint.trim().length > 0 ?
      endpoint.trim() :
      "default";

  if (request && request.auth && request.auth.uid) {
    return `${safeEndpoint}:uid:${request.auth.uid}`;
  }

  const clientIp = extractClientIp(request);
  if (clientIp) {
    return `${safeEndpoint}:ip:${clientIp}`;
  }

  return `${safeEndpoint}:anon:anonymous`;
}

/**
 * Enforces per-caller sliding-window rate limits for backend operations.
 * @param {string} key - Namespaced rate-limit identifier.
 * @param {number} [maxRequests=30] - Max operations permitted in window.
 * @param {number} [windowMs=60000] - Window duration in milliseconds.
 * @param {number} [now] - Optional epoch ms timestamp (for tests).
 */
function checkRateLimit(
    key,
    maxRequests = 30,
    windowMs = 60000,
    now = Date.now(),
) {
  const windowStart = now - windowMs;

  if (!rateLimitStore.has(key) && rateLimitStore.size >= MAX_STORE_KEYS) {
    cleanupRateLimitStore(now);
    if (rateLimitStore.size >= MAX_STORE_KEYS) {
      const oldestKey = rateLimitStore.keys().next().value;
      if (oldestKey !== undefined) {
        rateLimitStore.delete(oldestKey);
      }
    }
  }

  const timestamps = rateLimitStore.get(key) || [];
  const validTimestamps = timestamps.filter((ts) => ts > windowStart);

  if (validTimestamps.length >= maxRequests) {
    throw rateLimited(
        `Rate limit exceeded (${maxRequests} req/${windowMs / 1000}s). ` +
        "Please wait before trying again.",
    );
  }

  validTimestamps.push(now);
  rateLimitStore.set(key, validTimestamps);
}

/**
 * Resets rate limit records (primarily for testing).
 */
function resetRateLimits() {
  rateLimitStore.clear();
}

/**
 * Returns the current number of tracked keys (primarily for testing).
 * @return {number} Store size.
 */
function getRateLimitStoreSize() {
  return rateLimitStore.size;
}

module.exports = {
  checkRateLimit,
  resetRateLimits,
  buildRateLimitKey,
  extractClientIp,
  cleanupRateLimitStore,
  getRateLimitStoreSize,
  MAX_STORE_KEYS,
  CLEANUP_MAX_AGE_MS,
};

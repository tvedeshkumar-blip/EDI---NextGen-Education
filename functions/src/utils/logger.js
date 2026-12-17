"use strict";

const logger = require("firebase-functions/logger");

const SENSITIVE_PATTERN = new RegExp(
    [
      "password",
      "passwd",
      "secret",
      "token",
      "apikey",
      "credential",
      "authorization",
      "creditcard",
      "privatekey",
      "cookie",
    ].join("|"),
    "i",
);

/**
 * Checks whether a log object key is sensitive (case-insensitive,
 * ignoring underscores and hyphens).
 * @param {string} key - Property key name.
 * @return {boolean}
 */
function isSensitiveKey(key) {
  const normalized = String(key).toLowerCase().replace(/[_-]/g, "");
  if (SENSITIVE_PATTERN.test(normalized)) {
    return true;
  }
  return normalized === "email" || normalized.endsWith("email");
}

/**
 * Recursively redacts sensitive keys from log payloads and handles
 * Error objects and circular references safely.
 * @param {*} data - Payload to sanitize.
 * @param {WeakSet} [seen] - Active ancestor object references.
 * @return {*} Sanitized payload.
 */
function sanitize(data, seen = new WeakSet()) {
  if (!data || typeof data !== "object") {
    return data;
  }

  if (seen.has(data)) {
    return "[CIRCULAR]";
  }

  seen.add(data);
  try {
    if (Array.isArray(data)) {
      return data.map((item) => sanitize(item, seen));
    }

    const source = data instanceof Error ?
      {
        name: data.name,
        message: data.message,
        ...(data.code !== undefined ? {code: data.code} : {}),
        stack: data.stack,
        ...data,
      } :
      data;

    const cleaned = {};
    for (const [key, value] of Object.entries(source)) {
      if (isSensitiveKey(key)) {
        cleaned[key] = "[REDACTED]";
      } else if (typeof value === "object" && value !== null) {
        cleaned[key] = sanitize(value, seen);
      } else {
        cleaned[key] = value;
      }
    }
    return cleaned;
  } finally {
    seen.delete(data);
  }
}

const secureLogger = {
  info: (message, context = {}) => {
    logger.info(message, sanitize(context));
  },
  warn: (message, context = {}) => {
    logger.warn(message, sanitize(context));
  },
  error: (message, error = {}) => {
    logger.error(message, sanitize(error));
  },
  sanitize,
  isSensitiveKey,
};

module.exports = secureLogger;


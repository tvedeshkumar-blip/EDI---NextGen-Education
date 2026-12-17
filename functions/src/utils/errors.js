"use strict";

const {HttpsError} = require("firebase-functions/v2/https");
const secureLogger = require("./logger");

const loggedErrors = new WeakSet();

/**
 * Creates an unauthenticated error.
 * @param {string} message - Error description.
 * @return {HttpsError}
 */
function unauthenticated(message = "Authentication required.") {
  return new HttpsError("unauthenticated", message);
}

/**
 * Creates a permission denied error.
 * @param {string} message - Error description.
 * @return {HttpsError}
 */
function permissionDenied(message = "Insufficient permissions.") {
  return new HttpsError("permission-denied", message);
}

/**
 * Creates a not found error.
 * @param {string} message - Error description.
 * @return {HttpsError}
 */
function notFound(message = "Resource not found.") {
  return new HttpsError("not-found", message);
}

/**
 * Creates an invalid argument error.
 * @param {string} message - Error description.
 * @param {*} details - Optional structured error details.
 * @return {HttpsError}
 */
function invalidArgument(message = "Invalid input data.", details = null) {
  return new HttpsError("invalid-argument", message, details);
}

/**
 * Creates a resource exhausted (rate limited) error.
 * @param {string} message - Error description.
 * @return {HttpsError}
 */
function rateLimited(message = "Too many requests. Please try again later.") {
  return new HttpsError("resource-exhausted", message);
}

/**
 * Creates an internal server error.
 * @param {string} message - Error description.
 * @return {HttpsError}
 */
function internal(message = "An unexpected server error occurred.") {
  return new HttpsError("internal", message);
}

/**
 * Checks whether an error is already a Firebase HttpsError.
 * @param {*} err - Caught error value.
 * @return {boolean}
 */
function isHttpsError(err) {
  return err instanceof HttpsError || (
    Boolean(err) &&
    typeof err === "object" &&
    err.name === "HttpsError" &&
    typeof err.code === "string"
  );
}

/**
 * Normalizes any thrown error from a callable handler:
 * - Preserves existing HttpsError instances and their safe client messages.
 * - Logs unexpected errors once via secureLogger.error.
 * - Converts unexpected errors into a generic internal HttpsError.
 *
 * @param {string} endpointName - Callable function name.
 * @param {*} err - Caught error.
 * @param {object} [request] - Optional callable request for uid context.
 * @param {object} [loggerOverride] - Optional logger for testing.
 * @return {HttpsError} Safe HttpsError to throw to the client.
 */
function normalizeCallableError(
    endpointName,
    err,
    request = null,
    loggerOverride = secureLogger,
) {
  if (isHttpsError(err)) {
    return err;
  }

  if (err && typeof err === "object") {
    if (!loggedErrors.has(err)) {
      loggedErrors.add(err);
      loggerOverride.error(`Unhandled error in ${endpointName}`, {
        endpoint: endpointName,
        uid: request && request.auth ? request.auth.uid : null,
        errorName: err.name || "Error",
        errorCode: err.code || null,
        message: err.message || "Unexpected error",
        stack: err.stack || null,
      });
    }
  } else {
    loggerOverride.error(`Unhandled error in ${endpointName}`, {
      endpoint: endpointName,
      uid: request && request.auth ? request.auth.uid : null,
      errorName: typeof err,
      message: String(err),
    });
  }

  return internal("An unexpected server error occurred.");
}

/**
 * Wraps a callable Cloud Function handler with centralized error handling.
 * @param {string} endpointName - Callable function name.
 * @param {Function} handler - Async callable handler `(request) => Promise`.
 * @param {object} [deps] - Optional `{logger}` override for testing.
 * @return {Function} Wrapped callable handler.
 */
function withErrorHandling(endpointName, handler, deps = {}) {
  const loggerImpl = deps.logger || secureLogger;
  return async (request) => {
    try {
      return await handler(request);
    } catch (err) {
      throw normalizeCallableError(endpointName, err, request, loggerImpl);
    }
  };
}

module.exports = {
  HttpsError,
  unauthenticated,
  permissionDenied,
  notFound,
  invalidArgument,
  rateLimited,
  internal,
  isHttpsError,
  normalizeCallableError,
  withErrorHandling,
};

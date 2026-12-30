"use strict";

const {setGlobalOptions} = require("firebase-functions");
const {onCall} = require("firebase-functions/v2/https");
const {getApps} = require("./src/config/firebase");
const secureLogger = require("./src/utils/logger");
const {
  buildRateLimitKey,
  checkRateLimit,
} = require("./src/middleware/rateLimiter");
const authMiddleware = require("./src/middleware/auth");
const errorUtils = require("./src/utils/errors");
const {
  saveEducationalContent,
  deleteEducationalContent,
} = require("./src/modules/content/contentManager");
const {
  submitQuizAnswersHandler,
} = require("./src/modules/quizzes/quizGrader");

// Limit the maximum number of function instances to prevent excessive scale.
setGlobalOptions({maxInstances: 10});

/**
 * Foundation Health Check Callable Function.
 * Verifies backend connectivity, Admin SDK status, and security utilities.
 */
exports.healthCheck = onCall(
    errorUtils.withErrorHandling("healthCheck", async (request) => {
      const callerId = request.auth ? request.auth.uid : "unauthenticated";
      checkRateLimit(buildRateLimitKey("healthCheck", request), 60, 60000);

      secureLogger.info("Backend foundation health check executed", {
        callerId,
      });

      return {
        status: "healthy",
        service: "NextGen Education Backend Foundation",
        timestamp: new Date().toISOString(),
        adminInitialized: Boolean(getApps().length > 0),
      };
    }),
);

/**
 * Admin Educational Content Save/Update Endpoint.
 * Strictly verifies admin custom claim (token.admin === true) and schema.
 */
exports.adminSaveContent = onCall(
    errorUtils.withErrorHandling("adminSaveContent", async (request) => {
      checkRateLimit(
          buildRateLimitKey("adminSaveContent", request),
          30,
          60000,
      );
      return await saveEducationalContent(request);
    }),
);

/**
 * Admin Educational Content Deletion Endpoint.
 * Strictly verifies admin custom claim (token.admin === true).
 */
exports.adminDeleteContent = onCall(
    errorUtils.withErrorHandling("adminDeleteContent", async (request) => {
      checkRateLimit(
          buildRateLimitKey("adminDeleteContent", request),
          30,
          60000,
      );
      return await deleteEducationalContent(request);
    }),
);

/**
 * Authenticated Student Quiz Submission & Server-Side Grading Endpoint.
 * Enforces auth, answer-key privacy, and duplicate attempt protection.
 */
exports.submitQuizAnswers = onCall(
    errorUtils.withErrorHandling("submitQuizAnswers", async (request) => {
      checkRateLimit(
          buildRateLimitKey("submitQuizAnswers", request),
          20,
          60000,
      );
      return await submitQuizAnswersHandler(request);
    }),
);

// Export foundational modules for internal testing and downstream phases
exports.foundation = {
  authMiddleware,
  errorUtils,
  secureLogger,
};

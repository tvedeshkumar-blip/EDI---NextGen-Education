"use strict";

const {describe, it, beforeEach} = require("node:test");
const assert = require("node:assert/strict");

const {admin, getDb, getAuth, getStorage} = require("../src/config/firebase");
const {
  unauthenticated,
  permissionDenied,
  notFound,
  invalidArgument,
  rateLimited,
  internal,
  withErrorHandling,
  normalizeCallableError,
} = require("../src/utils/errors");
const secureLogger = require("../src/utils/logger");
const {
  requireAuth,
  requireAdmin,
  extractUser,
} = require("../src/middleware/auth");
const {
  checkRateLimit,
  resetRateLimits,
} = require("../src/middleware/rateLimiter");

describe("Phase 1: Backend Foundation Tests", () => {
  describe("Firebase Admin Initialization", () => {
    it("should initialize Firebase Admin singleton without error", () => {
      assert.ok(admin);
      assert.ok(admin.apps.length > 0);
    });

    it("should provide lazy singleton getters for firestore, auth, storage",
        () => {
          const db = getDb();
          const auth = getAuth();
          const storage = getStorage();
          assert.ok(db);
          assert.ok(auth);
          assert.ok(storage);
          assert.strictEqual(getDb(), db);
          assert.strictEqual(getAuth(), auth);
          assert.strictEqual(getStorage(), storage);
        });
  });

  describe("Standardized Error Factories", () => {
    it("should create unauthenticated HttpsError with correct code", () => {
      const err = unauthenticated("Sign in required");
      assert.equal(err.code, "unauthenticated");
      assert.equal(err.message, "Sign in required");
    });

    it("should create permission-denied HttpsError with correct code", () => {
      const err = permissionDenied("Admins only");
      assert.equal(err.code, "permission-denied");
      assert.equal(err.message, "Admins only");
    });

    it("should create not-found HttpsError", () => {
      const err = notFound("Component not found");
      assert.equal(err.code, "not-found");
    });

    it("should create invalid-argument HttpsError with details", () => {
      const err = invalidArgument("Bad field", {field: "email"});
      assert.equal(err.code, "invalid-argument");
      assert.deepEqual(err.details, {field: "email"});
    });

    it("should create resource-exhausted HttpsError for rate limits", () => {
      const err = rateLimited();
      assert.equal(err.code, "resource-exhausted");
    });

    it("should create internal HttpsError", () => {
      const err = internal();
      assert.equal(err.code, "internal");
    });
  });

  describe("Secure Logger Sanitization", () => {
    it("should redact sensitive fields recursively", () => {
      const raw = {
        username: "student1",
        password: "SuperSecretPassword123!",
        meta: {
          token: "eyJhbGciOi...",
          apiKey: "AIzaSy...",
          normalData: 42,
        },
      };

      const cleaned = secureLogger.sanitize(raw);

      assert.equal(cleaned.username, "student1");
      assert.equal(cleaned.password, "[REDACTED]");
      assert.equal(cleaned.meta.token, "[REDACTED]");
      assert.equal(cleaned.meta.apiKey, "[REDACTED]");
      assert.equal(cleaned.meta.normalData, 42);
    });

    it("should handle null and primitive inputs cleanly", () => {
      assert.equal(secureLogger.sanitize(null), null);
      assert.equal(secureLogger.sanitize("string"), "string");
      assert.equal(secureLogger.sanitize(123), 123);
    });

    it("should redact mixed-case, uppercase, and PII keys", () => {
      const raw = {
        uid: "stu-42",
        PASSWORD: "test-value-1",
        AccessToken: "test-value-2",
        REFRESH_TOKEN: "test-value-3",
        Authorization: "Bearer test-value-4",
        Client_Secret: "test-value-5",
        API_KEY: "test-value-6",
        userCredential: "test-value-7",
        Email: "student@example.edu",
        user_email: "alt@example.edu",
        nested: [{xApiKey: "test-value-8", safeFlag: true}],
      };

      const cleaned = secureLogger.sanitize(raw);
      const serialized = JSON.stringify(cleaned);

      assert.equal(cleaned.uid, "stu-42");
      assert.equal(cleaned.PASSWORD, "[REDACTED]");
      assert.equal(cleaned.AccessToken, "[REDACTED]");
      assert.equal(cleaned.REFRESH_TOKEN, "[REDACTED]");
      assert.equal(cleaned.Authorization, "[REDACTED]");
      assert.equal(cleaned.Client_Secret, "[REDACTED]");
      assert.equal(cleaned.API_KEY, "[REDACTED]");
      assert.equal(cleaned.userCredential, "[REDACTED]");
      assert.equal(cleaned.Email, "[REDACTED]");
      assert.equal(cleaned.user_email, "[REDACTED]");
      assert.equal(cleaned.nested[0].xApiKey, "[REDACTED]");
      assert.equal(cleaned.nested[0].safeFlag, true);
      assert.equal(serialized.includes("test-value-"), false);
      assert.equal(serialized.includes("example.edu"), false);
    });

    it("should handle circular references and Error objects safely", () => {
      const circular = {uid: "u1", secret: "hidden-secret"};
      circular.self = circular;

      const sanitizedCircular = secureLogger.sanitize(circular);
      assert.equal(sanitizedCircular.uid, "u1");
      assert.equal(sanitizedCircular.secret, "[REDACTED]");
      assert.equal(sanitizedCircular.self, "[CIRCULAR]");

      const err = new Error("Database write failed");
      err.code = "ABORTED";
      err.token = "leaked-token-val";
      const sanitizedErr = secureLogger.sanitize(err);
      assert.equal(sanitizedErr.name, "Error");
      assert.equal(sanitizedErr.message, "Database write failed");
      assert.equal(sanitizedErr.code, "ABORTED");
      assert.equal(sanitizedErr.token, "[REDACTED]");
      assert.ok(sanitizedErr.stack);
    });
  });

  describe("Authentication Middleware", () => {
    it("should accept valid authenticated student caller", () => {
      const mockReq = {
        auth: {
          uid: "student-123",
          token: {email: "student@nextgen.edu", role: "student"},
        },
      };

      const user = requireAuth(mockReq);
      assert.equal(user.uid, "student-123");
    });

    it("should reject unauthenticated request", () => {
      const mockReq = {auth: null};
      assert.throws(() => requireAuth(mockReq), {
        code: "unauthenticated",
      });
    });

    it("should reject student callers from admin-only operations", () => {
      const mockReq = {
        auth: {
          uid: "student-456",
          token: {email: "alex@nextgen.edu", role: "student"},
        },
      };

      assert.throws(() => requireAdmin(mockReq), {
        code: "permission-denied",
      });
    });

    it("should allow verified admin with admin custom claim", () => {
      const mockReq = {
        auth: {
          uid: "admin-789",
          token: {email: "prof.sharma@nextgen.edu", admin: true},
        },
      };

      const adminUser = requireAdmin(mockReq);
      assert.equal(adminUser.uid, "admin-789");
    });

    it("should reject admin email when admin claim is absent", () => {
      const mockReq = {
        auth: {
          uid: "admin-001",
          token: {email: "admin@nextgen.edu"},
        },
      };

      assert.throws(() => requireAdmin(mockReq), {
        code: "permission-denied",
      });
    });

    it("should reject token.role=admin when admin claim is absent", () => {
      const mockReq = {
        auth: {
          uid: "attacker-002",
          token: {role: "admin"},
        },
      };

      assert.throws(() => requireAdmin(mockReq), {
        code: "permission-denied",
      });
    });

    it("extractUser should return null for unauthenticated requests", () => {
      assert.equal(extractUser({auth: null}), null);
    });
  });

  describe("Rate Limiting Middleware", () => {
    beforeEach(() => {
      resetRateLimits();
    });

    it("should allow requests within threshold", () => {
      assert.doesNotThrow(() => {
        checkRateLimit("test-user-1", 5, 1000);
        checkRateLimit("test-user-1", 5, 1000);
        checkRateLimit("test-user-1", 5, 1000);
      });
    });

    it("should reject requests exceeding threshold", () => {
      checkRateLimit("test-user-2", 2, 1000);
      checkRateLimit("test-user-2", 2, 1000);

      assert.throws(() => checkRateLimit("test-user-2", 2, 1000), {
        code: "resource-exhausted",
      });
    });

    it("resetRateLimits should clear window records", () => {
      checkRateLimit("test-user-3", 1, 1000);
      assert.throws(() => checkRateLimit("test-user-3", 1, 1000));

      resetRateLimits();
      assert.doesNotThrow(() => checkRateLimit("test-user-3", 1, 1000));
    });
  });

  describe("Centralized Error Handling", () => {
    it("should preserve HttpsError without error logging", async () => {
      const logged = [];
      const mockLogger = {
        error: (msg, ctx) => logged.push({msg, ctx}),
      };

      const wrapped = withErrorHandling("testEndpoint", async () => {
        throw permissionDenied("Administrative privileges required.");
      }, {logger: mockLogger});

      await assert.rejects(() => wrapped({auth: {uid: "u1"}}), (err) => {
        assert.equal(err.code, "permission-denied");
        assert.equal(err.message, "Administrative privileges required.");
        return true;
      });
      assert.equal(logged.length, 0);
    });

    it("should convert unexpected errors and redact internals", async () => {
      const logged = [];
      const mockLogger = {
        error: (msg, ctx) => {
          logged.push({msg, ctx: secureLogger.sanitize(ctx)});
        },
      };

      const dbErr = new Error(
          "Firestore ABORTED at projects/p/databases/(default) token=secret123",
      );
      dbErr.code = 10;

      const wrapped = withErrorHandling("submitQuizAnswers", async () => {
        throw dbErr;
      }, {logger: mockLogger});

      await assert.rejects(() => wrapped({auth: {uid: "stu-1"}}), (err) => {
        assert.equal(err.code, "internal");
        assert.equal(err.message, "An unexpected server error occurred.");
        assert.equal(err.details, undefined);
        return true;
      });

      assert.equal(logged.length, 1);
      assert.equal(logged[0].msg, "Unhandled error in submitQuizAnswers");
      assert.equal(logged[0].ctx.uid, "stu-1");
      assert.equal(logged[0].ctx.errorCode, 10);
    });

    it("should not log the same unexpected error instance twice", () => {
      const logged = [];
      const mockLogger = {
        error: (msg, ctx) => logged.push({msg, ctx}),
      };
      const sharedErr = new Error("Transient failure");

      const first = normalizeCallableError(
          "adminSaveContent",
          sharedErr,
          {auth: {uid: "adm-1"}},
          mockLogger,
      );
      const second = normalizeCallableError(
          "adminSaveContent",
          sharedErr,
          {auth: {uid: "adm-1"}},
          mockLogger,
      );

      assert.equal(first.code, "internal");
      assert.equal(second.code, "internal");
      assert.equal(logged.length, 1);
    });
  });
});

"use strict";

const {describe, it, beforeEach} = require("node:test");
const assert = require("node:assert/strict");
const {
  buildRateLimitKey,
  extractClientIp,
  checkRateLimit,
  resetRateLimits,
  cleanupRateLimitStore,
  getRateLimitStoreSize,
  CLEANUP_MAX_AGE_MS,
} = require("../src/middleware/rateLimiter");

describe("Phase 6 Stage 2 Task 2: Hardened Instance Rate Limiter", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("should isolate quotas independently across endpoints", () => {
    const req = {auth: {uid: "student-1"}};
    const healthKey = buildRateLimitKey("healthCheck", req);
    const quizKey = buildRateLimitKey("submitQuizAnswers", req);

    assert.notEqual(healthKey, quizKey);
    // Exhaust submitQuizAnswers quota (limit 2 for test)
    checkRateLimit(quizKey, 2, 60000, 1000);
    checkRateLimit(quizKey, 2, 60000, 1001);
    assert.throws(() => checkRateLimit(quizKey, 2, 60000, 1002), {
      code: "resource-exhausted",
    });

    // healthCheck quota for the same user must remain unaffected
    assert.doesNotThrow(() => checkRateLimit(healthKey, 60, 60000, 1003));
  });

  it("should isolate authenticated users from each other", () => {
    const keyA = buildRateLimitKey("submitQuizAnswers", {auth: {uid: "uid-a"}});
    const keyB = buildRateLimitKey("submitQuizAnswers", {auth: {uid: "uid-b"}});

    checkRateLimit(keyA, 1, 60000, 1000);
    assert.throws(() => checkRateLimit(keyA, 1, 60000, 1001), {
      code: "resource-exhausted",
    });
    assert.doesNotThrow(() => checkRateLimit(keyB, 1, 60000, 1002));
  });

  it("should isolate unauthenticated callers by rawRequest.ip", () => {
    const reqIp1 = {rawRequest: {ip: "203.0.113.10"}};
    const reqIp2 = {rawRequest: {ip: "203.0.113.11"}};
    const key1 = buildRateLimitKey("healthCheck", reqIp1);
    const key2 = buildRateLimitKey("healthCheck", reqIp2);

    assert.equal(key1, "healthCheck:ip:203.0.113.10");
    assert.equal(key2, "healthCheck:ip:203.0.113.11");

    checkRateLimit(key1, 1, 60000, 1000);
    assert.throws(() => checkRateLimit(key1, 1, 60000, 1001), {
      code: "resource-exhausted",
    });
    assert.doesNotThrow(() => checkRateLimit(key2, 1, 60000, 1002));
  });

  it("should ignore spoofed x-forwarded-for without rawRequest.ip", () => {
    const spoofedReq = {
      rawRequest: {
        headers: {"x-forwarded-for": "1.2.3.4"},
      },
    };
    assert.equal(extractClientIp(spoofedReq), null);
    assert.equal(
        buildRateLimitKey("healthCheck", spoofedReq),
        "healthCheck:anon:anonymous",
    );
  });

  it("should separate authenticated uid from unauthenticated ip", () => {
    const authKey = buildRateLimitKey("healthCheck", {
      auth: {uid: "user-1"},
      rawRequest: {ip: "203.0.113.10"},
    });
    const anonKey = buildRateLimitKey("healthCheck", {
      rawRequest: {ip: "203.0.113.10"},
    });

    assert.equal(authKey, "healthCheck:uid:user-1");
    assert.equal(anonKey, "healthCheck:ip:203.0.113.10");
    assert.notEqual(authKey, anonKey);
  });

  it("should allow requests again after sliding window expires", () => {
    const key = buildRateLimitKey("submitQuizAnswers", {auth: {uid: "u1"}});
    checkRateLimit(key, 2, 60000, 1000);
    checkRateLimit(key, 2, 60000, 2000);
    assert.throws(() => checkRateLimit(key, 2, 60000, 3000), {
      code: "resource-exhausted",
    });

    // After 60s window expires, requests are permitted again
    assert.doesNotThrow(() => checkRateLimit(key, 2, 60000, 62001));
  });

  it("should prune expired entries during cleanupRateLimitStore", () => {
    const key = buildRateLimitKey("healthCheck", {auth: {uid: "old-user"}});
    checkRateLimit(key, 5, 60000, 1000);
    assert.equal(getRateLimitStoreSize(), 1);

    // Before max age, key stays
    cleanupRateLimitStore(1000 + CLEANUP_MAX_AGE_MS - 1);
    assert.equal(getRateLimitStoreSize(), 1);

    // At/after max age, key is pruned
    const removed = cleanupRateLimitStore(1000 + CLEANUP_MAX_AGE_MS);
    assert.equal(removed, 1);
    assert.equal(getRateLimitStoreSize(), 0);
  });
});

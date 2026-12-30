"use strict";

const {describe, it} = require("node:test");
const assert = require("node:assert/strict");

const {
  MAX_PROGRESS_QUIZ_RESULTS,
  splitQuizData,
  validateQuizSubmission,
  gradeQuizSubmission,
  submitQuizAnswersHandler,
} = require("../src/modules/quizzes/quizGrader");
const {
  assertEmulatorEnvironment,
  loadSourceQuizzes,
} = require("../src/modules/quizzes/quizSeeder");
const {
  saveEducationalContent,
  deleteEducationalContent,
} = require("../src/modules/content/contentManager");

const SAMPLE_QUIZ = {
  id: "quiz-sample",
  title: "Sample Quiz",
  category: "TEST",
  difficulty: "BEGINNER",
  timeLimitMin: 10,
  description: "Sample quiz for unit tests",
  questions: [
    {
      id: "q-1",
      question: "Q1?",
      type: "mcq",
      options: ["A", "B", "C"],
      correctIndex: 1,
      explanation: "B is correct.",
      hint: "Think B",
    },
    {
      id: "q-2",
      question: "Q2?",
      type: "true_false",
      options: ["True", "False"],
      correctIndex: 0,
      explanation: "True is correct.",
      hint: "Think True",
    },
  ],
};

/**
 * Creates a minimal in-memory mock Firestore DB supporting doc(), get(),
 * set(), batch(), and runTransaction() for unit testing.
 *
 * @return {object} Mock Firestore instance and backing store.
 */
function createMockDb() {
  const store = new Map();

  const makeRef = (col, id) => ({
    path: `${col}/${id}`,
    col,
    id,
  });

  const getSnap = (ref) => {
    const data = store.get(ref.path);
    return {
      exists: data !== undefined,
      id: ref.id,
      data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
    };
  };

  const applySet = (ref, data, opts = {}) => {
    if (opts.merge && store.has(ref.path)) {
      store.set(ref.path, {
        ...store.get(ref.path),
        ...JSON.parse(JSON.stringify(data)),
      });
    } else {
      store.set(ref.path, JSON.parse(JSON.stringify(data)));
    }
  };

  const db = {
    _store: store,
    collection: (col) => ({
      doc: (id) => makeRef(col, id),
    }),
    batch: () => {
      const ops = [];
      return {
        _ops: ops,
        set: (ref, data, opts) => ops.push({type: "set", ref, data, opts}),
        delete: (ref) => ops.push({type: "delete", ref}),
        commit: async () => {
          for (const op of ops) {
            if (op.type === "set") {
              applySet(op.ref, op.data, op.opts);
            } else if (op.type === "delete") {
              store.delete(op.ref.path);
            }
          }
        },
      };
    },
    runTransaction: async (fn) => {
      const writes = [];
      const tx = {
        get: async (ref) => getSnap(ref),
        set: (ref, data, opts) => writes.push({ref, data, opts}),
      };
      const result = await fn(tx);
      for (const w of writes) {
        applySet(w.ref, w.data, w.opts);
      }
      return result;
    },
  };

  return db;
}

describe("Phase 4: Secure Quiz Backend (Mocked Unit Tests)", () => {
  describe("splitQuizData & Seeder Safety", () => {
    it("should strip correctIndex and explanation from public quiz", () => {
      const {publicQuiz, answerKey} = splitQuizData(SAMPLE_QUIZ);

      assert.equal(publicQuiz.questions.length, 2);
      assert.equal("correctIndex" in publicQuiz.questions[0], false);
      assert.equal("explanation" in publicQuiz.questions[0], false);
      assert.equal(publicQuiz.questions[0].hint, "Think B");

      assert.equal(answerKey.quizId, "quiz-sample");
      assert.equal(answerKey.questions["q-1"].correctIndex, 1);
      assert.equal(answerKey.questions["q-2"].correctIndex, 0);
    });

    it("should load all 10 quizzes and 50 questions from public synthetic fixture", () => {
      const quizzes = loadSourceQuizzes(undefined, {});
      assert.equal(quizzes.length, 10);
      const totalQuestions = quizzes.reduce(
          (sum, q) => sum + q.questions.length,
          0,
      );
      assert.equal(totalQuestions, 50);
    });

    it("should fail closed when QUIZ_SEED_FILE points to a missing path", () => {
      assert.throws(
          () => loadSourceQuizzes(undefined, {QUIZ_SEED_FILE: "nonexistent-private-quizzes.json"}),
          /Quiz seed file not found/,
      );
    });

    it("should fail closed if FIRESTORE_EMULATOR_HOST is missing/wrong", () => {
      assert.throws(() => assertEmulatorEnvironment({}), /Refusing to seed/);
      assert.throws(
          () => assertEmulatorEnvironment({FIRESTORE_EMULATOR_HOST: "prod:80"}),
          /Refusing to seed/,
      );
      assert.doesNotThrow(() => assertEmulatorEnvironment({
        FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
        GCLOUD_PROJECT: "nextgen-education-68702",
      }));
    });
  });

  describe("Input Validation & Score Tampering Protection", () => {
    it("should reject malformed payloads and invalid quizId/attemptId", () => {
      assert.throws(() => validateQuizSubmission(null), {
        code: "invalid-argument",
      });
      assert.throws(() => validateQuizSubmission({
        quizId: "BAD ID",
        attemptId: "attempt-12345678",
        answers: {},
      }), {code: "invalid-argument"});
      assert.throws(() => validateQuizSubmission({
        quizId: "quiz-sample",
        attemptId: "short",
        answers: {},
      }), {code: "invalid-argument"});
      assert.throws(() => validateQuizSubmission({
        quizId: "quiz-sample",
        attemptId: "attempt-12345678",
        answers: [],
      }), {code: "invalid-argument"});
    });

    it("should reject client-supplied score, percentage, or verified", () => {
      const forbidden = ["score", "percentage", "correctCount", "verified"];
      for (const field of forbidden) {
        assert.throws(() => validateQuizSubmission({
          quizId: "quiz-sample",
          attemptId: "attempt-12345678",
          answers: {"q-1": 1, "q-2": 0},
          [field]: 100,
        }), {code: "invalid-argument"});
      }
    });

    it("should reject missing answers and invalid indices", () => {
      const {publicQuiz, answerKey} = splitQuizData(SAMPLE_QUIZ);
      assert.throws(() => gradeQuizSubmission({
        quizDoc: publicQuiz,
        answerKeyDoc: answerKey,
        answers: {"q-1": 1},
      }), {code: "invalid-argument"});

      assert.throws(() => gradeQuizSubmission({
        quizDoc: publicQuiz,
        answerKeyDoc: answerKey,
        answers: {"q-1": 1, "q-wrong": 0},
      }), {code: "invalid-argument"});

      assert.throws(() => gradeQuizSubmission({
        quizDoc: publicQuiz,
        answerKeyDoc: answerKey,
        answers: {"q-1": 99, "q-2": 0},
      }), {code: "invalid-argument"});

      assert.throws(() => gradeQuizSubmission({
        quizDoc: publicQuiz,
        answerKeyDoc: answerKey,
        answers: {"q-1": -1, "q-2": 0},
      }), {code: "invalid-argument"});

      assert.throws(() => gradeQuizSubmission({
        quizDoc: publicQuiz,
        answerKeyDoc: answerKey,
        answers: {"q-1": 1.5, "q-2": 0},
      }), {code: "invalid-argument"});
    });
  });

  describe("Server-Side Grading, Auth, and Duplicate Protection", () => {
    it("should reject unauthenticated quiz submission", async () => {
      const db = createMockDb();
      await assert.rejects(() => submitQuizAnswersHandler({
        auth: null,
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-12345678",
          answers: {"q-1": 1, "q-2": 0},
        },
      }, {db}), {code: "unauthenticated"});
    });

    it("should grade all-correct, partial, and all-wrong", async () => {
      const db = createMockDb();
      const {publicQuiz, answerKey} = splitQuizData(SAMPLE_QUIZ);
      db._store.set("quizzes/quiz-sample", publicQuiz);
      db._store.set("quizAnswerKeys/quiz-sample", answerKey);

      const resAllCorrect = await submitQuizAnswersHandler({
        auth: {uid: "student-1", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-all-correct",
          answers: {"q-1": 1, "q-2": 0},
        },
      }, {db, serverTimestamp: () => "TS"});

      assert.equal(resAllCorrect.score, 2);
      assert.equal(resAllCorrect.total, 2);
      assert.equal(resAllCorrect.percentage, 100);
      assert.equal(resAllCorrect.passed, true);
      assert.equal(resAllCorrect.verified, true);
      assert.equal(resAllCorrect.alreadySubmitted, false);

      const resPartial = await submitQuizAnswersHandler({
        auth: {uid: "student-1", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-partial-1",
          answers: {"q-1": 1, "q-2": 1},
        },
      }, {db, serverTimestamp: () => "TS"});

      assert.equal(resPartial.score, 1);
      assert.equal(resPartial.percentage, 50);
      assert.equal(resPartial.passed, false);

      const resAllWrong = await submitQuizAnswersHandler({
        auth: {uid: "student-1", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-all-wrong",
          answers: {"q-1": 0, "q-2": 1},
        },
      }, {db, serverTimestamp: () => "TS"});

      assert.equal(resAllWrong.score, 0);
      assert.equal(resAllWrong.percentage, 0);
      assert.equal(resAllWrong.passed, false);
    });

    it("should return existing result on duplicate attemptId", async () => {
      const db = createMockDb();
      const {publicQuiz, answerKey} = splitQuizData(SAMPLE_QUIZ);
      db._store.set("quizzes/quiz-sample", publicQuiz);
      db._store.set("quizAnswerKeys/quiz-sample", answerKey);

      const req = {
        auth: {uid: "student-dup", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-dup-0001",
          answers: {"q-1": 1, "q-2": 0},
        },
      };

      const first = await submitQuizAnswersHandler(req, {
        db,
        serverTimestamp: () => "TS",
      });
      const second = await submitQuizAnswersHandler(req, {
        db,
        serverTimestamp: () => "TS",
      });

      assert.equal(first.alreadySubmitted, false);
      assert.equal(second.alreadySubmitted, true);
      assert.equal(second.score, 2);

      const storedResult = db._store.get(
          "quizResults/student-dup_attempt-dup-0001",
      );
      assert.ok(storedResult);
      const progress = db._store.get("progress/student-dup");
      assert.equal(progress.quizResults.length, 1);
      assert.equal(progress.quizActivity.length, 1);
    });

    it("should keep all attempts across quizzes and legacy", async () => {
      const db = createMockDb();
      const {publicQuiz, answerKey} = splitQuizData(SAMPLE_QUIZ);
      const secondQuiz = {
        ...SAMPLE_QUIZ,
        id: "quiz-second",
        title: "Second Quiz",
      };
      const splitSecond = splitQuizData(secondQuiz);

      db._store.set("quizzes/quiz-sample", publicQuiz);
      db._store.set("quizAnswerKeys/quiz-sample", answerKey);
      db._store.set("quizzes/quiz-second", splitSecond.publicQuiz);
      db._store.set("quizAnswerKeys/quiz-second", splitSecond.answerKey);

      // Seed legacy progress entry without attemptId
      db._store.set("progress/student-hist", {
        userId: "student-hist",
        quizResults: [
          {
            quizId: "quiz-legacy",
            title: "Legacy Quiz",
            score: 4,
            total: 5,
            percentage: 80,
            date: "2026-09-01",
            verified: true,
          },
        ],
        quizActivity: [],
      });

      // Attempt 1 on quiz-sample (partial: 1/2)
      await submitQuizAnswersHandler({
        auth: {uid: "student-hist", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-hist-1",
          answers: {"q-1": 1, "q-2": 1},
        },
      }, {db, serverTimestamp: () => "TS1"});

      // Attempt 2 on same quiz-sample (all correct: 2/2)
      await submitQuizAnswersHandler({
        auth: {uid: "student-hist", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-hist-2",
          answers: {"q-1": 1, "q-2": 0},
        },
      }, {db, serverTimestamp: () => "TS2"});

      // Attempt 3 on a different quiz-second
      await submitQuizAnswersHandler({
        auth: {uid: "student-hist", token: {}},
        data: {
          quizId: "quiz-second",
          attemptId: "attempt-hist-3",
          answers: {"q-1": 0, "q-2": 1},
        },
      }, {db, serverTimestamp: () => "TS3"});

      const progress = db._store.get("progress/student-hist");
      assert.equal(progress.quizResults.length, 4);
      assert.deepEqual(
          progress.quizResults.map((r) => r.attemptId || r.quizId),
          ["attempt-hist-3", "attempt-hist-2", "attempt-hist-1", "quiz-legacy"],
      );
      assert.equal(progress.quizResults[1].score, 2);
      assert.equal(progress.quizResults[2].score, 1);
      assert.ok(db._store.has("quizResults/student-hist_attempt-hist-1"));
      assert.ok(db._store.has("quizResults/student-hist_attempt-hist-2"));
      assert.ok(db._store.has("quizResults/student-hist_attempt-hist-3"));
    });

    it("should cap progress.quizResults at 20 newest entries", async () => {
      const db = createMockDb();
      const {publicQuiz, answerKey} = splitQuizData(SAMPLE_QUIZ);
      db._store.set("quizzes/quiz-sample", publicQuiz);
      db._store.set("quizAnswerKeys/quiz-sample", answerKey);

      // Seed a legacy entry without attemptId
      db._store.set("progress/student-cap", {
        userId: "student-cap",
        quizResults: [
          {
            quizId: "quiz-legacy",
            title: "Legacy Quiz",
            score: 4,
            total: 5,
            percentage: 80,
            date: "2026-09-01",
            verified: true,
          },
        ],
        quizActivity: [],
      });

      assert.equal(MAX_PROGRESS_QUIZ_RESULTS, 20);

      // Submit 19 attempts: legacy entry should still be retained (19 + 1 = 20)
      for (let i = 1; i <= 19; i++) {
        const num = String(i).padStart(2, "0");
        await submitQuizAnswersHandler({
          auth: {uid: "student-cap", token: {}},
          data: {
            quizId: "quiz-sample",
            attemptId: `attempt-cap-${num}`,
            answers: {"q-1": 1, "q-2": 0},
          },
        }, {db, serverTimestamp: () => `TS-${num}`});
      }

      const progressAt20 = db._store.get("progress/student-cap");
      assert.equal(progressAt20.quizResults.length, 20);
      assert.equal(progressAt20.quizResults[0].attemptId, "attempt-cap-19");
      assert.equal(progressAt20.quizResults[19].quizId, "quiz-legacy");

      // Submit attempts 20..25: progress.quizResults stays capped at 20 newest
      for (let i = 20; i <= 25; i++) {
        const num = String(i).padStart(2, "0");
        await submitQuizAnswersHandler({
          auth: {uid: "student-cap", token: {}},
          data: {
            quizId: "quiz-sample",
            attemptId: `attempt-cap-${num}`,
            answers: {"q-1": 1, "q-2": 0},
          },
        }, {db, serverTimestamp: () => `TS-${num}`});
      }

      // Duplicate retry of existing attempt must not duplicate summary
      const dupRetry = await submitQuizAnswersHandler({
        auth: {uid: "student-cap", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-cap-25",
          answers: {"q-1": 1, "q-2": 0},
        },
      }, {db, serverTimestamp: () => "TS-DUP"});
      assert.equal(dupRetry.alreadySubmitted, true);

      const finalProgress = db._store.get("progress/student-cap");
      assert.equal(finalProgress.quizResults.length, 20);
      assert.equal(finalProgress.quizResults[0].attemptId, "attempt-cap-25");
      assert.equal(finalProgress.quizResults[19].attemptId, "attempt-cap-06");

      // Every individual quizResults/{uid}_{attemptId} doc must remain intact
      for (let i = 1; i <= 25; i++) {
        const num = String(i).padStart(2, "0");
        assert.ok(
            db._store.has(`quizResults/student-cap_attempt-cap-${num}`),
            `Expected student-cap_attempt-cap-${num} to be preserved`,
        );
      }
    });

    it("should reject reusing attemptId across different quizzes", async () => {
      const db = createMockDb();
      const {publicQuiz, answerKey} = splitQuizData(SAMPLE_QUIZ);
      const secondQuiz = {
        ...SAMPLE_QUIZ,
        id: "quiz-second",
        title: "Second Quiz",
      };
      const splitSecond = splitQuizData(secondQuiz);

      db._store.set("quizzes/quiz-sample", publicQuiz);
      db._store.set("quizAnswerKeys/quiz-sample", answerKey);
      db._store.set("quizzes/quiz-second", splitSecond.publicQuiz);
      db._store.set("quizAnswerKeys/quiz-second", splitSecond.answerKey);

      const first = await submitQuizAnswersHandler({
        auth: {uid: "student-cross", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-shared-01",
          answers: {"q-1": 1, "q-2": 0},
        },
      }, {db, serverTimestamp: () => "TS1"});
      assert.equal(first.quizId, "quiz-sample");
      assert.equal(first.alreadySubmitted, false);

      await assert.rejects(() => submitQuizAnswersHandler({
        auth: {uid: "student-cross", token: {}},
        data: {
          quizId: "quiz-second",
          attemptId: "attempt-shared-01",
          answers: {"q-1": 0, "q-2": 1},
        },
      }, {db, serverTimestamp: () => "TS2"}), {code: "invalid-argument"});

      // Same quiz with a new attemptId succeeds
      const retake = await submitQuizAnswersHandler({
        auth: {uid: "student-cross", token: {}},
        data: {
          quizId: "quiz-sample",
          attemptId: "attempt-new-0002",
          answers: {"q-1": 1, "q-2": 1},
        },
      }, {db, serverTimestamp: () => "TS3"});
      assert.equal(retake.alreadySubmitted, false);
      assert.equal(retake.score, 1);

      // Different user using the same attemptId is isolated
      const otherUser = await submitQuizAnswersHandler({
        auth: {uid: "student-other", token: {}},
        data: {
          quizId: "quiz-second",
          attemptId: "attempt-shared-01",
          answers: {"q-1": 0, "q-2": 1},
        },
      }, {db, serverTimestamp: () => "TS4"});
      assert.equal(otherUser.quizId, "quiz-second");
      assert.equal(otherUser.alreadySubmitted, false);
      assert.ok(db._store.has("quizResults/student-cross_attempt-shared-01"));
      assert.ok(db._store.has("quizResults/student-other_attempt-shared-01"));
    });
  });

  describe("Atomic Admin Quiz Save & Delete", () => {
    it("should atomically split on save and remove on delete", async () => {
      const db = createMockDb();
      const adminAuth = {uid: "admin-1", token: {admin: true}};

      await saveEducationalContent({
        auth: adminAuth,
        data: {collectionName: "quizzes", data: SAMPLE_QUIZ},
      }, {db, serverTimestamp: () => "TS"});

      const pub = db._store.get("quizzes/quiz-sample");
      const key = db._store.get("quizAnswerKeys/quiz-sample");
      assert.ok(pub);
      assert.ok(key);
      assert.equal("correctIndex" in pub.questions[0], false);
      assert.equal(key.questions["q-1"].correctIndex, 1);

      await deleteEducationalContent({
        auth: adminAuth,
        data: {collectionName: "quizzes", id: "quiz-sample"},
      }, {db});

      assert.equal(db._store.has("quizzes/quiz-sample"), false);
      assert.equal(db._store.has("quizAnswerKeys/quiz-sample"), false);
    });
  });
});

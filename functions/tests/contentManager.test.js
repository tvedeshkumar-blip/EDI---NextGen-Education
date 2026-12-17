"use strict";

const {describe, it} = require("node:test");
const assert = require("node:assert/strict");

const {
  saveEducationalContent,
  deleteEducationalContent,
} = require("../src/modules/content/contentManager");

describe("Phase 3: Educational Content Authorization Boundaries", () => {
  const studentCaller = {
    auth: {
      uid: "student-alex",
      token: {email: "student.alex@nextgen.edu"},
    },
    data: {
      collectionName: "components",
      data: {id: "resistor", name: "Tampered"},
    },
  };

  const unauthenticatedCaller = {
    auth: null,
    data: {
      collectionName: "components",
      data: {id: "resistor", name: "Tampered"},
    },
  };

  it("should reject unauthenticated caller from saving content", async () => {
    await assert.rejects(
        () => saveEducationalContent(unauthenticatedCaller),
        {code: "unauthenticated"},
    );
  });

  it("should reject student caller from saving content", async () => {
    await assert.rejects(
        () => saveEducationalContent(studentCaller),
        {code: "permission-denied"},
    );
  });

  it("should reject unauthenticated caller from deleting content", async () => {
    await assert.rejects(
        () => deleteEducationalContent(unauthenticatedCaller),
        {code: "unauthenticated"},
    );
  });

  it("should reject student caller from deleting content", async () => {
    await assert.rejects(
        () => deleteEducationalContent(studentCaller),
        {code: "permission-denied"},
    );
  });

  it("should reject save request missing collectionName or data", async () => {
    const adminCallerMissingData = {
      auth: {
        uid: "admin-master",
        token: {admin: true},
      },
      data: {collectionName: "components"},
    };

    await assert.rejects(
        () => saveEducationalContent(adminCallerMissingData),
        {code: "invalid-argument"},
    );
  });

  it("should reject deletion for invalid slug ID", async () => {
    const adminCallerInvalidSlug = {
      auth: {
        uid: "admin-master",
        token: {admin: true},
      },
      data: {collectionName: "components", id: "BAD ID WITH SPACES!"},
    };

    await assert.rejects(
        () => deleteEducationalContent(adminCallerInvalidSlug),
        {code: "invalid-argument"},
    );
  });
});

describe("Phase 6 Stage 4 Task 4: Quiz Answer-Key Cleanup", () => {
  /**
   * Deep-merge mock Firestore DB matching Firestore {merge: true} semantics
   * for nested maps such as quizAnswerKeys/{id}.questions.
   *
   * @param {object} [opts] - Optional {failCommit: boolean}.
   * @return {object} Mock Firestore DB instance.
   */
  function createDeepMergeMockDb(opts = {}) {
    const store = new Map();
    const deepMerge = (target, source) => {
      const out = {...target};
      for (const [k, v] of Object.entries(source)) {
        if (v && typeof v === "object" && !Array.isArray(v) &&
            out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) {
          out[k] = deepMerge(out[k], v);
        } else {
          out[k] = v;
        }
      }
      return out;
    };

    const makeRef = (col, id) => ({path: `${col}/${id}`, col, id});
    return {
      _store: store,
      collection: (col) => ({doc: (id) => makeRef(col, id)}),
      batch: () => {
        const ops = [];
        return {
          set: (ref, data, setOpts = {}) => {
            ops.push({type: "set", ref, data, setOpts});
          },
          delete: (ref) => ops.push({type: "delete", ref}),
          commit: async () => {
            if (opts.failCommit) {
              throw new Error("Simulated batch commit failure");
            }
            for (const op of ops) {
              if (op.type === "set") {
                const cloned = JSON.parse(JSON.stringify(op.data));
                if (op.setOpts.merge && store.has(op.ref.path)) {
                  store.set(
                      op.ref.path,
                      deepMerge(store.get(op.ref.path), cloned),
                  );
                } else {
                  store.set(op.ref.path, cloned);
                }
              } else if (op.type === "delete") {
                store.delete(op.ref.path);
              }
            }
          },
        };
      },
    };
  }

  const adminCaller = {uid: "admin-master", token: {admin: true}};

  const makeQuiz = (questions) => ({
    id: "quiz-cleanup",
    title: "Cleanup Quiz",
    category: "TEST",
    difficulty: "BEGINNER",
    questions,
  });

  const q1 = {
    id: "q-1",
    question: "Question 1?",
    options: ["A", "B"],
    correctIndex: 0,
    explanation: "A is right.",
  };
  const q2 = {
    id: "q-2",
    question: "Question 2?",
    options: ["C", "D"],
    correctIndex: 1,
    explanation: "D is right.",
  };
  const q3 = {
    id: "q-3",
    question: "Question 3?",
    options: ["E", "F"],
    correctIndex: 0,
    explanation: "E is right.",
  };

  it("should remove deleted questions from quizAnswerKeys", async () => {
    const db = createDeepMergeMockDb();

    // Create quiz with 3 questions
    await saveEducationalContent({
      auth: adminCaller,
      data: {collectionName: "quizzes", data: makeQuiz([q1, q2, q3])},
    }, {db, serverTimestamp: () => "TS1"});

    let keyDoc = db._store.get("quizAnswerKeys/quiz-cleanup");
    assert.deepEqual(
        Object.keys(keyDoc.questions).sort(),
        ["q-1", "q-2", "q-3"],
    );

    // Edit quiz: update q-1 answer and remove q-2
    const q1Updated = {
      ...q1,
      correctIndex: 1,
      explanation: "B is now right.",
    };
    await saveEducationalContent({
      auth: adminCaller,
      data: {collectionName: "quizzes", data: makeQuiz([q1Updated, q3])},
    }, {db, serverTimestamp: () => "TS2"});

    const pubDoc = db._store.get("quizzes/quiz-cleanup");
    keyDoc = db._store.get("quizAnswerKeys/quiz-cleanup");

    assert.equal(pubDoc.questions.length, 2);
    assert.equal("correctIndex" in pubDoc.questions[0], false);
    assert.equal("explanation" in pubDoc.questions[0], false);

    assert.equal(keyDoc.totalQuestions, 2);
    assert.deepEqual(Object.keys(keyDoc.questions).sort(), ["q-1", "q-3"]);
    assert.equal("q-2" in keyDoc.questions, false);
    assert.equal(keyDoc.questions["q-1"].correctIndex, 1);
    assert.equal(keyDoc.questions["q-3"].correctIndex, 0);
  });

  it("should keep docs consistent if quiz update fails", async () => {
    const db = createDeepMergeMockDb();
    await saveEducationalContent({
      auth: adminCaller,
      data: {collectionName: "quizzes", data: makeQuiz([q1, q2])},
    }, {db, serverTimestamp: () => "TS1"});

    // Validation failure before batch commit
    await assert.rejects(() => saveEducationalContent({
      auth: adminCaller,
      data: {
        collectionName: "quizzes",
        data: makeQuiz([{...q1, correctIndex: 99}]),
      },
    }, {db, serverTimestamp: () => "TS2"}), {code: "invalid-argument"});

    assert.equal(db._store.get("quizzes/quiz-cleanup").questions.length, 2);
    assert.equal(
        Object.keys(db._store.get("quizAnswerKeys/quiz-cleanup").questions)
            .length,
        2,
    );

    // Commit failure inside batch
    const failingDb = createDeepMergeMockDb({failCommit: true});
    failingDb._store.set(
        "quizzes/quiz-cleanup",
        db._store.get("quizzes/quiz-cleanup"),
    );
    failingDb._store.set(
        "quizAnswerKeys/quiz-cleanup",
        db._store.get("quizAnswerKeys/quiz-cleanup"),
    );

    await assert.rejects(() => saveEducationalContent({
      auth: adminCaller,
      data: {collectionName: "quizzes", data: makeQuiz([q1])},
    }, {db: failingDb, serverTimestamp: () => "TS3"}), {
      message: "Simulated batch commit failure",
    });

    assert.equal(
        failingDb._store.get("quizzes/quiz-cleanup").questions.length,
        2,
    );
    assert.equal(
        Object.keys(
            failingDb._store.get("quizAnswerKeys/quiz-cleanup").questions,
        ).length,
        2,
    );
  });
});


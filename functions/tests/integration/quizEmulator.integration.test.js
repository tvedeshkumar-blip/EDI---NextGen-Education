"use strict";

const {describe, it, before, after} = require("node:test");
const assert = require("node:assert/strict");
const {initializeApp, getApps} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");
const {getAuth} = require("firebase-admin/auth");

const PROJECT_ID = "nextgen-education-68702";
const AUTH_EMULATOR = "http://127.0.0.1:9099";
const FIRESTORE_BASE =
  `http://127.0.0.1:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const FUNCTIONS_BASE =
  `http://127.0.0.1:5001/${PROJECT_ID}/us-central1`;

/**
 * Ensures tests only run against local Firebase Emulators.
 */
function assertEmulatorsConfigured() {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099") {
    throw new Error(
        "Emulator env vars FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 and " +
        "FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 are required.",
    );
  }
}

/**
 * Signs in an Auth Emulator user to obtain a real Firebase ID token.
 *
 * @param {string} email - User email.
 * @param {string} password - User password.
 * @return {Promise<string>} ID token.
 */
async function signInEmulatorUser(email, password) {
  const url = `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/` +
    "accounts:signInWithPassword?key=fake-emulator-key";
  const res = await fetch(url, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({email, password, returnSecureToken: true}),
  });
  const json = await res.json();
  if (!res.ok || !json.idToken) {
    throw new Error(`Auth Emulator sign-in failed: ${JSON.stringify(json)}`);
  }
  return json.idToken;
}

/**
 * Calls a Cloud Function v2 callable endpoint in the Functions Emulator.
 *
 * @param {string} name - Function name.
 * @param {object} data - Callable payload.
 * @param {string|null} idToken - Optional Bearer ID token.
 * @return {Promise<object>} {status, json}.
 */
async function callFunction(name, data, idToken = null) {
  const headers = {"Content-Type": "application/json"};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  const res = await fetch(`${FUNCTIONS_BASE}/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify({data}),
  });
  const json = await res.json();
  return {status: res.status, json};
}

describe("Phase 4: Real Firebase Emulator Integration Tests", () => {
  let db;
  let auth;
  let studentUid;
  let otherUid;
  let studentToken;
  let otherToken;
  let adminToken;
  const createdAttemptIds = [];

  before(async () => {
    assertEmulatorsConfigured();
    if (getApps().length === 0) {
      initializeApp({projectId: PROJECT_ID});
    }
    db = getFirestore();
    auth = getAuth();

    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const ensureUser = async (uid, email, password, claims = {}) => {
      try {
        await auth.getUser(uid);
      } catch (err) {
        await auth.createUser({uid, email, password});
      }
      await auth.setCustomUserClaims(uid, claims);
      return signInEmulatorUser(email, password);
    };

    studentUid = `emu-student-1-${runId}`;
    otherUid = `emu-student-2-${runId}`;
    studentToken = await ensureUser(
        studentUid,
        `emu.student1.${runId}@nextgen.edu`,
        "TestPass123!",
        {},
    );
    otherToken = await ensureUser(
        otherUid,
        `emu.student2.${runId}@nextgen.edu`,
        "TestPass123!",
        {},
    );
    adminToken = await ensureUser(
        "emu-admin-1",
        "emu.admin1@nextgen.edu",
        "AdminPass123!",
        {admin: true},
    );
  });

  after(async () => {
    const deletions = [
      db.collection("progress").doc(studentUid).delete().catch(() => {}),
      ...createdAttemptIds.map((attemptId) =>
        db.collection("quizResults").doc(`${studentUid}_${attemptId}`)
            .delete().catch(() => {}),
      ),
      auth.deleteUser(studentUid).catch(() => {}),
      auth.deleteUser(otherUid).catch(() => {}),
    ];
    await Promise.all(deletions);
  });

  it("enforces answer-key privacy and public quiz stripping", async () => {
    const pubRes = await fetch(`${FIRESTORE_BASE}/quizzes/quiz-fundamentals`, {
      headers: {Authorization: `Bearer ${studentToken}`},
    });
    assert.equal(pubRes.status, 200);
    const pubDoc = await pubRes.json();
    const q0 = pubDoc.fields.questions.arrayValue.values[0].mapValue.fields;
    assert.equal("correctIndex" in q0, false);
    assert.equal("explanation" in q0, false);

    const keyRes = await fetch(
        `${FIRESTORE_BASE}/quizAnswerKeys/quiz-fundamentals`,
        {headers: {Authorization: `Bearer ${studentToken}`}},
    );
    assert.equal(keyRes.status, 403);
  });

  it("blocks client writes to quizResults & progress.quizResults", async () => {
    const forgedResult = await fetch(
        `${FIRESTORE_BASE}/quizResults/${studentUid}_forged-attempt`,
        {
          method: "PATCH",
          headers: {
            "Authorization": `Bearer ${studentToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fields: {
              userId: {stringValue: studentUid},
              score: {integerValue: "5"},
            },
          }),
        },
    );
    assert.equal(forgedResult.status, 403);

    const forgedProgress = await fetch(
        `${FIRESTORE_BASE}/progress/${studentUid}`,
        {
          method: "PATCH",
          headers: {
            "Authorization": `Bearer ${studentToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fields: {
              userId: {stringValue: studentUid},
              quizResults: {arrayValue: {values: []}},
            },
          }),
        },
    );
    assert.equal(forgedProgress.status, 403);

    const allowedProgress = await fetch(
        `${FIRESTORE_BASE}/progress/${studentUid}`,
        {
          method: "PATCH",
          headers: {
            "Authorization": `Bearer ${studentToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fields: {
              userId: {stringValue: studentUid},
              completedExperiments: {
                arrayValue: {values: [{stringValue: "led-blink"}]},
              },
            },
          }),
        },
    );
    assert.equal(allowedProgress.status, 200);
  });

  it("rejects unauthenticated, tampered, and invalid submissions", async () => {
    const unauth = await callFunction("submitQuizAnswers", {
      quizId: "quiz-fundamentals",
      attemptId: "emu-attempt-unauth-1",
      answers: {"qf-1": 0, "qf-2": 1, "qf-3": 2, "qf-4": 0, "qf-5": 1},
    });
    assert.equal(unauth.status, 401);

    const tampered = await callFunction("submitQuizAnswers", {
      quizId: "quiz-fundamentals",
      attemptId: "emu-attempt-tamper-1",
      answers: {"qf-1": 0, "qf-2": 1, "qf-3": 2, "qf-4": 0, "qf-5": 1},
      score: 5,
    }, studentToken);
    assert.equal(tampered.status, 400);

    const invalidIdx = await callFunction("submitQuizAnswers", {
      quizId: "quiz-fundamentals",
      attemptId: "emu-attempt-badidx-1",
      answers: {"qf-1": 9, "qf-2": 1, "qf-3": 2, "qf-4": 0, "qf-5": 1},
    }, studentToken);
    assert.equal(invalidIdx.status, 400);
  });

  it("grades and handles concurrent duplicate submissions", async () => {
    const attemptId = `emu-concurrent-${Date.now()}`;
    createdAttemptIds.push(attemptId);
    const payload = {
      quizId: "quiz-fundamentals",
      attemptId,
      answers: {"qf-1": 0, "qf-2": 1, "qf-3": 2, "qf-4": 0, "qf-5": 1},
    };

    const [resA, resB] = await Promise.all([
      callFunction("submitQuizAnswers", payload, studentToken),
      callFunction("submitQuizAnswers", payload, studentToken),
    ]);

    assert.equal(resA.status, 200);
    assert.equal(resB.status, 200);
    assert.equal(resA.json.result.score, 5);
    assert.equal(resB.json.result.score, 5);
    assert.equal(resA.json.result.verified, true);

    const dupFlags = [
      resA.json.result.alreadySubmitted,
      resB.json.result.alreadySubmitted,
    ].sort();
    assert.deepEqual(dupFlags, [false, true]);

    const readOwner = await fetch(
        `${FIRESTORE_BASE}/quizResults/${studentUid}_${attemptId}`,
        {headers: {Authorization: `Bearer ${studentToken}`}},
    );
    assert.equal(readOwner.status, 200);

    const readOther = await fetch(
        `${FIRESTORE_BASE}/quizResults/${studentUid}_${attemptId}`,
        {headers: {Authorization: `Bearer ${otherToken}`}},
    );
    assert.equal(readOther.status, 403);

    const progressSnap = await db.collection("progress").doc(studentUid).get();
    const progress = progressSnap.data();
    assert.ok(progress.completedExperiments.includes("led-blink"));
    assert.equal(
        progress.quizActivity.filter((a) => a.attemptId === attemptId).length,
        1,
    );
  });

  it("supports atomic admin quiz save and delete", async () => {
    const testQuiz = {
      id: "quiz-emu-admin-test",
      title: "Emulator Admin Test Quiz",
      category: "TEST",
      difficulty: "BEGINNER",
      timeLimitMin: 5,
      description: "Created by integration test",
      questions: [
        {
          id: "eat-1",
          question: "Test?",
          type: "true_false",
          options: ["True", "False"],
          correctIndex: 0,
          explanation: "True is right.",
        },
      ],
    };

    const denied = await callFunction("adminSaveContent", {
      collectionName: "quizzes",
      data: testQuiz,
    }, studentToken);
    assert.equal(denied.status, 403);

    const saved = await callFunction("adminSaveContent", {
      collectionName: "quizzes",
      data: testQuiz,
    }, adminToken);
    assert.equal(saved.status, 200);

    const [pubSnap, keySnap] = await Promise.all([
      db.collection("quizzes").doc(testQuiz.id).get(),
      db.collection("quizAnswerKeys").doc(testQuiz.id).get(),
    ]);
    assert.equal(pubSnap.exists, true);
    assert.equal(keySnap.exists, true);
    assert.equal("correctIndex" in pubSnap.data().questions[0], false);

    const deleted = await callFunction("adminDeleteContent", {
      collectionName: "quizzes",
      id: testQuiz.id,
    }, adminToken);
    assert.equal(deleted.status, 200);

    const [pubAfter, keyAfter] = await Promise.all([
      db.collection("quizzes").doc(testQuiz.id).get(),
      db.collection("quizAnswerKeys").doc(testQuiz.id).get(),
    ]);
    assert.equal(pubAfter.exists, false);
    assert.equal(keyAfter.exists, false);
  });
});

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {splitQuizData} = require("./quizGrader");

const EXPECTED_EMULATOR_HOST = "127.0.0.1:8080";
const EXPECTED_PROJECT_ID = "nextgen-education-68702";

/**
 * Verifies that the environment is strictly configured for the local
 * Firestore Emulator and fails closed otherwise.
 *
 * @param {object} [env] - Environment variables object.
 */
function assertEmulatorEnvironment(env = process.env) {
  if (env.FIRESTORE_EMULATOR_HOST !== EXPECTED_EMULATOR_HOST) {
    throw new Error(
        `Refusing to seed quizzes: FIRESTORE_EMULATOR_HOST must be ` +
        `'${EXPECTED_EMULATOR_HOST}', got '${env.FIRESTORE_EMULATOR_HOST}'.`,
    );
  }

  const configuredProject = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT;
  if (configuredProject && configuredProject !== EXPECTED_PROJECT_ID) {
    throw new Error(
        `Refusing to seed quizzes: unexpected project '${configuredProject}'.`,
    );
  }
}

/**
 * Loads the canonical quizzesData array from Frontend/src/data/quizzesData.js.
 *
 * @param {string} [filePath] - Optional override path.
 * @return {Array<object>} Array of 10 quiz objects.
 */
function loadSourceQuizzes(filePath) {
  const targetPath = filePath || path.resolve(
      __dirname,
      "../../../../Frontend/src/data/quizzesData.js",
  );
  const source = fs.readFileSync(targetPath, "utf8");
  const transformed = source.replace(
      /export\s+const\s+quizzesData\s*=/,
      "module.exports.quizzesData =",
  );
  const sandbox = {module: {exports: {}}};
  vm.runInNewContext(transformed, sandbox, {filename: targetPath});

  const quizzes = sandbox.module.exports.quizzesData;
  if (!Array.isArray(quizzes) || quizzes.length === 0) {
    throw new Error("Failed to load quizzesData from frontend seed file.");
  }
  return quizzes;
}

/**
 * Seeds all quizzes from quizzesData.js into Firestore Emulator as split
 * public quizzes/{id} and private quizAnswerKeys/{id} documents, then
 * verifies every written document against the source dataset.
 *
 * @param {object} db - Firestore Admin instance connected to Emulator.
 * @param {object} serverTimestampValue - Firestore serverTimestamp sentinel.
 * @param {Array<object>} [sourceQuizzes] - Optional preloaded quiz list.
 * @return {Promise<object>} Verification summary.
 */
async function seedAndVerifyQuizzes(db, serverTimestampValue, sourceQuizzes) {
  const quizzes = sourceQuizzes || loadSourceQuizzes();
  const batch = db.batch();

  for (const quiz of quizzes) {
    const {publicQuiz, answerKey} = splitQuizData(quiz);
    batch.set(db.collection("quizzes").doc(quiz.id), {
      ...publicQuiz,
      seededAt: serverTimestampValue,
    });
    batch.set(db.collection("quizAnswerKeys").doc(quiz.id), {
      ...answerKey,
      updatedAt: serverTimestampValue,
    });
  }

  await batch.commit();

  let verifiedQuestions = 0;
  for (const expected of quizzes) {
    const [pubSnap, keySnap] = await Promise.all([
      db.collection("quizzes").doc(expected.id).get(),
      db.collection("quizAnswerKeys").doc(expected.id).get(),
    ]);

    if (!pubSnap.exists || !keySnap.exists) {
      throw new Error(`Verification failed: missing doc for '${expected.id}'.`);
    }

    const pub = pubSnap.data();
    const key = keySnap.data();

    if (!Array.isArray(pub.questions) ||
        pub.questions.length !== expected.questions.length) {
      throw new Error(`Question count mismatch for '${expected.id}'.`);
    }

    expected.questions.forEach((eq, idx) => {
      const pq = pub.questions[idx];
      const pk = key.questions[eq.id];

      if (pq.id !== eq.id) {
        throw new Error(`Question ID mismatch in '${expected.id}': ${pq.id}`);
      }
      if ("correctIndex" in pq || "explanation" in pq) {
        throw new Error(
            `Private fields leaked into public quiz '${expected.id}/${pq.id}'.`,
        );
      }
      if (JSON.stringify(pq.options) !== JSON.stringify(eq.options)) {
        throw new Error(`Options mismatch in '${expected.id}/${eq.id}'.`);
      }
      if (!pk || pk.correctIndex !== eq.correctIndex ||
          pk.explanation !== eq.explanation) {
        throw new Error(`Answer key mismatch in '${expected.id}/${eq.id}'.`);
      }
      verifiedQuestions += 1;
    });
  }

  return {
    quizzesSeeded: quizzes.length,
    questionsVerified: verifiedQuestions,
  };
}

module.exports = {
  EXPECTED_EMULATOR_HOST,
  EXPECTED_PROJECT_ID,
  assertEmulatorEnvironment,
  loadSourceQuizzes,
  seedAndVerifyQuizzes,
};


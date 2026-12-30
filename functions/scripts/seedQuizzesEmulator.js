"use strict";

const {initializeApp, getApps} = require("firebase-admin/app");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const {
  EXPECTED_PROJECT_ID,
  assertEmulatorEnvironment,
  seedAndVerifyQuizzes,
} = require("../src/modules/quizzes/quizSeeder");

/**
 * CLI entry point to seed split quiz documents into the local Firestore
 * Emulator only. Fails closed if FIRESTORE_EMULATOR_HOST is not 127.0.0.1:8080.
 */
async function main() {
  assertEmulatorEnvironment(process.env);

  if (getApps().length === 0) {
    initializeApp({projectId: EXPECTED_PROJECT_ID});
  }

  const db = getFirestore();
  const summary = await seedAndVerifyQuizzes(
      db,
      FieldValue.serverTimestamp(),
  );

  console.log(
      `Seeded & verified ${summary.quizzesSeeded} quizzes ` +
      `(${summary.questionsVerified} questions) in Firestore Emulator.`,
  );
}

main().catch((err) => {
  console.error("[seedQuizzesEmulator] Error:", err.message);
  process.exit(1);
});


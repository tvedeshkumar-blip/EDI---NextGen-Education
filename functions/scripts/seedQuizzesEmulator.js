"use strict";

const admin = require("firebase-admin");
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

  if (admin.apps.length === 0) {
    admin.initializeApp({projectId: EXPECTED_PROJECT_ID});
  }

  const db = admin.firestore();
  const summary = await seedAndVerifyQuizzes(
      db,
      admin.firestore.FieldValue.serverTimestamp(),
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


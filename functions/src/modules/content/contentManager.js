"use strict";

const {FieldValue, getDb} = require("../../config/firebase");
const {requireAdmin} = require("../../middleware/auth");
const {invalidArgument} = require("../../utils/errors");
const secureLogger = require("../../utils/logger");
const {
  validateContent,
  isValidSlug,
  VALID_COLLECTIONS,
} = require("../../validators/contentValidators");
const {splitQuizData} = require("../quizzes/quizGrader");

/**
 * Handles admin saving/updating educational content.
 * Enforces requireAdmin (token.admin === true).
 * For quizzes, atomically updates public quizzes/{id} and private
 * quizAnswerKeys/{id}.
 *
 * @param {object} request - Callable request containing collection & data.
 * @param {object} [deps] - Optional dependency overrides for unit testing.
 * @return {Promise<object>} Status result.
 */
async function saveEducationalContent(request, deps = {}) {
  const adminUser = requireAdmin(request);
  const {collectionName, data} = request.data || {};

  if (!collectionName || !data) {
    throw invalidArgument(
        "Both 'collectionName' and 'data' are required parameters.",
    );
  }

  // Validate content according to collection rules
  validateContent(collectionName, data);

  const db = deps.db || getDb();
  const timestamp = deps.serverTimestamp ?
    deps.serverTimestamp() :
    FieldValue.serverTimestamp();

  if (collectionName === "quizzes") {
    const {publicQuiz, answerKey} = splitQuizData(data);
    const batch = db.batch();
    batch.set(
        db.collection("quizzes").doc(data.id),
        {...publicQuiz, updatedAt: timestamp},
        {merge: true},
    );
    batch.set(
        db.collection("quizAnswerKeys").doc(data.id),
        {...answerKey, updatedAt: timestamp},
        {merge: true},
    );
    await batch.commit();
  } else {
    const docRef = db.collection(collectionName).doc(data.id);
    await docRef.set(
        {
          ...data,
          updatedAt: timestamp,
        },
        {merge: true},
    );
  }

  secureLogger.info("Educational content updated by administrator", {
    adminUid: adminUser.uid,
    collection: collectionName,
    documentId: data.id,
  });

  return {
    success: true,
    collection: collectionName,
    id: data.id,
  };
}

/**
 * Handles admin deleting educational content.
 * Enforces requireAdmin (token.admin === true).
 * For quizzes, atomically deletes both quizzes/{id} and quizAnswerKeys/{id}.
 *
 * @param {object} request - Callable request containing collection & id.
 * @param {object} [deps] - Optional dependency overrides for unit testing.
 * @return {Promise<object>} Status result.
 */
async function deleteEducationalContent(request, deps = {}) {
  const adminUser = requireAdmin(request);
  const {collectionName, id} = request.data || {};

  if (!VALID_COLLECTIONS.has(collectionName)) {
    throw invalidArgument(`Unsupported collection '${collectionName}'.`);
  }

  if (!isValidSlug(id)) {
    throw invalidArgument("Invalid document ID slug.");
  }

  const db = deps.db || getDb();
  if (collectionName === "quizzes") {
    const batch = db.batch();
    batch.delete(db.collection("quizzes").doc(id));
    batch.delete(db.collection("quizAnswerKeys").doc(id));
    await batch.commit();
  } else {
    await db.collection(collectionName).doc(id).delete();
  }

  secureLogger.info("Educational content deleted by administrator", {
    adminUid: adminUser.uid,
    collection: collectionName,
    documentId: id,
  });

  return {
    success: true,
    collection: collectionName,
    id,
  };
}

module.exports = {
  saveEducationalContent,
  deleteEducationalContent,
};


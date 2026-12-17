"use strict";

const {FieldValue, getDb} = require("../../config/firebase");
const {requireAuth} = require("../../middleware/auth");
const {
  invalidArgument,
  notFound,
  permissionDenied,
} = require("../../utils/errors");
const secureLogger = require("../../utils/logger");
const {isValidSlug} = require("../../validators/contentValidators");

const PASSING_PERCENTAGE = 70;
const MAX_PROGRESS_QUIZ_RESULTS = 20;
const ATTEMPT_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;
const FORBIDDEN_CLIENT_FIELDS = [
  "score",
  "percentage",
  "correctCount",
  "passed",
  "verified",
];

/**
 * Splits a full admin quiz payload into a student-visible public document
 * and a server-only private answer key document.
 *
 * @param {object} quizData - Full quiz payload including correctIndex.
 * @return {object} Object containing {publicQuiz, answerKey}.
 */
function splitQuizData(quizData) {
  const publicQuestions = [];
  const privateQuestions = {};

  quizData.questions.forEach((q) => {
    const {correctIndex, explanation, ...publicFields} = q;
    publicQuestions.push(publicFields);
    privateQuestions[q.id] = {
      correctIndex,
      explanation: typeof explanation === "string" ? explanation : "",
    };
  });

  const quizMetadata = {...quizData};
  delete quizMetadata.questions;

  return {
    publicQuiz: {
      ...quizMetadata,
      questions: publicQuestions,
    },
    answerKey: {
      quizId: quizData.id,
      title: quizData.title,
      totalQuestions: publicQuestions.length,
      questions: privateQuestions,
    },
  };
}

/**
 * Validates the client quiz submission payload.
 * Rejects malformed inputs and any client-supplied score fields.
 *
 * @param {object} data - Callable request data.
 * @return {object} Normalized {quizId, attemptId, answers}.
 */
function validateQuizSubmission(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw invalidArgument("Submission payload must be a JSON object.");
  }

  for (const field of FORBIDDEN_CLIENT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(data, field)) {
      throw invalidArgument(
          `Client-supplied '${field}' is not permitted.`,
      );
    }
  }

  const {quizId, attemptId, answers} = data;

  if (!isValidSlug(quizId)) {
    throw invalidArgument("A valid quizId slug is required.");
  }

  if (typeof attemptId !== "string" || !ATTEMPT_ID_REGEX.test(attemptId)) {
    throw invalidArgument(
        "attemptId must be an 8-128 char alphanumeric/hyphen/underscore ID.",
    );
  }

  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    throw invalidArgument(
        "answers must be a map of questionId to optionIndex.",
    );
  }

  return {
    quizId: quizId.trim(),
    attemptId,
    answers,
  };
}

/**
 * Grades submitted answers against the server-only answer key.
 *
 * @param {object} params - Grading inputs.
 * @param {object} params.quizDoc - Public quiz document.
 * @param {object} params.answerKeyDoc - Private answer key document.
 * @param {object} params.answers - Submitted answers map.
 * @return {object} Computed score, percentage, passed flag, and per-question
 *   breakdown.
 */
function gradeQuizSubmission({quizDoc, answerKeyDoc, answers}) {
  const questions = Array.isArray(quizDoc.questions) ? quizDoc.questions : [];
  if (questions.length === 0) {
    throw invalidArgument("Quiz contains no gradable questions.");
  }

  const keyMap = (answerKeyDoc && answerKeyDoc.questions) || {};
  const submittedKeys = Object.keys(answers);

  if (submittedKeys.length !== questions.length) {
    throw invalidArgument(
        `Expected ${questions.length} answers, ` +
        `received ${submittedKeys.length}.`,
    );
  }

  let score = 0;
  const results = [];

  for (const q of questions) {
    if (!Object.prototype.hasOwnProperty.call(answers, q.id)) {
      throw invalidArgument(`Missing answer for question '${q.id}'.`);
    }

    const selectedIndex = answers[q.id];
    const options = Array.isArray(q.options) ? q.options : [];

    if (!Number.isInteger(selectedIndex) ||
        selectedIndex < 0 ||
        selectedIndex >= options.length) {
      throw invalidArgument(
          `Invalid option index for question '${q.id}'.`,
      );
    }

    const keyEntry = keyMap[q.id];
    if (!keyEntry || !Number.isInteger(keyEntry.correctIndex)) {
      throw notFound(`Answer key missing for question '${q.id}'.`);
    }

    const isCorrect = selectedIndex === keyEntry.correctIndex;
    if (isCorrect) {
      score += 1;
    }

    results.push({
      questionId: q.id,
      selectedIndex,
      correctIndex: keyEntry.correctIndex,
      isCorrect,
      explanation: keyEntry.explanation || "",
    });
  }

  const total = questions.length;
  const percentage = Math.round((score / total) * 100);

  return {
    score,
    total,
    percentage,
    passed: percentage >= PASSING_PERCENTAGE,
    results,
  };
}

/**
 * Formats a verified quiz result response payload for the client.
 *
 * @param {object} record - Stored quiz result document.
 * @param {boolean} alreadySubmitted - Whether attempt was previously graded.
 * @return {object} Safe client response.
 */
function formatSubmissionResponse(record, alreadySubmitted) {
  return {
    attemptId: record.attemptId,
    quizId: record.quizId,
    title: record.title,
    score: record.score,
    total: record.total,
    percentage: record.percentage,
    passed: record.passed,
    date: record.date,
    alreadySubmitted,
    verified: true,
    results: record.results,
  };
}

/**
 * Authenticated callable handler for server-side quiz grading and
 * transaction-based duplicate attempt protection.
 *
 * @param {object} request - Firebase Functions v2 CallableRequest.
 * @param {object} [deps] - Optional dependency overrides for unit testing.
 * @return {Promise<object>} Verified grading result.
 */
async function submitQuizAnswersHandler(request, deps = {}) {
  const user = requireAuth(request);
  const {quizId, attemptId, answers} = validateQuizSubmission(request.data);
  const db = deps.db || getDb();
  const serverTimestamp = deps.serverTimestamp ||
    (() => FieldValue.serverTimestamp());

  const resultDocId = `${user.uid}_${attemptId}`;
  const resultRef = db.collection("quizResults").doc(resultDocId);
  const quizRef = db.collection("quizzes").doc(quizId);
  const answerKeyRef = db.collection("quizAnswerKeys").doc(quizId);
  const progressRef = db.collection("progress").doc(user.uid);

  const outcome = await db.runTransaction(async (tx) => {
    const existingAttemptSnap = await tx.get(resultRef);
    if (existingAttemptSnap.exists) {
      const existingData = existingAttemptSnap.data();
      if (existingData.userId !== user.uid) {
        throw permissionDenied("Attempt belongs to another user.");
      }
      if (existingData.quizId !== quizId) {
        throw invalidArgument(
            "Attempt ID has already been used for a different quiz.",
        );
      }
      return {
        alreadySubmitted: true,
        record: existingData,
      };
    }

    const [quizSnap, keySnap, progressSnap] = await Promise.all([
      tx.get(quizRef),
      tx.get(answerKeyRef),
      tx.get(progressRef),
    ]);

    if (!quizSnap.exists || !keySnap.exists) {
      throw notFound(`Quiz '${quizId}' is not available.`);
    }

    const quizDoc = quizSnap.data();
    const answerKeyDoc = keySnap.data();
    const graded = gradeQuizSubmission({quizDoc, answerKeyDoc, answers});

    const dateStr = new Date().toISOString().split("T")[0];
    const title = quizDoc.title || quizId;
    const record = {
      attemptId,
      userId: user.uid,
      quizId,
      title,
      answers,
      score: graded.score,
      total: graded.total,
      percentage: graded.percentage,
      passed: graded.passed,
      verified: true,
      date: dateStr,
      results: graded.results,
      submittedAt: serverTimestamp(),
    };

    tx.set(resultRef, record);

    const existingProgress = progressSnap.exists ? progressSnap.data() : {};
    const prevResults = Array.isArray(existingProgress.quizResults) ?
      existingProgress.quizResults : [];
    const summaryEntry = {
      attemptId,
      quizId,
      title,
      score: graded.score,
      total: graded.total,
      percentage: graded.percentage,
      date: dateStr,
      verified: true,
    };
    const updatedQuizResults = [
      summaryEntry,
      ...prevResults.filter((item) => item && item.attemptId !== attemptId),
    ].slice(0, MAX_PROGRESS_QUIZ_RESULTS);

    const prevActivity = Array.isArray(existingProgress.quizActivity) ?
      existingProgress.quizActivity : [];
    const activityEntry = {
      attemptId,
      type: "quiz",
      title: `Scored ${graded.percentage}% on ${title}`,
      timestamp: dateStr,
      link: `/quizzes/${quizId}`,
      verified: true,
    };
    const updatedQuizActivity = [
      activityEntry,
      ...prevActivity.filter((item) => item.attemptId !== attemptId),
    ].slice(0, 16);

    tx.set(
        progressRef,
        {
          userId: user.uid,
          quizResults: updatedQuizResults,
          quizActivity: updatedQuizActivity,
          updatedAt: serverTimestamp(),
        },
        {merge: true},
    );

    return {
      alreadySubmitted: false,
      record,
    };
  });

  secureLogger.info("Quiz submission processed", {
    uid: user.uid,
    quizId,
    attemptId,
    alreadySubmitted: outcome.alreadySubmitted,
    score: outcome.record.score,
    total: outcome.record.total,
  });

  return formatSubmissionResponse(outcome.record, outcome.alreadySubmitted);
}

module.exports = {
  PASSING_PERCENTAGE,
  MAX_PROGRESS_QUIZ_RESULTS,
  splitQuizData,
  validateQuizSubmission,
  gradeQuizSubmission,
  submitQuizAnswersHandler,
};

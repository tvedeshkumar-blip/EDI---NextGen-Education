import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_PROGRESS_STATE,
  DEMO_PROGRESS_STATE,
  normalizeProgressState,
  resolveInitialProgress,
  buildFirestoreProgressPayload,
  applyBookmarkToggle,
  applyCompletionAction,
} from "../src/context/progressUtils.js";

describe("Phase 5 Stage 2: Progress Synchronization & Protection", () => {
  it("should initialize newly authenticated Firebase users with empty progress (no demo defaults)", () => {
    const initial = resolveInitialProgress({
      cachedData: null,
      isOfflineDemo: false,
    });

    assert.deepEqual(initial, EMPTY_PROGRESS_STATE);
    assert.equal(initial.completedExperiments.length, 0);
    assert.equal(initial.completedProjects.length, 0);
    assert.equal(initial.completedLessons.length, 0);
    assert.equal(initial.watchedVideos.length, 0);
    assert.equal(initial.quizResults.length, 0);
    assert.equal(initial.quizActivity.length, 0);
    assert.equal(initial.bookmarks.length, 0);
    assert.equal(initial.recentActivity.length, 0);
  });

  it("should provide sample progress exclusively for Offline Demo Mode when no cache exists", () => {
    const demoInitial = resolveInitialProgress({
      cachedData: null,
      isOfflineDemo: true,
    });

    assert.deepEqual(demoInitial, DEMO_PROGRESS_STATE);
    assert.ok(demoInitial.completedExperiments.length > 0);
    assert.ok(demoInitial.bookmarks.length > 0);
    assert.equal(demoInitial.quizResults[0].isDemo, true);
    assert.equal(demoInitial.quizResults[0].verified, false);
  });

  it("should restore existing user progress and bookmarks after reload (cache/cloud)", () => {
    const savedSnapshot = {
      completedExperiments: ["led-blink"],
      completedProjects: [],
      completedLessons: ["learn-ohms-kirchhoff"],
      watchedVideos: ["vid-ohms-law"],
      quizResults: [{ quizId: "quiz-1", score: 4, total: 5, verified: true }],
      quizActivity: [{ attemptId: "att-1", type: "quiz", title: "Scored 80%" }],
      bookmarks: [{ id: "esp32-wroom", type: "component", title: "ESP32" }],
      recentActivity: [{ type: "lesson", title: "Mastered Theory Topic" }],
    };

    const restored = resolveInitialProgress({
      cachedData: savedSnapshot,
      isOfflineDemo: false,
    });

    assert.deepEqual(restored, savedSnapshot);
  });

  it("should remain backward compatible with legacy Firestore documents missing newer fields", () => {
    const legacyCloudDoc = {
      userId: "legacy-user-1",
      completedExperiments: ["ohms-law"],
      bookmarks: [{ id: "resistor-1", type: "component", title: "Resistor" }],
    };

    const normalized = normalizeProgressState(legacyCloudDoc);
    assert.deepEqual(normalized.completedExperiments, ["ohms-law"]);
    assert.deepEqual(normalized.bookmarks, [{ id: "resistor-1", type: "component", title: "Resistor" }]);
    assert.deepEqual(normalized.completedProjects, []);
    assert.deepEqual(normalized.completedLessons, []);
    assert.deepEqual(normalized.watchedVideos, []);
    assert.deepEqual(normalized.quizResults, []);
    assert.deepEqual(normalized.quizActivity, []);
    assert.deepEqual(normalized.recentActivity, []);
  });

  it("should update bookmarks and recentActivity atomically without losing quizResults/quizActivity", () => {
    const startState = {
      ...EMPTY_PROGRESS_STATE,
      quizResults: [{ attemptId: "att-1", quizId: "quiz-1", score: 5, total: 5, verified: true }],
      quizActivity: [{ attemptId: "att-1", type: "quiz", title: "Scored 100%", verified: true }],
    };

    const first = applyBookmarkToggle(startState, {
      id: "esp32-wroom",
      type: "component",
      title: "ESP32-WROOM-32",
      category: "BOARDS",
      link: "/components/esp32-wroom",
    });
    assert.equal(first.added, true);
    assert.equal(first.nextState.bookmarks.length, 1);
    assert.equal(first.nextState.recentActivity[0].title, "Bookmarked: ESP32-WROOM-32");
    assert.equal(first.nextState.quizResults.length, 1);
    assert.equal(first.nextState.quizActivity.length, 1);

    // Consecutive update using nextState (simulating progressRef)
    const second = applyCompletionAction(first.nextState, {
      field: "completedExperiments",
      id: "led-blink",
      activityType: "experiment",
      activityTitle: "Completed Experiment: LED Blink",
      link: "/experiments/led-blink",
    });
    assert.equal(second.changed, true);
    assert.equal(second.nextState.bookmarks.length, 1);
    assert.equal(second.nextState.completedExperiments.length, 1);
    assert.equal(second.nextState.recentActivity.length, 2);
    assert.equal(second.nextState.quizResults.length, 1);
    assert.equal(second.nextState.quizActivity.length, 1);

    // Toggle bookmark off
    const third = applyBookmarkToggle(second.nextState, { id: "esp32-wroom" });
    assert.equal(third.added, false);
    assert.equal(third.nextState.bookmarks.length, 0);
    assert.equal(third.nextState.completedExperiments.length, 1);
  });

  it("should strip quizResults and quizActivity from client Firestore writes", () => {
    const state = {
      completedExperiments: ["led-blink"],
      completedProjects: ["auto-street-light"],
      completedLessons: ["learn-ohms-kirchhoff"],
      watchedVideos: ["vid-ohms-law"],
      bookmarks: [{ id: "esp32-wroom", type: "component", title: "ESP32" }],
      recentActivity: [{ type: "experiment", title: "Completed Experiment: LED Blink" }],
      quizResults: [{ attemptId: "att-1", quizId: "quiz-1", score: 5, verified: true }],
      quizActivity: [{ attemptId: "att-1", type: "quiz", title: "Scored 100%" }],
    };

    const payload = buildFirestoreProgressPayload(state, "student-uid-1");
    assert.equal(payload.userId, "student-uid-1");
    assert.equal("quizResults" in payload, false);
    assert.equal("quizActivity" in payload, false);
    assert.deepEqual(payload.completedExperiments, ["led-blink"]);
    assert.deepEqual(payload.completedProjects, ["auto-street-light"]);
    assert.deepEqual(payload.completedLessons, ["learn-ohms-kirchhoff"]);
    assert.deepEqual(payload.watchedVideos, ["vid-ohms-law"]);
    assert.equal(payload.bookmarks.length, 1);
    assert.equal(payload.recentActivity.length, 1);
  });
});

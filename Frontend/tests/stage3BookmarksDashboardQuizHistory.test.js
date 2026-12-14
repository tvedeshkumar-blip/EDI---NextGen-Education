import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_PROGRESS_STATE,
  applyBookmarkToggle,
  sortBookmarksBySavedAt,
  mergeQuizResultsHistory,
  computeDashboardStats,
} from "../src/context/progressUtils.js";

describe("Phase 5 Stage 3: Bookmarks, Dashboard & Quiz History", () => {
  describe("Bookmarks across all content types & timestamps", () => {
    const contentTypes = [
      { id: "comp-esp32", type: "component", title: "ESP32", category: "BOARDS", link: "/components/comp-esp32" },
      { id: "exp-led", type: "experiment", title: "LED Blink", category: "BASICS", link: "/experiments/exp-led" },
      { id: "proj-dustbin", type: "project", title: "Smart Dustbin", category: "ROBOTICS", link: "/projects/proj-dustbin" },
      { id: "vid-ohm", type: "video", title: "Ohm's Law", category: "BASICS", link: "/videos/vid-ohm" },
      { id: "lesson-kvl", type: "lesson", title: "Kirchhoff Laws", category: "THEORY", link: "/learn/lesson-kvl" },
      { id: "quiz-fundamentals", type: "quiz", title: "Fundamentals Quiz", category: "BASICS", link: "/quizzes/quiz-fundamentals" },
      { id: "res-pinout", type: "resource", title: "ESP32 Pinout PDF", category: "PINOUT", link: "/resources" },
    ];

    it("should support creating and removing bookmarks for all 7 content types with savedAt timestamps", () => {
      let state = { ...EMPTY_PROGRESS_STATE };

      for (const item of contentTypes) {
        const res = applyBookmarkToggle(state, item);
        assert.equal(res.added, true);
        state = res.nextState;
      }

      assert.equal(state.bookmarks.length, 7);
      for (const bm of state.bookmarks) {
        assert.ok(bm.savedAt, `Expected savedAt on ${bm.type}`);
        assert.ok(!Number.isNaN(Date.parse(bm.savedAt)));
      }

      // Filter check (matching SavedContent)
      assert.equal(state.bookmarks.filter((b) => b.type === "quiz").length, 1);
      assert.equal(state.bookmarks.filter((b) => b.type === "resource").length, 1);

      // Remove quiz bookmark
      const removed = applyBookmarkToggle(state, contentTypes[5]);
      assert.equal(removed.added, false);
      assert.equal(removed.nextState.bookmarks.length, 6);
      assert.equal(removed.nextState.bookmarks.some((b) => b.id === "quiz-fundamentals"), false);
    });

    it("should sort newer timestamped bookmarks first while preserving legacy bookmarks without savedAt", () => {
      const legacy = { id: "legacy-1", type: "component", title: "Legacy Resistor" };
      const older = { id: "bm-old", type: "quiz", title: "Old Quiz", savedAt: "2026-10-01T10:00:00.000Z" };
      const newer = { id: "bm-new", type: "resource", title: "New Resource", savedAt: "2026-12-01T10:00:00.000Z" };

      const sorted = sortBookmarksBySavedAt([legacy, older, newer]);
      assert.deepEqual(sorted.map((b) => b.id), ["bm-new", "bm-old", "legacy-1"]);
    });
  });

  describe("Dashboard statistics with empty and partial progress", () => {
    const totals = { experiments: 15, projects: 12, lessons: 15, videos: 20 };

    it("should compute 0% stats for empty progress", () => {
      const stats = computeDashboardStats(EMPTY_PROGRESS_STATE, totals);
      assert.deepEqual(stats, {
        experimentsPct: 0,
        projectsPct: 0,
        lessonsPct: 0,
        videosPct: 0,
        averageQuizScore: 0,
        verifiedQuizCount: 0,
        demoQuizCount: 0,
      });
    });

    it("should compute accurate percentages and verified vs demo counts for partial progress", () => {
      const stats = computeDashboardStats(
        {
          completedExperiments: ["e1", "e2", "e3"], // 3/15 = 20%
          completedProjects: ["p1", "p2", "p3"], // 3/12 = 25%
          completedLessons: ["l1", "l2", "l3", "l4", "l5", "l6"], // 6/15 = 40%
          watchedVideos: ["v1", "v2", "v3", "v4"], // 4/20 = 20%
          quizResults: [
            { attemptId: "a1", quizId: "q1", percentage: 100, verified: true },
            { attemptId: "a2", quizId: "q1", percentage: 80, verified: true },
            { attemptId: "d1", quizId: "q2", percentage: 60, verified: false, isDemo: true },
          ],
        },
        totals
      );

      assert.equal(stats.experimentsPct, 20);
      assert.equal(stats.projectsPct, 25);
      assert.equal(stats.lessonsPct, 40);
      assert.equal(stats.videosPct, 20);
      assert.equal(stats.averageQuizScore, 80);
      assert.equal(stats.verifiedQuizCount, 2);
      assert.equal(stats.demoQuizCount, 1);
    });
  });

  describe("Quiz history preservation & verified/demo separation", () => {
    it("should preserve all multiple attempts for the same quiz without overwriting previous verified results", () => {
      const attempt1 = {
        attemptId: "att-1",
        quizId: "quiz-fundamentals",
        title: "Fundamentals",
        score: 3,
        total: 5,
        percentage: 60,
        date: "2026-11-28",
        verified: true,
        submittedAtMs: 1000,
      };
      const attempt2 = {
        attemptId: "att-2",
        quizId: "quiz-fundamentals",
        title: "Fundamentals",
        score: 5,
        total: 5,
        percentage: 100,
        date: "2026-11-29",
        verified: true,
        submittedAtMs: 2000,
      };
      const demoAttempt = {
        attemptId: "demo-1",
        quizId: "quiz-fundamentals",
        title: "Fundamentals",
        score: 4,
        total: 5,
        percentage: 80,
        date: "2026-11-27",
        verified: false,
        isDemo: true,
        submittedAtMs: 500,
      };

      const merged = mergeQuizResultsHistory([attempt1, attempt2], [attempt2, demoAttempt]);
      assert.equal(merged.length, 3);
      assert.deepEqual(
        merged.map((m) => m.attemptId),
        ["att-2", "att-1", "demo-1"]
      );
      assert.equal(merged[0].verified, true);
      assert.equal(merged[1].verified, true);
      assert.equal(merged[2].verified, false);
      assert.equal(merged[2].isDemo, true);
    });
  });
});

// NextGen Education - Pure Progress & Bookmark Synchronization Helpers
// Shared by ProgressContext.jsx and unit/regression tests.

export const EMPTY_PROGRESS_STATE = Object.freeze({
  completedExperiments: [],
  completedProjects: [],
  completedLessons: [],
  watchedVideos: [],
  quizResults: [],
  quizActivity: [],
  bookmarks: [],
  recentActivity: [],
});

export const DEMO_PROGRESS_STATE = Object.freeze({
  completedExperiments: ["led-blink", "ohms-law"],
  completedProjects: ["auto-street-light"],
  completedLessons: ["learn-ohms-kirchhoff"],
  watchedVideos: ["vid-resistor-color-code", "vid-ohms-law"],
  quizResults: [
    {
      quizId: "quiz-fundamentals",
      title: "Electronics Fundamentals & Ohm's Law",
      score: 5,
      total: 5,
      percentage: 100,
      date: "2026-09-28",
      verified: false,
      isDemo: true,
    },
  ],
  quizActivity: [],
  bookmarks: [
    {
      id: "esp32-wroom",
      type: "component",
      title: "ESP32-WROOM-32 Wi-Fi & Bluetooth MCU",
      category: "BOARDS",
      link: "/components/esp32-wroom",
    },
    {
      id: "smart-dustbin",
      type: "project",
      title: "Touchless Smart Dustbin with Servo Lid",
      category: "ROBOTICS",
      link: "/projects/smart-dustbin",
    },
  ],
  recentActivity: [
    {
      type: "quiz",
      title: "Scored 100% on Electronics Fundamentals Quiz",
      timestamp: "Yesterday",
      link: "/quizzes/quiz-fundamentals",
    },
    {
      type: "experiment",
      title: "Completed Ohm's Law Verification Experiment",
      timestamp: "2 days ago",
      link: "/experiments/ohms-law",
    },
  ],
});

/**
 * Safely normalizes a raw progress object (from localStorage or Firestore),
 * preserving backward compatibility when older documents omit newer fields.
 */
export function normalizeProgressState(rawData) {
  const data = rawData && typeof rawData === "object" ? rawData : {};
  return {
    completedExperiments: Array.isArray(data.completedExperiments)
      ? [...data.completedExperiments]
      : [],
    completedProjects: Array.isArray(data.completedProjects)
      ? [...data.completedProjects]
      : [],
    completedLessons: Array.isArray(data.completedLessons)
      ? [...data.completedLessons]
      : [],
    watchedVideos: Array.isArray(data.watchedVideos)
      ? [...data.watchedVideos]
      : [],
    quizResults: Array.isArray(data.quizResults) ? [...data.quizResults] : [],
    quizActivity: Array.isArray(data.quizActivity) ? [...data.quizActivity] : [],
    bookmarks: Array.isArray(data.bookmarks) ? [...data.bookmarks] : [],
    recentActivity: Array.isArray(data.recentActivity)
      ? [...data.recentActivity]
      : [],
  };
}

/**
 * Resolves initial state before cloud sync:
 * - Uses cached localStorage snapshot when present.
 * - Uses sample progress ONLY for Offline Demo Mode when no cache exists.
 * - Uses empty progress for newly authenticated Firebase users.
 */
export function resolveInitialProgress({ cachedData, isOfflineDemo }) {
  if (cachedData && typeof cachedData === "object") {
    return normalizeProgressState(cachedData);
  }
  if (isOfflineDemo) {
    return normalizeProgressState(DEMO_PROGRESS_STATE);
  }
  return normalizeProgressState(EMPTY_PROGRESS_STATE);
}

/**
 * Builds the client-writable Firestore payload, stripping server-managed
 * quizResults and quizActivity so they cannot be overwritten from the client.
 */
export function buildFirestoreProgressPayload(state, userId) {
  const normalized = normalizeProgressState(state);
  const {
    quizResults: _omitQuizResults,
    quizActivity: _omitQuizActivity,
    ...clientAllowedState
  } = normalized;

  return {
    ...clientAllowedState,
    userId,
  };
}

/**
 * Pure bookmark toggle helper that updates bookmarks and recentActivity
 * atomically without stale closure issues.
 */
export function applyBookmarkToggle(currentState, item) {
  const state = normalizeProgressState(currentState);
  const exists = state.bookmarks.some((b) => b.id === item.id);

  if (exists) {
    return {
      added: false,
      nextState: {
        ...state,
        bookmarks: state.bookmarks.filter((b) => b.id !== item.id),
      },
    };
  }

  const bookmarkWithTimestamp = {
    ...item,
    savedAt: item.savedAt || new Date().toISOString(),
  };

  const nextActivityEntry = {
    type: "bookmark",
    title: `Bookmarked: ${item.title}`,
    timestamp: "Just now",
    link: item.link || "#",
  };

  return {
    added: true,
    nextState: {
      ...state,
      bookmarks: [...state.bookmarks, bookmarkWithTimestamp],
      recentActivity: [nextActivityEntry, ...state.recentActivity.slice(0, 15)],
    },
  };
}

/**
 * Sorts bookmarks newest-first by savedAt while keeping legacy bookmarks
 * without savedAt intact at the end in their original order.
 */
export function sortBookmarksBySavedAt(bookmarks = []) {
  return [...bookmarks].sort((a, b) => {
    const timeA = a?.savedAt ? Date.parse(a.savedAt) : NaN;
    const timeB = b?.savedAt ? Date.parse(b.savedAt) : NaN;
    const validA = !Number.isNaN(timeA);
    const validB = !Number.isNaN(timeB);
    if (validA && validB) return timeB - timeA;
    if (validA) return -1;
    if (validB) return 1;
    return 0;
  });
}

/**
 * Merges verified quiz attempt records from the quizResults collection and
 * progress summary entries without overwriting previous attempts.
 */
export function mergeQuizResultsHistory(collectionEntries = [], summaryEntries = []) {
  const seenKeys = new Set();
  const merged = [];

  const addEntry = (entry) => {
    if (!entry || typeof entry !== "object") return;
    const key = entry.attemptId
      ? `attempt:${entry.attemptId}`
      : `legacy:${entry.quizId}:${entry.date}:${entry.score}:${entry.total}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    merged.push({
      attemptId: entry.attemptId,
      quizId: entry.quizId,
      title: entry.title || entry.quizId,
      score: entry.score,
      total: entry.total,
      percentage: entry.percentage,
      date: entry.date,
      verified: Boolean(entry.verified),
      isDemo: Boolean(entry.isDemo),
      submittedAtMs: entry.submittedAt?.toMillis
        ? entry.submittedAt.toMillis()
        : (typeof entry.submittedAtMs === "number" ? entry.submittedAtMs : 0),
    });
  };

  collectionEntries.forEach(addEntry);
  summaryEntries.forEach(addEntry);

  return merged.sort((a, b) => {
    if (a.submittedAtMs && b.submittedAtMs && a.submittedAtMs !== b.submittedAtMs) {
      return b.submittedAtMs - a.submittedAtMs;
    }
    const dateA = a.date ? Date.parse(a.date) : 0;
    const dateB = b.date ? Date.parse(b.date) : 0;
    return (Number.isNaN(dateB) ? 0 : dateB) - (Number.isNaN(dateA) ? 0 : dateA);
  });
}

/**
 * Computes completion percentages and quiz statistics for Dashboard display.
 */
export function computeDashboardStats(progress, totals) {
  const safeTotals = {
    experiments: totals?.experiments || 15,
    projects: totals?.projects || 12,
    lessons: totals?.lessons || 15,
    videos: totals?.videos || 20,
  };
  const state = normalizeProgressState(progress);

  const calcPct = (completed, total) => {
    if (!total || total <= 0) return 0;
    return Math.min(100, Math.round((completed / total) * 100));
  };

  const verifiedQuizCount = state.quizResults.filter((q) => q.verified).length;
  const demoQuizCount = state.quizResults.filter((q) => !q.verified).length;
  const averageQuizScore =
    state.quizResults.length > 0
      ? Math.round(
          state.quizResults.reduce((acc, q) => acc + (q.percentage || 0), 0) /
            state.quizResults.length
        )
      : 0;

  return {
    experimentsPct: calcPct(state.completedExperiments.length, safeTotals.experiments),
    projectsPct: calcPct(state.completedProjects.length, safeTotals.projects),
    lessonsPct: calcPct(state.completedLessons.length, safeTotals.lessons),
    videosPct: calcPct(state.watchedVideos.length, safeTotals.videos),
    averageQuizScore,
    verifiedQuizCount,
    demoQuizCount,
  };
}

/**
 * Pure completion helper for experiments, projects, lessons, and videos.
 */
export function applyCompletionAction(
  currentState,
  { field, id, activityType, activityTitle, link }
) {
  const state = normalizeProgressState(currentState);
  if (state[field].includes(id)) {
    return { changed: false, nextState: state };
  }

  const nextActivityEntry = {
    type: activityType,
    title: activityTitle,
    timestamp: "Just now",
    link: link || "#",
  };

  return {
    changed: true,
    nextState: {
      ...state,
      [field]: [...state[field], id],
      recentActivity: [nextActivityEntry, ...state.recentActivity.slice(0, 15)],
    },
  };
}

// NextGen Education - Student Progress & Bookmarks Context
// Tracks real learning progress across experiments, projects, lessons, videos, and quizzes.
// Syncs to Firestore progress collection with automatic local storage backup.

import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { useAuth } from "./AuthContext";
import { collection, doc, getDoc, getDocs, query, setDoc, where, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import {
  EMPTY_PROGRESS_STATE,
  normalizeProgressState,
  resolveInitialProgress,
  buildFirestoreProgressPayload,
  applyBookmarkToggle,
  applyCompletionAction,
  mergeQuizResultsHistory,
} from "./progressUtils";

const ProgressContext = createContext();

export function useProgress() {
  return useContext(ProgressContext);
}

export function ProgressProvider({ children }) {
  const { currentUser, isFirebaseUser } = useAuth();

  const [completedExperiments, setCompletedExperiments] = useState(EMPTY_PROGRESS_STATE.completedExperiments);
  const [completedProjects, setCompletedProjects] = useState(EMPTY_PROGRESS_STATE.completedProjects);
  const [completedLessons, setCompletedLessons] = useState(EMPTY_PROGRESS_STATE.completedLessons);
  const [watchedVideos, setWatchedVideos] = useState(EMPTY_PROGRESS_STATE.watchedVideos);
  const [quizResults, setQuizResults] = useState(EMPTY_PROGRESS_STATE.quizResults);
  const [quizActivity, setQuizActivity] = useState(EMPTY_PROGRESS_STATE.quizActivity);
  const [bookmarks, setBookmarks] = useState(EMPTY_PROGRESS_STATE.bookmarks);
  const [recentActivity, setRecentActivity] = useState(EMPTY_PROGRESS_STATE.recentActivity);
  const [progressLoaded, setProgressLoaded] = useState(false);

  // Ref always mirrors the latest state so rapid/consecutive updates never suffer from stale closures
  const progressRef = useRef(normalizeProgressState(EMPTY_PROGRESS_STATE));

  const applyStateToContext = (nextState) => {
    const normalized = normalizeProgressState(nextState);
    progressRef.current = normalized;
    setCompletedExperiments(normalized.completedExperiments);
    setCompletedProjects(normalized.completedProjects);
    setCompletedLessons(normalized.completedLessons);
    setWatchedVideos(normalized.watchedVideos);
    setQuizResults(normalized.quizResults);
    setQuizActivity(normalized.quizActivity);
    setBookmarks(normalized.bookmarks);
    setRecentActivity(normalized.recentActivity);
    return normalized;
  };

  const writeLocalCache = (uid, state) => {
    if (!uid) return;
    try {
      localStorage.setItem(`nextgen_progress_${uid}`, JSON.stringify(state));
    } catch (storageErr) {
      console.warn("[Progress] LocalStorage write error:", storageErr.message);
    }
  };

  // Load progress from local cache and Firestore on user change
  useEffect(() => {
    if (!currentUser?.uid) {
      applyStateToContext(EMPTY_PROGRESS_STATE);
      setProgressLoaded(true);
      return;
    }

    setProgressLoaded(false);
    const storageKey = `nextgen_progress_${currentUser.uid}`;
    let parsedCache = null;
    const localSaved = localStorage.getItem(storageKey);
    if (localSaved) {
      try {
        parsedCache = JSON.parse(localSaved);
      } catch (e) {
        console.warn("[Progress] Failed to parse local progress cache:", e.message);
      }
    }

    const isOfflineDemo = Boolean(!isFirebaseUser && currentUser.isOfflineDemo);
    const initialState = resolveInitialProgress({
      cachedData: parsedCache,
      isOfflineDemo,
    });
    applyStateToContext(initialState);

    // Fetch authoritative cloud progress if user has a verified Firebase session
    if (isFirebaseUser && auth.currentUser && auth.currentUser.uid === currentUser.uid) {
      let isMounted = true;
      async function loadCloudProgress() {
        try {
          const docRef = doc(db, "progress", currentUser.uid);
          const quizResultsQuery = query(
            collection(db, "quizResults"),
            where("userId", "==", currentUser.uid)
          );
          const [docSnap, quizSnap] = await Promise.all([
            getDoc(docRef),
            getDocs(quizResultsQuery).catch(() => null),
          ]);

          const collectionAttempts = [];
          if (quizSnap && !quizSnap.empty) {
            quizSnap.forEach((attemptDoc) => {
              collectionAttempts.push({
                ...attemptDoc.data(),
                verified: true,
              });
            });
          }

          if (docSnap.exists() && isMounted) {
            const cloudState = normalizeProgressState(docSnap.data());
            const mergedQuizResults = mergeQuizResultsHistory(
              collectionAttempts,
              cloudState.quizResults
            );
            const fullCloudState = {
              ...cloudState,
              quizResults: mergedQuizResults,
            };
            applyStateToContext(fullCloudState);
            writeLocalCache(currentUser.uid, fullCloudState);
          } else if (isMounted) {
            const mergedQuizResults = mergeQuizResultsHistory(collectionAttempts, []);
            const cleanState = {
              ...progressRef.current,
              quizResults: mergedQuizResults,
              quizActivity: [],
            };
            applyStateToContext(cleanState);
          }
        } catch (err) {
          console.warn("[Progress] Firestore read fallback to local cache:", err.message);
        } finally {
          if (isMounted) {
            setProgressLoaded(true);
          }
        }
      }
      loadCloudProgress();
      return () => {
        isMounted = false;
      };
    }

    setProgressLoaded(true);
  }, [currentUser, isFirebaseUser]);

  // Sync state to local storage and Firestore (excluding server-managed quiz fields)
  const persistState = async (newState) => {
    const normalized = applyStateToContext(newState);
    if (!currentUser?.uid) return;

    writeLocalCache(currentUser.uid, normalized);

    // Only attempt Firestore write if genuine authenticated Firebase session.
    // Never write server-managed quizResults or quizActivity from the client.
    if (isFirebaseUser && auth.currentUser && auth.currentUser.uid === currentUser.uid) {
      const firestorePayload = buildFirestoreProgressPayload(normalized, currentUser.uid);
      try {
        const docRef = doc(db, "progress", currentUser.uid);
        await setDoc(
          docRef,
          {
            ...firestorePayload,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (e) {
        console.warn("[Progress] Firestore write error (saved to local cache):", e.message);
      }
    }
  };

  // Actions
  const toggleBookmark = (item) => {
    const { added, nextState } = applyBookmarkToggle(progressRef.current, item);
    persistState(nextState);
    return added;
  };

  const isBookmarked = (id) => bookmarks.some(b => b.id === id);

  const markExperimentComplete = (id, title) => {
    const { changed, nextState } = applyCompletionAction(progressRef.current, {
      field: "completedExperiments",
      id,
      activityType: "experiment",
      activityTitle: `Completed Experiment: ${title}`,
      link: `/experiments/${id}`,
    });
    if (changed) persistState(nextState);
  };

  const markProjectComplete = (id, title) => {
    const { changed, nextState } = applyCompletionAction(progressRef.current, {
      field: "completedProjects",
      id,
      activityType: "project",
      activityTitle: `Finished Capstone Project: ${title}`,
      link: `/projects/${id}`,
    });
    if (changed) persistState(nextState);
  };

  const markLessonComplete = (id, title) => {
    const { changed, nextState } = applyCompletionAction(progressRef.current, {
      field: "completedLessons",
      id,
      activityType: "lesson",
      activityTitle: `Mastered Theory Topic: ${title}`,
      link: `/learn/${id}`,
    });
    if (changed) persistState(nextState);
  };

  const markVideoWatched = (id, title) => {
    const { changed, nextState } = applyCompletionAction(progressRef.current, {
      field: "watchedVideos",
      id,
      activityType: "video",
      activityTitle: `Watched Engineering Video: ${title}`,
      link: `/videos/${id}`,
    });
    if (changed) persistState(nextState);
  };

  // Apply server-verified quiz result to local state & cache (server already persisted to Firestore)
  const applyVerifiedQuizResult = (serverResult) => {
    if (!serverResult || !serverResult.verified) return;
    const current = progressRef.current;

    const summaryEntry = {
      attemptId: serverResult.attemptId,
      quizId: serverResult.quizId,
      title: serverResult.title || serverResult.quizId,
      score: serverResult.score,
      total: serverResult.total,
      percentage: serverResult.percentage,
      date: serverResult.date,
      verified: true,
    };

    const updatedQuizResults = mergeQuizResultsHistory(
      [summaryEntry],
      current.quizResults.filter((q) => q.attemptId !== serverResult.attemptId)
    );

    const newActivity = {
      attemptId: serverResult.attemptId,
      type: "quiz",
      title: `Scored ${serverResult.percentage}% on ${summaryEntry.title}`,
      timestamp: serverResult.date,
      link: `/quizzes/${serverResult.quizId}`,
      verified: true,
    };
    const updatedQuizActivity = [
      newActivity,
      ...current.quizActivity.filter((a) => a.attemptId !== serverResult.attemptId),
    ].slice(0, 16);

    const nextState = applyStateToContext({
      ...current,
      quizResults: updatedQuizResults,
      quizActivity: updatedQuizActivity,
    });

    if (currentUser?.uid) {
      writeLocalCache(currentUser.uid, nextState);
    }
  };

  // Offline demo-only local quiz simulation (never written to Firestore or marked verified)
  const saveDemoQuizResult = (quizId, score, total, title) => {
    if (isFirebaseUser) {
      throw new Error("Authenticated users must submit quizzes to the backend.");
    }
    const current = progressRef.current;
    const percentage = Math.round((score / total) * 100);
    const newResult = {
      attemptId: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      quizId,
      title: title || quizId,
      score,
      total,
      percentage,
      date: new Date().toISOString().split("T")[0],
      verified: false,
      isDemo: true,
    };

    const updatedQuiz = [newResult, ...current.quizResults];
    const demoActivity = {
      type: "quiz",
      title: `[Demo] Scored ${percentage}% on ${title}`,
      timestamp: "Just now",
      link: `/quizzes/${quizId}`,
    };
    const updatedAct = [demoActivity, ...current.recentActivity.slice(0, 15)];

    const nextState = applyStateToContext({
      ...current,
      quizResults: updatedQuiz,
      recentActivity: updatedAct,
    });

    if (currentUser?.uid) {
      writeLocalCache(currentUser.uid, nextState);
    }
  };

  const mergedRecentActivity = [...quizActivity, ...recentActivity].slice(0, 16);

  // Metrics & Knowledge Stats Calculation
  const totalXP = (completedExperiments.length * 150) +
    (completedProjects.length * 300) +
    (completedLessons.length * 100) +
    (watchedVideos.length * 50) +
    quizResults.reduce((acc, q) => acc + (q.score * 40), 0);

  const knowledgeLevel = Math.floor(totalXP / 500) + 1;

  const value = {
    completedExperiments,
    completedProjects,
    completedLessons,
    watchedVideos,
    quizResults,
    quizActivity,
    bookmarks,
    recentActivity: mergedRecentActivity,
    progressLoaded,
    totalXP,
    knowledgeLevel,
    isBookmarked,
    toggleBookmark,
    markExperimentComplete,
    markProjectComplete,
    markLessonComplete,
    markVideoWatched,
    applyVerifiedQuizResult,
    saveDemoQuizResult,
    saveQuizResult: saveDemoQuizResult,
  };

  return (
    <ProgressContext.Provider value={value}>
      {children}
    </ProgressContext.Provider>
  );
}

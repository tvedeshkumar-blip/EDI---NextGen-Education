// NextGen Education - Interactive Quiz Engine
import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  HelpCircle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Award,
  Lightbulb,
  ArrowRight,
  Sparkles,
  Bookmark
} from "lucide-react";
import { getQuizById, submitQuizAnswersToServer } from "../services/firebaseService";
import { useAuth } from "../context/authContextInstance";
import { useProgress } from "../context/progressContextInstance";
import { useToast } from "../context/toastContextInstance";
import RelatedResources from "../components/common/RelatedResources";

function createAttemptId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function QuizDetail() {
  const { id } = useParams();
  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(true);

  // Quiz state
  const [userAnswers, setUserAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [score, setScore] = useState(0);
  const [attemptId, setAttemptId] = useState(() => createAttemptId());
  const [questionResults, setQuestionResults] = useState({});
  const [isVerifiedResult, setIsVerifiedResult] = useState(false);

  const { currentUser, isFirebaseUser } = useAuth();
  const isOfflineDemo = Boolean(currentUser?.isOfflineDemo);
  const { applyVerifiedQuizResult, saveDemoQuizResult, isBookmarked, toggleBookmark } = useProgress();
  const { addToast } = useToast();

  useEffect(() => {
    async function loadQuiz() {
      setLoading(true);
      const data = await getQuizById(id, {
        allowLocalFallback: !isFirebaseUser,
        isOfflineDemo,
      });
      setQuiz(data);
      setUserAnswers({});
      setSubmitted(false);
      setScore(0);
      setQuestionResults({});
      setIsVerifiedResult(false);
      setAttemptId(createAttemptId());
      setLoading(false);
    }
    loadQuiz();
    window.scrollTo(0, 0);
  }, [id, isFirebaseUser, isOfflineDemo]);

  if (loading) {
    return (
      <div className="container" style={{ padding: "4rem 1rem", textAlign: "center" }}>
        <p style={{ color: "var(--accent-purple)" }}>Loading Engineering Assessment...</p>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="container" style={{ padding: "4rem 1rem", textAlign: "center" }}>
        <h2>{isFirebaseUser ? "Quiz Unavailable for Server Grading" : "Quiz Not Found"}</h2>
        <p style={{ marginBottom: "1.5rem", maxWidth: "560px", marginInline: "auto" }}>
          {isFirebaseUser
            ? "This assessment has not been published to Firestore yet and cannot be graded on the server. Please ask an administrator to seed or publish quizzes, or select another published quiz."
            : "The requested quiz could not be located."}
        </p>
        <Link to="/quizzes" className="btn btn-primary">
          <ArrowLeft size={16} /> Return to Quiz System
        </Link>
      </div>
    );
  }

  const handleSelectOption = (questionId, optionIndex) => {
    if (submitted || submitting) return;
    setUserAnswers({
      ...userAnswers,
      [questionId]: optionIndex
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || submitted) return;

    const answeredCount = Object.keys(userAnswers).length;
    if (answeredCount < quiz.questions.length) {
      const remaining = quiz.questions.length - answeredCount;
      addToast(`Please answer ${remaining} remaining question${remaining === 1 ? "" : "s"} before submitting.`, "warning");
      return;
    }

    // Verified server-side grading for authenticated Firebase users
    if (isFirebaseUser) {
      setSubmitting(true);
      try {
        const serverResult = await submitQuizAnswersToServer({
          quizId: quiz.id,
          attemptId,
          answers: userAnswers,
        });

        const mappedResults = {};
        if (Array.isArray(serverResult.results)) {
          serverResult.results.forEach((item) => {
            mappedResults[item.questionId] = item;
          });
        }

        setQuestionResults(mappedResults);
        setScore(serverResult.score);
        setIsVerifiedResult(Boolean(serverResult.verified));
        setSubmitted(true);
        applyVerifiedQuizResult(serverResult);

        addToast(
          serverResult.alreadySubmitted
            ? `Attempt already recorded. Verified score: ${serverResult.score}/${serverResult.total}`
            : `Quiz verified! Score: ${serverResult.score}/${serverResult.total}`,
          "success"
        );
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        addToast(err?.message || "Failed to verify quiz submission on server.", "error");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Offline Demo Mode: local simulation only (never represented as verified)
    let calculatedScore = 0;
    const demoResults = {};
    quiz.questions.forEach((q) => {
      const isCorrect = userAnswers[q.id] === q.correctIndex;
      if (isCorrect) {
        calculatedScore++;
      }
      demoResults[q.id] = {
        questionId: q.id,
        selectedIndex: userAnswers[q.id],
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation || "",
      };
    });

    setQuestionResults(demoResults);
    setScore(calculatedScore);
    setIsVerifiedResult(false);
    setSubmitted(true);
    saveDemoQuizResult(quiz.id, calculatedScore, quiz.questions.length, quiz.title);
    addToast(`Demo simulation score: ${calculatedScore}/${quiz.questions.length} (Unverified)`, "info");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleRetry = () => {
    setUserAnswers({});
    setSubmitted(false);
    setScore(0);
    setQuestionResults({});
    setIsVerifiedResult(false);
    setAttemptId(createAttemptId());
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const bookmarked = isBookmarked(quiz.id);

  const handleToggleBookmark = () => {
    const state = toggleBookmark({
      id: quiz.id,
      type: "quiz",
      title: quiz.title,
      category: quiz.category,
      link: `/quizzes/${quiz.id}`,
    });
    addToast(state ? "Quiz saved to bookmarks!" : "Removed from bookmarks.", "info");
  };

  const percentage = Math.round((score / quiz.questions.length) * 100);

  return (
    <div className="container" style={{ padding: "2rem 1rem", maxWidth: "860px" }}>
      {/* Breadcrumbs */}
      <div className="breadcrumbs">
        <Link to="/quizzes">Quiz System</Link>
        <span>/</span>
        <span style={{ color: "var(--text-main)" }}>{quiz.title}</span>
      </div>

      {/* Header Banner */}
      <div className="card" style={{ marginBottom: "2rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem", gap: "0.75rem", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <span className="badge badge-purple">{quiz.category}</span>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
              {quiz.questions.length} Diagnostic Questions
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleBookmark}
            className={`btn btn-sm ${bookmarked ? "btn-primary" : "btn-secondary"}`}
          >
            <Bookmark size={15} /> {bookmarked ? "Bookmarked" : "Save Quiz"}
          </button>
        </div>
        <h1 style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", marginBottom: "0.5rem" }}>{quiz.title}</h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>{quiz.description}</p>
      </div>

      {/* Score Summary Box (shown after submission) */}
      {submitted && (
        <div className="card" style={{
          marginBottom: "2.5rem",
          background: "linear-gradient(135deg, rgba(15, 23, 42, 0.9) 0%, rgba(139, 92, 246, 0.15) 100%)",
          border: "1px solid rgba(139, 92, 246, 0.4)",
          textAlign: "center",
          padding: "2.5rem"
        }}>
          <div style={{ display: "inline-flex", marginBottom: "1rem" }}>
            <Award size={48} color={percentage >= 80 ? "var(--accent-emerald)" : percentage >= 60 ? "var(--accent-amber)" : "var(--accent-rose)"} />
          </div>
          <div style={{ marginBottom: "0.75rem" }}>
            {isVerifiedResult ? (
              <span className="badge badge-emerald">Server-Verified Result</span>
            ) : (
              <span className="badge badge-amber">Demo Mode (Unverified Local Simulation)</span>
            )}
          </div>
          <h2 style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>
            Assessment Result: {percentage}%
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "1.05rem", marginBottom: "1.5rem" }}>
            You answered <strong style={{ color: "var(--text-main)" }}>{score}</strong> out of <strong style={{ color: "var(--text-main)" }}>{quiz.questions.length}</strong> questions correctly.
          </p>

          <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
            <button onClick={handleRetry} className="btn btn-secondary">
              <RotateCcw size={16} /> Retake Assessment
            </button>
            <Link to="/quizzes" className="btn btn-outline">
              Explore Other Quizzes <ArrowRight size={16} />
            </Link>
            <Link to="/dashboard" className="btn btn-secondary">
              View Attempt History
            </Link>
          </div>
        </div>
      )}

      {/* Questions Form */}
      <form onSubmit={handleSubmit}>
        <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem", marginBottom: "2.5rem" }}>
          {quiz.questions.map((q, qIndex) => {
            const qRes = questionResults[q.id];
            const isUserCorrect = submitted && Boolean(qRes?.isCorrect);

            return (
              <div
                key={q.id}
                className="card"
                style={{
                  borderLeft: submitted
                    ? (isUserCorrect ? "4px solid var(--accent-emerald)" : "4px solid var(--accent-rose)")
                    : "1px solid var(--border-card)"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", marginBottom: "1rem" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
                    <span style={{
                      width: "24px",
                      height: "24px",
                      borderRadius: "50%",
                      background: "rgba(139, 92, 246, 0.15)",
                      color: "var(--accent-purple)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "0.8rem",
                      fontWeight: 700,
                      marginTop: "2px",
                      flexShrink: 0
                    }}>
                      {qIndex + 1}
                    </span>
                    <h3 style={{ fontSize: "1.1rem", color: "var(--text-main)", lineHeight: 1.5 }}>
                      {q.question}
                    </h3>
                  </div>

                  {submitted && (
                    <div>
                      {isUserCorrect ? (
                        <span className="badge badge-emerald">
                          <CheckCircle2 size={13} /> Correct
                        </span>
                      ) : (
                        <span className="badge badge-rose">
                          <XCircle size={13} /> Incorrect
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Options List */}
                  <div
                    role="radiogroup"
                    aria-label={`Question ${qIndex + 1} options`}
                    style={{ display: "flex", flexDirection: "column", gap: "0.6rem", marginBottom: "1rem" }}
                  >
                    {q.options.map((opt, optIndex) => {
                      const isSelected = userAnswers[q.id] === optIndex;
                      const isCorrectAnswer = submitted && qRes && optIndex === qRes.correctIndex;
                      const isWrongSelection = submitted && isSelected && !isCorrectAnswer;

                      let optionBg = "rgba(255, 255, 255, 0.02)";
                      let optionBorder = "var(--border-subtle)";

                      if (isSelected && !submitted) {
                        optionBg = "rgba(6, 182, 212, 0.12)";
                        optionBorder = "var(--accent-cyan)";
                      }
                      if (isCorrectAnswer) {
                        optionBg = "rgba(16, 185, 129, 0.15)";
                        optionBorder = "var(--accent-emerald)";
                      }
                      if (isWrongSelection) {
                        optionBg = "rgba(244, 63, 94, 0.15)";
                        optionBorder = "var(--accent-rose)";
                      }

                      return (
                      <button
                        key={optIndex}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={submitted || submitting}
                        onClick={() => handleSelectOption(q.id, optIndex)}
                        style={{
                          width: "100%",
                          textAlign: "left",
                          fontFamily: "inherit",
                          padding: "0.85rem 1rem",
                          borderRadius: "var(--radius-md)",
                          background: optionBg,
                          border: `1px solid ${optionBorder}`,
                          cursor: submitted ? "default" : "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.75rem",
                          transition: "all 0.15s ease"
                        }}
                      >
                        <div aria-hidden="true" style={{
                          width: "18px",
                          height: "18px",
                          borderRadius: "50%",
                          border: `2px solid ${isSelected || isCorrectAnswer ? 'var(--accent-cyan)' : 'var(--text-muted)'}`,
                          background: isSelected || isCorrectAnswer ? 'var(--accent-cyan)' : 'transparent',
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0
                        }}>
                          {(isSelected || isCorrectAnswer) && (
                            <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#0a0e17" }} />
                          )}
                        </div>
                        <span style={{ fontSize: "0.92rem", color: "var(--text-main)" }}>
                          {opt}
                        </span>
                      </button>
                  );
                  })}
                </div>

                {/* Explanation (revealed after submission) */}
                {submitted && (
                  <div style={{
                    marginTop: "1rem",
                    padding: "1rem",
                    borderRadius: "var(--radius-md)",
                    background: "rgba(15, 23, 42, 0.7)",
                    border: "1px solid var(--border-subtle)"
                  }}>
                    <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--accent-cyan)", marginBottom: "0.3rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                      <Lightbulb size={14} /> ENGINEERING EXPLANATION:
                    </div>
                    <p style={{ fontSize: "0.88rem", color: "var(--text-secondary)", margin: 0, lineHeight: 1.6 }}>
                      {qRes?.explanation || ""}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!submitted && (
          <div style={{ textAlign: "center" }}>
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? "Verifying Answers..." : "Submit Assessment Answers"} <ArrowRight size={18} />
            </button>
          </div>
        )}
      </form>

      {/* Connected Related Resources */}
      <RelatedResources currentType="quiz" currentId={quiz.id} related={quiz.related} />
    </div>
  );
}

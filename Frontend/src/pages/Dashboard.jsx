// NextGen Education - Student Engineering Dashboard
import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/authContextInstance";
import { useProgress } from "../context/progressContextInstance";
import { computeDashboardStats } from "../context/progressUtils";
import {
  getExperiments,
  getProjects,
  getVideos,
  getLearningTopics,
} from "../services/firebaseService";
import { experimentsData } from "../data/experimentsData";
import { projectsData } from "../data/projectsData";
import { videosData } from "../data/videosData";
import { learningTopics } from "../data/learningData";
import { 
  Cpu, 
  FlaskConical, 
  FolderGit2, 
  Video, 
  HelpCircle, 
  BookOpen,
  Bot, 
  Award, 
  Zap, 
  Bookmark, 
  ArrowRight, 
  Clock, 
  CheckCircle2, 
  TrendingUp,
  BarChart3,
  Calendar,
  Sparkles,
  Activity
} from "lucide-react";

export default function Dashboard() {
  const { userProfile, isFirebaseUser } = useAuth();
  const { 
    completedExperiments, 
    completedProjects, 
    completedLessons,
    watchedVideos, 
    quizResults, 
    bookmarks,
    recentActivity,
    progressLoaded,
    totalXP,
    knowledgeLevel
  } = useProgress();

  const [contentTotals, setContentTotals] = useState({
    experiments: experimentsData.length,
    projects: projectsData.length,
    lessons: learningTopics.length,
    videos: videosData.length,
  });

  useEffect(() => {
    let mounted = true;
    async function loadTotals() {
      try {
        const [exps, projs, vids, lessons] = await Promise.all([
          getExperiments(),
          getProjects(),
          getVideos(),
          getLearningTopics(),
        ]);
        if (mounted) {
          setContentTotals({
            experiments: exps.length || experimentsData.length,
            projects: projs.length || projectsData.length,
            lessons: lessons.length || learningTopics.length,
            videos: vids.length || videosData.length,
          });
        }
      } catch {
        // Keep dataset totals fallback
      }
    }
    loadTotals();
    return () => {
      mounted = false;
    };
  }, []);

  const stats = computeDashboardStats(
    { completedExperiments, completedProjects, completedLessons, watchedVideos, quizResults },
    contentTotals
  );
  const { averageQuizScore, verifiedQuizCount, demoQuizCount } = stats;

  return (
    <div className="container" style={{ padding: "2rem 1rem" }}>
      {/* Welcome Banner */}
      <div style={{
        background: "linear-gradient(135deg, rgba(15, 23, 42, 0.9) 0%, rgba(6, 182, 212, 0.15) 100%)",
        border: "1px solid var(--border-card)",
        borderRadius: "var(--radius-xl)",
        padding: "2.5rem",
        marginBottom: "2.5rem",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "1.5rem",
        boxShadow: "var(--shadow-md)"
      }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem", flexWrap: "wrap" }}>
            <span className="badge badge-cyan">
              <Sparkles size={13} /> Engineering Workspace
            </span>
            <span className="badge badge-emerald">
              Level {knowledgeLevel} Scholar
            </span>
            <span className={`badge ${isFirebaseUser ? "badge-emerald" : "badge-amber"}`}>
              {isFirebaseUser ? (progressLoaded ? "Cloud Synced" : "Syncing Cloud...") : "Offline Demo Mode"}
            </span>
          </div>
          <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", marginBottom: "0.4rem" }}>
            Welcome back, {userProfile?.name || "Student Engineer"}
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
            {userProfile?.department} • {userProfile?.college}
          </p>
        </div>

        {/* Level & XP Gauge */}
        <div style={{
          background: "rgba(10, 14, 23, 0.7)",
          border: "1px solid var(--border-card)",
          borderRadius: "var(--radius-lg)",
          padding: "1rem 1.5rem",
          textAlign: "right",
          minWidth: "200px"
        }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
            Total Engineering XP
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--accent-cyan)", fontFamily: "var(--font-mono)" }}>
            {totalXP.toLocaleString()} XP
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginTop: "0.2rem" }}>
            {500 - (totalXP % 500)} XP to Level {knowledgeLevel + 1}
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
        gap: "1.25rem",
        marginBottom: "2.5rem"
      }}>
        {/* Experiments */}
        <Link to="/experiments" className="card" style={{ textDecoration: "none" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>EXPERIMENTS</span>
            <FlaskConical size={18} color="var(--accent-emerald)" />
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-main)" }}>
            {completedExperiments.length} <span style={{ fontSize: "0.9rem", color: "var(--text-muted)", fontWeight: 400 }}>/ {contentTotals.experiments}</span>
          </div>
          <div style={{ width: "100%", height: "5px", borderRadius: "999px", background: "rgba(255,255,255,0.08)", marginTop: "0.5rem", overflow: "hidden" }}>
            <div style={{ width: `${stats.experimentsPct}%`, height: "100%", background: "var(--accent-emerald)" }} />
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--accent-emerald)", marginTop: "0.35rem" }}>
            {stats.experimentsPct}% Labs Completed
          </div>
        </Link>

        {/* Projects */}
        <Link to="/projects" className="card" style={{ textDecoration: "none" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>PROJECTS</span>
            <FolderGit2 size={18} color="var(--accent-blue)" />
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-main)" }}>
            {completedProjects.length} <span style={{ fontSize: "0.9rem", color: "var(--text-muted)", fontWeight: 400 }}>/ {contentTotals.projects}</span>
          </div>
          <div style={{ width: "100%", height: "5px", borderRadius: "999px", background: "rgba(255,255,255,0.08)", marginTop: "0.5rem", overflow: "hidden" }}>
            <div style={{ width: `${stats.projectsPct}%`, height: "100%", background: "var(--accent-blue)" }} />
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--accent-blue)", marginTop: "0.35rem" }}>
            {stats.projectsPct}% Capstones Built
          </div>
        </Link>

        {/* Lessons */}
        <Link to="/learn" className="card" style={{ textDecoration: "none" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>LESSONS</span>
            <BookOpen size={18} color="var(--accent-amber)" />
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-main)" }}>
            {completedLessons.length} <span style={{ fontSize: "0.9rem", color: "var(--text-muted)", fontWeight: 400 }}>/ {contentTotals.lessons}</span>
          </div>
          <div style={{ width: "100%", height: "5px", borderRadius: "999px", background: "rgba(255,255,255,0.08)", marginTop: "0.5rem", overflow: "hidden" }}>
            <div style={{ width: `${stats.lessonsPct}%`, height: "100%", background: "var(--accent-amber)" }} />
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--accent-amber)", marginTop: "0.35rem" }}>
            {stats.lessonsPct}% Theory Mastered
          </div>
        </Link>

        {/* Videos */}
        <Link to="/videos" className="card" style={{ textDecoration: "none" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>VIDEOS</span>
            <Video size={18} color="var(--accent-rose)" />
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-main)" }}>
            {watchedVideos.length} <span style={{ fontSize: "0.9rem", color: "var(--text-muted)", fontWeight: 400 }}>/ {contentTotals.videos}</span>
          </div>
          <div style={{ width: "100%", height: "5px", borderRadius: "999px", background: "rgba(255,255,255,0.08)", marginTop: "0.5rem", overflow: "hidden" }}>
            <div style={{ width: `${stats.videosPct}%`, height: "100%", background: "var(--accent-rose)" }} />
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--accent-rose)", marginTop: "0.35rem" }}>
            {stats.videosPct}% Lectures Watched
          </div>
        </Link>

        {/* Quiz Avg */}
        <Link to="/quizzes" className="card" style={{ textDecoration: "none" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>QUIZ ACCURACY</span>
            <HelpCircle size={18} color="var(--accent-purple)" />
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-main)" }}>
            {averageQuizScore}%
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--accent-purple)", marginTop: "0.35rem" }}>
            {verifiedQuizCount} Verified • {demoQuizCount} Demo Attempts
          </div>
        </Link>

        {/* Bookmarks */}
        <Link to="/saved" className="card" style={{ textDecoration: "none" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>SAVED ITEMS</span>
            <Bookmark size={18} color="var(--accent-cyan)" />
          </div>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-main)" }}>
            {bookmarks.length}
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--accent-cyan)", marginTop: "0.25rem" }}>
            Pinned Pins & Circuits
          </div>
        </Link>
      </div>

      {/* Main 2-Column Split */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: "2rem" }}>
        {/* Left Column: Learning Pathways & Recommendations */}
        <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
          {/* Active Learning Path Card */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <TrendingUp size={18} color="var(--accent-cyan)" /> Recommended Next Step
              </h3>
              <span className="badge badge-cyan">In Progress</span>
            </div>

            <div style={{
              background: "rgba(255, 255, 255, 0.02)",
              border: "1px solid var(--border-subtle)",
              borderRadius: "var(--radius-md)",
              padding: "1.25rem",
              marginBottom: "1rem"
            }}>
              <div style={{ fontSize: "0.75rem", color: "var(--accent-cyan)", fontWeight: 700, textTransform: "uppercase" }}>
                IoT & Wireless Domain
              </div>
              <h4 style={{ margin: "0.3rem 0 0.5rem 0", color: "var(--text-main)" }}>
                ESP32 Real-Time Sensor Telemetry & Web Server
              </h4>
              <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "1rem" }}>
                Connect an LDR or DHT11 to an ESP32 and host an asynchronous HTTP dashboard accessible over local Wi-Fi.
              </p>
              <Link to="/experiments/esp32-telemetry" className="btn btn-primary btn-sm">
                Open Experiment 14 <ArrowRight size={14} />
              </Link>
            </div>

            {/* AI Assistant Quick Launcher */}
            <div style={{
              background: "linear-gradient(135deg, rgba(6, 182, 212, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%)",
              border: "1px solid rgba(6, 182, 212, 0.25)",
              borderRadius: "var(--radius-md)",
              padding: "1.25rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "1rem"
            }}>
              <div>
                <div style={{ fontWeight: 700, color: "var(--text-main)", fontSize: "0.95rem" }}>Stuck on your circuit?</div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Ask NextGen AI for schematic diagnostics</div>
              </div>
              <Link to="/ai-assistant" className="btn btn-outline btn-sm">
                <Bot size={15} /> Open AI
              </Link>
            </div>
          </div>

          {/* Quiz Performance History */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.5rem" }}>
              <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <BarChart3 size={18} color="var(--accent-purple)" /> Assessment Attempt History
              </h3>
              {quizResults.length > 0 && (
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  {quizResults.length} Total Attempt{quizResults.length === 1 ? "" : "s"}
                </span>
              )}
            </div>

            {quizResults.length === 0 ? (
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>No quizzes completed yet. Test your knowledge in the Quiz Lab!</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxHeight: "340px", overflowY: "auto" }}>
                {quizResults.map((q, idx) => (
                  <div key={q.attemptId || `${q.quizId}-${idx}`} style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "0.75rem",
                    borderRadius: "var(--radius-md)",
                    background: "rgba(255,255,255,0.02)",
                    border: "1px solid var(--border-subtle)"
                  }}>
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--text-main)", fontSize: "0.88rem", display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                        <span>{q.title}</span>
                        <span className={`badge ${q.verified ? 'badge-emerald' : 'badge-amber'}`} style={{ fontSize: "0.65rem", padding: "0.1rem 0.4rem" }}>
                          {q.verified ? "Verified" : "Demo"}
                        </span>
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Score: {q.score} / {q.total} • {q.date}</div>
                    </div>
                    <span className={`badge ${q.percentage >= 80 ? 'badge-emerald' : q.percentage >= 60 ? 'badge-amber' : 'badge-rose'}`}>
                      {q.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Bookmarks & Activity Feed */}
        <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
          {/* Pinned Bookmarks */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Bookmark size={18} color="var(--accent-cyan)" /> My Saved Content
              </h3>
              <Link to="/saved" style={{ fontSize: "0.8rem" }}>View All</Link>
            </div>

            {bookmarks.length === 0 ? (
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>You haven't bookmarked any components or projects yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                {bookmarks.slice(0, 4).map((bm) => (
                  <Link 
                    key={bm.id} 
                    to={bm.link}
                    style={{
                      padding: "0.75rem",
                      borderRadius: "var(--radius-md)",
                      background: "rgba(255,255,255,0.02)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      textDecoration: "none",
                      border: "1px solid var(--border-subtle)"
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--text-main)", fontSize: "0.88rem" }}>{bm.title}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{bm.type.toUpperCase()} • {bm.category}</div>
                    </div>
                    <ArrowRight size={15} color="var(--accent-cyan)" />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Recent Platform Activity */}
          <div className="card">
            <h3 style={{ fontSize: "1.2rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Activity size={18} color="var(--accent-emerald)" /> Recent Learning Log
            </h3>

            {recentActivity.length === 0 ? (
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>No recent activity logged yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {recentActivity.slice(0, 5).map((act, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", fontSize: "0.85rem" }}>
                    <div style={{
                      width: "8px",
                      height: "8px",
                      borderRadius: "50%",
                      background: "var(--accent-cyan)",
                      marginTop: "6px"
                    }} />
                    <div style={{ flex: 1 }}>
                      <Link to={act.link} style={{ color: "var(--text-main)", fontWeight: 500 }}>
                        {act.title}
                      </Link>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{act.timestamp}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

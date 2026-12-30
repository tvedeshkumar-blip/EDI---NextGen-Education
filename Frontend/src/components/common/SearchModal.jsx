// NextGen Education - Global Cross-Platform Search Modal
// Searches across Lessons, Components, Experiments, Projects, Videos, Resources, Quizzes, and Experts.

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  X,
  Cpu,
  FlaskConical,
  FolderGit2,
  Video,
  HelpCircle,
  ArrowRight
} from "lucide-react";

import { componentsData } from "../../data/componentsData";
import { experimentsData } from "../../data/experimentsData";
import { projectsData } from "../../data/projectsData";
import { videosData } from "../../data/videosData";
import { quizzesData } from "../../data/quizzesData";
import { demoQuizzesData } from "../../data/demoQuizzesData";
import { useAuth } from "../../context/authContextInstance";
import { learningTopics } from "../../data/learningData";
import { resourcesData } from "../../data/resourcesData";
import { expertsData } from "../../data/expertsData";
import { getNextMenuIndex } from "./navbarUtils";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function SearchModal({ isOpen, onClose }) {
  const { currentUser } = useAuth();
  const activeQuizzes = currentUser?.isOfflineDemo ? demoQuizzesData : quizzesData;
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);
  const modalRef = useRef(null);
  const previousFocusRef = useRef(null);
  const navigate = useNavigate();

  const handleClose = useCallback(
    (restoreFocus = true) => {
      setQuery("");
      onClose();
      if (restoreFocus) {
        const target = previousFocusRef.current;
        previousFocusRef.current = null;
        if (target && typeof target.focus === "function") {
          setTimeout(() => target.focus(), 0);
        }
      } else {
        previousFocusRef.current = null;
      }
    },
    [onClose]
  );

  // Capture opener focus and move focus into the search input when opened
  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement;
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Escape key & focus trap inside the open dialog
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose(true);
        return;
      }

      if (e.key === "Tab" && modalRef.current) {
        const focusables = Array.from(
          modalRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !modalRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const q = query.toLowerCase().trim();

  // Perform search across all entities
  const results = {
    components: q ? componentsData.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      c.partNumber.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q)
    ) : [],
    experiments: q ? experimentsData.filter(e =>
      e.title.toLowerCase().includes(q) ||
      e.objective.toLowerCase().includes(q) ||
      e.category.toLowerCase().includes(q)
    ) : [],
    projects: q ? projectsData.filter(p =>
      p.title.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    ) : [],
    videos: q ? videosData.filter(v =>
      v.title.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      v.topics.some(t => t.toLowerCase().includes(q))
    ) : [],
    quizzes: q ? activeQuizzes.filter(qz =>
      qz.title.toLowerCase().includes(q) ||
      qz.category.toLowerCase().includes(q)
    ) : [],
    lessons: q ? learningTopics.filter(l =>
      l.title.toLowerCase().includes(q) ||
      l.summary.toLowerCase().includes(q) ||
      l.category.toLowerCase().includes(q)
    ) : [],
    resources: q ? resourcesData.filter(r =>
      r.title.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    ) : [],
    experts: q ? expertsData.filter(ex =>
      ex.name.toLowerCase().includes(q) ||
      ex.expertise.some(ep => ep.toLowerCase().includes(q))
    ) : []
  };

  const totalResults =
    results.components.length +
    results.experiments.length +
    results.projects.length +
    results.videos.length +
    results.quizzes.length +
    results.lessons.length +
    results.resources.length +
    results.experts.length;

  const handleSelect = (url) => {
    handleClose(false);
    navigate(url);
  };

  const handleDialogKeyDown = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const resultButtons = Array.from(
      modalRef.current?.querySelectorAll("[data-search-result='true']") || []
    );
    if (resultButtons.length === 0) return;

    e.preventDefault();
    const currentIdx = resultButtons.indexOf(document.activeElement);
    const nextIdx = getNextMenuIndex(currentIdx, e.key, resultButtons.length);
    resultButtons[nextIdx]?.focus();
  };

  const resultButtonStyle = {
    width: "100%",
    textAlign: "left",
    border: "none",
    padding: "0.75rem",
    borderRadius: "var(--radius-md)",
    background: "rgba(255,255,255,0.02)",
    marginBottom: "0.35rem",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    transition: "background 0.2s",
    fontFamily: "inherit"
  };

  return (
    <div className="modal-backdrop" onClick={() => handleClose(true)}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-modal-title"
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleDialogKeyDown}
        style={{ maxWidth: "720px", padding: "1.5rem" }}
      >
        <h2 id="search-modal-title" className="sr-only">
          Search NextGen Education
        </h2>

        {/* Search Input Bar */}
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          borderBottom: "1px solid var(--border-card)",
          paddingBottom: "1rem",
          marginBottom: "1.25rem"
        }}>
          <Search size={22} color="var(--accent-cyan)" aria-hidden="true" />
          <label htmlFor="platform-search-input" className="sr-only">
            Search components, experiments, projects, videos, and quizzes
          </label>
          <input
            id="platform-search-input"
            ref={inputRef}
            type="text"
            role="searchbox"
            aria-label="Search components, experiments, projects, videos, and quizzes"
            placeholder="Search components, experiments, projects, videos, quizzes... (e.g., 'ESP32', 'Ohm', 'Relay')"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              outline: "none",
              color: "var(--text-main)",
              fontSize: "1.1rem",
              fontFamily: "var(--font-sans)"
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "4px" }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleClose(true)}
            aria-label="Close search dialog"
            style={{
              fontSize: "0.75rem",
              color: "var(--text-muted)",
              background: "rgba(255,255,255,0.06)",
              padding: "3px 8px",
              borderRadius: "4px",
              border: "1px solid var(--border-subtle)",
              cursor: "pointer"
            }}
          >
            ESC
          </button>
        </div>

        {/* Live status for screen readers */}
        <div className="sr-only" role="status" aria-live="polite">
          {q
            ? (totalResults === 0
              ? `No results found for ${query}`
              : `Found ${totalResults} matching engineering resources`)
            : "Popular engineering search suggestions available"}
        </div>

        {/* Results Body */}
        <div style={{ maxHeight: "60vh", overflowY: "auto", paddingRight: "0.5rem" }}>
          {!q && (
            <div style={{ padding: "2rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
              <div style={{ fontSize: "0.95rem", marginBottom: "0.75rem" }}>Popular Engineering Searches:</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", justifyContent: "center" }}>
                {["ESP32", "HC-SR04 Ultrasonic", "Ohm's Law", "BC547 Transistor", "L293D Motor Driver", "LDR Sensor", "555 Timer", "Relay"].map(term => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="badge badge-cyan"
                    style={{ cursor: "pointer", border: "1px solid var(--border-card)" }}
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          {q && totalResults === 0 && (
            <div style={{ padding: "3rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
              <p style={{ fontSize: "1.1rem", color: "var(--text-main)", marginBottom: "0.5rem" }}>No results found for "{query}"</p>
              <p style={{ fontSize: "0.88rem" }}>Try searching for a component name (e.g. "DHT11"), experiment ("Blink"), or technology ("PWM").</p>
            </div>
          )}

          {/* Components Matches */}
          {results.components.length > 0 && (
            <div style={{ marginBottom: "1.25rem" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent-cyan)", textTransform: "uppercase", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <Cpu size={14} aria-hidden="true" /> Components ({results.components.length})
              </div>
              {results.components.map(item => (
                <button
                  key={item.id}
                  type="button"
                  data-search-result="true"
                  onClick={() => handleSelect(`/components/${item.id}`)}
                  style={resultButtonStyle}
                  onMouseEnter={(e) => e.currentTarget.style.background = "rgba(6, 182, 212, 0.1)"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{item.name}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{item.partNumber} • {item.category}</div>
                  </div>
                  <ArrowRight size={16} color="var(--accent-cyan)" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {/* Experiments Matches */}
          {results.experiments.length > 0 && (
            <div style={{ marginBottom: "1.25rem" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent-emerald)", textTransform: "uppercase", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <FlaskConical size={14} aria-hidden="true" /> Laboratory Experiments ({results.experiments.length})
              </div>
              {results.experiments.map(item => (
                <button
                  key={item.id}
                  type="button"
                  data-search-result="true"
                  onClick={() => handleSelect(`/experiments/${item.id}`)}
                  style={resultButtonStyle}
                  onMouseEnter={(e) => e.currentTarget.style.background = "rgba(16, 185, 129, 0.1)"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{item.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{item.difficulty} • {item.category}</div>
                  </div>
                  <ArrowRight size={16} color="var(--accent-emerald)" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {/* Projects Matches */}
          {results.projects.length > 0 && (
            <div style={{ marginBottom: "1.25rem" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent-blue)", textTransform: "uppercase", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <FolderGit2 size={14} aria-hidden="true" /> Projects ({results.projects.length})
              </div>
              {results.projects.map(item => (
                <button
                  key={item.id}
                  type="button"
                  data-search-result="true"
                  onClick={() => handleSelect(`/projects/${item.id}`)}
                  style={resultButtonStyle}
                  onMouseEnter={(e) => e.currentTarget.style.background = "rgba(59, 130, 246, 0.1)"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{item.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{item.difficulty} • {item.estimatedTime}</div>
                  </div>
                  <ArrowRight size={16} color="var(--accent-blue)" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {/* Videos Matches */}
          {results.videos.length > 0 && (
            <div style={{ marginBottom: "1.25rem" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent-rose)", textTransform: "uppercase", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <Video size={14} aria-hidden="true" /> Practical Videos ({results.videos.length})
              </div>
              {results.videos.map(item => (
                <button
                  key={item.id}
                  type="button"
                  data-search-result="true"
                  onClick={() => handleSelect(`/videos/${item.id}`)}
                  style={resultButtonStyle}
                  onMouseEnter={(e) => e.currentTarget.style.background = "rgba(244, 63, 94, 0.1)"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{item.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{item.channel} • {item.duration}</div>
                  </div>
                  <ArrowRight size={16} color="var(--accent-rose)" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {/* Quizzes Matches */}
          {results.quizzes.length > 0 && (
            <div style={{ marginBottom: "1.25rem" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent-purple)", textTransform: "uppercase", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <HelpCircle size={14} aria-hidden="true" /> Quizzes ({results.quizzes.length})
              </div>
              {results.quizzes.map(item => (
                <button
                  key={item.id}
                  type="button"
                  data-search-result="true"
                  onClick={() => handleSelect(`/quizzes/${item.id}`)}
                  style={resultButtonStyle}
                  onMouseEnter={(e) => e.currentTarget.style.background = "rgba(139, 92, 246, 0.1)"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{item.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{item.difficulty} • 5 Practical Questions</div>
                  </div>
                  <ArrowRight size={16} color="var(--accent-purple)" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

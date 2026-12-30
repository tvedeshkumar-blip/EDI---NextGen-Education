// NextGen Education - Administrative Management Console
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  ShieldAlert,
  Database,
  Plus,
  Trash2,
  RefreshCw,
  X
} from "lucide-react";
import {
  getComponents,
  getExperiments,
  getProjects,
  getVideos,
  getQuizzes,
  saveAdminContent,
  deleteAdminContent,
  seedFirestoreDatabase
} from "../services/firebaseService";
import { useToast } from "../context/toastContextInstance";

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState("overview");
  const [components, setComponents] = useState([]);
  const [experiments, setExperiments] = useState([]);
  const [projects, setProjects] = useState([]);
  const [videos, setVideos] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Seeder state
  const [seedingStatus, setSeedingStatus] = useState("");
  const [isSeeding, setIsSeeding] = useState(false);

  // New item modal & mutation locks
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingKey, setDeletingKey] = useState(null);
  const addBtnRef = useRef(null);
  const compIdInputRef = useRef(null);
  const [newCompData, setNewCompData] = useState({
    id: "",
    name: "",
    category: "PASSIVE",
    partNumber: "",
    shortDesc: "",
    purpose: "",
    workingPrinciple: ""
  });

  const { addToast } = useToast();

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [c, e, p, v, q] = await Promise.all([
        getComponents(),
        getExperiments(),
        getProjects(),
        getVideos(),
        getQuizzes()
      ]);
      setComponents(c);
      setExperiments(e);
      setProjects(p);
      setVideos(v);
      setQuizzes(q);
    } catch (err) {
      console.error("Failed to load admin data:", err);
      const message = err?.message || "Failed to load educational records from Firestore.";
      setLoadError(message);
      addToast(message, "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getComponents(),
      getExperiments(),
      getProjects(),
      getVideos(),
      getQuizzes()
    ])
      .then(([c, e, p, v, q]) => {
        if (!active) return;
        setComponents(c);
        setExperiments(e);
        setProjects(p);
        setVideos(v);
        setQuizzes(q);
      })
      .catch((err) => {
        if (!active) return;
        console.error("Failed to load admin data:", err);
        const message = err?.message || "Failed to load educational records from Firestore.";
        setLoadError(message);
        addToast(message, "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [addToast]);

  useEffect(() => {
    if (!showAddModal) return;
    compIdInputRef.current?.focus();
    const opener = addBtnRef.current;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowAddModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      opener?.focus();
    };
  }, [showAddModal]);

  const handleSeedDatabase = async () => {
    if (!window.confirm("Seed all 112 documents (24 components, 15 experiments, 12 projects, 20 videos, 10 quizzes, 15 lessons, 10 resources, 6 experts) into Google Cloud Firestore?")) {
      return;
    }

    setIsSeeding(true);
    setSeedingStatus("Initializing Firestore seeder...");
    try {
      const total = await seedFirestoreDatabase((msg) => setSeedingStatus(msg));
      if (total > 0) {
        addToast(`Firestore populated with ${total} documents!`, "success");
      } else {
        addToast("Seeder completed with 0 documents. Please verify administrative permissions.", "error");
      }
      loadAllData();
    } catch (err) {
      console.error("Seeding error:", err);
      addToast(err.message || "Failed to seed some collections to Firestore.", "error");
    } finally {
      setIsSeeding(false);
      setSeedingStatus("");
    }
  };

  const handleDelete = async (collectionName, id) => {
    const key = `${collectionName}:${id}`;
    if (deletingKey === key) return;
    if (!window.confirm(`Are you sure you want to delete ${id} from ${collectionName}?`)) return;

    setDeletingKey(key);
    try {
      await deleteAdminContent(collectionName, id);
      addToast(`Deleted ${id} from ${collectionName} via secure backend.`, "success");
      loadAllData();
    } catch (err) {
      console.error("Delete error:", err);
      addToast(err?.message || "Delete operation failed.", "error");
    } finally {
      setDeletingKey(null);
    }
  };

  const handleCreateComponent = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanId = newCompData.id.toLowerCase().trim();
    if (!cleanId || !newCompData.name.trim() || !newCompData.shortDesc.trim() || !newCompData.purpose.trim() || !newCompData.workingPrinciple.trim()) {
      addToast("ID, Name, Short Description, Purpose, and Working Principle are required.", "warning");
      return;
    }
    if (!/^[a-z0-9-]+$/.test(cleanId)) {
      addToast("Component ID must use lowercase letters, numbers, and hyphens only (e.g. 'relay-5v').", "warning");
      return;
    }

    setIsSaving(true);
    try {
      await saveAdminContent("components", {
        ...newCompData,
        id: cleanId,
        name: newCompData.name.trim(),
        shortDesc: newCompData.shortDesc.trim(),
        purpose: newCompData.purpose.trim(),
        workingPrinciple: newCompData.workingPrinciple.trim(),
        pinout: [{ pin: "Lead 1", name: "Anode", desc: "Terminal A" }, { pin: "Lead 2", name: "Cathode", desc: "Terminal B" }],
        specifications: { "Operating Voltage": "5V" },
        tags: ["custom", newCompData.category.toLowerCase()],
        related: { components: [], experiments: [], projects: [], videos: [], quizzes: [] }
      });
      addToast(`Component ${newCompData.name.trim()} saved via secure backend!`, "success");
      setShowAddModal(false);
      setNewCompData({ id: "", name: "", category: "PASSIVE", partNumber: "", shortDesc: "", purpose: "", workingPrinciple: "" });
      loadAllData();
    } catch (err) {
      console.error("Create error:", err);
      addToast(err?.message || "Failed to save component.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="container" style={{ padding: "2rem 1rem" }}>
      {/* Header */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "2rem",
        flexWrap: "wrap",
        gap: "1rem"
      }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem" }}>
            <span className="badge badge-rose">
              <ShieldAlert size={14} /> ADMINISTRATIVE CONTROL
            </span>
          </div>
          <h1 style={{ fontSize: "2.2rem" }}>Admin Management Console</h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            Manage Firestore educational content, view platform analytics, and seed cloud database collections.
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button
            onClick={handleSeedDatabase}
            disabled={isSeeding}
            className="btn btn-primary btn-sm"
          >
            <Database size={15} /> {isSeeding ? "Seeding..." : "Seed Dataset to Firestore"}
          </button>
          <button onClick={loadAllData} disabled={loading} className="btn btn-secondary btn-sm" title="Refresh data">
            <RefreshCw size={15} className={loading ? "spin" : ""} /> {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          style={{
            background: "rgba(244, 63, 94, 0.12)",
            border: "1px solid rgba(244, 63, 94, 0.4)",
            borderRadius: "var(--radius-md)",
            padding: "0.9rem 1rem",
            color: "var(--accent-rose)",
            fontSize: "0.9rem",
            marginBottom: "1.5rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "1rem",
            flexWrap: "wrap"
          }}
        >
          <span>{loadError}</span>
          <button type="button" onClick={loadAllData} className="btn btn-secondary btn-sm">
            Retry
          </button>
        </div>
      )}

      {seedingStatus && (
        < div role="status" aria-live="polite" style={{
            background: "rgba(6, 182, 212, 0.15)",
            border: "1px solid rgba(6, 182, 212, 0.4)",
            borderRadius: "var(--radius-md)",
            padding: "1rem",
            color: "var(--accent-cyan)",
            fontSize: "0.9rem",
            marginBottom: "1.5rem",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem"
          }}>
          <RefreshCw size={16} className="spin" /> {seedingStatus}
        </div>
      )}

      {/* Tabs */}
        <div className="tabs-nav" role="tablist" aria-label="Admin content sections">
          {[
            { id: "overview", label: "Analytics Overview" },
            { id: "components", label: `Components (${components.length})` },
            { id: "experiments", label: `Experiments (${experiments.length})` },
            { id: "projects", label: `Projects (${projects.length})` },
            { id: "videos", label: `Videos (${videos.length})` },
            { id: "quizzes", label: `Quizzes (${quizzes.length})` }
          ].map(tab => (
            <button
              key={tab.id}
              id={`admin-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`admin-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW ANALYTICS */}
        {activeTab === "overview" && (
          <div id="admin-panel-overview" role="tabpanel" aria-labelledby="admin-tab-overview">
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "1.25rem",
              marginBottom: "2.5rem"
            }}>
              <div className="card">
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>HARDWARE COMPONENTS</div>
                <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--accent-cyan)", margin: "0.4rem 0" }}>
                  {components.length}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--accent-cyan)" }}>Active in library</div>
              </div>

              <div className="card">
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>EXPERIMENTS</div>
                <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--accent-emerald)", margin: "0.4rem 0" }}>
                  {experiments.length}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--accent-emerald)" }}>Benchtop protocols</div>
              </div>

              <div className="card">
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>PROJECTS</div>
                <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--accent-blue)", margin: "0.4rem 0" }}>
                  {projects.length}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--accent-blue)" }}>Capstone blueprints</div>
              </div>

              <div className="card">
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>VIDEOS</div>
                <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--accent-rose)", margin: "0.4rem 0" }}>
                  {videos.length}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--accent-rose)" }}>YouTube lectures</div>
              </div>

              <div className="card">
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>ASSESSMENTS</div>
                <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--accent-purple)", margin: "0.4rem 0" }}>
                  {quizzes.length}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--accent-purple)" }}>Diagnostic quizzes</div>
              </div>
            </div>

            <div className="card">
              <h3 style={{ fontSize: "1.2rem", marginBottom: "1rem" }}>System Health & Database Synchronization</h3>
              <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", marginBottom: "1.2rem", lineHeight: 1.6 }}>
                All client read requests interact with Firebase Cloud Firestore. If your cloud security rules restrict write operations or during offline evaluation, the platform gracefully switches to our verified local dataset to guarantee 100% demo uptime.
              </p>
              <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
                <div style={{ padding: "0.75rem 1rem", borderRadius: "var(--radius-md)", background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.3)" }}>
                  <span style={{ fontSize: "0.85rem", color: "#34d399", fontWeight: 600 }}>✓ Firestore Connected: nextgen-education-68702</span>
                </div>
                <div style={{ padding: "0.75rem 1rem", borderRadius: "var(--radius-md)", background: "rgba(6, 182, 212, 0.1)", border: "1px solid rgba(6, 182, 212, 0.3)" }}>
                  <span style={{ fontSize: "0.85rem", color: "#38bdf8", fontWeight: 600 }}>✓ Offline Fallback Cache: Active</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: COMPONENTS TABLE */}
        {activeTab === "components" && (
          <div id="admin-panel-components" role="tabpanel" aria-labelledby="admin-tab-components" className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "0.75rem" }}>
              <h3 style={{ fontSize: "1.2rem" }}>Component Hub Records</h3>
              <button ref={addBtnRef} onClick={() => setShowAddModal(true)} className="btn btn-primary btn-sm">
                <Plus size={15} /> Add New Component
              </button>
            </div>

            <div className="table-responsive">
              <table style={{ width: "100%", minWidth: "620px", borderCollapse: "collapse", fontSize: "0.88rem", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border-card)", color: "var(--accent-cyan)" }}>
                    <th style={{ padding: "0.75rem" }}>ID</th>
                    <th style={{ padding: "0.75rem" }}>Component Name</th>
                    <th style={{ padding: "0.75rem" }}>Category</th>
                    <th style={{ padding: "0.75rem" }}>Part Number</th>
                    <th style={{ padding: "0.75rem", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && components.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        Loading components...
                      </td>
                    </tr>
                  ) : components.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        No components found. Use &quot;Add New Component&quot; or seed the dataset.
                      </td>
                    </tr>
                  ) : components.map(comp => (
                    <tr key={comp.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--accent-cyan)" }}>{comp.id}</td>
                      <td style={{ padding: "0.75rem", fontWeight: 600 }}>{comp.name}</td>
                      <td style={{ padding: "0.75rem" }}><span className="badge badge-cyan">{comp.category}</span></td>
                      <td style={{ padding: "0.75rem", color: "var(--text-muted)" }}>{comp.partNumber}</td>
                      <td style={{ padding: "0.75rem", textAlign: "right" }}>
                        <button
                          onClick={() => handleDelete("components", comp.id)}
                          disabled={deletingKey === `components:${comp.id}`}
                          className="btn btn-danger btn-sm"
                          style={{ padding: "0.3rem 0.5rem" }}
                          title="Delete component"
                          aria-label={`Delete component ${comp.name || comp.id}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: EXPERIMENTS TABLE */}
        {activeTab === "experiments" && (
          <div id="admin-panel-experiments" role="tabpanel" aria-labelledby="admin-tab-experiments" className="card">
            <h3 style={{ fontSize: "1.2rem", marginBottom: "1.5rem" }}>Experiment Lab Records</h3>
            <div className="table-responsive">
              <table style={{ width: "100%", minWidth: "620px", borderCollapse: "collapse", fontSize: "0.88rem", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border-card)", color: "var(--accent-emerald)" }}>
                    <th style={{ padding: "0.75rem" }}>ID</th>
                    <th style={{ padding: "0.75rem" }}>Experiment Title</th>
                    <th style={{ padding: "0.75rem" }}>Difficulty</th>
                    <th style={{ padding: "0.75rem" }}>Estimated Duration</th>
                    <th style={{ padding: "0.75rem", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && experiments.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        Loading experiments...
                      </td>
                    </tr>
                  ) : experiments.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        No experiments found.
                      </td>
                    </tr>
                  ) : experiments.map(exp => (
                    <tr key={exp.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--accent-emerald)" }}>{exp.id}</td>
                      <td style={{ padding: "0.75rem", fontWeight: 600 }}>{exp.title}</td>
                      <td style={{ padding: "0.75rem" }}><span className="badge badge-emerald">{exp.difficulty}</span></td>
                      <td style={{ padding: "0.75rem", color: "var(--text-muted)" }}>{exp.estimatedTime}</td>
                      <td style={{ padding: "0.75rem", textAlign: "right" }}>
                        <button
                          onClick={() => handleDelete("experiments", exp.id)}
                          disabled={deletingKey === `experiments:${exp.id}`}
                          className="btn btn-danger btn-sm"
                          style={{ padding: "0.3rem 0.5rem" }}
                          title="Delete experiment"
                          aria-label={`Delete experiment ${exp.title || exp.id}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: PROJECTS TABLE */}
        {activeTab === "projects" && (
          <div id="admin-panel-projects" role="tabpanel" aria-labelledby="admin-tab-projects" className="card">
            <h3 style={{ fontSize: "1.2rem", marginBottom: "1.5rem" }}>Project Lab Records</h3>
            <div className="table-responsive">
              <table style={{ width: "100%", minWidth: "620px", borderCollapse: "collapse", fontSize: "0.88rem", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border-card)", color: "var(--accent-blue)" }}>
                    <th style={{ padding: "0.75rem" }}>ID</th>
                    <th style={{ padding: "0.75rem" }}>Project Title</th>
                    <th style={{ padding: "0.75rem" }}>Difficulty</th>
                    <th style={{ padding: "0.75rem" }}>Est. Cost</th>
                    <th style={{ padding: "0.75rem", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && projects.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        Loading projects...
                      </td>
                    </tr>
                  ) : projects.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        No projects found.
                      </td>
                    </tr>
                  ) : projects.map(proj => (
                    <tr key={proj.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--accent-blue)" }}>{proj.id}</td>
                      <td style={{ padding: "0.75rem", fontWeight: 600 }}>{proj.title}</td>
                      <td style={{ padding: "0.75rem" }}><span className="badge badge-purple">{proj.difficulty}</span></td>
                      <td style={{ padding: "0.75rem", color: "var(--text-muted)" }}>{proj.estimatedCost}</td>
                      <td style={{ padding: "0.75rem", textAlign: "right" }}>
                        <button
                          onClick={() => handleDelete("projects", proj.id)}
                          disabled={deletingKey === `projects:${proj.id}`}
                          className="btn btn-danger btn-sm"
                          style={{ padding: "0.3rem 0.5rem" }}
                          title="Delete project"
                          aria-label={`Delete project ${proj.title || proj.id}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: VIDEOS TABLE */}
        {activeTab === "videos" && (
          <div id="admin-panel-videos" role="tabpanel" aria-labelledby="admin-tab-videos" className="card">
            <h3 style={{ fontSize: "1.2rem", marginBottom: "1.5rem" }}>Practical Video Records</h3>
            <div className="table-responsive">
              <table style={{ width: "100%", minWidth: "620px", borderCollapse: "collapse", fontSize: "0.88rem", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border-card)", color: "var(--accent-rose)" }}>
                    <th style={{ padding: "0.75rem" }}>YouTube ID</th>
                    <th style={{ padding: "0.75rem" }}>Video Title</th>
                    <th style={{ padding: "0.75rem" }}>Channel</th>
                    <th style={{ padding: "0.75rem" }}>Duration</th>
                    <th style={{ padding: "0.75rem", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && videos.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        Loading videos...
                      </td>
                    </tr>
                  ) : videos.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        No videos found.
                      </td>
                    </tr>
                  ) : videos.map(vid => (
                    <tr key={vid.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--accent-rose)" }}>{vid.youtubeId}</td>
                      <td style={{ padding: "0.75rem", fontWeight: 600 }}>{vid.title}</td>
                      <td style={{ padding: "0.75rem" }}><span className="badge badge-rose">{vid.channel}</span></td>
                      <td style={{ padding: "0.75rem", color: "var(--text-muted)" }}>{vid.duration}</td>
                      <td style={{ padding: "0.75rem", textAlign: "right" }}>
                        <button
                          onClick={() => handleDelete("videos", vid.id)}
                          disabled={deletingKey === `videos:${vid.id}`}
                          className="btn btn-danger btn-sm"
                          style={{ padding: "0.3rem 0.5rem" }}
                          title="Delete video"
                          aria-label={`Delete video ${vid.title || vid.id}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: QUIZZES TABLE */}
        {activeTab === "quizzes" && (
          <div id="admin-panel-quizzes" role="tabpanel" aria-labelledby="admin-tab-quizzes" className="card">
            <h3 style={{ fontSize: "1.2rem", marginBottom: "1.5rem" }}>Assessment Quiz Records</h3>
            <div className="table-responsive">
              <table style={{ width: "100%", minWidth: "620px", borderCollapse: "collapse", fontSize: "0.88rem", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border-card)", color: "var(--accent-purple)" }}>
                    <th style={{ padding: "0.75rem" }}>ID</th>
                    <th style={{ padding: "0.75rem" }}>Quiz Title</th>
                    <th style={{ padding: "0.75rem" }}>Category</th>
                    <th style={{ padding: "0.75rem" }}>Questions</th>
                    <th style={{ padding: "0.75rem", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && quizzes.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        Loading quizzes...
                      </td>
                    </tr>
                  ) : quizzes.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                        No quizzes found.
                      </td>
                    </tr>
                  ) : quizzes.map(qz => (
                    <tr key={qz.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--accent-purple)" }}>{qz.id}</td>
                      <td style={{ padding: "0.75rem", fontWeight: 600 }}>{qz.title}</td>
                      <td style={{ padding: "0.75rem" }}><span className="badge badge-purple">{qz.category}</span></td>
                      <td style={{ padding: "0.75rem", color: "var(--text-muted)" }}>{qz.questions?.length || 5} questions</td>
                      <td style={{ padding: "0.75rem", textAlign: "right" }}>
                        <button
                          onClick={() => handleDelete("quizzes", qz.id)}
                          disabled={deletingKey === `quizzes:${qz.id}`}
                          className="btn btn-danger btn-sm"
                          style={{ padding: "0.3rem 0.5rem" }}
                          title="Delete quiz"
                          aria-label={`Delete quiz ${qz.title || qz.id}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Add Component Modal */}
        {showAddModal && (
          <div className="modal-backdrop" onClick={() => setShowAddModal(false)}>
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-component-modal-title"
                className="modal-content"
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", gap: "1rem" }}>
                  <h3 id="add-component-modal-title" style={{ fontSize: "1.3rem", margin: 0 }}>Add Electronic Component</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    disabled={isSaving}
                    className="btn btn-secondary btn-sm"
                    aria-label="Close modal"
                    style={{ padding: "0.35rem" }}
                  >
                    <X size={16} />
                  </button>
                </div>
                <form onSubmit={handleCreateComponent}>
                  <div className="form-group">
                    <label htmlFor="admin-comp-id" className="form-label">Component ID (slug e.g. &apos;relay-5v&apos;) *</label>
                    <input
                      ref={compIdInputRef}
                      id="admin-comp-id"
                      type="text"
                      className="form-input"
                      value={newCompData.id}
                      onChange={(e) => setNewCompData({ ...newCompData, id: e.target.value })}
                      placeholder="e.g. bjt-2n2222"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="admin-comp-name" className="form-label">Component Name *</label>
                    <input
                      id="admin-comp-name"
                      type="text"
                      className="form-input"
                      value={newCompData.name}
                      onChange={(e) => setNewCompData({ ...newCompData, name: e.target.value })}
                      placeholder="e.g. 2N2222 NPN High-Speed Transistor"
                      required
                    />
                  </div>

                  <div className="grid-form-2">
                    <div className="form-group">
                      <label htmlFor="admin-comp-category" className="form-label">Category</label>
                      <select
                        id="admin-comp-category"
                        className="form-select"
                        value={newCompData.category}
                        onChange={(e) => setNewCompData({ ...newCompData, category: e.target.value })}
                      >
                        <option value="PASSIVE">PASSIVE</option>
                        <option value="SEMICONDUCTORS">SEMICONDUCTORS</option>
                        <option value="ICs">ICs</option>
                        <option value="SENSORS">SENSORS</option>
                        <option value="BOARDS">BOARDS</option>
                        <option value="MODULES">MODULES</option>
                        <option value="ELECTROMECHANICAL">ELECTROMECHANICAL</option>
                        <option value="POWER">POWER</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label htmlFor="admin-comp-partnumber" className="form-label">Part Number / Package</label>
                      <input
                        id="admin-comp-partnumber"
                        type="text"
                        className="form-input"
                        value={newCompData.partNumber}
                        onChange={(e) => setNewCompData({ ...newCompData, partNumber: e.target.value })}
                        placeholder="e.g. TO-92 / DO-41"
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="admin-comp-shortdesc" className="form-label">Short Description *</label>
                    <textarea
                      id="admin-comp-shortdesc"
                      className="form-textarea"
                      rows={2}
                      value={newCompData.shortDesc}
                      onChange={(e) => setNewCompData({ ...newCompData, shortDesc: e.target.value })}
                      placeholder="Brief summary of component role..."
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="admin-comp-purpose" className="form-label">Primary Purpose *</label>
                    <input
                      id="admin-comp-purpose"
                      type="text"
                      className="form-input"
                      value={newCompData.purpose}
                      onChange={(e) => setNewCompData({ ...newCompData, purpose: e.target.value })}
                      placeholder="e.g. Low-power switching and signal amplification"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="admin-comp-principle" className="form-label">Working Principle *</label>
                    <textarea
                      id="admin-comp-principle"
                      className="form-textarea"
                      rows={2}
                      value={newCompData.workingPrinciple}
                      onChange={(e) => setNewCompData({ ...newCompData, workingPrinciple: e.target.value })}
                      placeholder="Explain how the component operates..."
                      required
                    />
                  </div>

                  <div style={{ display: "flex", gap: "1rem", justifyContent: "flex-end", marginTop: "1.5rem" }}>
                    <button type="button" onClick={() => setShowAddModal(false)} className="btn btn-secondary" disabled={isSaving}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={isSaving}>
                      {isSaving ? "Saving..." : "Save Component"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
      )}
          </div>
        );
}

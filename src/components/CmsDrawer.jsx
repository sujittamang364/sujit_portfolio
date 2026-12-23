import { useEffect, useRef, useState } from 'react';
import {
  exportCmsJson,
  fileToDataUrl,
  formatPortfolioDate,
  importCmsJson,
  normalizeProject,
} from '../utils/projectStore';
import '../styles/Cms.css';

function createEmptyDraft() {
  return {
    id: null,
    title: '',
    category: '',
    date: formatPortfolioDate(new Date()),
    image: '',
    alt: '',
    summary: '',
    points: [],
    showPointsBelow: true,
    published: true,
    link:'',
  };
}

export default function CmsDrawer({
  projects,
  settings,
  onSaveProjects,
  onSaveSettings,
  onResetAll,
  onClose,
}) {
  const [view, setView] = useState('list'); // 'list' | 'editor'
  const [draft, setDraft] = useState(() => createEmptyDraft());
  const [newPoint, setNewPoint] = useState('');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const imageInputRef = useRef(null);
  const importInputRef = useRef(null);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        if (view === 'editor') {
          setView('list');
          setErrorMsg(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [onClose, view]);

  const flashStatus = (msg) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    window.clearTimeout(flashStatus._timer);
    flashStatus._timer = window.setTimeout(() => setStatusMsg(null), 3200);
  };

  const openCreate = () => {
    setDraft(createEmptyDraft());
    setNewPoint('');
    setErrorMsg(null);
    setView('editor');
  };

  const openEdit = (project) => {
    const normalized = normalizeProject(project);
    setDraft({
      id: normalized.id,
      title: normalized.title,
      category: normalized.category,
      date: normalized.date,
      image: normalized.image,
      alt: normalized.alt,
      summary: normalized.summary,
      points: [...normalized.points],
      showPointsBelow: normalized.showPointsBelow,
      published: normalized.published,
      link: normalized.link || '',
    });
    setNewPoint('');
    setErrorMsg(null);
    setView('editor');
  };

  const handleImageFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a PNG, JPG, WebP, or SVG image file.');
      return;
    }
    try {
      setBusy(true);
      const dataUrl = await fileToDataUrl(file);
      setDraft((prev) => ({
        ...prev,
        image: dataUrl,
        alt: prev.alt || `${file.name.replace(/\.[^.]+$/, '')} project preview`,
      }));
      setErrorMsg(null);
      flashStatus(`Loaded "${file.name}" (${(file.size / 1024).toFixed(0)} KB)`);
    } catch {
      setErrorMsg('Could not read that image file.');
    } finally {
      setBusy(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleImageFile(file);
  };

  const addPoint = () => {
    const trimmed = newPoint.trim();
    if (!trimmed) return;
    setDraft((prev) => ({ ...prev, points: [...prev.points, trimmed] }));
    setNewPoint('');
  };

  const updatePoint = (index, value) => {
    setDraft((prev) => ({
      ...prev,
      points: prev.points.map((pt, i) => (i === index ? value : pt)),
    }));
  };

  const removePoint = (index) => {
    setDraft((prev) => ({
      ...prev,
      points: prev.points.filter((_, i) => i !== index),
    }));
  };

  const movePoint = (index, dir) => {
    const target = index + dir;
    setDraft((prev) => {
      if (target < 0 || target >= prev.points.length) return prev;
      const next = [...prev.points];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, points: next };
    });
  };

  const handleSaveDraft = async (e) => {
    e.preventDefault();
    const title = draft.title.trim();
    const category = draft.category.trim();
    if (!title) {
      setErrorMsg('Please enter a project title.');
      return;
    }
    if (!draft.image.trim()) {
      setErrorMsg('Please upload a project image (PNG/JPG/WebP/SVG) or paste an image URL.');
      return;
    }

    const pendingPoint = newPoint.trim();
    const mergedPoints = [...draft.points.map((p) => p.trim()).filter(Boolean)];
    if (pendingPoint) mergedPoints.push(pendingPoint);

    const record = normalizeProject({
      ...draft,
      id: draft.id || `project-${Date.now()}`,
      title: title.toUpperCase(),
      category: (category || 'DESIGN').toUpperCase(),
      date: (draft.date.trim() || formatPortfolioDate(new Date())).toUpperCase(),
      alt: draft.alt.trim() || `${title} ${category || 'design'} showcase`,
      points: mergedPoints,
      deliverables: mergedPoints,
    });

    try {
      setBusy(true);
      const exists = projects.some((p) => p.id === record.id);
      const updated = exists
        ? projects.map((p) => (p.id === record.id ? record : p))
        : [record, ...projects];
      await onSaveProjects(updated);
      setNewPoint('');
      setView('list');
      flashStatus(exists ? `Updated "${record.title}"` : `Added "${record.title}"`);
    } catch {
      setErrorMsg('Failed to save project to browser storage.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id) => {
    const target = projects.find((p) => p.id === id);
    const updated = projects.filter((p) => p.id !== id);
    try {
      await onSaveProjects(updated);
      setConfirmDeleteId(null);
      flashStatus(`Deleted "${target?.title || 'Project'}"`);
    } catch {
      setErrorMsg('Failed to delete project.');
    }
  };

  const handleTogglePublished = async (id) => {
    const updated = projects.map((p) =>
      p.id === id ? { ...p, published: !p.published } : p
    );
    await onSaveProjects(updated);
    const nextItem = updated.find((p) => p.id === id);
    flashStatus(nextItem?.published ? `Published "${nextItem.title}"` : `Hidden "${nextItem?.title}"`);
  };

  const handleDuplicate = async (project) => {
    const copy = normalizeProject({
      ...project,
      id: `project-${Date.now()}`,
      title: `${project.title} COPY`,
      published: false,
    });
    const idx = projects.findIndex((p) => p.id === project.id);
    const next = [...projects];
    next.splice(idx + 1, 0, copy);
    await onSaveProjects(next);
    flashStatus(`Duplicated "${project.title}" as hidden draft`);
  };

  const handleMove = async (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= projects.length) return;
    const next = [...projects];
    [next[index], next[target]] = [next[target], next[index]];
    await onSaveProjects(next);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setBusy(true);
      const result = await importCmsJson(file);
      await onSaveProjects(result.projects);
      await onSaveSettings(result.settings);
      flashStatus(`Imported ${result.projects.length} project(s) from backup.`);
    } catch (err) {
      setErrorMsg(err.message || 'Could not import JSON file.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleReset = async () => {
    await onResetAll();
    setConfirmReset(false);
    setView('list');
    flashStatus('Restored default portfolio projects.');
  };

  const query = search.trim().toLowerCase();
  const filteredProjects = query
    ? projects.filter((p) =>
        p.title.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query) ||
        p.date.toLowerCase().includes(query) ||
        (p.points || []).some((pt) => pt.toLowerCase().includes(query))
      )
    : projects;

  const publishedCount = projects.filter((p) => p.published !== false).length;

  return (
    <div
      className="cms-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Projects CMS"
      onClick={onClose}
    >
      <div className="cms-panel" onClick={(e) => e.stopPropagation()}>
        <header className="cms-header">
          <div className="cms-header-left">
            {view === 'editor' && (
              <button
                type="button"
                className="cms-icon-btn"
                onClick={() => {
                  setView('list');
                  setErrorMsg(null);
                }}
                aria-label="Back to project list"
              >
                &larr;
              </button>
            )}
            <div>
              <h2 className="cms-title">
                {view === 'list'
                  ? 'PROJECTS CMS'
                  : draft.id
                    ? 'EDIT PROJECT'
                    : 'ADD NEW PROJECT'}
              </h2>
              <p className="cms-subtitle">
                {publishedCount} published &bull; {projects.length} total &bull; Saved locally in IndexedDB
              </p>
            </div>
          </div>

          <button
            type="button"
            className="cms-icon-btn"
            onClick={onClose}
            aria-label="Close CMS"
          >
            &times;
          </button>
        </header>

        {(statusMsg || errorMsg) && (
          <div className={`cms-banner${errorMsg ? ' is-error' : ''}`} role="status">
            {errorMsg || statusMsg}
          </div>
        )}

        {view === 'list' ? (
          <div className="cms-body">
            <div className="cms-toolbar">
              <input
                type="search"
                className="cms-search"
                placeholder="Search title, category, or points..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search projects"
              />

              <label className="cms-counter-field" title="Label shown next to the lime icon in the PROJECTS card">
                <span>Badge</span>
                <input
                  type="text"
                  value={settings.counterLabel}
                  onChange={(e) => onSaveSettings({ ...settings, counterLabel: e.target.value })}
                  maxLength={6}
                />
              </label>

              <button type="button" className="cms-btn cms-btn-primary" onClick={openCreate}>
                + Add Project
              </button>
            </div>

            <div className="cms-list">
              {filteredProjects.length === 0 ? (
                <div className="cms-empty">
                  <p>{query ? 'No projects match your search.' : 'No projects yet. Click "+ Add Project" to upload your first showcase.'}</p>
                </div>
              ) : (
                filteredProjects.map((project) => {
                  const realIndex = projects.findIndex((p) => p.id === project.id);
                  const pts = project.points || project.deliverables || [];
                  return (
                    <div
                      key={project.id}
                      className={`cms-row${project.published === false ? ' is-hidden' : ''}`}
                    >
                      <div className="cms-thumb-wrap">
                        {project.image ? (
                          <img src={project.image} alt={project.alt} className="cms-thumb" />
                        ) : (
                          <div className="cms-thumb-placeholder">NO IMG</div>
                        )}
                      </div>

                      <div className="cms-row-info">
                        <div className="cms-row-title-line">
                          <span className="cms-row-title">{project.title}</span>
                          <span className="cms-row-dot" aria-hidden="true" />
                          <span className="cms-row-cat">{project.category}</span>
                        </div>
                        <div className="cms-row-meta">
                          <span>{project.date}</span>
                          <span>&bull;</span>
                          <span>{pts.length} point{pts.length === 1 ? '' : 's'}</span>
                          {project.showPointsBelow && (
                            <>
                              <span>&bull;</span>
                              <span className="cms-pill-lime">Shown below card</span>
                            </>
                          )}
                          {project.published === false && (
                            <>
                              <span>&bull;</span>
                              <span className="cms-pill-muted">Hidden</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="cms-row-actions">
                        <div className="cms-order-group">
                          <button
                            type="button"
                            className="cms-mini-btn"
                            disabled={realIndex <= 0}
                            onClick={() => handleMove(realIndex, -1)}
                            title="Move up"
                            aria-label={`Move ${project.title} up`}
                          >
                            &uarr;
                          </button>
                          <button
                            type="button"
                            className="cms-mini-btn"
                            disabled={realIndex >= projects.length - 1}
                            onClick={() => handleMove(realIndex, 1)}
                            title="Move down"
                            aria-label={`Move ${project.title} down`}
                          >
                            &darr;
                          </button>
                        </div>

                        <button
                          type="button"
                          className="cms-mini-btn"
                          onClick={() => handleTogglePublished(project.id)}
                          title={project.published === false ? 'Publish project' : 'Hide project'}
                        >
                          {project.published === false ? 'Publish' : 'Hide'}
                        </button>

                        <button
                          type="button"
                          className="cms-mini-btn"
                          onClick={() => handleDuplicate(project)}
                          title="Duplicate project"
                        >
                          Copy
                        </button>

                        <button
                          type="button"
                          className="cms-mini-btn is-accent"
                          onClick={() => openEdit(project)}
                        >
                          Edit
                        </button>

                        {confirmDeleteId === project.id ? (
                          <div className="cms-confirm-inline">
                            <button
                              type="button"
                              className="cms-mini-btn is-danger"
                              onClick={() => handleDelete(project.id)}
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="cms-mini-btn"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="cms-mini-btn is-danger-outline"
                            onClick={() => setConfirmDeleteId(project.id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <footer className="cms-footer">
              <div className="cms-footer-group">
                <button
                  type="button"
                  className="cms-btn cms-btn-ghost"
                  onClick={() => {
                    exportCmsJson(projects, settings);
                    flashStatus('Exported backup JSON file.');
                  }}
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  className="cms-btn cms-btn-ghost"
                  onClick={() => importInputRef.current?.click()}
                  disabled={busy}
                >
                  Import JSON
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="cms-hidden-input"
                  onChange={handleImportFile}
                />
              </div>

              <div className="cms-footer-group">
                {confirmReset ? (
                  <>
                    <button
                      type="button"
                      className="cms-btn cms-btn-danger"
                      onClick={handleReset}
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      className="cms-btn cms-btn-ghost"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="cms-btn cms-btn-ghost"
                    onClick={() => setConfirmReset(true)}
                  >
                    Reset Defaults
                  </button>
                )}
              </div>
            </footer>
          </div>
        ) : (
          <form className="cms-editor" onSubmit={handleSaveDraft}>
            <div className="cms-editor-grid">
              <div className="cms-editor-fields">
                <div className="cms-field">
                  <span className="cms-field-label">Project Image (PNG / JPG / WebP / SVG)</span>
                  <div
                    className={`cms-dropzone${isDragging ? ' is-dragging' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => imageInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        imageInputRef.current?.click();
                      }
                    }}
                  >
                    {draft.image ? (
                      <div className="cms-dropzone-preview">
                        <img src={draft.image} alt="Preview" className="cms-dropzone-img" />
                        <span className="cms-dropzone-hint">Click or drop to replace image</span>
                      </div>
                    ) : (
                      <div className="cms-dropzone-empty">
                        <strong>Drop your project PNG here</strong>
                        <span>or click to browse from your computer</span>
                      </div>
                    )}
                  </div>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="cms-hidden-input"
                    onChange={(e) => handleImageFile(e.target.files?.[0])}
                  />

                  <div className="cms-url-row">
                    <input
                      type="text"
                      placeholder="Or paste image path / URL (e.g. /assets/projects/...)"
                      value={draft.image.startsWith('data:') ? '' : draft.image}
                      onChange={(e) => setDraft((prev) => ({ ...prev, image: e.target.value }))}
                    />
                    {draft.image && (
                      <button
                        type="button"
                        className="cms-mini-btn is-danger-outline"
                        onClick={() => setDraft((prev) => ({ ...prev, image: '' }))}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="cms-field-row">
                  <label className="cms-field">
                    <span className="cms-field-label">Project Title *</span>
                    <input
                      type="text"
                      placeholder="e.g. POP CHA"
                      value={draft.title}
                      onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                      required
                    />
                  </label>

                  <label className="cms-field">
                    <span className="cms-field-label">Category *</span>
                    <input
                      type="text"
                      placeholder="e.g. PACKAGE DESIGN"
                      value={draft.category}
                      onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                      required
                    />
                  </label>
                </div>
                <label className="cms-field cms-link-field">
  <span className="cms-field-label">
    Live Project URL (Optional)
  </span>

  <input
    type="url"
    placeholder="https://your-live-project.com"
    value={draft.link || ''}
    onChange={(e) =>
      setDraft((prev) => ({
        ...prev,
        link: e.target.value,
      }))
    }
  />

  <small>
    Leave empty to open the project details popup.
  </small>
</label>

                <div className="cms-field-row">
                  <label className="cms-field">
                    <span className="cms-field-label">Date</span>
                    <input
                      type="text"
                      placeholder="DEC 22,2026"
                      value={draft.date}
                      onChange={(e) => setDraft((prev) => ({ ...prev, date: e.target.value }))}
                    />
                  </label>

                  <label className="cms-field">
                    <span className="cms-field-label">Alt Text (Accessibility)</span>
                    <input
                      type="text"
                      placeholder="Short description of the artwork"
                      value={draft.alt}
                      onChange={(e) => setDraft((prev) => ({ ...prev, alt: e.target.value }))}
                    />
                  </label>
                </div>

                <label className="cms-field">
                  <span className="cms-field-label">Project Summary (shown in modal)</span>
                  <textarea
                    rows="3"
                    placeholder="Briefly describe the project goal, process, and outcome..."
                    value={draft.summary}
                    onChange={(e) => setDraft((prev) => ({ ...prev, summary: e.target.value }))}
                  />
                </label>

                <div className="cms-field">
                  <span className="cms-field-label">Below-Card Points / Deliverables</span>
                  <div className="cms-point-add">
                    <input
                      type="text"
                      placeholder="Add a point (e.g. Brand Strategy, Packaging Design)..."
                      value={newPoint}
                      onChange={(e) => setNewPoint(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addPoint();
                        }
                      }}
                    />
                    <button type="button" className="cms-btn cms-btn-ghost" onClick={addPoint}>
                      + Add Point
                    </button>
                  </div>

                  {draft.points.length > 0 && (
                    <ul className="cms-points-editor">
                      {draft.points.map((pt, idx) => (
                        <li key={`draft-pt-${idx}`} className="cms-point-row">
                          <span className="cms-point-bullet" aria-hidden="true">&bull;</span>
                          <input
                            type="text"
                            value={pt}
                            onChange={(e) => updatePoint(idx, e.target.value)}
                            aria-label={`Point ${idx + 1}`}
                          />
                          <button
                            type="button"
                            className="cms-mini-btn"
                            disabled={idx === 0}
                            onClick={() => movePoint(idx, -1)}
                            aria-label="Move point up"
                          >
                            &uarr;
                          </button>
                          <button
                            type="button"
                            className="cms-mini-btn"
                            disabled={idx === draft.points.length - 1}
                            onClick={() => movePoint(idx, 1)}
                            aria-label="Move point down"
                          >
                            &darr;
                          </button>
                          <button
                            type="button"
                            className="cms-mini-btn is-danger-outline"
                            onClick={() => removePoint(idx)}
                            aria-label="Remove point"
                          >
                            &times;
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="cms-toggles">
                  <label className="cms-toggle">
                    <input
                      type="checkbox"
                      checked={draft.showPointsBelow}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, showPointsBelow: e.target.checked }))
                      }
                    />
                    <span>Show points directly below card on homepage</span>
                  </label>

                  <label className="cms-toggle">
                    <input
                      type="checkbox"
                      checked={draft.published}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, published: e.target.checked }))
                      }
                    />
                    <span>Published (visible on homepage)</span>
                  </label>
                </div>
              </div>

              <aside className="cms-live-preview" aria-label="Live card preview">
                <div className="cms-field-label">Live Homepage Preview</div>
                <div className="cms-preview-card">
                  <div className="cms-preview-media">
                    {draft.image ? (
                      <img src={draft.image} alt="Live preview" className="cms-preview-img" />
                    ) : (
                      <div className="cms-preview-placeholder">Upload PNG to preview</div>
                    )}
                  </div>
                  <div className="cms-preview-meta">
                    <div className="cms-preview-date">
                      {(draft.date || formatPortfolioDate(new Date())).toUpperCase()}
                    </div>
                    <div className="cms-preview-title-row">
                      <span>{(draft.title || 'PROJECT TITLE').toUpperCase()}</span>
                      <span className="cms-preview-dot" aria-hidden="true" />
                      <span className="cms-preview-cat">
                        {(draft.category || 'CATEGORY').toUpperCase()}
                      </span>
                    </div>
                    {draft.showPointsBelow && (draft.points.length > 0 || newPoint.trim()) && (
                      <ul className="cms-preview-points">
                        {draft.points.filter(Boolean).map((pt, idx) => (
                          <li key={`prev-${idx}`}>{pt}</li>
                        ))}
                        {newPoint.trim() && <li>{newPoint.trim()}</li>}
                      </ul>
                    )}
                  </div>
                </div>
              </aside>
            </div>

            <footer className="cms-footer">
              <button
                type="button"
                className="cms-btn cms-btn-ghost"
                onClick={() => {
                  setView('list');
                  setErrorMsg(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="cms-btn cms-btn-primary" disabled={busy}>
                {busy ? 'Saving...' : draft.id ? 'Save Changes' : 'Create Project'}
              </button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );
}

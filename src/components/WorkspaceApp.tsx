import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  BookmarkPlus,
  Check,
  ChevronRight,
  Clock,
  Command,
  Copy,
  Download,
  FolderPlus,
  Globe2,
  GripVertical,
  History,
  LayoutGrid,
  Palette,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { useWorkspaceStore } from "../stores/useWorkspaceStore";
import { useCustomizationStore } from "../stores/useCustomizationStore";
import {
  buildAppearanceCssVars,
  resolveEffectiveAppearance,
} from "../services/customization";
import { openTab } from "../services/browser";
import { exportWorkspaceBackup } from "../services/workspaces";
import type { Workspace, WorkspaceTemplate } from "../types";
import { CustomizationStudio } from "./CustomizationStudio";
import { DashboardWidgets } from "./DashboardWidgets";
import { WorkspaceDirectory } from "./WorkspaceDirectory";
import { WorkspaceIcon } from "./WorkspaceIcon";
import { WorkspaceModal } from "./WorkspaceModal";

type Props = { mode: "sidepanel" | "dashboard" };
type AppView = "workspace" | "directory" | "sessions" | "studio";

export function WorkspaceApp({ mode }: Props) {
  const {
    workspaces,
    templates,
    selectedId,
    tabs,
    collections,
    sessions,
    activity,
    duplicates,
    loading,
    error: wsError,
    initialize: initWorkspaces,
    select,
    create,
    update,
    remove,
    togglePin,
    toggleFavorite,
    archive,
    unarchive,
    duplicate,
    reorder,
    updateBehavior,
    updateAppearance,
    clearAppearance,
    saveCurrent,
    restore,
    restoreSessionSnapshot,
    deleteSessionSnapshot,
    createCollection,
    deleteCollection,
    removeTab,
    toggleTabFavorite,
    toggleTabPinned,
    assignTabCollection,
    saveAsTemplate,
    deleteCustomTemplate,
    clearError: clearWsError,
  } = useWorkspaceStore();

  const {
    preferences,
    profiles,
    systemPrefersDark,
    error: customError,
    initialize: initCustomization,
    setSystemPrefersDark,
    updateGlobal,
    updateWidgets,
    applyProfile,
    saveCurrentAsProfile,
    deleteProfile,
    resetAll,
    clearError: clearCustomError,
  } = useCustomizationStore();

  const [view, setView] = useState<AppView>("workspace");
  const [query, setQuery] = useState("");
  const [activeCollectionId, setActiveCollectionId] = useState<string>("all");
  const [newCollectionName, setNewCollectionName] = useState("");
  const [showCollectionForm, setShowCollectionForm] = useState(false);
  const [modalState, setModalState] = useState<
    null | { mode: "create" } | { mode: "edit"; workspace: Workspace }
  >(null);
  const [notice, setNotice] = useState("");
  const [draggedWsId, setDraggedWsId] = useState<string | null>(null);
  const [cardsWorkspaceOpen, setCardsWorkspaceOpen] = useState(false);

  useEffect(() => {
    void initCustomization();
    void initWorkspaces();
  }, [initCustomization, initWorkspaces]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => setSystemPrefersDark(event.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [setSystemPrefersDark]);

  useEffect(() => {
    setActiveCollectionId("all");
  }, [selectedId]);

  const selected = useMemo(
    () => workspaces.find((ws) => ws.id === selectedId) ?? null,
    [workspaces, selectedId],
  );
  const activeWorkspaces = useMemo(
    () => workspaces.filter((ws) => !ws.isArchived),
    [workspaces],
  );
  const archivedCount = workspaces.length - activeWorkspaces.length;

  const effectiveAppearance = useMemo(
    () => resolveEffectiveAppearance(preferences, selected, systemPrefersDark),
    [preferences, selected, systemPrefersDark],
  );

  const shellStyle = useMemo(
    () => buildAppearanceCssVars(effectiveAppearance) as React.CSSProperties,
    [effectiveAppearance],
  );

  const duplicateTabIds = useMemo(() => {
    const ids = new Set<string>();
    for (const group of duplicates) {
      for (const id of group.tabIds) ids.add(id);
    }
    return ids;
  }, [duplicates]);

  const filteredTabs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tabs.filter((tab) => {
      if (activeCollectionId === "unassigned" && tab.collectionId) return false;
      if (
        activeCollectionId !== "all" &&
        activeCollectionId !== "unassigned" &&
        tab.collectionId !== activeCollectionId
      ) {
        return false;
      }
      if (!q) return true;
      return `${tab.title} ${tab.url} ${tab.domain} ${tab.tags.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
  }, [tabs, query, activeCollectionId]);

  function notify(message: string) {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((current) => (current === message ? "" : current));
    }, 3200);
  }

  async function handleSave() {
    const count = await saveCurrent();
    notify(`${count} tab${count === 1 ? "" : "s"} saved to ${selected?.name ?? "workspace"}.`);
  }

  async function handleRestore() {
    const count = await restore();
    notify(`${count} tab${count === 1 ? "" : "s"} restored.`);
  }

  async function handleCreateCollection(event: React.FormEvent) {
    event.preventDefault();
    if (!newCollectionName.trim()) return;
    await createCollection(newCollectionName.trim());
    setNewCollectionName("");
    setShowCollectionForm(false);
    notify("Collection created.");
  }

  async function handleExportBackup() {
    const envelope = await exportWorkspaceBackup();
    const blob = new Blob([JSON.stringify(envelope, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tabspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Exported local JSON backup.");
  }

  async function handleSaveAsTemplate() {
    if (!selected) return;
    await saveAsTemplate(`${selected.name} Template`, selected.description);
    notify(`Saved "${selected.name}" as a reusable template.`);
  }

  async function handleCreateFromTemplate(tpl: WorkspaceTemplate) {
    const created = await create({
      name: tpl.name,
      description: tpl.description,
      color: tpl.color,
      icon: tpl.icon,
      templateId: tpl.id,
    });
    setView("workspace");
    notify(`Created "${created.name}" from template.`);
  }

  async function handleDropWorkspace(targetId: string) {
    if (!draggedWsId || draggedWsId === targetId) return;
    const ids = activeWorkspaces.map((ws) => ws.id);
    const fromIndex = ids.indexOf(draggedWsId);
    const toIndex = ids.indexOf(targetId);
    if (fromIndex < 0 || toIndex < 0) return;
    ids.splice(fromIndex, 1);
    ids.splice(toIndex, 0, draggedWsId);
    setDraggedWsId(null);
    await reorder(ids);
  }

  async function handleDeleteWorkspace(workspace: Workspace) {
    if (confirm(`Delete "${workspace.name}" and its saved tabs, collections, and sessions?`)) {
      await remove(workspace.id);
      notify(`Deleted "${workspace.name}".`);
    }
  }

  const effectiveLayout = mode === "sidepanel" ? "sidebar" : effectiveAppearance.layout;
  const isTopbarLayout = effectiveLayout === "topbar";
  const showDirectoryInline =
    effectiveLayout === "cards" && view === "workspace" && !cardsWorkspaceOpen;
  const combinedError = wsError || customError;
  const viewTitle =
    view === "studio"
      ? "Customization Studio"
      : view === "directory"
        ? "All Workspaces"
        : view === "sessions"
          ? `${selected?.name ?? "Workspace"} · Sessions`
          : selected?.name ?? "Overview";

  return (
    <div
      className={`app-shell ${mode === "sidepanel" ? "sidepanel-mode" : "dashboard-mode"} layout-${effectiveLayout}`}
      data-theme={effectiveAppearance.resolvedTheme}
      data-ui-style={effectiveAppearance.uiStyle}
      data-density={effectiveAppearance.density}
      data-surface={effectiveAppearance.surfaceStyle}
      data-font={effectiveAppearance.fontFamily}
      data-sidebar-style={effectiveAppearance.sidebarStyle}
      data-motion={effectiveAppearance.motion}
      data-bg-style={effectiveAppearance.backgroundStyle}
      style={shellStyle}
    >
      {effectiveAppearance.backgroundStyle === "wallpaper" &&
        effectiveAppearance.wallpaperDataUrl && (
          <div className="wallpaper-layer" aria-hidden="true">
            <img src={effectiveAppearance.wallpaperDataUrl} alt="" />
            <div className="wallpaper-scrim" />
          </div>
        )}

      {!isTopbarLayout && (
        <aside className="sidebar">
          <div className="brand-lockup">
            <div className="brand-mark">
              <Command size={17} />
            </div>
            <div>
              <strong>TabSpace</strong>
              <span>LOCAL WORKSPACES</span>
            </div>
          </div>

          <nav className="primary-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-link ${view === "directory" ? "active" : ""}`}
              onClick={() => {
                setCardsWorkspaceOpen(false);
                setView("directory");
              }}
            >
              <LayoutGrid size={15} />
              <span>All workspaces</span>
              <span className="nav-count">{activeWorkspaces.length}</span>
            </button>
            <button
              type="button"
              className={`nav-link ${view === "sessions" ? "active" : ""}`}
              onClick={() => setView("sessions")}
              disabled={!selected}
            >
              <History size={15} />
              <span>Sessions</span>
              <span className="nav-count">{sessions.length}</span>
            </button>
            <button
              type="button"
              className={`nav-link ${view === "studio" ? "active" : ""}`}
              onClick={() => setView("studio")}
            >
              <Palette size={15} />
              <span>Customization</span>
            </button>
          </nav>

          <div className="sidebar-label">YOUR SPACES</div>
          <nav className="workspace-list" aria-label="Workspaces">
            {activeWorkspaces.map((workspace) => (
              <div
                key={workspace.id}
                draggable
                onDragStart={() => setDraggedWsId(workspace.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => void handleDropWorkspace(workspace.id)}
                onDragEnd={() => setDraggedWsId(null)}
                className={`workspace-drag-row ${draggedWsId === workspace.id ? "dragging" : ""}`}
              >
                <button
                  type="button"
                  className={`workspace-item ${workspace.id === selectedId && view === "workspace" ? "active" : ""}`}
                  onClick={() => {
                    void select(workspace.id);
                    setCardsWorkspaceOpen(true);
                    setView("workspace");
                  }}
                >
                  <span className="drag-grip" aria-hidden="true">
                    <GripVertical size={12} />
                  </span>
                  <span className="workspace-icon" style={{ color: workspace.color }}>
                    <WorkspaceIcon name={workspace.icon} size={15} />
                  </span>
                  <span className="workspace-name">{workspace.name}</span>
                  {workspace.isPinned && <Pin size={11} className="muted-icon" />}
                  {workspace.id === selectedId && view === "workspace" && (
                    <span className="active-indicator" />
                  )}
                </button>
              </div>
            ))}
          </nav>

          <button
            type="button"
            className="add-workspace"
            onClick={() => setModalState({ mode: "create" })}
          >
            <Plus size={15} /> New workspace
          </button>

          <div className="sidebar-bottom">
            {archivedCount > 0 && (
              <button
                type="button"
                className="settings-button"
                onClick={() => setView("directory")}
              >
                <ArchiveRestore size={14} />
                <span>Archived spaces</span>
                <span className="nav-count">{archivedCount}</span>
              </button>
            )}
            <button
              type="button"
              className="settings-button"
              onClick={() => void handleExportBackup()}
            >
              <Download size={14} /> Export backup
            </button>
            <div className="local-status">
              <span className="status-dot" /> Local-first · IndexedDB v2
            </div>
          </div>
        </aside>
      )}

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs">
            {isTopbarLayout && (
              <div className="brand-inline">
                <div className="brand-mark small">
                  <Command size={14} />
                </div>
                <strong>TabSpace</strong>
              </div>
            )}
            <span>Workspace</span>
            <ChevronRight size={13} />
            <strong>{viewTitle}</strong>
            {effectiveAppearance.hasWorkspaceOverride && view === "workspace" && (
              <span className="override-pill">Custom theme</span>
            )}
          </div>

          <div className="topbar-right">
            {isTopbarLayout && (
              <div className="topbar-view-tabs">
                <button
                  type="button"
                  className={view === "directory" ? "active" : ""}
                  onClick={() => setView("directory")}
                >
                  Spaces
                </button>
                <button
                  type="button"
                  className={view === "sessions" ? "active" : ""}
                  onClick={() => setView("sessions")}
                >
                  Sessions
                </button>
                <button
                  type="button"
                  className={view === "studio" ? "active" : ""}
                  onClick={() => setView("studio")}
                >
                  Studio
                </button>
              </div>
            )}
            <span className="local-pill">
              <span className="status-dot" /> Local-first
            </span>
            <button
              type="button"
              className="icon-button"
              title="Open Customization Studio"
              onClick={() => setView(view === "studio" ? "workspace" : "studio")}
            >
              <Palette size={15} />
            </button>
            <button
              type="button"
              className="icon-button"
              title="Refresh data"
              onClick={() => void initWorkspaces()}
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </header>

        {isTopbarLayout && (
          <nav className="horizontal-space-strip" aria-label="Workspace selector">
            {activeWorkspaces.map((ws) => (
              <button
                key={ws.id}
                type="button"
                className={`space-chip ${ws.id === selectedId && view === "workspace" ? "active" : ""}`}
                onClick={() => {
                  void select(ws.id);
                  setView("workspace");
                }}
              >
                <span style={{ color: ws.color }}>
                  <WorkspaceIcon name={ws.icon} size={13} />
                </span>
                <span>{ws.name}</span>
              </button>
            ))}
            <button
              type="button"
              className="space-chip add"
              onClick={() => setModalState({ mode: "create" })}
            >
              <Plus size={13} /> New
            </button>
          </nav>
        )}

        {notice && (
          <div className="notice" role="status">
            <Check size={14} /> {notice}
            <button type="button" onClick={() => setNotice("")}>
              <X size={13} />
            </button>
          </div>
        )}
        {combinedError && (
          <div className="error-banner" role="alert">
            <AlertTriangle size={14} /> {combinedError}
            <button
              type="button"
              className="banner-dismiss"
              onClick={() => {
                clearWsError();
                clearCustomError();
              }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {view === "studio" && (
          <CustomizationStudio
            preferences={preferences}
            profiles={profiles}
            workspace={selected}
            onUpdateGlobal={updateGlobal}
            onUpdateWidgets={updateWidgets}
            onApplyProfile={applyProfile}
            onSaveProfile={saveCurrentAsProfile}
            onDeleteProfile={deleteProfile}
            onResetGlobal={resetAll}
            onUpdateWorkspaceAppearance={updateAppearance}
            onClearWorkspaceAppearance={clearAppearance}
            onUpdateWorkspaceBehavior={updateBehavior}
            onNotify={notify}
          />
        )}

        {(view === "directory" || showDirectoryInline) && (
          <WorkspaceDirectory
            workspaces={workspaces}
            templates={templates}
            selectedId={selectedId}
            onSelect={(id) => {
              void select(id);
              setView("workspace");
              setCardsWorkspaceOpen(true);
            }}
            onCreate={() => setModalState({ mode: "create" })}
            onCreateFromTemplate={(tpl) => void handleCreateFromTemplate(tpl)}
            onDeleteCustomTemplate={(id) => void deleteCustomTemplate(id)}
            onTogglePin={(id) => void togglePin(id)}
            onToggleFavorite={(id) => void toggleFavorite(id)}
            onDuplicate={(id) => {
              void duplicate(id).then((copy) => notify(`Duplicated as "${copy.name}".`));
            }}
            onArchive={(id) => void archive(id)}
            onUnarchive={(id) => void unarchive(id)}
            onDelete={(ws) => void handleDeleteWorkspace(ws)}
          />
        )}

        {view === "sessions" && (
          <section className="sessions-section">
            <div className="section-heading">
              <div>
                <span className="eyebrow">WORKSPACE TIME MACHINE</span>
                <h2>Session snapshots</h2>
                <p>Restore any earlier state without overwriting your current saved tabs.</p>
              </div>
              <button
                type="button"
                className="primary-button compact"
                disabled={!selected}
                onClick={() => void handleSave()}
              >
                <Archive size={15} /> Snapshot current tabs
              </button>
            </div>

            {sessions.length ? (
              <div className="session-list">
                {sessions.map((session) => (
                  <article key={session.id} className="session-card">
                    <div className="session-card-head">
                      <div>
                        <strong>
                          <Clock size={14} />
                          {session.name || new Date(session.savedAt).toLocaleString()}
                        </strong>
                        <span>
                          {session.tabs.length} tab{session.tabs.length === 1 ? "" : "s"}
                          {session.pinnedCount > 0 ? ` · ${session.pinnedCount} pinned` : ""}
                          {" · "}
                          {session.trigger}
                        </span>
                      </div>
                      <div className="action-buttons">
                        <button
                          type="button"
                          className="secondary-button compact"
                          onClick={() => {
                            void restoreSessionSnapshot(session.id).then((count) =>
                              notify(`Restored ${count} tab${count === 1 ? "" : "s"} from snapshot.`),
                            );
                          }}
                        >
                          <ArrowDownToLine size={14} /> Restore
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          title="Delete snapshot"
                          onClick={() => void deleteSessionSnapshot(session.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {session.tabs.length > 0 && (
                      <div className="session-domains">
                        {Array.from(new Set(session.tabs.map((tab) => tab.domain)))
                          .slice(0, 6)
                          .map((domain) => (
                            <span key={domain} className="mini-badge">
                              {domain}
                            </span>
                          ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <History size={22} />
                </div>
                <strong>No snapshots yet</strong>
                <p>Save your current tabs to start building this workspace’s history.</p>
                <button
                  type="button"
                  className="primary-button compact"
                  onClick={() => void handleSave()}
                >
                  <Archive size={14} /> Save first snapshot
                </button>
              </div>
            )}
          </section>
        )}

        {view === "workspace" && !showDirectoryInline && (
          <>
            <section className="workspace-heading">
              <div>
                <div className="eyebrow">
                  {selected?.isArchived ? "ARCHIVED SPACE" : "ACTIVE ENVIRONMENT"}
                </div>
                <div className="heading-title-row">
                  {selected && (
                    <span className="heading-icon-badge" style={{ color: selected.color }}>
                      <WorkspaceIcon name={selected.icon} size={20} />
                    </span>
                  )}
                  <h1>{selected?.name ?? "Welcome to TabSpace"}</h1>
                </div>
                <p>{selected?.description ?? "Create a workspace to organize your browsing."}</p>
              </div>
              <div className="heading-actions">
                <button
                  type="button"
                  className="secondary-button compact"
                  onClick={() => setView("studio")}
                >
                  <Palette size={15} /> Customize
                </button>
                <button
                  type="button"
                  className="secondary-button compact"
                  onClick={() => void handleRestore()}
                  disabled={!tabs.length}
                >
                  <ArrowDownToLine size={15} /> Restore tabs
                </button>
                <button
                  type="button"
                  className="primary-button compact"
                  onClick={() => void handleSave()}
                  disabled={!selectedId}
                >
                  <Archive size={15} /> Save current tabs
                </button>
              </div>
            </section>

            <DashboardWidgets
              widgets={preferences.widgets}
              focusGoal={preferences.focusGoal}
              workspaces={workspaces}
              tabs={tabs}
              sessions={sessions}
              activity={activity}
              duplicates={duplicates}
              query={query}
              onQueryChange={setQuery}
              onSelectWorkspace={(id) => void select(id)}
              onOpenTab={(url) => void openTab(url)}
              onUpdateFocusGoal={(value) => void updateGlobal({ focusGoal: value })}
            />

            <section className="tabs-section">
              <div className="section-heading">
                <div>
                  <h2>
                    Saved resources
                    {duplicates.length > 0 && (
                      <span className="dup-badge">
                        {duplicates.reduce((sum, d) => sum + (d.count - 1), 0)} duplicate
                      </span>
                    )}
                  </h2>
                  <p>Organized links and snapshots ready to reopen anytime.</p>
                </div>
                <div className="tab-tools">
                  <label className="search-field">
                    <Search size={14} />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Filter tabs..."
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    title="New collection folder"
                    onClick={() => setShowCollectionForm((prev) => !prev)}
                  >
                    <FolderPlus size={15} />
                  </button>
                </div>
              </div>

              {(collections.length > 0 || showCollectionForm) && (
                <div className="collections-bar">
                  <button
                    type="button"
                    className={`collection-pill ${activeCollectionId === "all" ? "active" : ""}`}
                    onClick={() => setActiveCollectionId("all")}
                  >
                    All ({tabs.length})
                  </button>
                  {collections.map((col) => (
                    <span key={col.id} className="collection-pill-wrap">
                      <button
                        type="button"
                        className={`collection-pill ${activeCollectionId === col.id ? "active" : ""}`}
                        onClick={() => setActiveCollectionId(col.id)}
                      >
                        {col.name} ({tabs.filter((t) => t.collectionId === col.id).length})
                      </button>
                      <button
                        type="button"
                        className="collection-del"
                        title={`Remove folder ${col.name}`}
                        onClick={() => void deleteCollection(col.id)}
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                  {showCollectionForm && (
                    <form
                      className="inline-edit"
                      onSubmit={(event) => void handleCreateCollection(event)}
                    >
                      <input
                        autoFocus
                        value={newCollectionName}
                        onChange={(event) => setNewCollectionName(event.target.value)}
                        placeholder="Folder name..."
                        maxLength={32}
                      />
                      <button className="primary-button compact" type="submit">
                        Add
                      </button>
                    </form>
                  )}
                </div>
              )}

              {loading ? (
                <div className="empty-state">Loading your workspaces…</div>
              ) : filteredTabs.length ? (
                <div className="tab-list">
                  {filteredTabs.map((tab) => (
                    <article className="tab-row" key={tab.id}>
                      <div className="favicon">
                        {tab.favicon ? <img src={tab.favicon} alt="" /> : <Globe2 size={15} />}
                      </div>
                      <div className="tab-copy">
                        <div className="tab-title-line">
                          <strong>{tab.customLabel || tab.title}</strong>
                          {tab.isPinned && <span className="mini-badge">Pinned</span>}
                          {duplicateTabIds.has(tab.id) && (
                            <span className="mini-badge warn">Duplicate</span>
                          )}
                        </div>
                        <span>{tab.domain} · {tab.url}</span>
                      </div>
                      {collections.length > 0 && (
                        <select
                          className="tab-col-select"
                          aria-label="Assign collection"
                          value={tab.collectionId ?? ""}
                          onChange={(event) =>
                            void assignTabCollection(tab.id, event.target.value || null)
                          }
                        >
                          <option value="">No folder</option>
                          {collections.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        className={`icon-button ${tab.isPinned ? "is-on" : ""}`}
                        title="Pin resource"
                        onClick={() => void toggleTabPinned(tab.id)}
                      >
                        <Pin size={13} />
                      </button>
                      <button
                        type="button"
                        className={`icon-button ${tab.isFavorite ? "is-on" : ""}`}
                        title="Star resource"
                        onClick={() => void toggleTabFavorite(tab.id)}
                      >
                        <Star size={13} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        title="Open tab"
                        onClick={() => void openTab(tab.url)}
                      >
                        <ArrowDownToLine size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        title="Remove saved tab"
                        onClick={() => void removeTab(tab.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-icon">
                    <LayoutGrid size={22} />
                  </div>
                  <strong>{query ? "No matching resources" : "A calm space to focus."}</strong>
                  <p>
                    {query
                      ? "Try adjusting your search or folder filter."
                      : "Save your open browser tabs to capture this working context."}
                  </p>
                  {!query && (
                    <button
                      type="button"
                      className="primary-button compact"
                      onClick={() => void handleSave()}
                    >
                      <Archive size={14} /> Save current tabs
                    </button>
                  )}
                </div>
              )}
            </section>

            {selected && (
              <section className="workspace-actions">
                <div>
                  <strong>Manage workspace</strong>
                  <span>{selected.isPrivate ? "Private · " : ""}Organize, duplicate, or archive this space.</span>
                </div>
                <div className="action-buttons">
                  <button
                    type="button"
                    className={`secondary-button compact ${selected.isPinned ? "is-active" : ""}`}
                    onClick={() => void togglePin(selected.id)}
                  >
                    <Pin size={13} /> {selected.isPinned ? "Pinned" : "Pin"}
                  </button>
                  <button
                    type="button"
                    className={`secondary-button compact ${selected.isFavorite ? "is-active" : ""}`}
                    onClick={() => void toggleFavorite(selected.id)}
                  >
                    <Star size={13} /> {selected.isFavorite ? "Starred" : "Star"}
                  </button>
                  <button
                    type="button"
                    className="secondary-button compact"
                    onClick={() => setModalState({ mode: "edit", workspace: selected })}
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    className="secondary-button compact"
                    onClick={() => {
                      void duplicate(selected.id).then((copy) =>
                        notify(`Duplicated as "${copy.name}".`),
                      );
                    }}
                  >
                    <Copy size={13} /> Duplicate
                  </button>
                  <button
                    type="button"
                    className="secondary-button compact"
                    onClick={() => void handleSaveAsTemplate()}
                  >
                    <BookmarkPlus size={13} /> Save template
                  </button>
                  {selected.isArchived ? (
                    <button
                      type="button"
                      className="secondary-button compact"
                      onClick={() => void unarchive(selected.id)}
                    >
                      <ArchiveRestore size={13} /> Unarchive
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="secondary-button compact"
                      onClick={() => {
                        void archive(selected.id);
                        notify(`Archived "${selected.name}".`);
                      }}
                    >
                      <Archive size={13} /> Archive
                    </button>
                  )}
                  <button
                    type="button"
                    className="danger-button compact"
                    onClick={() => void handleDeleteWorkspace(selected)}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </section>
            )}
          </>
        )}

        <footer className="app-footer">
          <span>
            TabSpace <b>·</b> Milestone 1 (Schema v2)
          </span>
          <span>Local-first · Your browser, your spaces</span>
        </footer>
      </main>

      {modalState && (
        <WorkspaceModal
          mode={modalState.mode}
          initial={modalState.mode === "edit" ? modalState.workspace : undefined}
          templates={templates}
          onClose={() => setModalState(null)}
          onSubmitCreate={async (input) => {
            const created = await create(input);
            setView("workspace");
            notify(`Created "${created.name}".`);
          }}
          onSubmitEdit={async (id, patch) => {
            await update(id, patch);
            notify(`Updated "${patch.name}".`);
          }}
        />
      )}
    </div>
  );
}

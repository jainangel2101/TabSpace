import { useEffect, useMemo, useState } from "react";
import {
  Archive, ArrowDownToLine, Check, ChevronRight, Code2, Command, FolderPlus,
  LayoutGrid, MoreHorizontal, Plus, Search, Settings2, Sparkles, Trash2,
  X, BookOpen, Coffee, Globe2, PanelLeftClose, RefreshCw,
} from "lucide-react";
import { useWorkspaceStore } from "../stores/useWorkspaceStore";
import type { Workspace } from "../types";

type Props = { mode: "sidepanel" | "dashboard" };

const iconFor = (icon: string) => {
  if (icon === "code") return <Code2 size={16} />;
  if (icon === "book-open") return <BookOpen size={16} />;
  if (icon === "coffee") return <Coffee size={16} />;
  return <Archive size={16} />;
};

export function WorkspaceApp({ mode }: Props) {
  const {
    workspaces, selectedId, tabs, loading, error, initialize, select,
    create, rename, remove, saveCurrent, restore,
  } = useWorkspaceStore();
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState("");
  const selected = workspaces.find((workspace) => workspace.id === selectedId);

  useEffect(() => { void initialize(); }, [initialize]);

  const filteredTabs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? tabs.filter((tab) => `${tab.title} ${tab.url}`.toLowerCase().includes(q)) : tabs;
  }, [tabs, query]);

  async function handleSave() {
    const count = await saveCurrent();
    setNotice(`${count} tab${count === 1 ? "" : "s"} saved to ${selected?.name ?? "workspace"}.`);
    window.setTimeout(() => setNotice(""), 3200);
  }

  async function handleRestore() {
    const count = await restore();
    setNotice(`${count} tab${count === 1 ? "" : "s"} restored.`);
    window.setTimeout(() => setNotice(""), 3200);
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!newName.trim()) return;
    await create(newName);
    setNewName("");
    setShowCreate(false);
  }

  return (
    <div className={`app-shell ${mode === "sidepanel" ? "sidepanel-mode" : "dashboard-mode"}`}>
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><Command size={18} /></div>
          <div><strong>TabSpace</strong><span>WORKSPACE MANAGER</span></div>
        </div>
        <div className="sidebar-label">YOUR WORKSPACES</div>
        <nav className="workspace-list">
          {workspaces.map((workspace) => (
            <WorkspaceButton key={workspace.id} workspace={workspace}
              active={workspace.id === selectedId} onClick={() => void select(workspace.id)} />
          ))}
        </nav>
        <button className="add-workspace" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> New workspace
        </button>
        <div className="sidebar-bottom">
          <div className="local-status"><span className="status-dot" /> Stored locally on this device</div>
          <button className="settings-button" onClick={() => setNotice("Settings will be available in a later release.")}>
            <Settings2 size={16} /> Settings <span className="soon">SOON</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspaces</span><ChevronRight size={14} /><strong>{selected?.name ?? "Overview"}</strong></div>
          <div className="topbar-right"><span className="local-pill"><span className="status-dot" /> Local-first</span><button className="icon-button" title="Refresh" onClick={() => void initialize()}><RefreshCw size={16} /></button></div>
        </header>

        <section className="workspace-heading">
          <div>
            <div className="eyebrow">YOUR FOCUS SPACE</div>
            <h1>{selected?.name ?? "Welcome to TabSpace"}</h1>
            <p>{selected?.description ?? "Create a workspace to organise your browsing."}</p>
          </div>
          <div className="heading-actions">
            <button className="secondary-button compact" onClick={() => void handleRestore()} disabled={!tabs.length}>
              <ArrowDownToLine size={16} /> Restore session
            </button>
            <button className="primary-button compact" onClick={() => void handleSave()} disabled={!selectedId}>
              <Archive size={16} /> Save current tabs
            </button>
          </div>
        </section>

        {notice && <div className="notice"><Check size={15} /> {notice}<button onClick={() => setNotice("")}><X size={14} /></button></div>}
        {error && <div className="error-banner">{error}</div>}

        <section className="stats-row">
          <div className="stat-card"><span>Saved tabs</span><strong>{tabs.length.toString().padStart(2, "0")}</strong><small>In this workspace</small></div>
          <div className="stat-card"><span>Workspaces</span><strong>{workspaces.length.toString().padStart(2, "0")}</strong><small>Across your browser</small></div>
          <div className="stat-card"><span>Storage</span><strong>Local</strong><small>No account required</small></div>
        </section>

        <section className="tabs-section">
          <div className="section-heading">
            <div><h2>Saved tabs</h2><p>Your saved browsing session, ready when you are.</p></div>
            <div className="tab-tools">
              <label className="search-field"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tabs..." /></label>
              <button className="icon-button" title="Save current tabs" onClick={() => void handleSave()}><Archive size={16} /></button>
            </div>
          </div>

          {loading ? <div className="empty-state">Loading your workspaces…</div> :
            filteredTabs.length ? (
              <div className="tab-list">
                {filteredTabs.map((tab) => (
                  <article className="tab-row" key={tab.id}>
                    <div className="favicon">{tab.favicon ? <img src={tab.favicon} alt="" /> : <Globe2 size={17} />}</div>
                    <div className="tab-copy"><strong>{tab.title}</strong><span>{tab.url}</span></div>
                    <button className="icon-button" title="Open tab" onClick={() => void browser.tabs.create({ url: tab.url })}><ArrowDownToLine size={15} /></button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-icon"><LayoutGrid size={22} /></div>
                <strong>{query ? "No matching tabs" : "A little room to focus."}</strong>
                <p>{query ? "Try another search term." : "Save your current browser tabs to keep this session ready for later."}</p>
                {!query && <button className="primary-button compact" onClick={() => void handleSave()}><Archive size={15} /> Save current tabs</button>}
              </div>
            )}
        </section>

        {selected && <WorkspaceActions workspace={selected} onRename={(name) => void rename(selected.id, name)} onDelete={() => void remove(selected.id)} />}
        <footer className="app-footer"><span>TabSpace <b>·</b> Foundation 0.1.0</span><span>Built for focused browsing</span></footer>
      </main>

      {showCreate && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCreate(false); }}>
          <form className="modal" onSubmit={(event) => void handleCreate(event)}>
            <div className="modal-title"><div><span className="eyebrow">NEW SPACE</span><h2>Create workspace</h2></div><button type="button" className="icon-button" onClick={() => setShowCreate(false)}><X size={17} /></button></div>
            <label className="form-label">Workspace name<input autoFocus value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. Semester project" maxLength={40} /></label>
            <div className="modal-actions"><button type="button" className="secondary-button compact" onClick={() => setShowCreate(false)}>Cancel</button><button className="primary-button compact" disabled={!newName.trim()}><Plus size={15} /> Create workspace</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

function WorkspaceButton({ workspace, active, onClick }: { workspace: Workspace; active: boolean; onClick: () => void }) {
  return <button className={`workspace-item ${active ? "active" : ""}`} onClick={onClick}>
    <span className="workspace-icon" style={{ color: workspace.color }}>{iconFor(workspace.icon)}</span>
    <span className="workspace-name">{workspace.name}</span>
    {active && <span className="active-indicator" />}
  </button>;
}

function WorkspaceActions({ workspace, onRename, onDelete }: { workspace: Workspace; onRename: (name: string) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(workspace.name);
  return <div className="workspace-actions">
    <div><strong>Workspace settings</strong><span>Manage this space</span></div>
    <div className="action-buttons">
      {editing ? <form className="inline-edit" onSubmit={(event) => { event.preventDefault(); onRename(name); setEditing(false); }}><input value={name} onChange={(event) => setName(event.target.value)} /><button className="icon-button"><Check size={15} /></button></form> :
        <button className="secondary-button compact" onClick={() => { setName(workspace.name); setEditing(true); }}><MoreHorizontal size={15} /> Rename</button>}
      <button className="danger-button compact" onClick={() => { if (confirm(`Delete "${workspace.name}" and its saved tabs?`)) onDelete(); }}><Trash2 size={15} /> Delete</button>
    </div>
  </div>;
}

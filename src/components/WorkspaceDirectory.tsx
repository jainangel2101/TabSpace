import {
  ArchiveRestore,
  Copy,
  Pin,
  Plus,
  Star,
  Trash2,
  Archive,
} from "lucide-react";
import type { Workspace, WorkspaceTemplate } from "../types";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface WorkspaceDirectoryProps {
  workspaces: Workspace[];
  templates: WorkspaceTemplate[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onCreateFromTemplate: (template: WorkspaceTemplate) => void;
  onDeleteCustomTemplate: (templateId: string) => void;
  onTogglePin: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDuplicate: (id: string) => void;
  onArchive: (id: string) => void;
  onUnarchive: (id: string) => void;
  onDelete: (workspace: Workspace) => void;
}

export function WorkspaceDirectory({
  workspaces,
  templates,
  selectedId,
  onSelect,
  onCreate,
  onCreateFromTemplate,
  onDeleteCustomTemplate,
  onTogglePin,
  onToggleFavorite,
  onDuplicate,
  onArchive,
  onUnarchive,
  onDelete,
}: WorkspaceDirectoryProps) {
  const active = workspaces.filter((ws) => !ws.isArchived);
  const archived = workspaces.filter((ws) => ws.isArchived);

  return (
    <section className="directory-section">
      <div className="section-heading">
        <div>
          <h2>Active workspaces</h2>
          <p>Switch environments, pin favourites, or duplicate project setups.</p>
        </div>
        <button type="button" className="primary-button compact" onClick={onCreate}>
          <Plus size={15} /> New workspace
        </button>
      </div>

      <div className="workspace-card-grid">
        {active.map((ws) => (
          <article
            key={ws.id}
            className={`ws-card ${ws.id === selectedId ? "active" : ""}`}
            style={{ "--card-accent": ws.color } as React.CSSProperties}
          >
            <button type="button" className="ws-card-main" onClick={() => onSelect(ws.id)}>
              <div className="ws-card-top">
                <span className="ws-card-icon" style={{ color: ws.color }}>
                  <WorkspaceIcon name={ws.icon} size={18} />
                </span>
                <div className="ws-card-badges">
                  {ws.isPinned && (
                    <span className="mini-badge">
                      <Pin size={10} /> Pinned
                    </span>
                  )}
                  {ws.isFavorite && (
                    <span className="mini-badge">
                      <Star size={10} /> Starred
                    </span>
                  )}
                  {ws.appearance && <span className="mini-badge">Custom</span>}
                </div>
              </div>
              <h3>{ws.name}</h3>
              <p>{ws.description || "Focused browsing environment."}</p>
            </button>
            <div className="ws-card-actions">
              <button
                type="button"
                className={`icon-button ${ws.isPinned ? "is-on" : ""}`}
                title={ws.isPinned ? "Unpin" : "Pin"}
                onClick={() => onTogglePin(ws.id)}
              >
                <Pin size={14} />
              </button>
              <button
                type="button"
                className={`icon-button ${ws.isFavorite ? "is-on" : ""}`}
                title={ws.isFavorite ? "Unstar" : "Star"}
                onClick={() => onToggleFavorite(ws.id)}
              >
                <Star size={14} />
              </button>
              <button
                type="button"
                className="icon-button"
                title="Duplicate workspace"
                onClick={() => onDuplicate(ws.id)}
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                className="icon-button"
                title="Archive workspace"
                onClick={() => onArchive(ws.id)}
              >
                <Archive size={14} />
              </button>
            </div>
          </article>
        ))}
      </div>

      <div className="section-heading" style={{ marginTop: "32px" }}>
        <div>
          <h2>Workspace templates</h2>
          <p>Launch structured environments with starter collections and links.</p>
        </div>
      </div>

      <div className="template-grid">
        {templates.map((tpl) => (
          <article key={tpl.id} className="template-card">
            <div className="template-card-head">
              <span className="ws-card-icon" style={{ color: tpl.color }}>
                <WorkspaceIcon name={tpl.icon} size={16} />
              </span>
              <span className="mini-badge">{tpl.isBuiltIn ? "Built-in" : "Custom"}</span>
            </div>
            <strong>{tpl.name}</strong>
            <p>{tpl.description}</p>
            <div className="template-card-meta">
              {tpl.defaultCollections.length} folders · {tpl.starterLinks.length} starter links
            </div>
            <div className="template-card-actions">
              <button
                type="button"
                className="secondary-button compact"
                onClick={() => onCreateFromTemplate(tpl)}
              >
                <Plus size={14} /> Use template
              </button>
              {!tpl.isBuiltIn && (
                <button
                  type="button"
                  className="icon-button"
                  title="Delete custom template"
                  onClick={() => onDeleteCustomTemplate(tpl.id)}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {archived.length > 0 && (
        <>
          <div className="section-heading" style={{ marginTop: "32px" }}>
            <div>
              <h2>Archived workspaces</h2>
              <p>Preserved safely out of your primary navigation.</p>
            </div>
          </div>
          <div className="tab-list">
            {archived.map((ws) => (
              <article key={ws.id} className="tab-row">
                <div className="favicon" style={{ color: ws.color }}>
                  <WorkspaceIcon name={ws.icon} size={15} />
                </div>
                <div className="tab-copy">
                  <strong>{ws.name}</strong>
                  <span>{ws.description || "Archived workspace"}</span>
                </div>
                <button
                  type="button"
                  className="secondary-button compact"
                  onClick={() => onUnarchive(ws.id)}
                >
                  <ArchiveRestore size={14} /> Restore
                </button>
                <button
                  type="button"
                  className="danger-button compact"
                  onClick={() => onDelete(ws)}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

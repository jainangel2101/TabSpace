import { Pin, Plus, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { deleteTemplate, toggleFavoriteWorkspace, togglePinWorkspace } from "../services/workspaces";
import type { SavedTab, Task, Workspace, WorkspaceTemplate } from "../types";
import { momentPhrase, plural } from "./format";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface Props {
  spaces: Workspace[]; archived: Workspace[]; templates: WorkspaceTemplate[]; tasks: Task[]; links: SavedTab[]; openCounts: Map<string, number>;
  onSelect: (id: string) => void; onSwitch: (id: string) => void; onRestore: (id: string) => void; onCreate: (templateId?: string) => void; onError: (error: unknown) => void;
}

/** Every space at a glance. */
export function Home({ spaces, archived, templates, tasks, links, openCounts, onSelect, onSwitch, onRestore, onCreate, onError }: Props) {
  const [filter, setFilter] = useState("");
  const counts = useMemo(() => {
    const map = new Map<string, { links: number; tasks: number }>();
    const row = (id: string) => map.get(id) ?? map.set(id, { links: 0, tasks: 0 }).get(id)!;
    for (const link of links) row(link.workspaceId).links += 1;
    for (const task of tasks) if (!task.doneAt) row(task.workspaceId).tasks += 1;
    return map;
  }, [links, tasks]);
  const shown = spaces.filter((space) => `${space.name} ${space.description ?? ""}`.toLowerCase().includes(filter.trim().toLowerCase()));
  const own = templates.filter((template) => !template.isBuiltIn);

  return (
    <>
      <section className="title"><div><h1>All spaces</h1><p>{plural(spaces.length, "space")}{archived.length ? `, ${archived.length} archived` : ""}</p></div>
        <div className="title-actions">
          <input aria-label="Filter spaces" placeholder="Filter spaces" value={filter} onChange={(event) => setFilter(event.target.value)} />
          <button type="button" className="button primary" onClick={() => onCreate()}><Plus size={16} /> New space</button>
        </div></section>
      <div className="cards">
        {shown.map((space) => {
          const count = counts.get(space.id);
          const parent = spaces.find((item) => item.id === space.parentId);
          return (
            <article key={space.id} className="card" style={{ "--own": space.color } as React.CSSProperties}>
              <button type="button" className="card-main" onClick={() => onSelect(space.id)} onDoubleClick={() => onSwitch(space.id)}>
                {space.coverImage ? <img src={space.coverImage} alt="" /> : <span className="card-cover"><WorkspaceIcon name={space.icon} size={30} /></span>}
                <strong>{space.name}</strong>
                <span>{parent ? `In ${parent.name}. ` : ""}{space.description}</span>
                <span>{[plural(openCounts.get(space.id) ?? 0, "open tab"), plural(count?.links ?? 0, "link"), plural(count?.tasks ?? 0, "task")].join(", ")}</span>
                {space.expiresAt && <span>Archives itself {new Date(space.expiresAt).toLocaleDateString([], { day: "numeric", month: "long" })}</span>}
              </button>
              <div className="card-tools">
                <button type="button" className={`icon-button ${space.isFavorite ? "is-on" : ""}`} aria-pressed={space.isFavorite} aria-label={`Favourite ${space.name}`} title="Favourite" onClick={() => void toggleFavoriteWorkspace(space.id).catch(onError)}><Star size={15} fill={space.isFavorite ? "currentColor" : "none"} /></button>
                <button type="button" className={`icon-button ${space.isPinned ? "is-on" : ""}`} aria-pressed={space.isPinned} aria-label={`Pin ${space.name} first`} title="Keep first in the list" onClick={() => void togglePinWorkspace(space.id).catch(onError)}><Pin size={15} fill={space.isPinned ? "currentColor" : "none"} /></button>
              </div>
            </article>
          );
        })}
      </div>
      {!shown.length && <p className="hint">No space matches that.</p>}
      {archived.length > 0 && (
        <section className="home-section"><div className="section-head"><h2>Archived</h2><p>Kept whole, out of the way.</p></div>
          <ul className="plain">{archived.map((space) => <li key={space.id} className="row"><span className="row-main"><WorkspaceIcon name={space.icon} size={16} /><span className="row-title">{space.name}</span><span className="tag">Last used {momentPhrase(space.lastAccessedAt)}</span></span><button type="button" className="button small" onClick={() => onRestore(space.id)}>Bring back</button></li>)}</ul></section>
      )}
      <section className="home-section"><div className="section-head"><h2>Templates</h2><p>Start a space with folders, links and tasks in place.</p></div>
        <div className="chips">
          {templates.map((template) => <button key={template.id} type="button" className="button" title={template.description} onClick={() => onCreate(template.id)}><WorkspaceIcon name={template.icon} size={15} /> {template.name}</button>)}
        </div>
        {own.length > 0 && <div className="chips">{own.map((template) => <button key={template.id} type="button" className="show-all" onClick={() => { if (confirm(`Delete the template ${template.name}? Spaces made from it stay.`)) deleteTemplate(template.id).catch(onError); }}>Delete {template.name}</button>)}</div>}
      </section>
    </>
  );
}

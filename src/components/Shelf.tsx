import { Clock, FolderPlus, Star, Trash2, X } from "lucide-react";
import { useState } from "react";
import { openLink } from "../services/browser";
import {
  assignTabCollection, createCollection, deleteCollection, idleDays, markTabOpened, setQueued, toggleTabFavorite,
} from "../services/workspaces";
import type { SavedTab, TabCollection, Workspace } from "../types";
import { dropTarget, startDrag, type Dragged } from "./drag";
import { Favicon } from "./Favicon";

interface Props {
  space: Workspace;
  links: SavedTab[];
  folders: TabCollection[];
  onDropItem: (item: Dragged, folderId: string | null) => void;
  onRemove: (link: SavedTab) => void;
  onError: (error: unknown) => void;
}

const FIRST = 12;

/** Lists every folder only once it's about to be used: big shelves have thousands of rows. */
function FolderSelect({ link, folders }: { link: SavedTab; folders: TabCollection[] }) {
  const [full, setFull] = useState(false);
  const shown = full ? folders : folders.filter((folder) => folder.id === link.collectionId);
  return (
    <select className="folder-select" aria-label={`Folder for ${link.title}`} value={link.collectionId ?? ""} onPointerEnter={() => setFull(true)} onFocus={() => setFull(true)} onChange={(event) => void assignTabCollection(link.id, event.target.value || null)}>
      <option value="">Loose</option>
      {shown.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
    </select>
  );
}

export function Shelf({ space, links, folders, onDropItem, onRemove, onError }: Props) {
  const [naming, setNaming] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const known = new Set(folders.map((folder) => folder.id));
  const groups = [
    { id: null, name: "Loose links", links: links.filter((link) => !link.collectionId || !known.has(link.collectionId)) },
    ...folders.map((folder) => ({ id: folder.id, name: folder.name, links: links.filter((link) => link.collectionId === folder.id) })),
  ].filter((group) => group.id || group.links.length || !folders.length);

  return (
    <section className="shelf" aria-labelledby="shelf-title">
      <div className="section-head">
        <h2 id="shelf-title">Shelf</h2>
        <p>Links you keep, whether or not they're open.</p>
        {naming ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const name = String(new FormData(event.currentTarget).get("name")).trim();
              setNaming(false);
              if (name) createCollection(space.id, name).catch(onError);
            }}
          >
            <input name="name" autoFocus aria-label="Folder name" placeholder="Folder name" maxLength={40} onKeyDown={(event) => { if (event.key === "Escape") setNaming(false); }} />
            <button className="button small" type="submit">Add folder</button>
          </form>
        ) : (
          <button type="button" className="button small" onClick={() => setNaming(true)}><FolderPlus size={15} /> New folder</button>
        )}
      </div>

      <div className="folders">
        {groups.map((group) => (
          <div key={group.id ?? "loose"} className="folder" {...dropTarget((item) => onDropItem(item, group.id))}>
            <h3>
              {group.name}
              {group.id && (
                <button type="button" className="icon-button" aria-label={`Remove folder ${group.name}`} title="Remove folder. Its links stay on the shelf." onClick={() => deleteCollection(group.id!).catch(onError)}>
                  <X size={14} />
                </button>
              )}
            </h3>
            {group.links.length ? (
              <ul>
                {[...group.links].sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.position - b.position).slice(0, expanded.has(group.id ?? space.id) ? undefined : FIRST).map((link) => {
                  const idle = idleDays(link);
                  return (
                    <li key={link.id} className="row" draggable onDragStart={startDrag({ ...link, savedId: link.id })}>
                      <button type="button" className="row-main" title={link.url} onClick={() => { void markTabOpened(link.id); void openLink(link.url); }}>
                        <Favicon src={link.favicon} domain={link.domain} />
                        <span className="row-title">{link.customLabel || link.title}</span>
                        {link.queuedAt ? <span className="tag">Read later</span> : idle >= space.behavior.inactiveTabDays && <span className="tag">{idle} days idle</span>}
                      </button>
                      {folders.length > 0 && (
                        <FolderSelect link={link} folders={folders} />
                      )}
                      <button type="button" className={`icon-button ${link.queuedAt ? "is-on" : ""}`} aria-pressed={Boolean(link.queuedAt)} aria-label={`Read ${link.title} later`} title="Read later" onClick={() => void setQueued(link.id, !link.queuedAt)}>
                        <Clock size={15} />
                      </button>
                      <button type="button" className={`icon-button ${link.isFavorite ? "is-on" : ""}`} aria-pressed={link.isFavorite} aria-label={`Star ${link.title}`} title="Star" onClick={() => void toggleTabFavorite(link.id)}>
                        <Star size={15} fill={link.isFavorite ? "currentColor" : "none"} />
                      </button>
                      <button type="button" className="icon-button" aria-label={`Remove ${link.title}`} title="Remove" onClick={() => onRemove(link)}>
                        <Trash2 size={15} />
                      </button>
                    </li>
                  );
                })}
                {group.links.length > FIRST && !expanded.has(group.id ?? space.id) && (
                  <li><button type="button" className="show-all" onClick={() => setExpanded(new Set([...expanded, group.id ?? space.id]))}>Show all {group.links.length}</button></li>
                )}
              </ul>
            ) : (
              <p className="folder-empty">{group.id ? "Drag links here." : "Nothing kept yet. Press the bookmark on any open tab, or drag one here."}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

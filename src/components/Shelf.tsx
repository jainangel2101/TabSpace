import { Clock, FolderPlus, Pencil, Star, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { db } from "../database/db";
import { changeLinks, moveLinks, readTags } from "../services/shelf";
import { openLink } from "../services/browser";
import {
  assignTabCollection, createCollection, deleteCollection, idleDays, markTabOpened, setQueued, toggleTabFavorite,
} from "../services/workspaces";
import type { SavedTab, TabCollection, Workspace } from "../types";
import { dropTarget, startDrag, type Dragged } from "./drag";
import { Favicon } from "./Favicon";
import { plural } from "./format";
import { LinkDialog } from "./LinkDialog";

interface Props {
  space: Workspace;
  links: SavedTab[];
  folders: TabCollection[];
  onDropItem: (item: Dragged, folderId: string | null) => void;
  onRemove: (link: SavedTab) => void;
  onError: (error: unknown) => void;
  spaces: Workspace[];
  onNotice: (text: string, undo?: () => unknown) => void;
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

export function Shelf({ space, links: allLinks, folders, onDropItem, onRemove, onError, spaces, onNotice }: Props) {
  const [tag, setTag] = useState("");
  const [editing, setEditing] = useState<SavedTab | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  useEffect(() => { setPicked(null); setTag(""); }, [space.id]);
  const tags = [...new Set(allLinks.flatMap((link) => link.tags))].sort();
  const links = tag && tags.includes(tag) ? allLinks.filter((link) => link.tags.includes(tag)) : allLinks;
  const chosen = links.filter((link) => picked?.has(link.id)).map((link) => link.id);
  const bulk = (done: string, change: (link: SavedTab) => Partial<SavedTab>) => {
    changeLinks(chosen, change).then((undo) => { onNotice(`${done} ${plural(chosen.length, "link")}`, undo); setPicked(null); }, onError);
  };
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

      {(tags.length > 0 || allLinks.length > 1) && (
        <div className="pick-bar">
          {tags.map((name) => <button key={name} type="button" className="chip" aria-pressed={tag === name} onClick={() => setTag(tag === name ? "" : name)}>{name}</button>)}
          {picked ? <>
            <span>{plural(chosen.length, "link")} chosen</span>
            <button type="button" className="show-all" onClick={() => setPicked(new Set(chosen.length === links.length ? [] : links.map((link) => link.id)))}>{chosen.length === links.length ? "None" : "All"}</button>
            <select aria-label="Put the chosen links in" value="ask" disabled={!chosen.length} onChange={(event) => { const collectionId = event.target.value || null; bulk("Moved", () => ({ collectionId })); }}>
              <option value="ask" disabled>To a folder</option><option value="">Loose links</option>
              {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
            </select>
            <select aria-label="Move the chosen links to" value="ask" disabled={!chosen.length} onChange={(event) => {
              const target = event.target.value;
              moveLinks(chosen, target).then(({ moved, undo }) => {
                onNotice(moved ? `Moved ${plural(moved, "link")} to ${spaces.find((item) => item.id === target)?.name}` : "That space already has them all", moved ? undo : undefined);
                setPicked(null);
              }, onError);
            }}>
              <option value="ask" disabled>To a space</option>
              {spaces.filter((item) => item.id !== space.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <button type="button" className="button small" disabled={!chosen.length} onClick={() => { const added = readTags(prompt("Tags to add, separated by commas") ?? ""); if (added.length) bulk("Tagged", (link) => ({ tags: [...new Set([...link.tags, ...added])] })); }}>Tag</button>
            <button type="button" className="button small" disabled={!chosen.length} onClick={() => bulk("Starred", () => ({ isFavorite: true }))}>Star</button>
            <button type="button" className="button small" disabled={!chosen.length} onClick={() => {
              const gone = allLinks.filter((link) => picked.has(link.id));
              db.tabs.bulkDelete(chosen).then(() => { onNotice(`Removed ${plural(gone.length, "link")}`, () => db.tabs.bulkPut(gone)); setPicked(null); }, onError);
            }}>Remove</button>
            <button type="button" className="button small" onClick={() => setPicked(null)}>Cancel</button>
          </> : allLinks.length > 1 && <button type="button" className="button small" onClick={() => setPicked(new Set())}>Choose links</button>}
        </div>
      )}
      {editing && <LinkDialog link={editing} onClose={() => setEditing(null)} />}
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
                      {picked && <input type="checkbox" className="pick" aria-label={`Choose ${link.title}`} checked={picked.has(link.id)} onChange={() => { const next = new Set(picked); if (!next.delete(link.id)) next.add(link.id); setPicked(next); }} />}
                      <button type="button" className="row-main" title={link.notes ? `${link.notes}\n${link.url}` : link.url} onClick={() => { void markTabOpened(link.id); void openLink(link.url); }}>
                        <Favicon src={link.favicon} domain={link.domain} />
                        <span className="row-title">{link.customLabel || link.title}</span>
                        {link.tags.length > 0 && <span className="tag">{link.tags.join(", ")}</span>}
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
                      <button type="button" className="icon-button" aria-label={`Edit ${link.title}`} title="Edit, tag or add a note" onClick={() => setEditing(link)}>
                        <Pencil size={14} />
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

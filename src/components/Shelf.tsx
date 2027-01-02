import { Clock, Folder, FolderPlus, Pencil, Sparkles, Star, Trash2, Waypoints, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { db } from "../database/db";
import { folderPaths, folderTree, matchSmart, removeSmart, saveSmart, type Branch } from "../services/folders";
import { changeLinks, moveLinks, readTags } from "../services/shelf";
import { openLink } from "../services/browser";
import {
  assignTabCollection, deleteCollection, idleDays, markTabOpened, setQueued, toggleTabFavorite,
} from "../services/workspaces";
import type { Note, SavedTab, SmartFolder, TabCollection, Workspace } from "../types";
import { dropTarget, startDrag, type Dragged } from "./drag";
import { Favicon } from "./Favicon";
import { plural } from "./format";
import { FolderDialog, SmartDialog } from "./FolderDialogs";
import { LinkDialog } from "./LinkDialog";
import { LinkMap } from "./LinkMap";

interface Props {
  space: Workspace;
  links: SavedTab[];
  folders: TabCollection[];
  notes: Note[];
  onOpenNote: (id: string) => void;
  onDropItem: (item: Dragged, folderId: string | null) => void;
  onRemove: (link: SavedTab) => void;
  onError: (error: unknown) => void;
  spaces: Workspace[];
  onNotice: (text: string, undo?: () => unknown) => void;
}

const FIRST = 12;

/** Lists every folder only once it's about to be used: big shelves have thousands of rows. */
function FolderSelect({ link, paths }: { link: SavedTab; paths: Array<{ id: string; path: string }> }) {
  const [full, setFull] = useState(false);
  const shown = full ? paths : paths.filter((folder) => folder.id === link.collectionId);
  return (
    <select className="folder-select" aria-label={`Folder for ${link.title}`} value={link.collectionId ?? ""} onPointerEnter={() => setFull(true)} onFocus={() => setFull(true)} onChange={(event) => void assignTabCollection(link.id, event.target.value || null)}>
      <option value="">Loose</option>
      {shown.map((folder) => <option key={folder.id} value={folder.id}>{folder.path}</option>)}
    </select>
  );
}

export function Shelf({ space, links: allLinks, folders, notes, onOpenNote, onDropItem, onRemove, onError, spaces, onNotice }: Props) {
  const [tag, setTag] = useState("");
  const [editing, setEditing] = useState<SavedTab | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  useEffect(() => { setPicked(null); setTag(""); setMap(false); }, [space.id]);
  const tags = [...new Set(allLinks.flatMap((link) => link.tags))].sort();
  const links = tag && tags.includes(tag) ? allLinks.filter((link) => link.tags.includes(tag)) : allLinks;
  const chosen = links.filter((link) => picked?.has(link.id)).map((link) => link.id);
  const bulk = (done: string, change: (link: SavedTab) => Partial<SavedTab>) => {
    changeLinks(chosen, change).then((undo) => { onNotice(`${done} ${plural(chosen.length, "link")}`, undo); setPicked(null); }, onError);
  };
  const [dialog, setDialog] = useState<{ folder?: TabCollection; smart?: SmartFolder; isNew?: "folder" | "smart" } | null>(null);
  const [map, setMap] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const known = new Set(folders.map((item) => item.id));
  const loose = links.filter((link) => !link.collectionId || !known.has(link.collectionId));
  const tree = useMemo(() => folderTree(folders), [folders]);
  const paths = useMemo(() => folderPaths(folders), [folders]);

  const list = (key: string, items: SavedTab[], empty: string) => items.length ? (
    <ul>
      {[...items].sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.position - b.position).slice(0, expanded.has(key) ? undefined : FIRST).map((link) => {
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
              <FolderSelect link={link} paths={paths} />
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
      {items.length > FIRST && !expanded.has(key) && (
        <li><button type="button" className="show-all" onClick={() => setExpanded(new Set([...expanded, key]))}>Show all {items.length}</button></li>
      )}
    </ul>
  ) : empty && <p className="folder-empty">{empty}</p>;

  const folder = ({ folder: item, children }: Branch) => (
    <div key={item.id} className="folder" style={item.color ? { "--own": item.color } as React.CSSProperties : undefined} {...dropTarget((dropped) => onDropItem(dropped, item.id))}>
      <h3>
        <Folder size={15} className={item.color ? "is-own" : ""} aria-hidden="true" /> <span>{item.name}</span>
        <button type="button" className="icon-button" aria-label={`Edit folder ${item.name}`} title="Edit folder" onClick={() => setDialog({ folder: item })}><Pencil size={14} /></button>
        <button type="button" className="icon-button" aria-label={`Remove folder ${item.name}`} title="Remove folder. Its links stay on the shelf." onClick={() => deleteCollection(item.id).catch(onError)}><X size={14} /></button>
      </h3>
      {list(item.id, links.filter((link) => link.collectionId === item.id), children.length ? "" : "Drag links here.")}
      {children.length > 0 && <div className="inner">{children.map(folder)}</div>}
    </div>
  );

  return (
    <section className="shelf" aria-labelledby="shelf-title">
      <div className="section-head">
        <h2 id="shelf-title">Shelf</h2>
        <p>Links you keep, whether or not they're open.</p>
        {allLinks.length > 1 && <button type="button" className="button small" onClick={() => setMap(!map)}><Waypoints size={15} /> {map ? "Show as list" : "Show as map"}</button>}
        <button type="button" className="button small" onClick={() => setDialog({ isNew: "smart" })}><Sparkles size={15} /> New smart folder</button>
        <button type="button" className="button small" onClick={() => setDialog({ isNew: "folder" })}><FolderPlus size={15} /> New folder</button>
      </div>

      {(tags.length > 0 || allLinks.length > 1) && (
        <div className="pick-bar">
          {tags.map((name) => <button key={name} type="button" className="chip" aria-pressed={tag === name} onClick={() => setTag(tag === name ? "" : name)}>{name}</button>)}
          {picked && !map ? <>
            <span>{plural(chosen.length, "link")} chosen</span>
            <button type="button" className="show-all" onClick={() => setPicked(new Set(chosen.length === links.length ? [] : links.map((link) => link.id)))}>{chosen.length === links.length ? "None" : "All"}</button>
            <select aria-label="Put the chosen links in" value="ask" disabled={!chosen.length} onChange={(event) => { const collectionId = event.target.value || null; bulk("Moved", () => ({ collectionId })); }}>
              <option value="ask" disabled>To a folder</option><option value="">Loose links</option>
              {paths.map((folder) => <option key={folder.id} value={folder.id}>{folder.path}</option>)}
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
          </> : !map && allLinks.length > 1 && <button type="button" className="button small" onClick={() => setPicked(new Set())}>Choose links</button>}
        </div>
      )}
      {editing && <LinkDialog link={editing} onClose={() => setEditing(null)} />}
      {(dialog?.folder || dialog?.isNew === "folder") && <FolderDialog space={space} folder={dialog.folder} folders={folders} onClose={() => setDialog(null)} />}
      {(dialog?.smart || dialog?.isNew === "smart") && <SmartDialog space={space} smart={dialog.smart} tags={tags} onClose={() => setDialog(null)} />}
      {map ? <LinkMap links={links} folders={folders} notes={notes} onOpenNote={onOpenNote} /> : (
        <div className="folders">
          {(loose.length > 0 || !folders.length) && (
            <div className="folder" {...dropTarget((item) => onDropItem(item, null))}>
              <h3>Loose links</h3>
              {list("loose", loose, "Nothing kept yet. Press the bookmark on any open tab, or drag one here.")}
            </div>
          )}
          {tree.map((branch) => folder(branch))}
          {space.smart?.map((smart) => (
            <div key={smart.id} className="folder">
              <h3>
                <Sparkles size={15} aria-hidden="true" /> <span>{smart.name}</span>
                <button type="button" className="icon-button" aria-label={`Edit smart folder ${smart.name}`} title="Edit smart folder" onClick={() => setDialog({ smart })}><Pencil size={14} /></button>
                <button type="button" className="icon-button" aria-label={`Remove smart folder ${smart.name}`} title="Remove smart folder. Its links stay on the shelf." onClick={() => removeSmart(space.id, smart.id).then(() => onNotice(`Removed ${smart.name}`, () => saveSmart(space.id, smart)), onError)}><X size={14} /></button>
              </h3>
              {list(smart.id, links.filter((link) => matchSmart(link, smart, space.behavior.inactiveTabDays)), "No link fits right now.")}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

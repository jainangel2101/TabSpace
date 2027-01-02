import { useState } from "react";
import { folderPaths, saveFolder, saveSmart, SMART_SHOWS, withInner } from "../services/folders";
import type { SmartFolder, TabCollection, Workspace } from "../types";
import { Modal } from "./Modal";
import { ColorPicker } from "./SpaceDialog";

const read = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? "");

export function FolderDialog({ space, folder, folders, onClose }: { space: Workspace; folder?: TabCollection; folders: TabCollection[]; onClose: () => void }) {
  const [color, setColor] = useState(folder?.color);
  const [error, setError] = useState("");
  const own = folder ? withInner(folders, folder.id) : new Set<string>();
  return (
    <Modal label={folder ? "Edit folder" : "New folder"} onClose={onClose}>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        saveFolder(space.id, folder?.id ?? null, { name: read(event.currentTarget, "name"), color, parentId: read(event.currentTarget, "parent") || null })
          .then(onClose, (problem: Error) => setError(problem.message));
      }}>
        <h2>{folder ? "Edit folder" : "New folder"}</h2>
        <label>Name<input name="name" autoFocus maxLength={40} defaultValue={folder?.name} /></label>
        <label>Inside
          <select name="parent" defaultValue={folder?.parentId ?? ""}>
            <option value="">The shelf itself</option>
            {folderPaths(folders).filter((item) => !own.has(item.id)).map((item) => <option key={item.id} value={item.id}>{item.path}</option>)}
          </select>
        </label>
        <ColorPicker value={color ?? space.color} onChange={setColor} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button primary">{folder ? "Save folder" : "Add folder"}</button></div>
      </form>
    </Modal>
  );
}

export function SmartDialog({ space, smart, tags, onClose }: { space: Workspace; smart?: SmartFolder; tags: string[]; onClose: () => void }) {
  const [error, setError] = useState("");
  return (
    <Modal label={smart ? "Edit smart folder" : "New smart folder"} onClose={onClose}>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        saveSmart(space.id, { id: smart?.id, name: read(form, "name"), words: read(form, "words"), site: read(form, "site"), tag: read(form, "tag"), show: read(form, "show") as SmartFolder["show"] })
          .then(onClose, (problem: Error) => setError(problem.message));
      }}>
        <h2>{smart ? "Edit smart folder" : "New smart folder"}</h2>
        <p>It shows every link on this shelf that fits, and keeps itself up to date. The links stay where they are.</p>
        <label>Name<input name="name" autoFocus maxLength={80} defaultValue={smart?.name} /></label>
        <label>Show
          <select name="show" defaultValue={smart?.show ?? "any"}>{Object.entries(SMART_SHOWS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select>
        </label>
        <label>From the site<input name="site" maxLength={300} defaultValue={smart?.site} placeholder="github.com" /></label>
        <label>With the tag
          <select name="tag" defaultValue={smart?.tag ?? ""}><option value="">Any or none</option>{[...new Set([...tags, ...(smart?.tag ? [smart.tag] : [])])].map((tag) => <option key={tag}>{tag}</option>)}</select>
        </label>
        <label>With these words<input name="words" maxLength={200} defaultValue={smart?.words} /><small>Looked for in the title, address and note.</small></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button primary">Save smart folder</button></div>
      </form>
    </Modal>
  );
}

import { useMemo, useRef, useState } from "react";
import { foldersFromBookmarks, foldersFromFile, foldersFromText, importLinks, type BookmarkNode, type LinkFolder, type LinkImport } from "../services/links";
import type { Workspace } from "../types";
import { plural } from "./format";
import { Modal } from "./Modal";

interface Props { spaces: Workspace[]; spaceId: string; onClose: () => void; onDone: (result: LinkImport) => void }

const NEW = "new";

export function LinkImportDialog({ spaces, spaceId, onClose, onDone }: Props) {
  const [folders, setFolders] = useState<LinkFolder[] | null>(null);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [pasted, setPasted] = useState("");
  const [target, setTarget] = useState(spaceId || NEW);
  const [name, setName] = useState("Imported links");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const chosen = useMemo(() => (folders ?? []).filter((folder) => !skipped.has(folder.name)), [folders, skipped]);
  const total = chosen.reduce((sum, folder) => sum + folder.links.length, 0);

  function show(found: LinkFolder[]) {
    if (!found.length) return setError("No web links were found there.");
    setError("");
    setSkipped(new Set());
    setFolders(found);
  }

  async function readBrowser() {
    try {
      // Has to be the first thing the click does, or the browser refuses to ask.
      if (!(await browser.permissions.request({ permissions: ["bookmarks"] }))) {
        return setError("TabSpace needs your OK to read bookmarks. You can choose a bookmarks file instead.");
      }
      if (!browser.bookmarks) return setError("Access is on. Reload this page, then try again.");
      show(foldersFromBookmarks((await browser.bookmarks.getTree()) as BookmarkNode[]));
    } catch (problem) {
      console.error(problem);
      setError("The bookmarks couldn't be read. You can choose a bookmarks file instead.");
    }
  }

  async function add() {
    setBusy(true);
    try {
      onDone(await importLinks(chosen, target === NEW ? { newSpace: name } : { spaceId: target }));
      onClose();
    } catch (problem) {
      console.error(problem);
      setBusy(false);
      setError("The links couldn't be added, so nothing changed. Try again.");
    }
  }

  return (
    <Modal label="Import links" onClose={onClose}>
      <div className="form">
        <h2>{folders ? "Choose what to bring in" : "Import links"}</h2>
        {folders ? (
          <>
            <fieldset>
              <legend>{plural(total, "link")} in {plural(chosen.length, "folder")}</legend>
              <button type="button" className="button small" onClick={() => setSkipped(chosen.length ? new Set(folders.map((folder) => folder.name)) : new Set())}>
                {chosen.length ? "Untick all" : "Tick all"}
              </button>
              <ul className="pick-list">
                {folders.map((folder) => (
                  <li key={folder.name} className="row">
                    <label className="row-main">
                      <input type="checkbox" checked={!skipped.has(folder.name)} onChange={() => setSkipped((previous) => {
                        const next = new Set(previous);
                        if (!next.delete(folder.name)) next.add(folder.name);
                        return next;
                      })} />
                      <span className="row-title">{folder.name}</span>
                      <span className="tag">{folder.links.length}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <label>Put them in
              <select value={target} onChange={(event) => setTarget(event.target.value)}>
                {spaces.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}
                <option value={NEW}>A new space</option>
              </select>
            </label>
            {target === NEW && <label>Name<input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} /></label>}
            <p>Links the space already has are skipped.</p>
          </>
        ) : (
          <>
            <div className="import-sources">
              <button type="button" className="button primary" onClick={() => void readBrowser()}>This browser's bookmarks</button>
              <button type="button" className="button" onClick={() => file.current?.click()}>A bookmarks file</button>
              <input ref={file} type="file" hidden accept=".html,.htm,.txt" data-testid="links-file" onChange={(event) => {
                const picked = event.target.files?.[0];
                event.target.value = "";
                if (picked) picked.text().then((text) => show(/<a\b/i.test(text) ? foldersFromFile(text) : foldersFromText(text)), () => setError("That file couldn't be read."));
              }} />
            </div>
            <label>Or paste a list, such as a OneTab export
              <textarea rows={6} value={pasted} placeholder={"https://example.com | Example"} onChange={(event) => setPasted(event.target.value)} />
              <small>A blank line starts a new folder.</small>
            </label>
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button" onClick={folders ? () => { setFolders(null); setError(""); } : onClose}>{folders ? "Back" : "Cancel"}</button>
          {folders
            ? <button type="button" className="button primary" disabled={busy || !total || (target === NEW && !name.trim())} onClick={() => void add()}>Add {plural(total, "link")}</button>
            : <button type="button" className="button primary" disabled={!pasted.trim()} onClick={() => show(foldersFromText(pasted))}>Read the list</button>}
        </div>
      </div>
    </Modal>
  );
}

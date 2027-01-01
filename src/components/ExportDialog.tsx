import { useState } from "react";
import { exportSpaces, FORMATS, type ExportFormat } from "../services/export";
import { saveFile } from "../services/files";
import type { Workspace } from "../types";
import { Modal } from "./Modal";

export function ExportDialog({ space, spaces, onClose, onDone }: { space: Workspace; spaces: Workspace[]; onClose: () => void; onDone: (text: string) => void }) {
  const [format, setFormat] = useState<ExportFormat>("html");
  const [all, setAll] = useState(false);
  const [error, setError] = useState("");
  const { type, extension } = FORMATS[format];
  return (
    <Modal label="Export" onClose={onClose}>
      <div className="form">
        <h2>Export</h2>
        <fieldset><legend>What</legend><div className="segments">
          <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>{space.name}</button>
          <button type="button" aria-pressed={all} onClick={() => setAll(true)}>Every space</button>
        </div></fieldset>
        <fieldset><legend>As</legend>
          {(Object.keys(FORMATS) as ExportFormat[]).map((key) => (
            <label key={key} className="check"><input type="radio" name="format" checked={format === key} onChange={() => setFormat(key)} /><span>{FORMATS[key].name}<small>{FORMATS[key].detail}</small></span></label>
          ))}
        </fieldset>
        {all && spaces.some((item) => item.isPrivate || item.lock) && <p>Private and locked spaces are left out. Export those one at a time.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="button" className="button primary" onClick={() => {
            const ids = all ? spaces.filter((item) => !item.isPrivate && !item.lock).map((item) => item.id) : [space.id];
            exportSpaces(ids, format).then((content) => { saveFile(`${all ? "tabspace" : space.name}.${extension}`, content, type); onDone(`Exported ${all ? "every space" : space.name}`); onClose(); }, () => setError("The export couldn't be made. Try again."));
          }}>Export</button>
        </div>
      </div>
    </Modal>
  );
}

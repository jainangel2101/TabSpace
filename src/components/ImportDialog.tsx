import { useState } from "react";
import { applyImport, type ImportPlan } from "../services/backup";
import { momentPhrase, plural } from "./format";
import { Modal } from "./Modal";

export function ImportDialog({ plan, onClose, onDone }: { plan: ImportPlan; onClose: () => void; onDone: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rows: Array<[number, string]> = [
    [plan.workspaces.length, "space"], [plan.tabs.length, "link"], [plan.collections.length, "folder"],
    [plan.tasks.length, "task"], [plan.notes.length, "note"], [plan.rules.length, "site rule"], [plan.parked.length, "parked tab"], [plan.automations.length, "automation"], [plan.sessions.length, "snapshot"], [plan.templates.length, "template"],
  ];
  const adding = rows.filter(([count]) => count);

  return (
    <Modal label="Import backup" onClose={onClose}>
      <div className="form">
        <h2>{adding.length ? "Add this backup?" : "Nothing new in this backup"}</h2>
        {plan.exportedAt && <p>Exported {momentPhrase(plan.exportedAt)}.</p>}
        {adding.length > 0 && <ul className="import-list">{adding.map(([count, word]) => <li key={word}>{plural(count, word)}</li>)}</ul>}
        <p>
          {plan.alreadyHere > 0 && `${plural(plan.alreadyHere, "item")} already here will be left as is. `}
          {plan.unreadable > 0 && `${plural(plan.unreadable, "item")} couldn't be read and will be skipped. `}
          Nothing you have now is changed.
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button" onClick={onClose}>{adding.length ? "Cancel" : "Close"}</button>
          {adding.length > 0 && (
            <button type="button" className="button primary" autoFocus disabled={busy} onClick={() => {
              setBusy(true);
              applyImport(plan).then(
                () => { onDone("Backup added"); onClose(); },
                () => { setBusy(false); setError("The backup couldn't be added, so nothing changed. Try choosing the file again."); },
              );
            }}>Add to TabSpace</button>
          )}
        </div>
      </div>
    </Modal>
  );
}

import { Lock } from "lucide-react";
import { useState } from "react";
import { db } from "../database/db";
import { makeLock, opensLock } from "../services/vault";
import type { Workspace } from "../types";
import { Modal } from "./Modal";

export function PinDialog({ space, onClose, onLocked }: { space: Workspace; onClose: () => void; onLocked: () => void }) {
  const [error, setError] = useState("");
  return (
    <Modal label={`Lock ${space.name}`} onClose={onClose}>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const pin = String(new FormData(event.currentTarget).get("pin"));
        makeLock(pin).then((lock) => db.workspaces.update(space.id, { lock })).then(() => { onLocked(); onClose(); }, (problem: Error) => setError(problem.message));
      }}>
        <h2>Lock {space.name}</h2>
        <p>Covers this space in TabSpace until you type the PIN, and again each time the browser restarts. It keeps passers-by out. It doesn't encrypt your data, and open tabs stay visible in the browser.</p>
        <label>PIN<input name="pin" type="password" className="text" autoFocus autoComplete="new-password" maxLength={100} /></label>
        <p>There is no way to recover a forgotten PIN.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button primary">Lock space</button></div>
      </form>
    </Modal>
  );
}

export function LockScreen({ space, onOpen }: { space: Workspace; onOpen: () => void }) {
  const [error, setError] = useState("");
  return (
    <form className="form lock-screen" onSubmit={(event) => {
      event.preventDefault();
      const field = event.currentTarget.elements.namedItem("pin") as HTMLInputElement;
      void opensLock(field.value, space.lock!).then((right) => { if (right) onOpen(); else { field.value = ""; setError("That isn't the PIN. Try again."); } });
    }}>
      <Lock size={30} /><h2>{space.name} is locked</h2>
      <label>PIN<input name="pin" type="password" className="text" autoFocus autoComplete="off" /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="button primary">Unlock</button>
    </form>
  );
}

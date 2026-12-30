import { useState } from "react";
import { applyKit, KITS } from "../services/kits";
import { Modal } from "./Modal";

export function Welcome({ inUse, onClose, onReady }: { inUse: Set<string>; onClose: () => void; onReady: (spaceId: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal label="Welcome to TabSpace" className="welcome" onClose={onClose}>
      <div className="form">
        <h2>What do you use your browser for?</h2>
        <p>Pick the closest one. It sets up a few spaces with folders and first tasks, and you can change all of it.</p>
        <div className="kits">
          {KITS.map((kit) => (
            <button key={kit.id} type="button" disabled={busy} onClick={() => {
              setBusy(true);
              applyKit(kit.id, inUse).then((id) => { onReady(id); onClose(); }, () => { setBusy(false); setError("That setup couldn't be made. Try again, or start from scratch."); });
            }}><strong>{kit.name}</strong><span>{kit.detail}</span></button>
          ))}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions"><button type="button" className="button" onClick={onClose}>Start from scratch</button></div>
      </div>
    </Modal>
  );
}

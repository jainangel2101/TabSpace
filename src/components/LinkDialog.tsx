import { useState } from "react";
import { editLink, readTags } from "../services/shelf";
import type { SavedTab } from "../types";
import { Modal } from "./Modal";

export function LinkDialog({ link, onClose }: { link: SavedTab; onClose: () => void }) {
  const [error, setError] = useState("");
  return (
    <Modal label="Edit link" onClose={onClose}>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const read = (name: string) => String(new FormData(event.currentTarget).get(name) ?? "");
        editLink(link.id, { label: read("label"), url: read("url"), tags: readTags(read("tags")), notes: read("notes") })
          .then(onClose, (problem: Error) => setError(problem.message));
      }}>
        <h2>Edit link</h2>
        <label>Name<input name="label" autoFocus maxLength={200} defaultValue={link.customLabel || link.title} /></label>
        <label>Address<input name="url" maxLength={8_000} defaultValue={link.url} /></label>
        <label>Tags<input name="tags" maxLength={400} defaultValue={link.tags.join(", ")} placeholder="docs, to-share" /><small>Separate them with commas.</small></label>
        <label>Note<textarea name="notes" rows={4} maxLength={10_000} defaultValue={link.notes} placeholder="Why you kept this" /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button primary">Save link</button></div>
      </form>
    </Modal>
  );
}

import { X } from "lucide-react";
import { useState } from "react";
import { db } from "../database/db";
import { useLive } from "../hooks/live";
import { addRule } from "../services/rules";
import { listCollections } from "../services/workspaces";
import type { SiteRule, TabCollection, Workspace } from "../types";

export function SiteRules({ space, onError }: { space: Workspace; onError: (error: unknown) => void }) {
  const [site, setSite] = useState("");
  const rules = useLive(() => db.rules.where("workspaceId").equals(space.id).sortBy("site"), [space.id], [] as SiteRule[]);
  const folders = useLive(() => listCollections(space.id), [space.id], [] as TabCollection[]);
  return (
    <fieldset className="site-rules">
      <legend>Sites that belong here</legend>
      <p>Pages you keep from these sites land in {space.name}, wherever you are.</p>
      {rules.map((rule) => (
        <div key={rule.id} className="site-rule">
          <header>
            <strong>{rule.site}</strong>
            <button type="button" className="icon-button" aria-label={`Remove ${rule.site}`} title="Remove" onClick={() => void db.rules.delete(rule.id)}><X size={15} /></button>
          </header>
          {folders.length > 0 && (
            <select aria-label={`Folder for ${rule.site}`} value={rule.collectionId ?? ""} onChange={(event) => void db.rules.update(rule.id, { collectionId: event.target.value || null })}>
              <option value="">Keep as loose links</option>
              {folders.map((folder) => <option key={folder.id} value={folder.id}>Keep in {folder.name}</option>)}
            </select>
          )}
          <label className="check">
            <input type="checkbox" checked={rule.move} onChange={(event) => void db.rules.update(rule.id, { move: event.target.checked })} />
            <span>Move its tabs here too<small>Only while {space.name} is open.</small></span>
          </label>
        </div>
      ))}
      <form onSubmit={(event) => { event.preventDefault(); addRule(space.id, site).then(() => setSite(""), onError); }}>
        <input value={site} maxLength={300} aria-label="Add a site" placeholder="github.com" onChange={(event) => setSite(event.target.value)} />
        <button type="submit" className="button" disabled={!site.trim()}>Add site</button>
      </form>
    </fieldset>
  );
}

import { useState } from "react";
import type { OpenTab } from "../services/browser";
import type { TidyPlan } from "../services/tidy";
import { idleDays } from "../services/workspaces";
import type { SavedTab, Workspace } from "../types";
import { plural } from "./format";
import { Modal } from "./Modal";

interface Props { space: Workspace; plan: TidyPlan; onClose: () => void; onTidy: (tabs: OpenTab[], links: SavedTab[]) => void }

/** Repeats start ticked. Idle links don't, because only you know if they still matter. */
export function TidyDialog({ space, plan, onClose, onTidy }: Props) {
  const [ticked, setTicked] = useState(() => new Set<string | number>([...plan.repeatedTabs, ...plan.repeatedLinks].map((row) => row.id)));
  const groups = [
    { title: "Tabs open more than once", rows: plan.repeatedTabs, note: () => "Close" },
    { title: "Links kept more than once", rows: plan.repeatedLinks, note: () => "Remove" },
    { title: "Links you haven't opened lately", rows: plan.idleLinks, note: (row: OpenTab | SavedTab) => `${idleDays(row as SavedTab)} days idle` },
  ].filter((group) => group.rows.length);
  const tabs = plan.repeatedTabs.filter((tab) => ticked.has(tab.id));
  const links = [...plan.repeatedLinks, ...plan.idleLinks].filter((link) => ticked.has(link.id));

  return (
    <Modal label={`Tidy up ${space.name}`} onClose={onClose}>
      <div className="form">
        <h2>{groups.length ? `Tidy up ${space.name}` : `${space.name} is tidy`}</h2>
        {!groups.length && <p>No repeats, and nothing has sat untouched for {space.behavior.inactiveTabDays} days.</p>}
        {groups.map((group) => (
          <fieldset key={group.title}>
            <legend>{group.title}</legend>
            <ul className="pick-list">
              {group.rows.map((row) => (
                <li key={row.id} className="row">
                  <label className="row-main" title={row.url}>
                    <input type="checkbox" checked={ticked.has(row.id)} onChange={() => setTicked((previous) => {
                      const next = new Set(previous);
                      if (!next.delete(row.id)) next.add(row.id);
                      return next;
                    })} />
                    <span className="row-title">{row.title}</span>
                    <span className="tag">{group.note(row)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
        {tabs.length > 0 && <p>One copy of each tab stays open. Anything typed into a closed copy is lost.</p>}
        <div className="form-actions">
          <button type="button" className="button" onClick={onClose}>{groups.length ? "Cancel" : "Close"}</button>
          {groups.length > 0 && (
            <button type="button" className="button primary" disabled={!tabs.length && !links.length} onClick={() => { onTidy(tabs, links); onClose(); }}>
              {[tabs.length && `Close ${plural(tabs.length, "tab")}`, links.length && `${tabs.length ? "remove" : "Remove"} ${plural(links.length, "link")}`].filter(Boolean).join(", ") || "Tidy up"}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

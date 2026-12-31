import { X } from "lucide-react";
import { db } from "../database/db";
import { extractDomain } from "../database/defaults";
import { useLive } from "../hooks/live";
import { openLink } from "../services/browser";
import type { ParkedTab, Workspace } from "../types";
import { Favicon } from "./Favicon";
import { momentPhrase } from "./format";

export function Parked({ space, onError }: { space: Workspace; onError: (error: unknown) => void }) {
  const rows = useLive(() => db.parked.where("workspaceId").equals(space.id).sortBy("parkedAt"), [space.id], [] as ParkedTab[]);
  if (!rows.length) return null;
  // Opened first, so a page the browser refuses is never lost.
  const reopen = async (tabs: ParkedTab[]) => { for (const tab of tabs) { await openLink(tab.url); await db.parked.delete(tab.id); } };
  return (
    <section className="parked" aria-labelledby="parked-title">
      <div className="section-head"><h2 id="parked-title">Parked</h2><p>Tabs put away for now.</p>
        {rows.length > 1 && <button type="button" className="button small" onClick={() => reopen(rows).catch(onError)}>Reopen all {rows.length}</button>}</div>
      <ul className="plain">
        {rows.map((tab) => (
          <li key={tab.id} className="row">
            <button type="button" className="row-main" title={`Reopen ${tab.url}`} onClick={() => reopen([tab]).catch(onError)}>
              <Favicon src={tab.favicon} domain={extractDomain(tab.url)} /><span className="row-title">{tab.title}</span>
              {tab.wakeAt && <span className="tag">{tab.wakeAt > Date.now() ? `Back ${momentWhen(tab.wakeAt)}` : "Comes back when this space is open"}</span>}
            </button>
            <button type="button" className="icon-button" aria-label={`Let go of ${tab.title}`} title="Let go of it" onClick={() => void db.parked.delete(tab.id)}><X size={15} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const momentWhen = (time: number) => {
  const date = new Date(time);
  return date.toDateString() === new Date().toDateString() ? momentPhrase(time) : date.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
};

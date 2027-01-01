import { Bookmark, BookmarkCheck, Clock, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { db } from "../database/db";
import { extractDomain, savedUrlKey } from "../database/defaults";
import { closeTab, focusTab, type OpenTab, type OpenWindow } from "../services/browser";
import { WAKE_CHOICES, type WakeChoice } from "../services/parking";
import { diffWithNow, groupByWindow } from "../services/sessions";
import type { SavedSession } from "../types";
import { startDrag } from "./drag";
import { Favicon } from "./Favicon";
import { momentLabel, plural } from "./format";

interface NowProps {
  windows: OpenWindow[];
  loose: OpenWindow[];
  keptKeys: Set<string>;
  spaceName: string;
  onKeep: (tabs: OpenTab[]) => void;
  onLater: (tab: OpenTab) => void;
  onAssign: (windowId: number) => void;
  onPark: (tabs: OpenTab[], choice: WakeChoice) => void;
  onSleep: (tabs: OpenTab[]) => void;
  onClose: (tabs: OpenTab[]) => void;
}

/** The space's windows as they are right now. */
export function StageNow({ windows, loose, keptKeys, spaceName, onKeep, onLater, onAssign, onPark, onSleep, onClose }: NowProps) {
  const [picked, setPicked] = useState<Set<number> | null>(null);
  useEffect(() => setPicked(null), [spaceName]);
  const everyTab = [...windows, ...loose].flatMap((win) => win.tabs);
  const chosen = everyTab.filter((tab) => picked?.has(tab.id));
  const finish = (run: (tabs: OpenTab[]) => void) => () => { run(chosen); setPicked(null); };
  const card = (win: OpenWindow, index: number, owned: boolean) => (
    <section className={`window ${owned ? "" : "is-loose"}`} key={win.id} aria-label={owned ? `Window ${index + 1}` : "Window without a space"}>
      <header>
        <span className="window-dots" aria-hidden="true"><i /><i /><i /></span>
        <span>{plural(win.tabs.length, "tab")}{win.minimized ? ", minimised" : ""}</span>
        {!owned && (
          <button type="button" className="button small" onClick={() => onAssign(win.id)}>
            Move into {spaceName}
          </button>
        )}
      </header>
      <ul>
        {win.tabs.map((tab) => {
          const kept = keptKeys.has(savedUrlKey(tab.url));
          return (
            <li key={tab.id} className="row" draggable onDragStart={startDrag(tab)}>
              {picked ? (
                <label className="row-main" title={tab.url}>
                  <input type="checkbox" checked={picked.has(tab.id)} onChange={() => setPicked((previous) => {
                    const next = new Set(previous);
                    if (!next.delete(tab.id)) next.add(tab.id);
                    return next;
                  })} />
                  <Favicon src={tab.favicon} domain={extractDomain(tab.url)} />
                  <span className="row-title">{tab.title}</span>
                </label>
              ) : <>
              <button type="button" className="row-main" onClick={() => void focusTab(tab)} title={tab.url}>
                <Favicon src={tab.favicon} domain={extractDomain(tab.url)} />
                <span className="row-title">{tab.title}</span>
              </button>
              <button
                type="button"
                className={`icon-button ${kept ? "is-on" : ""}`}
                disabled={kept}
                aria-label={kept ? `${tab.title} is on the shelf` : `Keep ${tab.title}`}
                title={kept ? "On the shelf" : "Keep"}
                onClick={() => onKeep([tab])}
              >
                {kept ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
              </button>
              <button type="button" className="icon-button" aria-label={`Read ${tab.title} later and close it`} title="Read later and close" onClick={() => onLater(tab)}>
                <Clock size={15} />
              </button>
              <button type="button" className="icon-button" aria-label={`Close ${tab.title}`} title="Close tab" onClick={() => void closeTab(tab.id)}>
                <X size={15} />
              </button>
              </>}
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <>
      {everyTab.length > 1 && (
        <div className="pick-bar" role="toolbar" aria-label="Choose several tabs">
          {picked ? <>
            <span>{plural(chosen.length, "tab")} chosen</span>
            <button type="button" className="show-all" onClick={() => setPicked(new Set(chosen.length === everyTab.length ? [] : everyTab.map((tab) => tab.id)))}>{chosen.length === everyTab.length ? "None" : "All"}</button>
            <button type="button" className="button small" disabled={!chosen.length} onClick={finish(onKeep)}>Keep</button>
            <select aria-label="Park the chosen tabs" value="ask" disabled={!chosen.length} onChange={(event) => finish((tabs) => onPark(tabs, event.target.value as WakeChoice))()}>
              <option value="ask" disabled>Park</option>
              {WAKE_CHOICES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
            <button type="button" className="button small" disabled={!chosen.length} title="Frees their memory. They reload when you visit them." onClick={finish(onSleep)}>Put to sleep</button>
            <button type="button" className="button small" disabled={!chosen.length} onClick={finish(onClose)}>Close</button>
            <button type="button" className="button small" onClick={() => setPicked(null)}>Cancel</button>
          </> : <button type="button" className="button small" onClick={() => setPicked(new Set())}>Choose tabs</button>}
        </div>
      )}
      <div className="windows">
        {windows.map((win, index) => card(win, index, true))}
        {loose.filter((win) => win.tabs.length).map((win, index) => card(win, index, false))}
      </div>
    </>
  );
}

interface PastProps {
  session: SavedSession;
  sessions: SavedSession[];
  open: OpenTab[];
  onReopen: (entryIds: string[]) => void;
}

/** The space as it was: what is gone since then is ticked, ready to come back. */
export function StagePast({ session, sessions, open, onReopen }: PastProps) {
  const [otherId, setOtherId] = useState("");
  useEffect(() => setOtherId(""), [session.id]);
  const other = sessions.find((item) => item.id === otherId);
  const between = useMemo(() => (other ? diffWithNow(session, other.tabs) : null), [session, other]);
  const diff = useMemo(() => diffWithNow(session, open), [session, open]);
  const [chosen, setChosen] = useState<Set<string>>(diff.closedSince);
  useEffect(() => setChosen(diff.closedSince), [session.id]);
  const groups = useMemo(() => groupByWindow(session.tabs), [session]);

  const toggle = (id: string) => setChosen((previous) => {
    const next = new Set(previous);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  return (
    <>
      <div className="past-bar">
        <p>
          {diff.closedSince.size
            ? `${plural(diff.closedSince.size, "tab")} from this moment ${diff.closedSince.size === 1 ? "isn't" : "aren't"} open now.`
            : "Everything from this moment is still open."}
          {diff.openedSince.length > 0 && ` ${plural(diff.openedSince.length, "tab")} opened since.`}
        </p>
        <button type="button" className="button primary" disabled={!chosen.size} onClick={() => onReopen([...chosen])}>
          Reopen {plural(chosen.size, "tab")}
        </button>
      </div>
      <div className="past-tools">
        <label>Compare with
          <select value={otherId} onChange={(event) => setOtherId(event.target.value)}>
            <option value="">What's open now</option>
            {[...sessions].reverse().filter((item) => item.id !== session.id).map((item) => <option key={item.id} value={item.id}>{item.name || momentLabel(item.savedAt)}</option>)}
          </select>
        </label>
        <input key={session.id} aria-label="Note about this snapshot" placeholder="Add a note about this snapshot" maxLength={2_000} defaultValue={session.notes}
          onBlur={(event) => void db.sessions.update(session.id, { notes: event.target.value.trim() || undefined })} />
      </div>
      {other && between && (
        <div className="compare">
          {[{ name: "Only in this snapshot", tabs: session.tabs.filter((tab) => between.closedSince.has(tab.id)) }, { name: `Only in ${other.name || momentLabel(other.savedAt)}`, tabs: between.openedSince }].map((side) => (
            <section key={side.name}><h3>{side.name}</h3>
              {side.tabs.length ? <ul className="plain">{side.tabs.map((tab) => <li key={tab.id} title={tab.url}>{tab.title}</li>)}</ul> : <p>Nothing</p>}
            </section>
          ))}
        </div>
      )}
      <div className="windows">
        {groups.map((tabs, index) => (
          <section className="window" key={index} aria-label={`Window ${index + 1}`}>
            <header>
              <span className="window-dots" aria-hidden="true"><i /><i /><i /></span>
              <span>{plural(tabs.length, "tab")}</span>
            </header>
            <ul>
              {tabs.map((tab) => (
                <li key={tab.id} className={`row ${diff.closedSince.has(tab.id) ? "" : "is-dim"}`}>
                  <label className="row-main" title={tab.url}>
                    <input type="checkbox" checked={chosen.has(tab.id)} onChange={() => toggle(tab.id)} />
                    <Favicon src={tab.favicon} domain={tab.domain} />
                    <span className="row-title">{tab.title}</span>
                    {!diff.closedSince.has(tab.id) && <span className="tag">Open now</span>}
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

import { Bookmark, Clock, LayoutDashboard, PanelRight } from "lucide-react";
import { useEffect, useState } from "react";
import { db, ensureDatabaseSeeded } from "../database/db";
import { useLive, useLook, useSpaceState } from "../hooks/live";
import { openDashboard } from "../services/browser";
import { addTask, parseTask } from "../services/planner";
import { suggestSpace } from "../services/automations";
import { send } from "../services/spaces";
import { sortWorkspaces } from "../services/workspaces";
import type { SavedTab, SiteRule, Workspace } from "../types";
import { TaskField } from "./Planner";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface Panels {
  sidePanel?: { open(options: { windowId: number }): Promise<void> };
  sidebarAction?: { open(): Promise<void> };
}

export function Popup() {
  const [windowId, setWindowId] = useState<number>();
  const [target, setTarget] = useState("");
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const rules = useLive(() => db.rules.toArray(), [], [] as SiteRule[]);
  const links = useLive(() => db.tabs.toArray(), [], [] as SavedTab[]);
  const state = useSpaceState();
  const spaces = useLive(() => db.workspaces.toArray().then((rows) => sortWorkspaces(rows).filter((row) => !row.isArchived)), [], [] as Workspace[]);
  useEffect(() => {
    void ensureDatabaseSeeded();
    void browser.tabs.query({ active: true, currentWindow: true }).then(([tab]) => setUrl(tab?.url ?? ""));
    void browser.windows.getCurrent().then((win) => setWindowId(win.id));
  }, []);
  const here = spaces.find((space) => space.id === state.windows[windowId ?? -1]) ?? spaces.find((space) => space.id === state.current) ?? spaces[0] ?? null;
  // A site that belongs to a space is kept there unless you pick another.
  const suggestion = suggestSpace(url, links, rules);
  const home = spaces.find((space) => space.id === suggestion?.spaceId) ?? here;
  const chosen = spaces.find((space) => space.id === target) ?? home;
  useLook(here);

  const report = (error: unknown) => setMessage(error instanceof Error ? error.message : "That didn't work. Try again.");
  const keep = (later = false) => send<{ added: number; space: string }>({ type: "quick-capture", windowId, spaceId: chosen?.id, later })
    .then(({ added, space }) => setMessage(later ? `Added to Read later in ${space}` : added ? `Kept in ${space}` : `Already on the shelf in ${space}`))
    .catch(report);

  function openPanel() {
    const { sidePanel, sidebarAction } = browser as unknown as Panels;
    // Must run directly from the click or the browser refuses.
    const opening = sidePanel && windowId !== undefined ? sidePanel.open({ windowId }) : sidebarAction?.open();
    if (opening) opening.then(() => window.close(), report);
    else setMessage("This browser has no side panel.");
  }

  return (
    <main className="popup">
      <div className="popup-keep">
        <button type="button" className="button primary" disabled={!here} onClick={() => void keep()}><Bookmark size={16} /> Keep this page</button>
        <button type="button" className="button" disabled={!here} onClick={() => void keep(true)}><Clock size={16} /> Read later</button>
        <select aria-label="Keep it in" value={chosen?.id ?? ""} onChange={(event) => setTarget(event.target.value)}>
          {spaces.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}
        </select>
        {suggestion && !target && home && home !== here && <small>Suggested because {suggestion.why}.</small>}
        {chosen && <TaskField onAdd={(text) => {
          addTask(chosen.id, parseTask(text)).then(() => setMessage(`Task added to ${chosen.name}`), report);
        }} />}
      </div>
      <p className="popup-message" role="status">{message}</p>
      <h2>Switch to</h2>
      <div className="popup-spaces">
        {spaces.map((space) => (
          <button key={space.id} type="button" className="dock-tab" style={{ "--own": space.color } as React.CSSProperties} aria-current={space.id === here?.id ? "true" : undefined} onClick={() => void send({ type: "enter", spaceId: space.id }).then(() => window.close(), report)}>
            <WorkspaceIcon name={space.icon} size={16} /><span className="dock-name">{space.name}</span>
          </button>
        ))}
      </div>
      <div className="popup-foot">
        <button type="button" className="button" onClick={() => void openDashboard().then(() => window.close())}><LayoutDashboard size={15} /> Open TabSpace</button>
        <button type="button" className="icon-button" aria-label="Open side panel" title="Open side panel" onClick={openPanel}><PanelRight size={17} /></button>
      </div>
    </main>
  );
}

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { db } from "../database/db";
import { useLive } from "../hooks/live";
import { ACTIONS, checkAutomation, matches, TRIGGERS } from "../services/automations";
import { getOpenWindows } from "../services/browser";
import { getSpaceState } from "../services/spaces";
import type { Automation, AutomationAction, AutomationRun, AutomationTrigger, Workspace } from "../types";
import { momentLabel, plural } from "./format";
import { Modal } from "./Modal";

type Draft = Omit<Automation, "id" | "createdAt"> & { id?: string; createdAt?: number };
const BLANK: Draft = { name: "", enabled: true, trigger: "page-opened", inSpace: null, action: "keep", toSpace: null };

const STARTERS: Array<{ label: string; draft: Partial<Draft> }> = [
  { label: "Keep every GitHub pull request", draft: { name: "Keep pull requests", trigger: "page-opened", site: "github.com", titleHas: "pull request", action: "keep" } },
  { label: "Set aside arXiv papers to read", draft: { name: "Papers to read", trigger: "page-opened", site: "arxiv.org", action: "read-later" } },
  { label: "Open my tools when I switch to a space", draft: { name: "Morning tools", trigger: "space-entered", action: "open-links" } },
  { label: "Tag kept videos", draft: { name: "Tag videos", trigger: "page-kept", site: "youtube.com", action: "tag", text: "video" } },
];

function describe(rule: Automation, spaces: Workspace[]): string {
  const named = (id: string | null) => spaces.find((space) => space.id === id)?.name ?? "an archived space";
  return [
    `When ${TRIGGERS[rule.trigger].name}${rule.inSpace ? ` (${named(rule.inSpace)})` : ""}`,
    rule.site && `from ${rule.site}`, rule.titleHas && `with "${rule.titleHas}" in the title`,
    `: ${ACTIONS[rule.action].name.toLowerCase()}${rule.toSpace ? ` in ${named(rule.toSpace)}` : ""}`,
  ].filter(Boolean).join(" ").replace(" :", ":");
}

function Editor({ start, spaces, onClose }: { start: Draft; spaces: Workspace[]; onClose: () => void }) {
  const [draft, setDraft] = useState(start);
  const [error, setError] = useState("");
  const [trial, setTrial] = useState("");
  const set = (patch: Partial<Draft>) => { setDraft({ ...draft, ...patch }); setTrial(""); };
  const { actions } = TRIGGERS[draft.trigger];
  const page = draft.trigger !== "space-entered";
  const places = draft.action === "keep" || draft.action === "read-later" || draft.action === "add-task";

  async function tryIt() {
    try {
      const rule = { ...checkAutomation(draft), id: "", createdAt: 0 } as Automation;
      if (!page) return setTrial(`It would run when you switch to ${rule.inSpace ? spaces.find((space) => space.id === rule.inSpace)?.name : "any space"}.`);
      const [windows, state] = await Promise.all([getOpenWindows(), getSpaceState()]);
      const tabs = windows.flatMap((win) => win.tabs).filter((tab) => matches(rule, { trigger: rule.trigger, spaceId: state.windows[tab.windowId] ?? null, page: tab }));
      setError("");
      setTrial(tabs.length ? `Of the tabs open now, it would match ${plural(tabs.length, "page")}: ${tabs.slice(0, 5).map((tab) => tab.title).join(", ")}. Nothing was changed.` : "None of the tabs open now match. Nothing was changed.");
    } catch (problem) { setError((problem as Error).message); }
  }
  async function save() {
    try {
      const rule = { ...checkAutomation(draft), id: draft.id ?? crypto.randomUUID(), createdAt: draft.createdAt ?? Date.now(), toSpace: places ? draft.toSpace : null } as Automation;
      if (rule.action === "remind" && !(await browser.permissions.request({ permissions: ["notifications"] }))) throw new Error("Reminders need permission to show notifications.");
      await db.automations.put(rule);
      onClose();
    } catch (problem) { setError((problem as Error).message); }
  }
  const choose = (label: string, value: string | null, change: (id: string | null) => void, none: string) => (
    <label>{label}<select value={value ?? ""} onChange={(event) => change(event.target.value || null)}><option value="">{none}</option>{spaces.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}</select></label>
  );
  return (
    <Modal label="Automation" onClose={onClose}>
      <form className="form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <h2>{draft.id ? "Edit automation" : "New automation"}</h2>
        <label>Name<input autoFocus maxLength={80} value={draft.name} onChange={(event) => set({ name: event.target.value })} /></label>
        <label>When<select value={draft.trigger} onChange={(event) => { const trigger = event.target.value as AutomationTrigger; set({ trigger, action: TRIGGERS[trigger].actions.includes(draft.action) ? draft.action : TRIGGERS[trigger].actions[0] }); }}>{Object.entries(TRIGGERS).map(([key, value]) => <option key={key} value={key}>{value.name}</option>)}</select></label>
        {page && <label>From this site<input maxLength={300} placeholder="Any site" value={draft.site ?? ""} onChange={(event) => set({ site: event.target.value })} /></label>}
        {page && <label>With these words in the title<input maxLength={200} placeholder="Any title" value={draft.titleHas ?? ""} onChange={(event) => set({ titleHas: event.target.value })} /></label>}
        {choose(page ? "While in" : "Which space", draft.inSpace, (inSpace) => set({ inSpace }), "Any space")}
        <label>Do this<select value={draft.action} onChange={(event) => set({ action: event.target.value as AutomationAction })}>{actions.map((key) => <option key={key} value={key}>{ACTIONS[key].name}</option>)}</select></label>
        {ACTIONS[draft.action].asks && <label>{ACTIONS[draft.action].asks}<textarea rows={draft.action === "open-links" ? 4 : 2} maxLength={2_000} value={draft.text ?? ""} onChange={(event) => set({ text: event.target.value })} /></label>}
        {places && choose("In", draft.toSpace, (toSpace) => set({ toSpace }), "The space I'm in")}
        {error && <p className="form-error" role="alert">{error}</p>}
        {trial && <p role="status">{trial}</p>}
        <div className="form-actions"><button type="button" className="button" onClick={() => void tryIt()}>Try it</button><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button primary">Save automation</button></div>
      </form>
    </Modal>
  );
}

export function Automations({ spaces }: { spaces: Workspace[] }) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const rules = useLive(() => db.automations.toArray(), [], [] as Automation[]);
  const runs = useLive(() => db.runs.orderBy("at").reverse().limit(30).toArray(), [], [] as AutomationRun[]);
  return (
    <>
      <section className="title"><div><h1>Automations</h1><p>Small chores TabSpace does for you. They never close, move or delete anything.</p></div>
        <button type="button" className="button primary" onClick={() => setEditing(BLANK)}><Plus size={16} /> New automation</button></section>
      <ul className="plain automations">{rules.map((rule) => (
        <li key={rule.id} className="row">
          <label className="row-main"><input type="checkbox" checked={rule.enabled} aria-label={`${rule.name} is on`} onChange={(event) => void db.automations.update(rule.id, { enabled: event.target.checked })} /><span><strong>{rule.name}</strong><small>{describe(rule, spaces)}</small></span></label>
          <button type="button" className="icon-button" aria-label={`Edit ${rule.name}`} title="Edit" onClick={() => setEditing(rule)}><Pencil size={15} /></button>
          <button type="button" className="icon-button" aria-label={`Delete ${rule.name}`} title="Delete" onClick={() => { if (confirm(`Delete the automation ${rule.name}?`)) void db.automations.delete(rule.id); }}><Trash2 size={15} /></button>
        </li>
      ))}</ul>
      <section className="home-section"><div className="section-head"><h2>Ideas</h2><p>Opens ready to change. Nothing runs until you save.</p></div>
        <div className="chips">{STARTERS.map((item) => <button key={item.label} type="button" className="button" onClick={() => setEditing({ ...BLANK, ...item.draft })}>{item.label}</button>)}</div></section>
      {runs.length > 0 && <section className="home-section"><div className="section-head"><h2>What they did</h2><p /><button type="button" className="button small" onClick={() => void db.runs.clear()}>Clear</button></div>
        <ul className="plain">{runs.map((run) => <li key={run.id} className="line"><span>{run.name}: {run.failed ? "couldn't run. " : ""}{run.summary}</span><span className="tag">{momentLabel(run.at)}</span></li>)}</ul></section>}
      {editing && <Editor start={editing} spaces={spaces} onClose={() => setEditing(null)} />}
    </>
  );
}

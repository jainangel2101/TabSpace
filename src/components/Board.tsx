import { ArrowLeft, ArrowRight, Check, Maximize2, Play, SlidersHorizontal, Square, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { db } from "../database/db";
import { extractDomain } from "../database/defaults";
import { useLive, useNow, useStored } from "../hooks/live";
import { addWidget, boardOf, moveWidget, patchWidget, removeWidget, WIDGETS } from "../services/board";
import { isSupportedUrl, openLink } from "../services/browser";
import { finishFocus, startFocus, type FocusSession } from "../services/focus";
import { dayKey, dueLabel, noteTitle, sortTasks, updateTask } from "../services/planner";
import { getFeed, getWeather, originOf, type FeedItem } from "../services/web";
import { markTabOpened } from "../services/workspaces";
import type { BoardWidget, Note, SavedSession, SavedTab, Task, WidgetKind, Workspace, WorkspaceActivity } from "../types";
import { Favicon } from "./Favicon";
import { momentLabel, plural } from "./format";

export interface BoardData {
  space: Workspace; links: SavedTab[]; tasks: Task[]; notes: Note[]; sessions: SavedSession[]; openCount: number;
  onOpenNote: (id: string) => void; onMoment: (id: string) => void; onError: (error: unknown) => void;
}

const SIZES = ["sm", "md", "lg"] as const;

function Links({ links, empty }: { links: SavedTab[]; empty: string }) {
  if (!links.length) return <p>{empty}</p>;
  return (
    <ul>{links.slice(0, 5).map((link) => (
      <li key={link.id}><button type="button" className="row-main" title={link.url} onClick={() => { void markTabOpened(link.id); void openLink(link.url); }}>
        <Favicon src={link.favicon} domain={link.domain} /><span className="row-title">{link.customLabel || link.title}</span>
      </button></li>
    ))}</ul>
  );
}

function Clock() {
  const now = useNow(1_000 * 10);
  return <><strong className="big">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</strong><p>{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</p></>;
}

export function FocusTimer({ space, onError }: { space: Workspace; onError: (error: unknown) => void }) {
  const [focus] = useStored<FocusSession | null>("focus", null);
  const [minutes, setMinutes] = useState(25);
  const now = useNow(1_000);
  if (focus && focus.until > now.getTime()) {
    // The clock here can be a second behind the moment the session began.
    const left = Math.ceil((focus.until - Math.max(now.getTime(), focus.startedAt)) / 1000);
    return (
      <div className="focus"><strong className="big" role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</strong>
        <button type="button" className="button small" onClick={() => finishFocus().catch(onError)}><Square size={13} /> Stop</button></div>
    );
  }
  return (
    <div className="focus">
      <select aria-label="Focus for" value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
        {[10, 15, 25, 45, 60, 90].map((value) => <option key={value} value={value}>{value} minutes</option>)}
      </select>
      <button type="button" className="button small" onClick={() => startFocus(space.id, minutes).catch(onError)}><Play size={13} /> Focus</button>
    </div>
  );
}

function Goal({ space }: { space: Workspace }) {
  const today = dayKey(new Date());
  const goal = space.goal?.day === today ? space.goal : null;
  const save = (text: string, done: boolean) => db.workspaces.update(space.id, { goal: text.trim() ? { text: text.trim(), done, day: today } : undefined });
  return (
    <div className={`goal ${goal?.done ? "is-done" : ""}`}>
      {goal && <input type="checkbox" aria-label="Goal reached" checked={goal.done} onChange={(event) => void save(goal.text, event.target.checked)} />}
      <input key={`${space.id}${goal?.text ?? ""}`} className="goal-text" aria-label="Goal for today" placeholder="What would make today good?" maxLength={160} defaultValue={goal?.text ?? ""}
        onBlur={(event) => { if (event.target.value.trim() !== (goal?.text ?? "")) void save(event.target.value, false); }}
        onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
    </div>
  );
}

function Calendar({ tasks }: { tasks: Task[] }) {
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const due = new Map<string, string[]>();
  for (const task of tasks) if (task.due && !task.doneAt) due.set(task.due, [...(due.get(task.due) ?? []), task.title]);
  return (
    <div className="calendar">
      <header>
        <button type="button" className="icon-button" aria-label="Earlier month" onClick={() => setOffset(offset - 1)}><ArrowLeft size={14} /></button>
        <strong>{first.toLocaleDateString([], { month: "long", year: "numeric" })}</strong>
        <button type="button" className="icon-button" aria-label="Later month" onClick={() => setOffset(offset + 1)}><ArrowRight size={14} /></button>
      </header>
      <div className="days">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => <span key={day} className="weekday">{day}</span>)}
        {Array.from({ length: lead }, (_, index) => <span key={`lead${index}`} />)}
        {Array.from({ length: days }, (_, index) => {
          const key = dayKey(new Date(first.getFullYear(), first.getMonth(), index + 1));
          const titles = due.get(key);
          return <span key={key} className={`${key === dayKey(now) ? "is-today" : ""} ${titles ? "is-due" : ""}`} title={titles?.join(", ")} aria-label={titles ? `${index + 1}, ${plural(titles.length, "task")} due` : undefined}>{index + 1}</span>;
        })}
      </div>
    </div>
  );
}

function Checklist({ widget, space }: { widget: BoardWidget; space: Workspace }) {
  const items = (widget.text ?? "").split("\n").filter((line) => line.trim());
  const done = new Set(widget.done ?? []);
  if (!items.length) return <p>Press Arrange to write your list.</p>;
  return (
    <>
      <ul>{items.map((item, index) => (
        <li key={`${index}${item}`}><label className="row-main"><input type="checkbox" checked={done.has(item)} onChange={() => {
          const next = new Set(done);
          if (!next.delete(item)) next.add(item);
          void patchWidget(space.id, widget.id, { done: [...next] });
        }} /><span className="row-title">{item}</span></label></li>
      ))}</ul>
      {done.size > 0 && <button type="button" className="show-all" onClick={() => void patchWidget(space.id, widget.id, { done: [] })}>Start again</button>}
    </>
  );
}

function Weather({ town }: { town: string }) {
  const [state, setState] = useState<{ place: string; degrees: number; word: string } | string>("Looking outside…");
  useEffect(() => {
    let live = true;
    const read = () => getWeather(town).then((value) => live && setState(value), () => live && setState("The weather couldn't be loaded. Check the town and your connection."));
    void read();
    const timer = setInterval(read, 1_800_000);
    return () => { live = false; clearInterval(timer); };
  }, [town]);
  return typeof state === "string" ? <p>{state}</p> : <><strong className="big">{state.degrees}°C</strong><p>{state.word} in {state.place}</p></>;
}

function Feed({ url }: { url: string }) {
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [problem, setProblem] = useState("");
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const valid = isSupportedUrl(url) && URL.canParse(url);
  useEffect(() => { if (valid) void browser.permissions.contains({ origins: [originOf(url)] }).then(setAllowed, () => setAllowed(false)); }, [url]);
  useEffect(() => {
    if (allowed) getFeed(url).then((found) => { setItems(found); setProblem(""); }, (error) => setProblem(error instanceof Error ? error.message : "The feed couldn't be loaded."));
  }, [allowed, url]);
  if (!valid) return <p>That isn't a web address. Press Arrange to change it.</p>;
  if (allowed === false) return <button type="button" className="button small" onClick={() => void browser.permissions.request({ origins: [originOf(url)] }).then(setAllowed, () => setProblem("The browser refused."))}>Allow reading {extractDomain(url)}</button>;
  if (problem) return <p>{problem}</p>;
  if (!items) return <p>Loading…</p>;
  return <ul>{items.slice(0, 5).map((item) => <li key={item.url}><button type="button" className="row-main" title={item.url} onClick={() => void openLink(item.url)}><span className="row-title">{item.title}</span></button></li>)}</ul>;
}

function Activity({ space }: { space: Workspace }) {
  const rows = useLive(() => db.activity.where("workspaceId").equals(space.id).reverse().sortBy("timestamp"), [space.id], [] as WorkspaceActivity[]);
  if (!rows.length) return <p>Nothing yet.</p>;
  return <ul>{rows.slice(0, 5).map((row) => <li key={row.id} className="line"><span className="row-title">{row.summary}</span><span className="tag">{momentLabel(row.timestamp)}</span></li>)}</ul>;
}

function Content({ widget, data }: { widget: BoardWidget; data: BoardData }): ReactNode {
  const { space, links, tasks, notes, sessions } = data;
  const text = widget.text?.trim() ?? "";
  if (WIDGETS[widget.kind].asks && !text && widget.kind !== "checklist") return <p>Press Arrange to set this up.</p>;
  switch (widget.kind) {
    case "clock": return <Clock />;
    case "focus": return <FocusTimer space={space} onError={data.onError} />;
    case "goal": return <Goal space={space} />;
    case "calendar": return <Calendar tasks={tasks} />;
    case "tasks": {
      const next = sortTasks(tasks.filter((task) => !task.doneAt)).slice(0, 5);
      return next.length ? <ul>{next.map((task) => <li key={task.id}><label className="row-main"><input type="checkbox" checked={false} onChange={() => void updateTask(task.id, { doneAt: Date.now() }).catch(data.onError)} /><span className="row-title">{task.title}</span>{task.due && <span className="tag">{dueLabel(task.due)}</span>}</label></li>)}</ul> : <p>All done here.</p>;
    }
    case "notes": return notes.length ? <ul>{[...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5).map((note) => <li key={note.id}><button type="button" className="row-main" onClick={() => data.onOpenNote(note.id)}><span className="row-title">{noteTitle(note)}</span></button></li>)}</ul> : <p>Nothing written yet.</p>;
    case "starred": return <Links links={links.filter((link) => link.isFavorite)} empty="Star a link on the shelf and it shows up here." />;
    case "recent": return <Links links={links.filter((link) => link.lastOpenedAt).sort((a, b) => b.lastOpenedAt! - a.lastOpenedAt!)} empty="Links you open from the shelf show up here." />;
    case "reading": return <Links links={links.filter((link) => link.queuedAt).sort((a, b) => a.queuedAt! - b.queuedAt!)} empty="Nothing set aside to read." />;
    case "history": return sessions.length ? <ul>{sessions.slice(-5).reverse().map((session) => <li key={session.id}><button type="button" className="row-main" onClick={() => data.onMoment(session.id)}><span className="row-title">{session.name || momentLabel(session.savedAt)}</span><span className="tag">{plural(session.tabs.length, "tab")}</span></button></li>)}</ul> : <p>No snapshots yet.</p>;
    case "activity": return <Activity space={space} />;
    case "stats": return (
      <dl>
        {[[data.openCount, "open tabs"], [links.length, "kept links"], [tasks.filter((task) => !task.doneAt).length, "tasks to do"], [sessions.length, "snapshots"]].map(([count, name]) => <div key={name}><dt>{name}</dt><dd>{count}</dd></div>)}
      </dl>
    );
    case "text": return text ? <p className="own-text">{text}</p> : <p>Press Arrange to write something.</p>;
    case "checklist": return <Checklist widget={widget} space={space} />;
    case "site": return isSupportedUrl(text) ? <button type="button" className="button" title={text} onClick={() => void openLink(text)}>{extractDomain(text)}</button> : <p>That isn't a web address. Press Arrange to change it.</p>;
    case "weather": return <Weather town={text} />;
    case "feed": return <Feed url={text} />;
  }
}

const NO_HEADING = new Set<WidgetKind>(["clock", "site", "calendar", "text", "weather"]);

export function Board({ data }: { data: BoardData }) {
  const { space } = data;
  const [arranging, setArranging] = useState(false);
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => setArranging(false), [space.id]);
  const board = boardOf(space);
  const save = (job: Promise<void>) => void job.catch(data.onError);

  return (
    <section className={`board ${arranging ? "is-arranging" : ""}`} aria-label={`${space.name} dashboard`}>
      <div className="board-grid">
        {board.map((widget, index) => {
          const { name, asks, hint } = WIDGETS[widget.kind] ?? {};
          if (!name) return null;
          const editable = asks || widget.kind === "text";
          return (
            <article key={widget.id} className={`widget is-${widget.size}`} aria-label={name} draggable={arranging}
              onDragStart={(event) => { setHeld(widget.id); event.dataTransfer.setData("text/plain", name); }}
              onDragEnd={() => setHeld(null)}
              onDragOver={(event) => { if (held) event.preventDefault(); }}
              onDrop={(event) => { if (!held) return; event.preventDefault(); save(moveWidget(space.id, held, index)); setHeld(null); }}
            >
              {(arranging || !NO_HEADING.has(widget.kind)) && <h3>{name}</h3>}
              {arranging ? (
                <>
                  {editable && (
                    <label className="widget-text">
                      <textarea rows={asks && widget.kind !== "checklist" ? 1 : 3} aria-label={`${name}: ${asks ?? "text"}`} placeholder={asks ?? "Write anything"} maxLength={2_000} defaultValue={widget.text} onBlur={(event) => {
                        let value = event.target.value;
                        if ((widget.kind === "site" || widget.kind === "feed") && value.trim() && !/^[a-z]+:/i.test(value.trim())) value = `https://${value.trim()}`;
                        if (value !== (widget.text ?? "")) save(patchWidget(space.id, widget.id, { text: value }));
                      }} />
                      {hint && <small>{hint}</small>}
                    </label>
                  )}
                  <div className="widget-tools">
                    <button type="button" className="icon-button" disabled={!index} aria-label={`Move ${name} earlier`} title="Move earlier" onClick={() => save(moveWidget(space.id, widget.id, index - 1))}><ArrowLeft size={15} /></button>
                    <button type="button" className="icon-button" disabled={index === board.length - 1} aria-label={`Move ${name} later`} title="Move later" onClick={() => save(moveWidget(space.id, widget.id, index + 1))}><ArrowRight size={15} /></button>
                    <button type="button" className="icon-button" aria-label={`Resize ${name}`} title="Change size" onClick={() => save(patchWidget(space.id, widget.id, { size: SIZES[(SIZES.indexOf(widget.size) + 1) % 3] }))}><Maximize2 size={14} /></button>
                    <button type="button" className="icon-button" aria-label={`Remove ${name}`} title="Remove" onClick={() => save(removeWidget(space.id, widget.id))}><X size={15} /></button>
                  </div>
                </>
              ) : <Content widget={widget} data={data} />}
            </article>
          );
        })}
      </div>
      <div className="board-foot">
        {arranging && (
          <select aria-label="Add a widget" value="" onChange={(event) => save(addWidget(space.id, event.target.value as WidgetKind))}>
            <option value="" disabled>Add a widget</option>
            {(Object.keys(WIDGETS) as WidgetKind[]).map((kind) => <option key={kind} value={kind}>{WIDGETS[kind].name}</option>)}
          </select>
        )}
        <button type="button" className="button small" aria-pressed={arranging} onClick={() => setArranging(!arranging)}>{arranging ? <><Check size={14} /> Done</> : <><SlidersHorizontal size={14} /> {board.length ? "Arrange" : "Add widgets"}</>}</button>
      </div>
    </section>
  );
}

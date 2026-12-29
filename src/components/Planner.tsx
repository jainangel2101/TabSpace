import { CalendarDays, Check, ExternalLink, Flag, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { extractDomain } from "../database/defaults";
import { openLink } from "../services/browser";
import {
  addNote, addTask, dayKey, discardIfEmpty, dueLabel, holdDraft, isDue, linksIn, noteTitle, parseTask, saveNote, sortTasks, updateTask,
} from "../services/planner";
import { markTabOpened, setQueued } from "../services/workspaces";
import type { Note, SavedTab, Task, Workspace } from "../types";
import { dropTarget } from "./drag";
import { Favicon } from "./Favicon";
import { plural } from "./format";
import { WorkspaceIcon } from "./WorkspaceIcon";

type OnError = (error: unknown) => void;

function TaskRow({ task, onRemove }: { task: Task; onRemove: (task: Task) => void }) {
  const [editing, setEditing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const late = isDue(task) && task.due! < dayKey(new Date());
  return (
    <li className={`row task ${task.doneAt ? "is-done" : ""}`}>
      <input
        type="checkbox"
        checked={Boolean(task.doneAt)}
        aria-label={`${task.title}, done`}
        onChange={(event) => void updateTask(task.id, { doneAt: event.target.checked ? Date.now() : null })}
      />
      {editing ? (
        <input
          className="task-edit"
          autoFocus
          aria-label="Task"
          defaultValue={task.title}
          maxLength={300}
          onBlur={(event) => { setEditing(false); void updateTask(task.id, { title: event.target.value.trim() }); }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") { event.currentTarget.value = task.title; event.currentTarget.blur(); }
          }}
        />
      ) : (
        <button type="button" className="task-title" title="Edit" onClick={() => setEditing(true)}>{task.title}</button>
      )}
      {task.url && (
        <button type="button" className="icon-button is-on" aria-label={`Open page for ${task.title}`} title={task.url} onClick={() => void openLink(task.url!)}>
          <ExternalLink size={15} />
        </button>
      )}
      <span className="due">
        <button type="button" className={`due-button ${task.due ? "" : "is-empty"} ${late ? "is-late" : ""}`} aria-label={task.due ? `Due ${dueLabel(task.due)}. Change day` : `Set a day for ${task.title}`} title="Set a day" onClick={() => picker.current?.showPicker()}>
          {task.due ? (late ? `Late, ${dueLabel(task.due)}` : dueLabel(task.due)) : <CalendarDays size={15} />}
        </button>
        <input ref={picker} type="date" tabIndex={-1} aria-hidden="true" value={task.due ?? ""} onChange={(event) => void updateTask(task.id, { due: event.target.value || null })} />
      </span>
      <button type="button" className={`icon-button ${task.important ? "is-on" : ""}`} aria-pressed={task.important} aria-label={`Important: ${task.title}`} title="Important" onClick={() => void updateTask(task.id, { important: !task.important })}>
        <Flag size={15} fill={task.important ? "currentColor" : "none"} />
      </button>
      <button type="button" className="icon-button" aria-label={`Delete ${task.title}`} title="Delete" onClick={() => onRemove(task)}>
        <Trash2 size={15} />
      </button>
    </li>
  );
}

export function TaskField({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  const draft = parseTask(text);
  const hint = [draft.due && `Due ${dueLabel(draft.due).toLowerCase()}`, draft.important && "important"].filter(Boolean).join(", ");
  return (
    <form className="task-field" onSubmit={(event) => { event.preventDefault(); if (draft.title) { onAdd(text); setText(""); } }}>
      <Plus size={16} aria-hidden="true" />
      <input value={text} maxLength={320} aria-label="Add a task" placeholder="Add a task, like: finish essay by friday !" onChange={(event) => setText(event.target.value)} />
      <span role="status">{hint}</span>
    </form>
  );
}

function NoteCard({ note, open, onOpen, onRemove }: { note: Note; open: boolean; onOpen: (id: string | null) => void; onRemove: (note: Note) => void }) {
  const [body, setBody] = useState(note.body);
  const field = useRef<HTMLTextAreaElement>(null);
  const latest = useRef({ body, saved: note.body });
  latest.current.body = body;

  const flush = () => {
    if (latest.current.body === latest.current.saved) return;
    latest.current.saved = latest.current.body;
    void saveNote(note.id, latest.current.body);
  };
  // Take changes made elsewhere, unless there is unsaved typing here.
  useEffect(() => {
    if (latest.current.body === latest.current.saved) setBody(note.body);
    latest.current.saved = note.body;
  }, [note.body]);
  useEffect(() => {
    const timer = setTimeout(flush, 400);
    return () => clearTimeout(timer);
  }, [body]);
  useEffect(() => {
    const leave = () => {
      if (latest.current.body !== latest.current.saved) holdDraft(note.id, latest.current.body);
      flush();
    };
    addEventListener("pagehide", leave);
    return () => { removeEventListener("pagehide", leave); flush(); };
  }, []);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);

  const links = linksIn(body);
  return (
    <article className={`note ${open ? "is-open" : ""}`}>
      {open ? (
        <textarea
          ref={field}
          aria-label="Note"
          value={body}
          maxLength={100_000}
          placeholder="Write anything. It saves as you type."
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Escape") onOpen(null); }}
        />
      ) : (
        <button type="button" className="note-peek" onClick={() => onOpen(note.id)}>
          <strong>{noteTitle({ body })}</strong>
          <span>{body.trim().split("\n").slice(1).join("\n").trim()}</span>
        </button>
      )}
      <footer>
        {links.slice(0, 4).map((url) => (
          <button key={url} type="button" className="note-link" title={url} onClick={() => void openLink(url)}>{extractDomain(url)}</button>
        ))}
        {open && <button type="button" className="button small" onClick={() => onOpen(null)}>Done</button>}
        <button type="button" className="icon-button" aria-label={`Delete note ${noteTitle({ body })}`} title="Delete" onClick={() => { flush(); onRemove({ ...note, body }); }}><Trash2 size={15} /></button>
      </footer>
    </article>
  );
}

interface PlannerProps {
  space: Workspace;
  tasks: Task[];
  notes: Note[];
  openNoteId: string | null;
  onOpenNote: (id: string | null) => void;
  onRemoveTask: (task: Task) => void;
  onRemoveNote: (note: Note) => void;
  onError: OnError;
}

export function Planner({ space, tasks, notes, openNoteId, onOpenNote, onRemoveTask, onRemoveNote, onError }: PlannerProps) {
  const sorted = sortTasks(tasks);
  const todo = sorted.filter((task) => !task.doneAt);
  const done = sorted.filter((task) => task.doneAt);

  function openNote(id: string | null) {
    // Leaving an empty note behind would only be clutter.
    const leaving = notes.find((note) => note.id === openNoteId);
    onOpenNote(id);
    if (leaving && leaving.id !== id && !leaving.body.trim()) {
      setTimeout(() => void discardIfEmpty(leaving.id), 600);
    }
  }

  return (
    <div className="planner">
      <section aria-labelledby="tasks-title" className="tasks" {...dropTarget((item) => addTask(space.id, { title: item.title, due: null, important: false, url: item.url }).catch(onError))}>
        <div className="section-head"><h2 id="tasks-title">Tasks</h2><p>{todo.length ? `${todo.length} to do` : "Drop a tab here to come back to it."}</p></div>
        <TaskField onAdd={(text) => addTask(space.id, parseTask(text)).catch(onError)} />
        <ul>{todo.map((task) => <TaskRow key={task.id} task={task} onRemove={onRemoveTask} />)}</ul>
        {done.length > 0 && (
          <details>
            <summary>{plural(done.length, "finished task")}</summary>
            <ul>{done.map((task) => <TaskRow key={task.id} task={task} onRemove={onRemoveTask} />)}</ul>
          </details>
        )}
      </section>
      <section aria-labelledby="notes-title" className="notes">
        <div className="section-head">
          <h2 id="notes-title">Notes</h2><p />
          <button type="button" className="button small" onClick={() => addNote(space.id).then((note) => openNote(note.id), onError)}><Plus size={15} /> New note</button>
        </div>
        <div className="note-grid">
          {[...notes].sort((a, b) => b.createdAt - a.createdAt).map((note) => (
            <NoteCard key={note.id} note={note} open={note.id === openNoteId} onOpen={openNote} onRemove={onRemoveNote} />
          ))}
        </div>
        {!notes.length && <p className="folder-empty">Nothing written yet.</p>}
      </section>
    </div>
  );
}


function ReminderSwitch({ onError }: { onError: OnError }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    void Promise.all([browser.storage.local.get("taskReminders"), browser.permissions.contains({ permissions: ["notifications"] })])
      .then(([saved, allowed]) => setOn(Boolean(saved.taskReminders) && allowed));
  }, []);
  return (
    <label className="reminder">
      <input type="checkbox" checked={on} onChange={async (event) => {
        const wanted = event.target.checked;
        try {
          if (wanted && !(await browser.permissions.request({ permissions: ["notifications"] }))) throw new Error("Reminders need permission to show notifications.");
          await browser.storage.local.set({ taskReminders: wanted });
          setOn(wanted);
        } catch (error) { onError(error); }
      }} />
      Remind me each morning
    </label>
  );
}

/** What's due today or earlier, space by space, then everything set aside to read. */
export function Today({ spaces, tasks, queue, onSelect, onRemoveTask, onError }: { spaces: Workspace[]; tasks: Task[]; queue: SavedTab[]; onSelect: (id: string) => void; onRemoveTask: (task: Task) => void; onError: OnError }) {
  const due = sortTasks(tasks.filter((task) => isDue(task)));
  const doneToday = tasks.filter((task) => task.doneAt && dayKey(new Date(task.doneAt)) === dayKey(new Date())).length;
  const groups = spaces.map((space) => ({ space, tasks: due.filter((task) => task.workspaceId === space.id) })).filter((group) => group.tasks.length);
  return (
    <>
      <section className="title">
        <div>
          <h1>Today</h1>
          <p>{due.length ? `${plural(due.length, "task")} due` : "Nothing due"}{doneToday ? `, ${doneToday} finished today` : ""}</p>
        </div>
        <ReminderSwitch onError={onError} />
      </section>
      <div className="today">
        {groups.map(({ space, tasks: mine }) => (
          <section key={space.id} style={{ "--own": space.color } as React.CSSProperties}>
            <button type="button" className="dock-tab" onClick={() => onSelect(space.id)}><WorkspaceIcon name={space.icon} size={16} /> {space.name}</button>
            <ul>{mine.map((task) => <TaskRow key={task.id} task={task} onRemove={onRemoveTask} />)}</ul>
          </section>
        ))}
        {!groups.length && <p className="hint">Give a task a day in any space and it shows up here when the day comes.</p>}
        <section className="queue" aria-labelledby="queue-title">
          <div className="section-head"><h2 id="queue-title">Read later</h2><p>{queue.length ? `${plural(queue.length, "page")}, oldest first` : "Press the clock on any tab or kept link to set it aside."}</p></div>
          <ul>
            {queue.slice(0, 50).map((link) => (
              <li key={link.id} className="row">
                <button type="button" className="row-main" title={link.url} onClick={() => { void markTabOpened(link.id); void openLink(link.url); }}>
                  <Favicon src={link.favicon} domain={link.domain} />
                  <span className="row-title">{link.customLabel || link.title}</span>
                  <span className="tag">{spaces.find((space) => space.id === link.workspaceId)?.name}</span>
                </button>
                <button type="button" className="icon-button is-on" aria-label={`Mark ${link.title} as read`} title="Mark as read. It stays on the shelf." onClick={() => void setQueued(link.id, false)}><Check size={16} /></button>
              </li>
            ))}
          </ul>
          {queue.length > 50 && <p className="folder-empty">{queue.length - 50} more appear as you finish these.</p>}
        </section>
      </div>
    </>
  );
}

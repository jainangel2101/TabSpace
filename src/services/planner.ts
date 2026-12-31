import { db } from "../database/db";
import type { Note, Task, Workspace } from "../types";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Calendar day in the person's own time zone, as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export function dueLabel(due: string, now = new Date()): string {
  if (due === dayKey(now)) return "Today";
  if (due === dayKey(addDays(now, 1))) return "Tomorrow";
  if (due === dayKey(addDays(now, -1))) return "Yesterday";
  const [year, month, day] = due.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const soon = due > dayKey(now) && due < dayKey(addDays(now, 7));
  if (soon) return date.toLocaleDateString([], { weekday: "long" });
  return date.toLocaleDateString([], { day: "numeric", month: "short", year: year === now.getFullYear() ? undefined : "numeric" });
}

export interface TaskDraft { title: string; due: string | null; important: boolean }

/** Reads "finish essay by friday !" as a title, a day and a flag. Only looks at the end. */
export function parseTask(text: string, now = new Date()): TaskDraft {
  let title = text.trim().replace(/\s+/g, " ");
  let important = false;
  const flag = /\s*!+$/;
  const takeFlag = () => {
    // "Call mum!" is just punctuation. A flag stands on its own.
    if (/\s!+$/.test(title)) { important = true; title = title.replace(flag, ""); }
  };
  takeFlag();
  let due: string | null = null;
  const match = title.match(new RegExp(`^(.+?)(?: (?:by|on|due))? (today|tomorrow|${WEEKDAYS.join("|")}|in (\\d{1,3}) days?)$`, "i"));
  if (match) {
    const word = match[2].toLowerCase();
    const weekday = WEEKDAYS.indexOf(word);
    const ahead = match[3] ? Number(match[3])
      : word === "today" ? 0
        : word === "tomorrow" ? 1
          : (weekday - now.getDay() + 7) % 7 || 7;
    due = dayKey(addDays(now, ahead));
    title = match[1];
    takeFlag();
  }
  return { title, due, important };
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) =>
    Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt))
    || (b.doneAt ?? 0) - (a.doneAt ?? 0)
    || (a.due ?? "9999").localeCompare(b.due ?? "9999")
    || Number(b.important) - Number(a.important)
    || a.createdAt - b.createdAt);
}

export const isDue = (task: Task, today = dayKey(new Date())) => !task.doneAt && Boolean(task.due) && task.due! <= today;

async function requireSpace(workspaceId: string) {
  if (!(await db.workspaces.get(workspaceId))) throw new Error("That space no longer exists.");
}

export async function addTask(workspaceId: string, draft: TaskDraft & { url?: string }): Promise<Task> {
  const title = draft.title.trim().slice(0, 300);
  if (!title) throw new Error("A task needs a few words.");
  const now = Date.now();
  const task: Task = {
    id: crypto.randomUUID(), workspaceId, title, due: draft.due, important: draft.important,
    url: draft.url, doneAt: null, createdAt: now, updatedAt: now,
  };
  return db.transaction("rw", db.tasks, db.workspaces, async () => {
    await requireSpace(workspaceId);
    await db.tasks.add(task);
    return task;
  });
}

export async function updateTask(id: string, patch: Partial<Pick<Task, "title" | "due" | "important" | "doneAt" | "startedAt" | "repeat" | "steps">>): Promise<void> {
  if (patch.title !== undefined && !patch.title.trim()) return;
  await db.transaction("rw", db.tasks, async () => {
    const task = await db.tasks.get(id);
    if (!task) return;
    const now = Date.now();
    if (patch.doneAt && !task.doneAt && task.repeat) {
      // The next one takes over the repeat, so finishing twice can't make two.
      await db.tasks.add({
        ...task, id: crypto.randomUUID(), due: nextDue(task.due, task.repeat, new Date(patch.doneAt)), doneAt: null, startedAt: null,
        steps: task.steps?.map((step) => ({ ...step, done: false })), createdAt: now, updatedAt: now,
      });
      await db.tasks.update(id, { repeat: null });
    }
    await db.tasks.update(id, { ...patch, updatedAt: now });
  });
}

/** The first repeat after today, counted from the day the task was due. */
export function nextDue(due: string | null, repeat: NonNullable<Task["repeat"]>, now = new Date()): string {
  const today = dayKey(now);
  const [year, month, day] = (due ?? today).split("-").map(Number);
  for (let step = 1; ; step += 1) {
    // Day 0 of the following month is the last day of this one: 31 January repeats on 28 February.
    const date = repeat === "monthly"
      ? new Date(year, month - 1 + step, Math.min(day, new Date(year, month + step, 0).getDate()))
      : new Date(year, month - 1, day + step * (repeat === "weekly" ? 7 : 1));
    if (dayKey(date) > today) return dayKey(date);
  }
}

export const tagsIn = (body: string) =>
  [...new Set([...body.matchAll(/(?:^|\s)#([\p{L}\p{N}][\p{L}\p{N}_-]*)/gu)].map((match) => match[1].toLowerCase()))];

export async function addNote(workspaceId: string, body = ""): Promise<Note> {
  const now = Date.now();
  const note: Note = { id: crypto.randomUUID(), workspaceId, body, createdAt: now, updatedAt: now };
  return db.transaction("rw", db.notes, db.workspaces, async () => {
    await requireSpace(workspaceId);
    await db.notes.add(note);
    return note;
  });
}

/** Only ever updates, so a late save can't bring back a deleted note. */
export async function saveNote(id: string, body: string): Promise<void> {
  await db.notes.update(id, { body, updatedAt: Date.now() });
}

export const noteTitle = (note: Pick<Note, "body">) =>
  note.body.split("\n").map((line) => line.replace(/^#+\s*/, "").trim()).find(Boolean)?.slice(0, 120) ?? "Empty note";

export const linksIn = (body: string) =>
  [...new Set((body.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? []).map((url) => url.replace(/[.,;:!?]+$/, "")))];

export async function discardIfEmpty(id: string): Promise<void> {
  await db.notes.where("id").equals(id).filter((note) => !note.body.trim()).delete();
}

const DRAFT = "note-draft:";

/** A closing page may not finish a database write, but this finishes before it returns. */
export function holdDraft(id: string, body: string, storage: Storage = localStorage): void {
  try {
    storage.setItem(DRAFT + id, JSON.stringify({ body, at: Date.now() }));
  } catch { /* Full or blocked storage: the normal save is still under way. */ }
}

/** Finishes saves that a closing page left behind, unless the note has changed since. */
export async function recoverDrafts(storage: Storage = localStorage): Promise<void> {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)!).filter((key) => key.startsWith(DRAFT));
  for (const key of keys) {
    const text = storage.getItem(key);
    if (!text) continue;
    const { body, at } = JSON.parse(text) as { body: string; at: number };
    await db.notes.where("id").equals(key.slice(DRAFT.length))
      .filter((note) => note.updatedAt < at && note.body !== body)
      .modify({ body, updatedAt: at });
    storage.removeItem(key);
  }
}

/** One reminder a day, from nine in the morning, and only when something is due. */
export function dueReminder(
  tasks: Task[], spaces: Workspace[], lastDay: string | undefined, now = new Date(),
): { day: string; title: string; message: string } | null {
  const day = dayKey(now);
  if (lastDay === day || now.getHours() < 9) return null;
  const open = new Set(spaces.filter((space) => !space.isPrivate && !space.isArchived).map((space) => space.id));
  const due = sortTasks(tasks.filter((task) => isDue(task, day) && open.has(task.workspaceId)));
  if (!due.length) return null;
  const more = due.length > 3 ? ` and ${due.length - 3} more` : "";
  return { day, title: due.length === 1 ? "1 task due" : `${due.length} tasks due`, message: due.slice(0, 3).map((task) => task.title).join(", ") + more };
}

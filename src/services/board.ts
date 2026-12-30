import { db } from "../database/db";
import type { BoardWidget, WidgetKind, Workspace } from "../types";

export const WIDGETS: Record<WidgetKind, { name: string; size: BoardWidget["size"]; asks?: string; hint?: string }> = {
  clock: { name: "Clock", size: "sm" },
  goal: { name: "Goal for today", size: "md" },
  focus: { name: "Focus timer", size: "sm" },
  calendar: { name: "Calendar", size: "md" },
  tasks: { name: "Next tasks", size: "md" },
  notes: { name: "Latest notes", size: "md" },
  starred: { name: "Starred links", size: "md" },
  recent: { name: "Recently opened links", size: "md" },
  reading: { name: "Read later", size: "md" },
  history: { name: "Recent snapshots", size: "md" },
  activity: { name: "Activity", size: "md" },
  stats: { name: "In numbers", size: "md" },
  text: { name: "Your own text", size: "md" },
  checklist: { name: "Checklist", size: "md", asks: "One item per line" },
  site: { name: "Website button", size: "sm", asks: "https://" },
  weather: { name: "Weather", size: "sm", asks: "Your town", hint: "Sends only the town's name and position to open-meteo.com." },
  feed: { name: "News feed", size: "md", asks: "Feed address (RSS or Atom)", hint: "Your browser will ask before TabSpace reads that site." },
};

export const DEFAULT_BOARD: BoardWidget[] = [
  { id: "clock", kind: "clock", size: "sm" },
  { id: "focus", kind: "focus", size: "sm" },
  { id: "goal", kind: "goal", size: "md" },
];

export const boardOf = (space: Workspace): BoardWidget[] => space.board ?? DEFAULT_BOARD;

/** Edits run against the stored board, so quick changes never overwrite each other. */
export async function editBoard(spaceId: string, change: (board: BoardWidget[]) => BoardWidget[]): Promise<void> {
  await db.transaction("rw", db.workspaces, async () => {
    const space = await db.workspaces.get(spaceId);
    if (space) await db.workspaces.update(spaceId, { board: change(boardOf(space).map((widget) => ({ ...widget }))) });
  });
}

export const addWidget = (spaceId: string, kind: WidgetKind) =>
  editBoard(spaceId, (board) => [...board, { id: crypto.randomUUID(), kind, size: WIDGETS[kind].size }]);

export const removeWidget = (spaceId: string, id: string) => editBoard(spaceId, (board) => board.filter((widget) => widget.id !== id));

export const patchWidget = (spaceId: string, id: string, patch: Partial<Omit<BoardWidget, "id" | "kind">>) =>
  editBoard(spaceId, (board) => board.map((widget) => (widget.id === id ? { ...widget, ...patch } : widget)));

export const moveWidget = (spaceId: string, id: string, to: number) => editBoard(spaceId, (board) => {
  const from = board.findIndex((widget) => widget.id === id);
  if (from < 0) return board;
  const [widget] = board.splice(from, 1);
  board.splice(Math.max(0, Math.min(to, board.length)), 0, widget);
  return board;
});

import { db } from "../database/db";
import { extractDomain } from "../database/defaults";
import type { SavedSession, SessionTabEntry, SessionTrigger } from "../types";
import type { OpenTab, OpenWindow } from "./browser";
import { excludedSites, isExcluded } from "./rules";

export const KEEP_AUTO = 60;
export const KEEP_PRE_RESTORE = 10;
const MAX_INLINE_ICON = 2048;

const signature = (tabs: Array<Pick<SessionTabEntry, "windowIndex" | "url" | "pinned">>) =>
  JSON.stringify(tabs.map((tab) => [tab.windowIndex, tab.url, tab.pinned]));

export function toEntries(windows: OpenWindow[]): SessionTabEntry[] {
  return windows
    .filter((win) => win.tabs.length)
    .flatMap((win, windowIndex) => win.tabs.map((tab) => ({ tab, windowIndex })))
    .map(({ tab, windowIndex }, position) => ({
      id: crypto.randomUUID(),
      title: tab.title,
      url: tab.url,
      domain: extractDomain(tab.url),
      // Inline icons repeat in every snapshot, so large ones are left out.
      favicon: tab.favicon && tab.favicon.length <= MAX_INLINE_ICON ? tab.favicon : undefined,
      position,
      pinned: tab.pinned,
      windowIndex,
    }));
}

/** Old automatic snapshots to delete. Manual and named ones are never chosen. */
export function selectExpired(sessions: SavedSession[]): string[] {
  const oldestBeyond = (trigger: SessionTrigger, keep: number) =>
    sessions
      .filter((session) => session.trigger === trigger && !session.name)
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(keep)
      .map((session) => session.id);
  return [...oldestBeyond("auto", KEEP_AUTO), ...oldestBeyond("pre-restore", KEEP_PRE_RESTORE)];
}

export async function listSessions(workspaceId: string): Promise<SavedSession[]> {
  return db.sessions.where("workspaceId").equals(workspaceId).sortBy("savedAt");
}

/** Records the given windows. Returns null when there is nothing new to record. */
export async function captureSnapshot(
  workspaceId: string,
  windows: OpenWindow[],
  trigger: SessionTrigger,
): Promise<SavedSession | null> {
  const excluded = await excludedSites();
  const tabs = toEntries(windows).filter((tab) => !isExcluded(tab.url, excluded));
  if (!tabs.length) return null;
  return db.transaction("rw", db.sessions, async () => {
    const history = await listSessions(workspaceId);
    const latest = history[history.length - 1];
    if (trigger !== "manual" && latest && signature(latest.tabs) === signature(tabs)) return null;
    const session: SavedSession = {
      id: crypto.randomUUID(),
      workspaceId,
      trigger,
      tabs,
      windowCount: new Set(tabs.map((tab) => tab.windowIndex)).size,
      pinnedCount: tabs.filter((tab) => tab.pinned).length,
      savedAt: Date.now(),
    };
    await db.sessions.add(session);
    await db.sessions.bulkDelete(selectExpired([...history, session]));
    return session;
  });
}

export interface SessionDiff<T extends { url: string } = OpenTab> {
  /** Ids of snapshot tabs that are no longer open. */
  closedSince: Set<string>;
  openedSince: T[];
}

/** Compares a snapshot with what is open now, counting repeated URLs correctly. */
export function diffWithNow<T extends { url: string }>(session: SavedSession, open: T[]): SessionDiff<T> {
  const remaining = new Map<string, T[]>();
  for (const tab of open) remaining.set(tab.url, [...(remaining.get(tab.url) ?? []), tab]);
  const closedSince = new Set<string>();
  for (const tab of session.tabs) {
    if (!remaining.get(tab.url)?.shift()) closedSince.add(tab.id);
  }
  return { closedSince, openedSince: [...remaining.values()].flat() };
}

export function groupByWindow(tabs: SessionTabEntry[]): SessionTabEntry[][] {
  const groups = new Map<number, SessionTabEntry[]>();
  for (const tab of [...tabs].sort((a, b) => a.position - b.position)) {
    groups.set(tab.windowIndex, [...(groups.get(tab.windowIndex) ?? []), tab]);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([, group]) => group);
}

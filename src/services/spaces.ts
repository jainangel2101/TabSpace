/**
 * Which browser windows belong to which space. Window ids only live as long as
 * the browser session, so ownership lives in session storage and is rebuilt
 * after a restart by comparing windows with each space's last snapshot.
 *
 * Everything that changes state here runs in the background, one at a time.
 */
import { db } from "../database/db";
import type { SavedSession, Workspace } from "../types";
import {
  getOpenWindows, isSupportedUrl, minimizeWindow, moveTab, openTabsIn, openWindow, showWindow, wasJustPlaced,
  type OpenWindow,
} from "./browser";
import { afterKeeping, runAutomations } from "./automations";
import { matchRule } from "./rules";
import { captureSnapshot, groupByWindow, listSessions } from "./sessions";
import { readLater, saveTabs } from "./workspaces";

export interface SpaceState {
  current: string | null;
  windows: Record<string, string>;
}

export type SpaceCommand =
  | { type: "enter"; spaceId: string }
  | { type: "assign"; spaceId: string; windowId: number }
  | { type: "snapshot"; spaceId: string }
  | { type: "reopen"; sessionId: string; entryIds: string[] }
  | { type: "quick-capture"; spaceId?: string; windowId?: number; later?: boolean };

const KEY = "spaceState";
const EMPTY: SpaceState = { current: null, windows: {} };

interface Area {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}
const session = () => (browser.storage as unknown as { session: Area }).session;

export async function getSpaceState(): Promise<SpaceState> {
  return ((await session().get(KEY))[KEY] as SpaceState | undefined) ?? EMPTY;
}

async function setSpaceState(state: SpaceState): Promise<void> {
  await session().set({ [KEY]: state });
}

/** After any restart of the browser or extension, ownership has to be rebuilt once. */
export async function reconnectIfNeeded(): Promise<void> {
  if (!(await session().get(KEY))[KEY]) await reconnectWindows();
}

export function onSpaceStateChanged(listener: (state: SpaceState) => void): () => void {
  const handler = (changes: Record<string, { newValue?: unknown }>) => {
    if (changes[KEY]) listener((changes[KEY].newValue as SpaceState | undefined) ?? EMPTY);
  };
  browser.storage.onChanged.addListener(handler);
  return () => browser.storage.onChanged.removeListener(handler);
}

export const windowsOf = (spaceId: string, windows: OpenWindow[], state: SpaceState) =>
  windows.filter((win) => state.windows[win.id] === spaceId);

export async function assignWindow(windowId: number, spaceId: string): Promise<void> {
  const state = await getSpaceState();
  await setSpaceState({ current: spaceId, windows: { ...state.windows, [windowId]: spaceId } });
}

export async function adoptNewWindow(windowId: number): Promise<void> {
  const state = await getSpaceState();
  if (!state.current || state.windows[windowId]) return;
  await setSpaceState({ ...state, windows: { ...state.windows, [windowId]: state.current } });
}

export async function forgetWindow(windowId: number): Promise<void> {
  const state = await getSpaceState();
  const { [windowId]: _closed, ...windows } = state.windows;
  await setSpaceState({ ...state, windows });
}

/** The space whose last snapshot clearly describes this window, if any. */
export function matchWindow(win: OpenWindow, latest: SavedSession[]): string | null {
  let best: { spaceId: string; score: number } | null = null;
  for (const snapshot of latest) {
    for (const group of groupByWindow(snapshot.tabs)) {
      const urls = new Set(group.map((tab) => tab.url));
      const matched = win.tabs.filter((tab) => urls.has(tab.url)).length;
      const score = matched / Math.max(win.tabs.length, group.length, 1);
      if (score >= 0.6 && score > (best?.score ?? 0)) best = { spaceId: snapshot.workspaceId, score };
    }
  }
  return best?.spaceId ?? null;
}

export async function reconnectWindows(): Promise<void> {
  const [state, windows, spaces] = await Promise.all([
    getSpaceState(), getOpenWindows(), db.workspaces.toArray(),
  ]);
  const latest = (await Promise.all(spaces.map((space) => listSessions(space.id))))
    .flatMap((history) => history.slice(-1));
  const next: SpaceState = { current: state.current, windows: { ...state.windows } };
  for (const win of windows) {
    const spaceId = next.windows[win.id] ?? matchWindow(win, latest);
    if (!spaceId) continue;
    next.windows[win.id] = spaceId;
    if (win.focused || !next.current) next.current = spaceId;
  }
  await setSpaceState(next);
}

async function requireSpace(id: string): Promise<Workspace> {
  const space = await db.workspaces.get(id);
  if (!space) throw new Error("That space no longer exists.");
  return space;
}

async function openAsWindows(spaceId: string, groups: Array<Array<{ url: string; pinned?: boolean }>>) {
  let opened = 0;
  for (const group of groups) {
    const win = await openWindow(group);
    await assignWindow(win.id, spaceId);
    opened += win.opened;
  }
  return opened;
}

/** Brings a space's windows forward and tucks other spaces away. Closes nothing. */
async function enterSpace(spaceId: string): Promise<{ opened: number }> {
  const space = await requireSpace(spaceId);
  const [state, windows] = await Promise.all([getSpaceState(), getOpenWindows()]);

  if (state.current && state.current !== spaceId) {
    const leaving = await db.workspaces.get(state.current);
    if (leaving && !leaving.isPrivate) {
      await captureSnapshot(leaving.id, windowsOf(leaving.id, windows, state), "auto");
    }
  }

  await setSpaceState({ ...state, current: spaceId });
  const mine = windowsOf(spaceId, windows, state);
  let opened = 0;
  if (mine.length) {
    for (const win of mine) await showWindow(win.id);
  } else {
    const { startupBehavior, defaultUrls } = space.behavior;
    const last = startupBehavior === "restore-last" ? (await listSessions(spaceId)).pop() : undefined;
    const launch = defaultUrls.filter(isSupportedUrl).map((url) => ({ url }));
    const groups = last
      ? groupByWindow(last.tabs)
      : [startupBehavior === "do-nothing" ? [] : launch];
    opened = await openAsWindows(spaceId, groups);
  }
  for (const win of windows) {
    const owner = state.windows[win.id];
    if (owner && owner !== spaceId && !win.minimized) await minimizeWindow(win.id);
  }
  // Minimising can move focus, so the space being entered gets it last.
  const { windows: owners } = await getSpaceState();
  const front = (await getOpenWindows()).filter((win) => owners[win.id] === spaceId).pop();
  if (front) await showWindow(front.id);
  await db.workspaces.update(spaceId, { lastAccessedAt: Date.now() });
  if (state.current !== spaceId) await runAutomations({ trigger: "space-entered", spaceId, windowId: front?.id });
  return { opened };
}

async function takeSnapshot(spaceId: string): Promise<{ tabs: number }> {
  await requireSpace(spaceId);
  const [state, windows] = await Promise.all([getSpaceState(), getOpenWindows()]);
  const saved = await captureSnapshot(spaceId, windowsOf(spaceId, windows, state), "manual");
  return { tabs: saved?.tabs.length ?? 0 };
}

/** Reopens tabs from a snapshot next to whatever is open, after recording that first. */
async function reopen(sessionId: string, entryIds: string[]): Promise<{ opened: number }> {
  const snapshot = await db.sessions.get(sessionId);
  if (!snapshot) throw new Error("That snapshot no longer exists.");
  const chosen = snapshot.tabs.filter((tab) => entryIds.includes(tab.id));
  const [state, windows] = await Promise.all([getSpaceState(), getOpenWindows()]);
  const mine = windowsOf(snapshot.workspaceId, windows, state);
  if (!mine.length) {
    await setSpaceState({ ...state, current: snapshot.workspaceId });
    return { opened: await openAsWindows(snapshot.workspaceId, groupByWindow(chosen)) };
  }
  await captureSnapshot(snapshot.workspaceId, mine, "pre-restore");
  const target = mine.find((win) => win.focused) ?? mine[0];
  return { opened: await openTabsIn(target.id, chosen) };
}

async function quickCapture(
  asked: ReturnType<typeof browser.tabs.query>,
  spaceId?: string,
  later = false,
): Promise<{ added: number; space: string }> {
  const [tab] = await asked;
  if (!tab || tab.incognito || !isSupportedUrl(tab.url)) {
    throw new Error("This page can't be kept. TabSpace only keeps web pages and local files.");
  }
  const state = await getSpaceState();
  const rule = matchRule(tab.url, await db.rules.toArray());
  const wanted = spaceId ?? rule?.workspaceId ?? state.windows[tab.windowId ?? -1] ?? state.current;
  const spaces = (await db.workspaces.toArray())
    .filter((space) => !space.isArchived)
    .sort((a, b) => b.lastAccessedAt - a.lastAccessedAt);
  // A rule can point at an archived space, so fall back to where the person is.
  const target = spaces.find((space) => space.id === wanted)
    ?? spaces.find((space) => space.id === (state.windows[tab.windowId ?? -1] ?? state.current)) ?? spaces[0];
  if (!target) throw new Error("Create a space first, then keep pages in it.");
  const link = { title: tab.title ?? tab.url, url: tab.url, favicon: tab.favIconUrl, pinned: false };
  const folder = rule?.workspaceId === target.id ? rule.collectionId : null;
  if (later) {
    await readLater(target.id, link, folder);
    return { added: 1, space: target.name };
  }
  const { added, ids } = await saveTabs(target.id, [link], folder);
  await afterKeeping(target.id, ids);
  return { added, space: target.name };
}

/** Brings a page to the space its site belongs to, when that rule asks for it. */
export async function routeTab(tab: { id: number; windowId: number; url: string }): Promise<boolean> {
  if (wasJustPlaced(tab.id)) return false;
  const rule = matchRule(tab.url, await db.rules.toArray());
  if (!rule?.move) return false;
  const [state, windows, space] = await Promise.all([getSpaceState(), getOpenWindows(), db.workspaces.get(rule.workspaceId)]);
  if (!space || space.isArchived || state.windows[tab.windowId] === rule.workspaceId) return false;
  // Not in a normal window: incognito, a popup, or already closed.
  if (!windows.some((win) => win.id === tab.windowId)) return false;
  const [target] = windowsOf(rule.workspaceId, windows, state);
  return target ? moveTab(tab.id, tab.windowId, target.id) : false;
}

/** Brings back parked tabs whose time has come, once their space is open. */
export async function wakeParked(now = Date.now()): Promise<number> {
  const due = await db.parked.where("wakeAt").belowOrEqual(now).toArray();
  if (!due.length) return 0;
  const [state, windows] = await Promise.all([getSpaceState(), getOpenWindows()]);
  let woken = 0;
  for (const tab of due) {
    const [target] = windowsOf(tab.workspaceId, windows, state);
    if (!target || !(await openTabsIn(target.id, [tab]))) continue;
    await db.parked.delete(tab.id);
    woken += 1;
  }
  return woken;
}

const lastChecked = new Map<string, number>();

/** Called every minute: records each open space whose interval has passed. */
export async function autoSnapshot(now = Date.now()): Promise<number> {
  const [state, windows, spaces] = await Promise.all([
    getSpaceState(), getOpenWindows(), db.workspaces.toArray(),
  ]);
  let saved = 0;
  for (const space of spaces) {
    const minutes = space.behavior.autoSaveMinutes;
    const mine = windowsOf(space.id, windows, state);
    if (space.isPrivate || !minutes || !mine.length) continue;
    // The worker may have been asleep, so fall back to the stored history.
    const previous = lastChecked.get(space.id) ?? (await listSessions(space.id)).pop()?.savedAt ?? 0;
    if (now - previous < minutes * 60_000 - 5_000) continue;
    lastChecked.set(space.id, now);
    if (await captureSnapshot(space.id, mine, "auto")) saved += 1;
  }
  return saved;
}

/**
 * Returns the job to queue. Which page to keep is settled right away, so a long
 * job ahead in the queue can't change what the person meant.
 */
export function prepareCommand(command: SpaceCommand): () => Promise<unknown> {
  if (command.type === "quick-capture") {
    // "Last focused" can still mean a window that was just minimised, so callers
    // that know their window say so.
    const { windowId } = command;
    const asked = browser.tabs.query(
      windowId === undefined ? { active: true, lastFocusedWindow: true } : { active: true, windowId },
    );
    return () => quickCapture(asked, command.spaceId, command.later);
  }
  return () => runCommand(command);
}

export function runCommand(command: SpaceCommand): Promise<unknown> {
  switch (command.type) {
    case "enter": return enterSpace(command.spaceId);
    case "assign": return assignWindow(command.windowId, command.spaceId);
    case "snapshot": return takeSnapshot(command.spaceId);
    case "reopen": return reopen(command.sessionId, command.entryIds);
    case "quick-capture": return prepareCommand(command)();
  }
}

type Reply<T> = { ok: true; value: T } | { ok: false; error: string };

/** Asks the background to do something. Rejects with a readable message. */
export async function send<T = unknown>(command: SpaceCommand): Promise<T> {
  const reply = (await browser.runtime.sendMessage(command)) as Reply<T> | undefined;
  if (!reply) throw new Error("TabSpace is still starting. Try again in a moment.");
  if (!reply.ok) throw new Error(reply.error);
  return reply.value;
}

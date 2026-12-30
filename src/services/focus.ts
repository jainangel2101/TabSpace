/** Focus sessions and time spent in each space. All of it stays on this device. */
import { db } from "../database/db";
import type { UsageKind } from "../types";
import { dayKey } from "./planner";

export interface FocusSession { spaceId: string; startedAt: number; until: number }
export const FOCUS_ALARM = "tabspace-focus";

export async function addUsage(workspaceId: string, kind: UsageKind, seconds: number, now = new Date()): Promise<void> {
  if (seconds <= 0) return;
  const day = dayKey(now);
  const id = `${day}|${workspaceId}|${kind}`;
  await db.transaction("rw", db.usage, async () => {
    const row = await db.usage.get(id);
    await db.usage.put({ id, day, workspaceId, kind, seconds: (row?.seconds ?? 0) + Math.round(seconds) });
  });
}

export async function getFocus(): Promise<FocusSession | null> {
  return ((await browser.storage.local.get("focus")) as { focus?: FocusSession }).focus ?? null;
}

export async function startFocus(spaceId: string, minutes: number, now = Date.now()): Promise<void> {
  await finishFocus(now);
  const until = now + minutes * 60_000;
  await browser.storage.local.set({ focus: { spaceId, startedAt: now, until } });
  browser.alarms.create(FOCUS_ALARM, { when: until });
}

/** Ends the session, counting only the time that really passed. */
export async function finishFocus(now = Date.now()): Promise<FocusSession | null> {
  const focus = await getFocus();
  if (!focus) return null;
  await browser.storage.local.remove("focus");
  await browser.alarms.clear(FOCUS_ALARM);
  await addUsage(focus.spaceId, "focus", (Math.min(now, focus.until) - focus.startedAt) / 1000, new Date(now));
  return focus;
}

export function durationLabel(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

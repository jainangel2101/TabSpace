/** Tabs put away for now. They reopen by hand or at a chosen time. */
import { db } from "../database/db";
import type { ParkedTab } from "../types";
import type { IncomingLink } from "./workspaces";

export const WAKE_CHOICES = [["", "Until I reopen it"], ["1h", "For an hour"], ["evening", "Until this evening"], ["tomorrow", "Until tomorrow morning"], ["week", "For a week"]] as const;
export type WakeChoice = (typeof WAKE_CHOICES)[number][0];

export function wakeTime(choice: WakeChoice, now = new Date()): number | null {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime();
  switch (choice) {
    case "": return null;
    case "1h": return now.getTime() + 3_600_000;
    case "evening": return now.getHours() < 18 ? at(0, 18) : at(1, 18);
    case "tomorrow": return at(1, 9);
    case "week": return at(7, 9);
  }
}

export async function parkTabs(workspaceId: string, tabs: IncomingLink[], wakeAt: number | null): Promise<ParkedTab[]> {
  const now = Date.now();
  // A step apart, so they stay in the order they had.
  const rows = tabs.map((tab, index): ParkedTab => ({ id: crypto.randomUUID(), workspaceId, title: tab.title, url: tab.url, favicon: tab.favicon, parkedAt: now + index, wakeAt }));
  await db.transaction("rw", db.parked, db.workspaces, async () => {
    if (!(await db.workspaces.get(workspaceId))) throw new Error("That space no longer exists.");
    await db.parked.bulkAdd(rows);
  });
  return rows;
}

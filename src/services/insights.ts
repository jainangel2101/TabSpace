import type { SavedSession, SavedTab, Task, UsageRow, Workspace } from "../types";
import { dayKey, isDue } from "./planner";
import { planTidy } from "./tidy";

export interface SpaceInsight { space: Workspace; open: number; focus: number; done: number; kept: number; late: number; repeated: number; idle: number }

export const lastDays = (count: number, now = new Date()) =>
  Array.from({ length: count }, (_, index) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - count + 1 + index)));

export function insights(spaces: Workspace[], usage: UsageRow[], tasks: Task[], links: SavedTab[], days: string[]): SpaceInsight[] {
  const wanted = new Set(days);
  const recent = (time?: number | null) => Boolean(time && wanted.has(dayKey(new Date(time))));
  return spaces.map((space) => {
    const own = <T extends { workspaceId: string }>(rows: T[]) => rows.filter((row) => row.workspaceId === space.id);
    const time = (kind: UsageRow["kind"]) => own(usage).filter((row) => row.kind === kind && wanted.has(row.day)).reduce((sum, row) => sum + row.seconds, 0);
    const tidy = planTidy([], own(links), space.behavior.inactiveTabDays);
    const today = dayKey(new Date());
    return {
      space, open: time("open"), focus: time("focus"), done: own(tasks).filter((task) => recent(task.doneAt)).length, kept: own(links).filter((link) => recent(link.createdAt)).length,
      late: own(tasks).filter((task) => isDue(task) && task.due! < today).length, repeated: tidy.repeatedLinks.length, idle: tidy.idleLinks.length,
    };
  }).sort((a, b) => b.open - a.open);
}

/** Domains that turn up most in recent snapshots, counted once per snapshot. */
export function topSites(sessions: SavedSession[], days: string[], limit = 8): Array<{ site: string; count: number }> {
  const wanted = new Set(days);
  const counts = new Map<string, number>();
  for (const session of sessions) {
    if (!wanted.has(dayKey(new Date(session.savedAt)))) continue;
    for (const site of new Set(session.tabs.map((tab) => tab.domain))) counts.set(site, (counts.get(site) ?? 0) + 1);
  }
  return [...counts].map(([site, count]) => ({ site, count })).sort((a, b) => b.count - a.count).slice(0, limit);
}

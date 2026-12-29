import { savedUrlKey } from "../database/defaults";
import type { SavedTab } from "../types";
import type { OpenTab } from "./browser";
import { idleDays } from "./workspaces";

export interface TidyPlan { repeatedTabs: OpenTab[]; repeatedLinks: SavedTab[]; idleLinks: SavedTab[] }

/** Everything after the best copy of each page. */
function repeats<T extends { url: string }>(rows: T[], better: (a: T, b: T) => number): T[] {
  const kept = new Set<string>();
  const extra = new Set([...rows].sort(better).filter((row) => {
    const key = savedUrlKey(row.url);
    if (kept.has(key)) return true;
    kept.add(key);
    return false;
  }));
  return rows.filter((row) => extra.has(row));
}

/** Suggestions only. The tab you're on, pinned tabs and starred links are the copies that stay. */
export function planTidy(tabs: OpenTab[], links: SavedTab[], idleAfter: number, now = Date.now()): TidyPlan {
  const repeatedLinks = repeats(links, (a, b) =>
    Number(b.isFavorite) - Number(a.isFavorite) || Number(Boolean(b.notes)) - Number(Boolean(a.notes)) || a.position - b.position);
  const extra = new Set(repeatedLinks);
  return {
    repeatedTabs: repeats(tabs, (a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.active) - Number(a.active)),
    repeatedLinks,
    idleLinks: links
      .filter((link) => !extra.has(link) && !link.isFavorite && !link.queuedAt && idleDays(link, now) >= idleAfter)
      .sort((a, b) => idleDays(b, now) - idleDays(a, now)),
  };
}

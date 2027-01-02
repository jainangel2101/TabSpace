/** Folders inside folders, their colours, and smart folders that fill themselves. */
import { db } from "../database/db";
import type { SavedTab, SmartFolder, TabCollection } from "../types";
import { isExcluded, normalizeSite } from "./rules";
import { readTags } from "./shelf";
import { createCollection, idleDays } from "./workspaces";

export interface Branch { folder: TabCollection; children: Branch[] }

/** A folder whose parent is missing, or that sits in a loop, counts as top level, so none can disappear. */
export function folderTree(folders: TabCollection[]): Branch[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const looped = (folder: TabCollection) => {
    const seen = new Set<string>();
    for (let at: TabCollection | undefined = folder; at; at = at.parentId ? byId.get(at.parentId) : undefined) {
      if (seen.has(at.id)) return true;
      seen.add(at.id);
    }
    return false;
  };
  const parent = (folder: TabCollection) => (folder.parentId && byId.has(folder.parentId) && !looped(folder) ? folder.parentId : null);
  const under = (id: string | null): Branch[] =>
    folders.filter((folder) => parent(folder) === id).sort((a, b) => a.order - b.order).map((folder) => ({ folder, children: under(folder.id) }));
  return under(null);
}

/** Every folder in reading order, named with the folders it sits in. */
export function folderPaths(folders: TabCollection[]): Array<{ id: string; path: string }> {
  const walk = (branches: Branch[], before: string): Array<{ id: string; path: string }> =>
    branches.flatMap(({ folder, children }) => [{ id: folder.id, path: before + folder.name }, ...walk(children, `${before}${folder.name} / `)]);
  return walk(folderTree(folders), "");
}

/** The folder itself and everything inside it. */
export function withInner(folders: TabCollection[], id: string): Set<string> {
  const found = new Set([id]);
  for (let size = 0; size !== found.size;) {
    size = found.size;
    for (const folder of folders) if (folder.parentId && found.has(folder.parentId)) found.add(folder.id);
  }
  return found;
}

export async function saveFolder(spaceId: string, id: string | null, patch: { name: string; color?: string; parentId: string | null }): Promise<void> {
  const name = patch.name.trim();
  if (!name) throw new Error("Give the folder a name.");
  await db.transaction("rw", db.collections, db.activity, async () => {
    const folders = await db.collections.where("workspaceId").equals(spaceId).toArray();
    if (patch.parentId && !folders.some((folder) => folder.id === patch.parentId)) throw new Error("The folder around it was removed.");
    if (id && patch.parentId && withInner(folders, id).has(patch.parentId)) throw new Error("A folder can't go inside itself.");
    const target = id ?? (await createCollection(spaceId, name)).id;
    await db.collections.update(target, { ...patch, name, updatedAt: Date.now() });
  });
}

/* Smart folders */

export const SMART_SHOWS = { any: "Any link", unopened: "Never opened", idle: "Not opened for a while", starred: "Starred", later: "Set aside to read", noted: "With a note" } as const;

export function matchSmart(link: SavedTab, smart: SmartFolder, idleAfter: number, now = Date.now()): boolean {
  const words = smart.words?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const text = `${link.title} ${link.customLabel ?? ""} ${link.url} ${link.notes ?? ""}`.toLowerCase();
  if (!words.every((word) => text.includes(word))) return false;
  if (smart.site && !isExcluded(link.url, [smart.site])) return false;
  if (smart.tag && !link.tags.includes(smart.tag)) return false;
  switch (smart.show) {
    case "unopened": return !link.lastOpenedAt;
    case "idle": return idleDays(link, now) >= idleAfter;
    case "starred": return link.isFavorite;
    case "later": return Boolean(link.queuedAt);
    case "noted": return Boolean(link.notes);
    default: return true;
  }
}

export async function saveSmart(spaceId: string, draft: Omit<SmartFolder, "id"> & { id?: string }): Promise<void> {
  const name = draft.name.trim().slice(0, 80);
  if (!name) throw new Error("Give the folder a name.");
  const site = draft.site?.trim() ? normalizeSite(draft.site) : undefined;
  if (site === null) throw new Error("Type a site, like github.com.");
  const smart: SmartFolder = { id: draft.id ?? crypto.randomUUID(), name, words: draft.words?.trim() || undefined, site, tag: readTags(draft.tag ?? "")[0], show: draft.show };
  if (!smart.words && !smart.site && !smart.tag && smart.show === "any") throw new Error("Choose at least one thing the links have in common.");
  await db.workspaces.where("id").equals(spaceId).modify((space) => {
    const had = space.smart ?? [];
    space.smart = had.some((item) => item.id === smart.id) ? had.map((item) => (item.id === smart.id ? smart : item)) : [...had, smart];
  });
}

export async function removeSmart(spaceId: string, id: string): Promise<void> {
  await db.workspaces.where("id").equals(spaceId).modify((space) => { space.smart = space.smart?.filter((item) => item.id !== id); });
}

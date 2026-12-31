/** Editing links one by one or many at a time. */
import { db } from "../database/db";
import { extractDomain, savedUrlKey } from "../database/defaults";
import type { SavedTab } from "../types";
import { isSupportedUrl } from "./browser";

export const readTags = (text: string) =>
  [...new Set(text.split(/[,\n]/).map((tag) => tag.trim().replace(/^#/, "").replace(/\s+/g, "-").toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 20);

export async function editLink(id: string, patch: { label: string; url: string; tags: string[]; notes: string }): Promise<void> {
  const url = patch.url.trim();
  if (!isSupportedUrl(url) || !URL.canParse(url)) throw new Error("Type a full web address, starting with https://.");
  const link = await db.tabs.get(id);
  if (!link) throw new Error("That link was removed.");
  const label = patch.label.trim();
  await db.tabs.update(id, {
    customLabel: label && label !== link.title ? label : undefined, url, domain: extractDomain(url),
    favicon: extractDomain(url) === link.domain ? link.favicon : undefined, tags: patch.tags, notes: patch.notes.trim() || undefined, updatedAt: Date.now(),
  });
}

/** Changes links and returns a way to put them back exactly as they were. */
export async function changeLinks(ids: string[], change: (link: SavedTab) => Partial<SavedTab>): Promise<() => Promise<unknown>> {
  return db.transaction("rw", db.tabs, async () => {
    const before = (await db.tabs.bulkGet(ids)).filter((link) => link !== undefined);
    await db.tabs.bulkPut(before.map((link) => ({ ...link, ...change(link), updatedAt: Date.now() })));
    return () => db.tabs.bulkPut(before);
  });
}

/** Moves links to another space. Pages it already has stay where they are. */
export async function moveLinks(ids: string[], spaceId: string): Promise<{ moved: number; undo: () => Promise<unknown> }> {
  return db.transaction("rw", db.tabs, db.workspaces, async () => {
    if (!(await db.workspaces.get(spaceId))) throw new Error("That space no longer exists.");
    const there = await db.tabs.where("workspaceId").equals(spaceId).toArray();
    const had = new Set(there.map((link) => savedUrlKey(link.url)));
    let position = there.reduce((max, link) => Math.max(max, link.position), -1) + 1;
    const before = (await db.tabs.bulkGet(ids)).filter((link) => link !== undefined).filter((link) => !had.has(savedUrlKey(link.url)));
    await db.tabs.bulkPut(before.map((link) => ({ ...link, workspaceId: spaceId, collectionId: null, position: position++, updatedAt: Date.now() })));
    return { moved: before.length, undo: () => db.tabs.bulkPut(before) };
  });
}

/** Links whose page is really gone. A site that blocks checks or is briefly down isn't counted. */
export async function findBroken(links: SavedTab[], onProgress: (done: number) => void, signal: AbortSignal): Promise<SavedTab[]> {
  const queue = links.filter((link) => /^https?:/i.test(link.url));
  const broken: SavedTab[] = [];
  let done = 0;
  const worker = async () => {
    for (let link = queue.shift(); link && !signal.aborted; link = queue.shift()) {
      try {
        const options = { credentials: "omit", referrerPolicy: "no-referrer", redirect: "follow" } as const;
        let reply = await fetch(link.url, { ...options, method: "HEAD", signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) });
        // Some servers only answer full requests properly.
        if (reply.status === 404 || reply.status === 410) {
          reply = await fetch(link.url, { ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) });
          void reply.body?.cancel();
        }
        if (reply.status === 404 || reply.status === 410) broken.push(link);
      } catch { /* Unreachable right now proves nothing. */ }
      onProgress((done += 1));
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return broken;
}

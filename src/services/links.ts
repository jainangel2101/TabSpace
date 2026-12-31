/** Bringing links in from bookmarks, exported files and pasted lists. */
import { db } from "../database/db";
import { savedUrlKey } from "../database/defaults";
import { isSupportedUrl } from "./browser";
import { createCollection, createWorkspace, deleteWorkspace, saveLinks, type IncomingLink } from "./workspaces";

export interface LinkFolder { name: string; links: IncomingLink[] }

/** Joins folders that share a name and drops empty ones and repeated pages. */
function gather(entries: Array<{ path: string[]; link: IncomingLink }>, fallback: string): LinkFolder[] {
  const folders = new Map<string, LinkFolder>();
  const seen = new Set<string>();
  for (const { path, link } of entries) {
    if (!isSupportedUrl(link.url) || seen.has(savedUrlKey(link.url))) continue;
    seen.add(savedUrlKey(link.url));
    const name = path.map((part) => part.trim()).filter(Boolean).join(" / ").slice(0, 80) || fallback;
    const folder = folders.get(name) ?? { name, links: [] };
    folder.links.push({ url: link.url, title: link.title.trim() || link.url });
    folders.set(name, folder);
  }
  return [...folders.values()];
}

export interface BookmarkNode { title: string; url?: string; children?: BookmarkNode[] }

export function foldersFromBookmarks(tree: BookmarkNode[]): LinkFolder[] {
  const entries: Array<{ path: string[]; link: IncomingLink }> = [];
  const walk = (node: BookmarkNode, path: string[]) => {
    if (node.url) entries.push({ path, link: { url: node.url, title: node.title } });
    node.children?.forEach((child) => walk(child, child.url ? path : [...path, child.title]));
  };
  for (const root of tree) {
    // The bar and "Other bookmarks" only name a folder for links directly in them.
    for (const container of root.children ?? []) {
      for (const child of container.children ?? []) walk(child, child.url ? [container.title] : [child.title]);
    }
  }
  return gather(entries, "Bookmarks");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (text: string) => text.replace(/<[^>]*>/g, "").replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
  if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
  const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
});

/** Reads the bookmarks file every browser can export. */
export function foldersFromFile(html: string): LinkFolder[] {
  const entries: Array<{ path: string[]; link: IncomingLink }> = [];
  const stack: string[] = [];
  let heading = "";
  for (const match of html.matchAll(/<h3\b([^>]*)>([\s\S]*?)<\/h3>|<(\/?)dl\b[^>]*>|<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const [, , title, closing, attributes, text] = match;
    if (title !== undefined) heading = decode(title);
    else if (attributes !== undefined) {
      const href = attributes.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (href) entries.push({ path: [...stack], link: { url: decode(href[1] ?? href[2]), title: decode(text) } });
    } else if (closing) stack.pop();
    else { stack.push(heading); heading = ""; }
  }
  return gather(entries, "Bookmarks");
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    const row = rows[rows.length - 1];
    if (quoted) {
      if (char !== '"') row[row.length - 1] += char;
      else if (text[at + 1] === '"') { row[row.length - 1] += '"'; at += 1; } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ",") row.push("");
    else if (char === "\n") rows.push([""]);
    else if (char !== "\r") row[row.length - 1] += char;
  }
  return rows;
}

/** Reads a table with a url column, as TabSpace and most link savers export. */
export function foldersFromCsv(text: string): LinkFolder[] | null {
  const [head, ...rows] = csvRows(text.replace(/^\uFEFF/, ""));
  const column = (...names: string[]) => head.findIndex((name) => names.includes(name.trim().toLowerCase()));
  const url = column("url", "link", "address", "href");
  if (url < 0 || head.length < 2) return null;
  const title = column("title", "name");
  const folder = column("folder", "collection", "category", "list");
  return gather(rows.filter((row) => row[url]).map((row) => ({ path: [row[folder] ?? ""], link: { url: row[url].trim(), title: row[title] ?? "" } })), "Imported links");
}

/** Reads OneTab's export, plain addresses or Markdown links. A blank line starts a new folder. */
export function foldersFromText(text: string): LinkFolder[] {
  const table = foldersFromCsv(text);
  if (table) return table;
  const entries: Array<{ path: string[]; link: IncomingLink }> = [];
  text.split(/\r?\n\s*\r?\n/).filter((block) => /https?:\/\//i.test(block)).forEach((block, index) => {
    const path = [index ? `Pasted links ${index + 1}` : "Pasted links"];
    for (const line of block.split(/\r?\n/)) {
      const markdown = [...line.matchAll(/\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/gi)];
      if (markdown.length) markdown.forEach(([, title, url]) => entries.push({ path, link: { url, title } }));
      else {
        const found = line.match(/https?:\/\/\S+/i);
        if (!found) continue;
        const title = line.slice(found.index! + found[0].length).match(/^\s*\|\s*(.+)$/)?.[1] ?? "";
        entries.push({ path, link: { url: found[0], title } });
      }
    }
  });
  return gather(entries, "Pasted links");
}

export interface LinkImport { spaceId: string; added: number; skipped: number; undo: () => Promise<void> }

/** Adds folders of links to a space. Pages it already has are left alone. */
export async function importLinks(folders: LinkFolder[], target: { spaceId: string } | { newSpace: string }): Promise<LinkImport> {
  const created = "newSpace" in target ? await createWorkspace(target.newSpace) : null;
  const spaceId = created?.id ?? (target as { spaceId: string }).spaceId;
  try {
    return await db.transaction("rw", [db.workspaces, db.collections, db.tabs, db.activity], async () => {
      const had = new Set((await db.tabs.where("workspaceId").equals(spaceId).toArray()).map((tab) => savedUrlKey(tab.url)));
      const existing = new Map((await db.collections.where("workspaceId").equals(spaceId).toArray()).map((row) => [row.name, row.id]));
      const total = folders.reduce((sum, folder) => sum + folder.links.length, 0);
      const madeFolders: string[] = [];
      const groups = [];
      for (const folder of folders) {
        const links = folder.links.filter((link) => !had.has(savedUrlKey(link.url)));
        if (!links.length) continue;
        let collectionId = existing.get(folder.name);
        if (!collectionId) {
          collectionId = (await createCollection(spaceId, folder.name)).id;
          existing.set(folder.name, collectionId);
          madeFolders.push(collectionId);
        }
        groups.push({ collectionId, links });
      }
      const ids = await saveLinks(spaceId, groups);
      return {
        spaceId, added: ids.length, skipped: total - ids.length,
        undo: async () => {
          if (created) return deleteWorkspace(spaceId);
          await db.transaction("rw", db.tabs, db.collections, async () => {
            await db.tabs.bulkDelete(ids);
            for (const id of madeFolders) {
              // Someone may have started using the folder in the meantime.
              if (!(await db.tabs.where("collectionId").equals(id).count())) await db.collections.delete(id);
            }
          });
        },
      };
    });
  } catch (error) {
    if (created) await deleteWorkspace(spaceId);
    throw error;
  }
}

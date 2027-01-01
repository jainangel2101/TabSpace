/** Links, notes and tasks in formats other apps can read. */
import { db } from "../database/db";
import type { Note, SavedTab, TabCollection, Task, Workspace } from "../types";
import { exportWorkspaceBackup } from "./workspaces";

export type ExportFormat = "csv" | "markdown" | "html" | "json";
export const FORMATS: Record<ExportFormat, { name: string; detail: string; type: string; extension: string }> = {
  html: { name: "Bookmarks file", detail: "Opens in any browser and imports as bookmarks. Links only.", type: "text/html", extension: "html" },
  markdown: { name: "Markdown", detail: "Links, tasks and notes as readable text.", type: "text/markdown", extension: "md" },
  csv: { name: "Spreadsheet (CSV)", detail: "One row per link, with folder, tags and notes.", type: "text/csv", extension: "csv" },
  json: { name: "TabSpace file", detail: "The whole space, ready to import into another TabSpace.", type: "application/json", extension: "json" },
};

export interface SpaceContents { space: Workspace; links: SavedTab[]; folders: TabCollection[]; tasks: Task[]; notes: Note[] }

const html = (text: string) => text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);
/** A leading = + - or @ would run as a formula when a spreadsheet opens the file. */
const cell = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
const linkText = (text: string) => text.replace(/[[\]\\]/g, "\\$&").replace(/\s+/g, " ");
const titleOf = (link: SavedTab) => link.customLabel || link.title;

function byFolder({ links, folders }: SpaceContents) {
  const known = new Set(folders.map((folder) => folder.id));
  return [
    { name: "", links: links.filter((link) => !link.collectionId || !known.has(link.collectionId)) },
    ...folders.map((folder) => ({ name: folder.name, links: links.filter((link) => link.collectionId === folder.id) })),
  ].filter((group) => group.links.length);
}

export function toCsv(spaces: SpaceContents[]): string {
  const rows = spaces.flatMap((contents) => byFolder(contents).flatMap((group) => group.links.map((link) => [
    contents.space.name, group.name, titleOf(link), link.url, link.tags.join(", "), link.notes ?? "", new Date(link.createdAt).toISOString(),
  ])));
  // The mark at the start makes Excel read accents correctly.
  return `\uFEFF${[["space", "folder", "title", "url", "tags", "notes", "kept"], ...rows].map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

export function toMarkdown(spaces: SpaceContents[]): string {
  return `${spaces.map((contents) => {
    const { space, tasks, notes } = contents;
    const parts = [`# ${space.name}`, space.description];
    for (const group of byFolder(contents)) {
      parts.push(`## ${group.name || "Links"}`, group.links.map((link) => `- [${linkText(titleOf(link))}](${link.url.replace(/[()\s]/g, encodeURIComponent).replace(/\(/g, "%28").replace(/\)/g, "%29")})${link.notes ? `: ${link.notes.replace(/\s+/g, " ")}` : ""}`).join("\n"));
    }
    if (tasks.length) parts.push("## Tasks", tasks.map((task) => `- [${task.doneAt ? "x" : " "}] ${task.title}${task.due ? ` (due ${task.due})` : ""}`).join("\n"));
    if (notes.length) parts.push("## Notes", notes.map((note) => note.body.trim()).join("\n\n---\n\n"));
    return parts.filter(Boolean).join("\n\n");
  }).join("\n\n")}\n`;
}

export function toBookmarks(spaces: SpaceContents[]): string {
  const row = (link: SavedTab) => `<DT><A HREF="${html(link.url)}" ADD_DATE="${Math.floor(link.createdAt / 1000)}">${html(titleOf(link))}</A>`;
  const body = spaces.map((contents) => `<DT><H3>${html(contents.space.name)}</H3>\n<DL><p>\n${byFolder(contents).map((group) => group.name
    ? `<DT><H3>${html(group.name)}</H3>\n<DL><p>\n${group.links.map(row).join("\n")}\n</DL><p>`
    : group.links.map(row).join("\n")).join("\n")}\n</DL><p>`).join("\n");
  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${body}\n</DL><p>\n`;
}

/** A backup that holds only the given spaces and nothing about the rest. */
async function toSpaceFile(ids: Set<string>): Promise<string> {
  const backup = await exportWorkspaceBackup();
  const own = <T extends { workspaceId: string }>(rows: T[]) => rows.filter((row) => ids.has(row.workspaceId));
  return JSON.stringify({
    ...backup,
    workspaces: backup.workspaces.filter((space) => ids.has(space.id)).map(({ lock: _lock, ...space }) => space),
    collections: own(backup.collections), tabs: own(backup.tabs), sessions: own(backup.sessions), tasks: own(backup.tasks),
    notes: own(backup.notes), rules: own(backup.rules), parked: own(backup.parked), usage: [], automations: [],
    templates: [], customizationProfiles: [], preferences: null, activity: [],
  }, null, 2);
}

export async function exportSpaces(ids: string[], format: ExportFormat): Promise<string> {
  if (format === "json") return toSpaceFile(new Set(ids));
  const contents = await Promise.all(ids.map(async (id): Promise<SpaceContents | null> => {
    const space = await db.workspaces.get(id);
    if (!space) return null;
    const of = { workspaceId: id };
    const [links, folders, tasks, notes] = await Promise.all([
      db.tabs.where(of).sortBy("position"), db.collections.where(of).sortBy("order"), db.tasks.where(of).toArray(), db.notes.where(of).toArray(),
    ]);
    return { space, links, folders, tasks, notes };
  }));
  const found = contents.filter((item) => item !== null);
  return format === "csv" ? toCsv(found) : format === "markdown" ? toMarkdown(found) : toBookmarks(found);
}

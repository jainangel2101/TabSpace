import { z } from "zod";
import { db, ensureDatabaseSeeded } from "../database/db";
import { cloneBehavior, extractDomain } from "../database/defaults";
import type { Automation, Note, ParkedTab, SavedSession, SavedTab, SiteRule, TabCollection, Task, UsageRow, Workspace, WorkspaceTemplate } from "../types";
import { isSupportedUrl } from "./browser";
import { normalizeSite } from "./rules";

const id = z.string().min(1).max(100);
const time = z.number().finite().nonnegative().catch(() => Date.now());
const flag = z.boolean().catch(false);
const count = z.number().finite().catch(0);
const text = (max: number) => z.string().transform((value) => value.slice(0, max));
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const url = z.string().max(8192).refine(isSupportedUrl);
const icon = z.string().regex(/^(https?:|data:image\/)/i).optional().catch(undefined);

const behavior = z.object({
  defaultLayout: z.enum(["inherit", "sidebar", "topbar", "cards", "compact", "focus"]),
  startPage: z.enum(["overview", "tabs", "collections"]),
  autoSaveMinutes: z.number().min(0).max(120),
  inactiveTabDays: z.number().min(1).max(365),
  notificationsEnabled: z.boolean(),
  startupBehavior: z.enum(["restore-last", "open-defaults", "do-nothing"]),
  defaultUrls: z.array(z.string()).transform((urls) => urls.filter(isSupportedUrl)),
}).partial().catch({}).transform((value) => cloneBehavior(value));

const layouts = ["sidebar", "topbar", "cards", "compact", "focus"] as const;

export const appearance = z.object({
  themeMode: z.enum(["dark", "light", "system"]),
  accentColor: color,
  backgroundStyle: z.enum(["solid", "gradient", "wallpaper"]),
  gradientPreset: z.string().max(40),
  wallpaperDataUrl: z.string().max(4_000_000).regex(/^data:image\/(png|jpeg|webp|gif);base64,/i),
  wallpaperDim: z.number().min(0).max(0.85),
  wallpaperBlur: z.number().min(0).max(20),
  fontFamily: z.enum(["inter", "geometric", "serif", "mono"]),
  uiStyle: z.enum(["minimal", "rounded", "sharp"]),
  density: z.enum(["compact", "comfortable", "spacious"]),
  surfaceStyle: z.enum(["solid", "glass"]),
  sidebarStyle: z.enum(["standard", "compact", "translucent"]),
  motion: z.enum(["normal", "reduced", "off"]),
  layout: z.enum(layouts),
  textScale: z.number().min(0.85).max(1.3),
  dockWidth: z.number().min(180).max(340),
  shadow: z.number().min(0).max(1),
  contrast: z.enum(["normal", "high"]),
}).partial().optional().catch(undefined);

const picture = z.string().max(4_000_000).regex(/^data:image\/(png|jpeg|webp|gif);base64,/i);

const widget = z.object({
  id, kind: z.enum(["clock", "goal", "focus", "calendar", "tasks", "notes", "starred", "recent", "reading", "history", "activity", "stats", "text", "checklist", "site", "weather", "feed"]),
  size: z.enum(["sm", "md", "lg"]).catch("md"), text: text(2_000).optional().catch(undefined), done: z.array(z.string()).optional().catch(undefined),
});

const workspace = z.object({
  id, name: text(60).refine((name) => name.trim().length > 0),
  description: text(500).optional().catch(undefined),
  color: color.catch("#8b9cf6"), icon: z.string().max(40).catch("folder"),
  order: count, isFavorite: flag, isPinned: flag, isArchived: flag, isPrivate: flag,
  templateId: z.string().optional().catch(undefined),
  appearance, behavior, createdAt: time, updatedAt: time, lastAccessedAt: time,
  parentId: z.string().nullable().catch(null), coverImage: picture.optional().catch(undefined),
  expiresAt: z.number().finite().optional().catch(undefined),
  board: z.array(widget).max(60).optional().catch(undefined),
  goal: z.object({ text: text(160), done: z.boolean(), day: z.string().max(10) }).optional().catch(undefined),
  lock: z.object({ salt: z.string().max(200), hash: z.string().max(200) }).optional().catch(undefined),
}).transform((value): Workspace => value);

const collection = z.object({
  id, workspaceId: id, name: text(80), order: count, isStarred: flag,
  createdAt: time, updatedAt: time,
}).transform((value): TabCollection => ({ ...value, parentId: null }));

const tab = z.object({
  id, workspaceId: id, collectionId: z.string().nullish().catch(null),
  title: text(500), customLabel: text(500).optional().catch(undefined), url, favicon: icon,
  position: count, tags: z.array(z.string().max(80)).catch([]),
  notes: text(20_000).optional().catch(undefined),
  isFavorite: flag, isPinned: flag, status: z.enum(["active", "inactive", "broken"]).catch("active"),
  lastOpenedAt: z.number().finite().optional().catch(undefined),
  queuedAt: z.number().finite().optional().catch(undefined), createdAt: time, updatedAt: time,
}).transform((value): SavedTab => ({ ...value, domain: extractDomain(value.url) }));

const entry = z.object({
  id, title: text(500), url, favicon: icon, position: count, pinned: flag, windowIndex: count,
}).transform((value) => ({ ...value, domain: extractDomain(value.url) }));

const session = z.object({
  id, workspaceId: id, name: text(80).optional().catch(undefined),
  notes: text(20_000).optional().catch(undefined),
  trigger: z.enum(["manual", "auto", "pre-restore"]).catch("manual"),
  tabs: z.array(z.unknown()), savedAt: z.number().finite().nonnegative(),
}).transform((value): SavedSession => {
  const tabs = keepValid(entry, value.tabs).valid;
  return {
    ...value, tabs,
    windowCount: new Set(tabs.map((item) => item.windowIndex)).size,
    pinnedCount: tabs.filter((item) => item.pinned).length,
  };
}).refine((value) => value.tabs.length > 0);

const template = z.object({
  id, name: text(60), description: text(500).catch(""),
  category: z.enum(["development", "study", "research", "career", "content", "business", "personal", "custom"]).catch("custom"),
  icon: z.string().max(40).catch("folder"), color: color.catch("#8b9cf6"),
  defaultCollections: z.array(text(80)).catch([]),
  starterLinks: z.array(z.object({
    title: text(500), url, collectionName: z.string().optional(), tags: z.array(z.string()).optional(),
  })).catch([]),
  starterTasks: z.array(text(300)).max(100).optional().catch(undefined),
  appearance, behavior: behavior.optional(), createdAt: time, updatedAt: time,
}).transform((value): WorkspaceTemplate => ({ ...value, isBuiltIn: false }));

const task = z.object({
  id, workspaceId: id, title: text(300).refine((value) => value.trim().length > 0),
  due: z.iso.date().nullable().catch(null), important: flag, url: url.optional().catch(undefined),
  startedAt: z.number().finite().nullable().optional().catch(null),
  repeat: z.enum(["daily", "weekly", "monthly"]).nullable().optional().catch(null),
  steps: z.array(z.object({ text: text(300), done: z.boolean() })).max(200).optional().catch(undefined),
  doneAt: z.number().finite().nullable().catch(null), createdAt: time, updatedAt: time,
}).transform((value): Task => value);

const note = z.object({
  id, workspaceId: id, body: text(100_000), tags: z.array(z.string().max(80)).optional().catch(undefined), isPinned: flag, createdAt: time, updatedAt: time,
}).transform((value): Note => value);

const rule = z.object({
  id, workspaceId: id, site: z.string().max(300).refine((value) => normalizeSite(value) === value),
  collectionId: z.string().nullable().catch(null), move: flag, createdAt: time,
}).transform((value): SiteRule => value);

const parkedTab = z.object({
  id, workspaceId: id, title: text(500), url, favicon: icon, parkedAt: time, wakeAt: z.number().finite().nullable().catch(null),
}).transform((value): ParkedTab => value);

const usageRow = z.object({
  id, workspaceId: id, day: z.iso.date(), kind: z.enum(["open", "focus"]), seconds: z.number().finite().nonnegative(),
}).transform((value): UsageRow => value);

const automation = z.object({
  id, name: text(80), enabled: flag, trigger: z.enum(["page-opened", "page-kept", "space-entered", "tab-parked-days"]),
  site: text(300).optional().catch(undefined), titleHas: text(200).optional().catch(undefined),
  inSpace: z.string().nullable().catch(null), days: z.number().min(1).max(365).optional().catch(undefined),
  action: z.enum(["suggest-space", "tag", "keep", "read-later", "add-task", "open-links", "remind"]),
  toSpace: z.string().nullable().catch(null), text: text(2_000).optional().catch(undefined), createdAt: time,
}).transform((value): Automation => value);

function keepValid<T>(schema: z.ZodType<T>, rows: unknown): { valid: T[]; rejected: number } {
  const list = Array.isArray(rows) ? rows : [];
  const valid = list.flatMap((row) => {
    const result = schema.safeParse(row);
    return result.success ? [result.data] : [];
  });
  return { valid, rejected: list.length - valid.length };
}

export interface ImportPlan {
  exportedAt: number | null;
  workspaces: Workspace[];
  collections: TabCollection[];
  tabs: SavedTab[];
  sessions: SavedSession[];
  tasks: Task[];
  notes: Note[];
  rules: SiteRule[];
  parked: ParkedTab[];
  usage: UsageRow[];
  automations: Automation[];
  templates: WorkspaceTemplate[];
  alreadyHere: number;
  unreadable: number;
}

/** Reads a backup and works out what would be added. Changes nothing. */
export async function planImport(source: string): Promise<ImportPlan> {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(source);
  } catch {
    throw new Error("This file isn't valid JSON. Choose a backup exported from TabSpace.");
  }
  if (!raw || typeof raw !== "object" || raw.format !== "tabspace-backup") {
    throw new Error("This isn't a TabSpace backup. Choose a file named tabspace-backup.");
  }
  if (![2, 3, 4, 5].includes(raw.schemaVersion as number)) {
    throw new Error("This backup comes from a different version of TabSpace and can't be read here.");
  }

  await ensureDatabaseSeeded();
  const parsed = {
    workspaces: keepValid(workspace, raw.workspaces),
    collections: keepValid(collection, raw.collections),
    tabs: keepValid(tab, raw.tabs),
    sessions: keepValid(session, raw.sessions),
    tasks: keepValid(task, raw.tasks),
    notes: keepValid(note, raw.notes),
    rules: keepValid(rule, raw.rules),
    parked: keepValid(parkedTab, raw.parked),
    usage: keepValid(usageRow, raw.usage),
    automations: keepValid(automation, raw.automations),
    templates: keepValid(template, (Array.isArray(raw.templates) ? raw.templates : []).filter((row) => !row?.isBuiltIn)),
  };
  const keys = async (table: { toCollection(): { primaryKeys(): PromiseLike<string[]> } }) =>
    new Set(await table.toCollection().primaryKeys());
  const [spaceIds, folderIds, tabIds, sessionIds, templateIds, taskIds, noteIds, ruleRows, parkedIds, usageIds, automationIds] = await Promise.all([
    keys(db.workspaces), keys(db.collections), keys(db.tabs), keys(db.sessions), keys(db.templates),
    keys(db.tasks), keys(db.notes), db.rules.toArray(), keys(db.parked), keys(db.usage), keys(db.automations),
  ]);

  let alreadyHere = 0;
  let unreadable = Object.values(parsed).reduce((sum, part) => sum + part.rejected, 0);
  const fresh = <T extends { id: string }>(rows: T[], existing: Set<string>) => {
    const seen = new Set(existing);
    return rows.filter((row) => {
      if (seen.has(row.id)) { alreadyHere += 1; return false; }
      seen.add(row.id);
      return true;
    });
  };
  const newSpaces = fresh(parsed.workspaces.valid, spaceIds);
  const knownSpaces = new Set([...spaceIds, ...newSpaces.map((row) => row.id)]);
  const topLevel = new Set(newSpaces.filter((row) => !row.parentId).map((row) => row.id));
  const workspaces = newSpaces.map((row) => ({ ...row, parentId: row.parentId && topLevel.has(row.parentId) ? row.parentId : null }));
  const owned = <T extends { workspaceId: string }>(rows: T[]) => {
    const kept = rows.filter((row) => knownSpaces.has(row.workspaceId));
    unreadable += rows.length - kept.length;
    return kept;
  };
  const collections = fresh(owned(parsed.collections.valid), folderIds);
  const knownFolders = new Set([...folderIds, ...collections.map((row) => row.id)]);
  const inFolder = (folder: string | null | undefined) => (folder && knownFolders.has(folder) ? folder : null);
  // A site can only belong to one space, and the one it has now wins.
  const sites = new Set(ruleRows.map((row) => row.site));
  const rules = fresh(owned(parsed.rules.valid), new Set(ruleRows.map((row) => row.id))).filter((row) => {
    if (sites.has(row.site)) { alreadyHere += 1; return false; }
    sites.add(row.site);
    return true;
  });
  return {
    exportedAt: typeof raw.exportedAt === "number" ? raw.exportedAt : null,
    workspaces,
    collections,
    tabs: fresh(owned(parsed.tabs.valid), tabIds).map((row) => ({
      ...row, collectionId: inFolder(row.collectionId),
    })),
    sessions: fresh(owned(parsed.sessions.valid), sessionIds),
    tasks: fresh(owned(parsed.tasks.valid), taskIds),
    notes: fresh(owned(parsed.notes.valid), noteIds),
    rules: rules.map((row) => ({ ...row, collectionId: inFolder(row.collectionId) })),
    parked: fresh(owned(parsed.parked.valid), parkedIds),
    usage: fresh(owned(parsed.usage.valid), usageIds),
    automations: fresh(parsed.automations.valid.filter((row) => [row.inSpace, row.toSpace].every((space) => !space || knownSpaces.has(space))), automationIds)
      // Imported automations wait for someone to switch them on.
      .map((row) => ({ ...row, enabled: false })),
    templates: fresh(parsed.templates.valid, templateIds),
    alreadyHere,
    unreadable,
  };
}

/** Adds the planned rows in one transaction: either all of it lands or none. */
export async function applyImport(plan: ImportPlan): Promise<void> {
  await db.transaction("rw", [db.workspaces, db.collections, db.tabs, db.sessions, db.templates, db.tasks, db.notes, db.rules, db.parked, db.usage, db.automations], async () => {
    const lastOrder = (await db.workspaces.toArray()).reduce((max, row) => Math.max(max, row.order), -1);
    await db.workspaces.bulkAdd(plan.workspaces.map((row, index) => ({ ...row, order: lastOrder + 1 + index })));
    await db.collections.bulkAdd(plan.collections);
    await db.tabs.bulkAdd(plan.tabs);
    await db.sessions.bulkAdd(plan.sessions);
    await db.tasks.bulkAdd(plan.tasks);
    await db.notes.bulkAdd(plan.notes);
    await db.rules.bulkAdd(plan.rules);
    await db.parked.bulkAdd(plan.parked);
    await db.usage.bulkAdd(plan.usage);
    await db.automations.bulkAdd(plan.automations);
    await db.templates.bulkAdd(plan.templates);
  });
}

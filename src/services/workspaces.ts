import { db, ensureDatabaseSeeded } from "../database/db";
import {
  cloneBehavior,
  extractDomain,
  isValidHexColor,
  normalizeUrl,
  savedUrlKey,
} from "../database/defaults";
import type {
  DuplicateGroup,
  SavedTab,
  TabCollection,
  TabSpaceBackupEnvelope,
  TemplateCategory,
  Workspace,
  WorkspaceActivityType,
  WorkspaceBehavior,
  WorkspaceTemplate,
} from "../types";
import { isSupportedUrl } from "./browser";

export interface CreateWorkspaceInput {
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  parentId?: string | null;
  templateId?: string;
  isPrivate?: boolean;
  coverImage?: string;
  expiresAt?: number;
}

export function sortWorkspaces(workspaces: Workspace[]): Workspace[] {
  return [...workspaces].sort((a, b) => {
    if (a.isArchived !== b.isArchived) return a.isArchived ? 1 : -1;
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    if (a.order !== b.order) return a.order - b.order;
    return b.updatedAt - a.updatedAt;
  });
}

/** Sub-spaces sit right after the space they belong to. */
export function nestSpaces(sorted: Workspace[]): Workspace[] {
  const ids = new Set(sorted.map((space) => space.id));
  const isTop = (space: Workspace) => !space.parentId || !ids.has(space.parentId);
  return sorted.filter(isTop).flatMap((space) => [space, ...sorted.filter((child) => child.parentId === space.id && !isTop(child))]);
}

export function findDuplicateTabs(tabs: SavedTab[]): DuplicateGroup[] {
  const buckets = new Map<string, { domain: string; tabIds: string[] }>();
  for (const tab of tabs) {
    const key = normalizeUrl(tab.url);
    const existing = buckets.get(key);
    if (existing) {
      existing.tabIds.push(tab.id);
    } else {
      buckets.set(key, { domain: tab.domain || extractDomain(tab.url), tabIds: [tab.id] });
    }
  }
  const duplicates: DuplicateGroup[] = [];
  for (const [normalizedUrl, group] of buckets.entries()) {
    if (group.tabIds.length > 1) {
      duplicates.push({
        normalizedUrl,
        domain: group.domain,
        count: group.tabIds.length,
        tabIds: group.tabIds,
      });
    }
  }
  return duplicates.sort((a, b) => b.count - a.count);
}

async function logActivity(
  workspaceId: string,
  type: WorkspaceActivityType,
  summary: string,
  timestamp = Date.now(),
): Promise<void> {
  await db.activity.add({
    id: crypto.randomUUID(),
    workspaceId,
    type,
    summary,
    timestamp,
  });
}

export async function createWorkspace(
  input: string | CreateWorkspaceInput,
): Promise<Workspace> {
  await ensureDatabaseSeeded();
  const normalized: CreateWorkspaceInput =
    typeof input === "string" ? { name: input } : input;
  const cleanName = normalized.name.trim();
  if (!cleanName) throw new Error("Workspace name cannot be empty.");
  if (cleanName.length > 60) throw new Error("Workspace name must be 60 characters or fewer.");

  const now = Date.now();
  const existing = await db.workspaces.toArray();
  const nextOrder = existing.length
    ? Math.max(...existing.map((ws) => ws.order)) + 1
    : 0;

  const template = normalized.templateId
    ? await db.templates.get(normalized.templateId)
    : undefined;

  const color = isValidHexColor(normalized.color ?? "")
    ? normalized.color!
    : template?.color ?? "#8b9cf6";

  const workspace: Workspace = {
    id: crypto.randomUUID(),
    name: cleanName,
    description: normalized.description?.trim() || template?.description || undefined,
    color,
    icon: normalized.icon || template?.icon || "folder",
    parentId: normalized.parentId ?? null,
    order: nextOrder,
    isFavorite: false,
    isPinned: false,
    isArchived: false,
    isPrivate: Boolean(normalized.isPrivate),
    coverImage: normalized.coverImage,
    expiresAt: normalized.expiresAt,
    templateId: template?.id,
    appearance: template?.appearance ? { ...template.appearance } : undefined,
    behavior: cloneBehavior(template?.behavior),
    createdAt: now,
    updatedAt: now,
    lastAccessedAt: now,
  };

  await db.transaction(
    "rw",
    [db.workspaces, db.collections, db.tabs, db.activity, db.tasks],
    async () => {
      await db.workspaces.add(workspace);

      if (template) {
        const collectionMap = new Map<string, string>();
        const collections: TabCollection[] = template.defaultCollections.map(
          (colName, index) => {
            const id = crypto.randomUUID();
            collectionMap.set(colName, id);
            return {
              id,
              workspaceId: workspace.id,
              parentId: null,
              name: colName,
              order: index,
              isStarred: false,
              createdAt: now,
              updatedAt: now,
            };
          },
        );
        if (collections.length) {
          await db.collections.bulkAdd(collections);
        }

        const starterTabs: SavedTab[] = template.starterLinks.map((link, position) => ({
          id: crypto.randomUUID(),
          workspaceId: workspace.id,
          collectionId: link.collectionName ? collectionMap.get(link.collectionName) ?? null : null,
          title: link.title,
          url: link.url,
          domain: extractDomain(link.url),
          position,
          tags: [...(link.tags ?? [])],
          isFavorite: false,
          isPinned: false,
          status: "active",
          createdAt: now,
          updatedAt: now,
        }));
        if (starterTabs.length) {
          await db.tabs.bulkAdd(starterTabs);
        }
        await db.tasks.bulkAdd((template.starterTasks ?? []).map((title, index) => ({
          id: crypto.randomUUID(), workspaceId: workspace.id, title, due: null, important: false, doneAt: null,
          createdAt: now + index, updatedAt: now,
        })));
      }

      await logActivity(
        workspace.id,
        template ? "template-applied" : "created",
        template
          ? `Created "${workspace.name}" from ${template.name} template`
          : `Created workspace "${workspace.name}"`,
        now,
      );
    },
  );

  return workspace;
}

export async function updateWorkspace(
  id: string,
  patch: Partial<
    Pick<
      Workspace,
      | "name"
      | "description"
      | "color"
      | "icon"
      | "coverImage"
      | "parentId"
      | "isFavorite"
      | "isPinned"
      | "isPrivate"
      | "expiresAt"
    >
  > & { behavior?: Partial<WorkspaceBehavior> },
): Promise<Workspace> {
  const existing = await db.workspaces.get(id);
  if (!existing) throw new Error("Workspace not found.");
  const now = Date.now();
  const nextName =
    patch.name !== undefined ? patch.name.trim() : existing.name;
  if (!nextName) throw new Error("Workspace name cannot be empty.");
  if (nextName.length > 60) throw new Error("Workspace name must be 60 characters or fewer.");

  const next: Workspace = {
    ...existing,
    ...patch,
    name: nextName,
    color:
      patch.color && isValidHexColor(patch.color) ? patch.color : existing.color,
    behavior: patch.behavior
      ? cloneBehavior({ ...existing.behavior, ...patch.behavior })
      : existing.behavior,
    updatedAt: now,
  };

  await db.transaction("rw", db.workspaces, db.activity, async () => {
    await db.workspaces.put(next);
    if (patch.name !== undefined && patch.name.trim() !== existing.name) {
      await logActivity(id, "renamed", `Renamed "${existing.name}" to "${nextName}"`, now);
    } else if (patch.behavior) {
      await logActivity(id, "customized", `Updated behaviour settings`, now);
    } else {
      await logActivity(id, "updated", `Updated workspace details`, now);
    }
  });

  return next;
}

export async function togglePinWorkspace(id: string): Promise<Workspace> {
  const existing = await db.workspaces.get(id);
  if (!existing) throw new Error("Workspace not found.");
  return updateWorkspace(id, { isPinned: !existing.isPinned });
}

export async function toggleFavoriteWorkspace(id: string): Promise<Workspace> {
  const existing = await db.workspaces.get(id);
  if (!existing) throw new Error("Workspace not found.");
  return updateWorkspace(id, { isFavorite: !existing.isFavorite });
}

export async function archiveWorkspace(id: string): Promise<Workspace> {
  const existing = await db.workspaces.get(id);
  if (!existing) throw new Error("Workspace not found.");
  const now = Date.now();
  const updated: Workspace = {
    ...existing,
    isArchived: true,
    isPinned: false,
    updatedAt: now,
  };
  await db.transaction("rw", db.workspaces, db.activity, async () => {
    await db.workspaces.put(updated);
    await logActivity(id, "archived", `Archived "${existing.name}"`, now);
  });
  return updated;
}

export async function unarchiveWorkspace(id: string): Promise<Workspace> {
  const existing = await db.workspaces.get(id);
  if (!existing) throw new Error("Workspace not found.");
  const now = Date.now();
  const updated: Workspace = {
    ...existing,
    isArchived: false,
    updatedAt: now,
  };
  await db.transaction("rw", db.workspaces, db.activity, async () => {
    await db.workspaces.put(updated);
    await logActivity(id, "unarchived", `Restored "${existing.name}" from archive`, now);
  });
  return updated;
}

export async function duplicateWorkspace(id: string): Promise<Workspace> {
  const source = await db.workspaces.get(id);
  if (!source) throw new Error("Workspace not found.");
  const now = Date.now();
  const all = await db.workspaces.toArray();
  const nextOrder = all.length ? Math.max(...all.map((ws) => ws.order)) + 1 : 0;

  const copy: Workspace = {
    ...source,
    id: crypto.randomUUID(),
    name: `${source.name} (Copy)`.slice(0, 60),
    order: nextOrder,
    isPinned: false,
    isArchived: false,
    appearance: source.appearance ? { ...source.appearance } : undefined,
    behavior: cloneBehavior(source.behavior),
    createdAt: now,
    updatedAt: now,
    lastAccessedAt: now,
  };

  await db.transaction(
    "rw",
    [db.workspaces, db.collections, db.tabs, db.activity, db.tasks, db.notes],
    async () => {
      await db.workspaces.add(copy);

      const sourceCollections = await db.collections
        .where("workspaceId")
        .equals(id)
        .toArray();
      const collectionIdMap = new Map<string, string>();
      const clonedCollections: TabCollection[] = sourceCollections.map((col) => {
        const newId = crypto.randomUUID();
        collectionIdMap.set(col.id, newId);
        return {
          ...col,
          id: newId,
          workspaceId: copy.id,
          createdAt: now,
          updatedAt: now,
        };
      }).map((col) => ({ ...col, parentId: (col.parentId && collectionIdMap.get(col.parentId)) || null }));
      if (clonedCollections.length) {
        await db.collections.bulkAdd(clonedCollections);
      }

      const sourceTabs = await db.tabs.where("workspaceId").equals(id).toArray();
      const clonedTabs: SavedTab[] = sourceTabs.map((tab) => ({
        ...tab,
        id: crypto.randomUUID(),
        workspaceId: copy.id,
        collectionId: tab.collectionId ? collectionIdMap.get(tab.collectionId) ?? null : null,
        tags: [...tab.tags],
        createdAt: now,
        updatedAt: now,
      }));
      if (clonedTabs.length) {
        await db.tabs.bulkAdd(clonedTabs);
      }

      const [tasks, notes] = await Promise.all([
        db.tasks.where("workspaceId").equals(id).toArray(),
        db.notes.where("workspaceId").equals(id).toArray(),
      ]);
      const own = <T,>(row: T) => ({ ...row, id: crypto.randomUUID(), workspaceId: copy.id });
      await db.tasks.bulkAdd(tasks.map(own));
      await db.notes.bulkAdd(notes.map(own));

      await logActivity(copy.id, "duplicated", `Duplicated from "${source.name}"`, now);
    },
  );

  return copy;
}

export async function reorderWorkspaces(orderedIds: string[]): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", db.workspaces, async () => {
    for (let index = 0; index < orderedIds.length; index++) {
      await db.workspaces.update(orderedIds[index], { order: index, updatedAt: now });
    }
  });
}

export async function touchWorkspaceAccess(id: string): Promise<void> {
  await db.workspaces.update(id, { lastAccessedAt: Date.now() });
}

export async function deleteWorkspace(id: string): Promise<void> {
  await db.transaction(
    "rw",
    [db.workspaces, db.collections, db.tabs, db.sessions, db.activity, db.tasks, db.notes, db.rules, db.parked, db.usage, db.automations, db.closed],
    async () => {
      // Re-parent child sub-workspaces instead of silently destroying them.
      await db.workspaces.where("parentId").equals(id).modify({ parentId: null });
      await db.workspaces.delete(id);
      await db.collections.where("workspaceId").equals(id).delete();
      await db.tabs.where("workspaceId").equals(id).delete();
      await db.sessions.where("workspaceId").equals(id).delete();
      await db.activity.where("workspaceId").equals(id).delete();
      await db.tasks.where("workspaceId").equals(id).delete();
      await db.notes.where("workspaceId").equals(id).delete();
      await db.rules.where("workspaceId").equals(id).delete();
      await db.parked.where("workspaceId").equals(id).delete();
      await db.usage.where("workspaceId").equals(id).delete();
      await db.closed.where("workspaceId").equals(id).delete();
      await db.automations.filter((row) => row.inSpace === id || row.toSpace === id).delete();
    },
  );
}

// --- Collections ---

export async function listCollections(workspaceId: string): Promise<TabCollection[]> {
  return db.collections.where("workspaceId").equals(workspaceId).sortBy("order");
}

export async function createCollection(
  workspaceId: string,
  name: string,
  color?: string,
): Promise<TabCollection> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Collection name cannot be empty.");
  const existing = await listCollections(workspaceId);
  const now = Date.now();
  const collection: TabCollection = {
    id: crypto.randomUUID(),
    workspaceId,
    parentId: null,
    name: cleanName,
    color: color && isValidHexColor(color) ? color : undefined,
    order: existing.length ? Math.max(...existing.map((c) => c.order)) + 1 : 0,
    isStarred: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.transaction("rw", db.collections, db.activity, async () => {
    await db.collections.add(collection);
    await logActivity(workspaceId, "collection-created", `Created collection "${cleanName}"`, now);
  });
  return collection;
}

export async function deleteCollection(collectionId: string): Promise<void> {
  await db.transaction("rw", db.collections, db.tabs, db.rules, async () => {
    await db.rules.filter((rule) => rule.collectionId === collectionId).modify({ collectionId: null });
    await db.tabs.where("collectionId").equals(collectionId).modify({ collectionId: null });
    // Folders inside it move up a level.
    const parentId = (await db.collections.get(collectionId))?.parentId ?? null;
    await db.collections.where("parentId").equals(collectionId).modify({ parentId });
    await db.collections.delete(collectionId);
  });
}

// --- Tabs & Sessions ---

export async function getWorkspaceTabs(workspaceId: string): Promise<SavedTab[]> {
  return db.tabs.where("workspaceId").equals(workspaceId).sortBy("position");
}

export interface IncomingLink {
  title: string;
  url: string;
  favicon?: string;
  pinned?: boolean;
}

/** Adds links to a space's shelf and returns the new ids. Never removes or rewrites what is there. */
export async function saveLinks(
  workspaceId: string,
  groups: Array<{ collectionId: string | null; links: IncomingLink[] }>,
): Promise<string[]> {
  return db.transaction("rw", db.tabs, db.workspaces, db.activity, async () => {
    if (!(await db.workspaces.get(workspaceId))) throw new Error("That space no longer exists.");
    const existing = await getWorkspaceTabs(workspaceId);
    const seen = new Set(existing.map((tab) => savedUrlKey(tab.url)));
    let position = existing.reduce((max, tab) => Math.max(max, tab.position), -1) + 1;
    const now = Date.now();
    const fresh: SavedTab[] = [];
    for (const { collectionId, links } of groups) {
      for (const link of links) {
        const key = savedUrlKey(link.url);
        if (!isSupportedUrl(link.url) || seen.has(key)) continue;
        seen.add(key);
        fresh.push({
          id: crypto.randomUUID(),
          workspaceId,
          collectionId,
          title: link.title.trim() || link.url,
          url: link.url,
          domain: extractDomain(link.url),
          favicon: link.favicon,
          position: position++,
          tags: [],
          isFavorite: false,
          isPinned: Boolean(link.pinned),
          status: "active",
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    if (fresh.length) {
      await db.tabs.bulkAdd(fresh);
      await db.workspaces.update(workspaceId, { updatedAt: now });
      await logActivity(workspaceId, "tabs-saved", `Kept ${fresh.length} link${fresh.length === 1 ? "" : "s"}`, now);
    }
    return fresh.map((tab) => tab.id);
  });
}

export async function saveTabs(
  workspaceId: string,
  incoming: IncomingLink[],
  collectionId: string | null = null,
): Promise<{ added: number; skipped: number; ids: string[] }> {
  const ids = await saveLinks(workspaceId, [{ collectionId, links: incoming }]);
  return { added: ids.length, skipped: incoming.length - ids.length, ids };
}

/** Sets a page aside to read, keeping it first if it isn't on the shelf yet. */
export async function readLater(workspaceId: string, link: IncomingLink, collectionId: string | null = null): Promise<void> {
  await db.transaction("rw", db.tabs, db.workspaces, db.activity, async () => {
    await saveTabs(workspaceId, [link], collectionId);
    const key = savedUrlKey(link.url);
    const saved = (await getWorkspaceTabs(workspaceId)).find((tab) => savedUrlKey(tab.url) === key);
    if (!saved) throw new Error("This page can't be kept. TabSpace only keeps web pages and local files.");
    await db.tabs.update(saved.id, { queuedAt: saved.queuedAt ?? Date.now() });
  });
}

export async function setQueued(id: string, queued: boolean): Promise<void> {
  await db.tabs.update(id, { queuedAt: queued ? Date.now() : undefined });
}

export async function markTabOpened(id: string): Promise<void> {
  await db.tabs.update(id, { lastOpenedAt: Date.now() });
}

/** Days since a saved link was last opened (or saved, if never opened). */
export function idleDays(tab: Pick<SavedTab, "createdAt" | "lastOpenedAt">, now = Date.now()): number {
  return Math.floor((now - Math.max(tab.createdAt, tab.lastOpenedAt ?? 0)) / 86_400_000);
}

export async function removeSavedTab(id: string): Promise<void> {
  await db.tabs.delete(id);
}

export async function toggleTabFavorite(id: string): Promise<void> {
  const tab = await db.tabs.get(id);
  if (!tab) return;
  await db.tabs.update(id, { isFavorite: !tab.isFavorite, updatedAt: Date.now() });
}

export async function toggleTabPinned(id: string): Promise<void> {
  const tab = await db.tabs.get(id);
  if (!tab) return;
  await db.tabs.update(id, { isPinned: !tab.isPinned, updatedAt: Date.now() });
}

export async function assignTabCollection(
  tabId: string,
  collectionId: string | null,
): Promise<void> {
  await db.tabs.update(tabId, { collectionId, updatedAt: Date.now() });
}

// --- Templates ---

export async function listTemplates(): Promise<WorkspaceTemplate[]> {
  await ensureDatabaseSeeded();
  const templates = await db.templates.toArray();
  return templates.sort((a, b) => {
    if (a.isBuiltIn !== b.isBuiltIn) return a.isBuiltIn ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export async function saveWorkspaceAsTemplate(
  workspaceId: string,
  name: string,
  description?: string,
  category: TemplateCategory = "custom",
): Promise<WorkspaceTemplate> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Template name cannot be empty.");
  const workspace = await db.workspaces.get(workspaceId);
  if (!workspace) throw new Error("Workspace not found.");
  const [collections, tabs] = await Promise.all([
    listCollections(workspaceId),
    getWorkspaceTabs(workspaceId),
  ]);
  const colNameById = new Map(collections.map((c) => [c.id, c.name]));
  const now = Date.now();
  const template: WorkspaceTemplate = {
    id: `tpl-${crypto.randomUUID()}`,
    name: cleanName,
    description: description?.trim() || workspace.description || "Custom workspace template",
    category,
    icon: workspace.icon,
    color: workspace.color,
    isBuiltIn: false,
    defaultCollections: collections.map((c) => c.name),
    starterLinks: tabs.slice(0, 25).map((tab) => ({
      title: tab.title,
      url: tab.url,
      collectionName: tab.collectionId ? colNameById.get(tab.collectionId) : undefined,
      tags: [...tab.tags],
    })),
    appearance: workspace.appearance ? { ...workspace.appearance } : undefined,
    behavior: { ...workspace.behavior },
    createdAt: now,
    updatedAt: now,
  };
  await db.templates.add(template);
  return template;
}

export async function deleteTemplate(templateId: string): Promise<void> {
  const template = await db.templates.get(templateId);
  if (!template) return;
  if (template.isBuiltIn) throw new Error("Built-in templates cannot be deleted.");
  await db.templates.delete(templateId);
}

// --- Activity & Backup ---

export async function exportWorkspaceBackup(): Promise<TabSpaceBackupEnvelope> {
  await ensureDatabaseSeeded();
  const [
    workspaces,
    collections,
    tabs,
    sessions,
    templates,
    customizationProfiles,
    preferences,
    activity,
    tasks,
    notes,
    rules,
    parked,
    usage,
    automations,
  ] = await Promise.all([
    db.workspaces.toArray(),
    db.collections.toArray(),
    db.tabs.toArray(),
    db.sessions.toArray(),
    db.templates.toArray(),
    db.customizationProfiles.toArray(),
    db.preferences.get("global"),
    db.activity.toArray(),
    db.tasks.toArray(),
    db.notes.toArray(),
    db.rules.toArray(),
    db.parked.toArray(),
    db.usage.toArray(),
    db.automations.toArray(),
  ]);

  return {
    format: "tabspace-backup",
    schemaVersion: 5,
    exportedAt: Date.now(),
    workspaces,
    collections,
    tabs,
    sessions,
    tasks,
    notes,
    rules,
    parked,
    usage,
    automations,
    templates,
    customizationProfiles,
    preferences: preferences ?? null,
    activity,
  };
}

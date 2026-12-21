import { db } from "../database/db";
import type { SavedSession, SavedTab, Workspace } from "../types";
import { getCurrentWindowTabs, restoreTabs } from "./browser";

const DEFAULT_WORKSPACES: Array<Pick<Workspace, "name" | "description" | "color" | "icon">> = [
  { name: "Development", description: "Code, docs and tools", color: "#8B9CF6", icon: "code" },
  { name: "Research", description: "Reading and references", color: "#65BFA8", icon: "book-open" },
  { name: "Personal", description: "Everything outside work", color: "#E6A66A", icon: "coffee" },
];

export async function ensureSeedWorkspaces(): Promise<void> {
  if (await db.workspaces.count()) return;
  const now = Date.now();
  await db.workspaces.bulkAdd(DEFAULT_WORKSPACES.map((item) => ({
    ...item, id: crypto.randomUUID(), createdAt: now, updatedAt: now,
  })));
}

export async function listWorkspaces(): Promise<Workspace[]> {
  await ensureSeedWorkspaces();
  return db.workspaces.orderBy("updatedAt").reverse().toArray();
}

export async function createWorkspace(name: string): Promise<Workspace> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Workspace name cannot be empty.");
  const now = Date.now();
  const workspace: Workspace = {
    id: crypto.randomUUID(), name: cleanName, color: "#8B9CF6",
    icon: "folder", createdAt: now, updatedAt: now,
  };
  await db.workspaces.add(workspace);
  return workspace;
}

export async function renameWorkspace(id: string, name: string): Promise<void> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Workspace name cannot be empty.");
  await db.workspaces.update(id, { name: cleanName, updatedAt: Date.now() });
}

export async function deleteWorkspace(id: string): Promise<void> {
  await db.transaction("rw", db.workspaces, db.tabs, db.sessions, async () => {
    await db.workspaces.delete(id);
    await db.tabs.where("workspaceId").equals(id).delete();
    await db.sessions.where("workspaceId").equals(id).delete();
  });
}

export async function saveCurrentTabs(workspaceId: string): Promise<number> {
  const current = await getCurrentWindowTabs();
  const now = Date.now();
  const saved: SavedTab[] = current.map((tab, position) => ({
    id: crypto.randomUUID(), workspaceId, title: tab.title, url: tab.url,
    favicon: tab.favicon, position, createdAt: now,
  }));

  await db.transaction("rw", db.tabs, db.sessions, db.workspaces, async () => {
    await db.tabs.where("workspaceId").equals(workspaceId).delete();
    if (saved.length) await db.tabs.bulkAdd(saved);
    const session: SavedSession = {
      id: crypto.randomUUID(), workspaceId, tabs: saved, savedAt: now,
    };
    await db.sessions.add(session);
    await db.workspaces.update(workspaceId, { updatedAt: now });
  });
  return saved.length;
}

export async function getWorkspaceTabs(workspaceId: string): Promise<SavedTab[]> {
  return db.tabs.where("workspaceId").equals(workspaceId).sortBy("position");
}

export async function restoreWorkspace(workspaceId: string): Promise<number> {
  const tabs = await getWorkspaceTabs(workspaceId);
  await restoreTabs(tabs);
  return tabs.length;
}

export async function removeSavedTab(id: string): Promise<void> {
  await db.tabs.delete(id);
}

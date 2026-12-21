import { create } from "zustand";
import type { SavedTab, Workspace } from "../types";
import * as workspaceService from "../services/workspaces";

interface WorkspaceState {
  workspaces: Workspace[];
  selectedId: string | null;
  tabs: SavedTab[];
  loading: boolean;
  error: string | null;
  initialize: () => Promise<void>;
  select: (id: string) => Promise<void>;
  create: (name: string) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  saveCurrent: () => Promise<number>;
  restore: () => Promise<number>;
  refreshTabs: () => Promise<void>;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  selectedId: null,
  tabs: [],
  loading: false,
  error: null,

  initialize: async () => {
    set({ loading: true, error: null });
    try {
      const workspaces = await workspaceService.listWorkspaces();
      const selectedId = get().selectedId ?? workspaces[0]?.id ?? null;
      set({ workspaces, selectedId, loading: false });
      if (selectedId) await get().refreshTabs();
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Could not load workspaces." });
    }
  },

  select: async (id) => {
    set({ selectedId: id });
    await get().refreshTabs();
  },

  create: async (name) => {
    await workspaceService.createWorkspace(name);
    await get().initialize();
  },

  rename: async (id, name) => {
    await workspaceService.renameWorkspace(id, name);
    await get().initialize();
  },

  remove: async (id) => {
    await workspaceService.deleteWorkspace(id);
    const remaining = get().workspaces.filter((workspace) => workspace.id !== id);
    set({ workspaces: remaining, selectedId: remaining[0]?.id ?? null, tabs: [] });
    await get().initialize();
  },

  saveCurrent: async () => {
    const id = get().selectedId;
    if (!id) return 0;
    const count = await workspaceService.saveCurrentTabs(id);
    await get().refreshTabs();
    await get().initialize();
    return count;
  },

  restore: async () => {
    const id = get().selectedId;
    if (!id) return 0;
    return workspaceService.restoreWorkspace(id);
  },

  refreshTabs: async () => {
    const id = get().selectedId;
    if (!id) { set({ tabs: [] }); return; }
    const tabs = await workspaceService.getWorkspaceTabs(id);
    set({ tabs });
  },
}));

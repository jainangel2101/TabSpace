import { create } from "zustand";
import type {
  DuplicateGroup,
  SavedSession,
  SavedTab,
  TabCollection,
  TemplateCategory,
  Workspace,
  WorkspaceActivity,
  WorkspaceAppearance,
  WorkspaceBehavior,
  WorkspaceTemplate,
} from "../types";
import * as workspaceService from "../services/workspaces";
import * as customizationService from "../services/customization";

interface WorkspaceState {
  workspaces: Workspace[];
  templates: WorkspaceTemplate[];
  selectedId: string | null;
  tabs: SavedTab[];
  collections: TabCollection[];
  sessions: SavedSession[];
  activity: WorkspaceActivity[];
  duplicates: DuplicateGroup[];
  loading: boolean;
  error: string | null;
  initialize: () => Promise<void>;
  select: (id: string) => Promise<void>;
  create: (input: string | workspaceService.CreateWorkspaceInput) => Promise<Workspace>;
  update: (
    id: string,
    patch: Parameters<typeof workspaceService.updateWorkspace>[1],
  ) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  togglePin: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  archive: (id: string) => Promise<void>;
  unarchive: (id: string) => Promise<void>;
  duplicate: (id: string) => Promise<Workspace>;
  reorder: (orderedIds: string[]) => Promise<void>;
  updateBehavior: (id: string, patch: Partial<WorkspaceBehavior>) => Promise<void>;
  updateAppearance: (id: string, patch: WorkspaceAppearance) => Promise<void>;
  clearAppearance: (id: string) => Promise<void>;
  saveCurrent: (sessionName?: string) => Promise<number>;
  restore: () => Promise<number>;
  restoreSessionSnapshot: (sessionId: string) => Promise<number>;
  deleteSessionSnapshot: (sessionId: string) => Promise<void>;
  createCollection: (name: string, color?: string) => Promise<void>;
  deleteCollection: (collectionId: string) => Promise<void>;
  removeTab: (tabId: string) => Promise<void>;
  toggleTabFavorite: (tabId: string) => Promise<void>;
  toggleTabPinned: (tabId: string) => Promise<void>;
  assignTabCollection: (tabId: string, collectionId: string | null) => Promise<void>;
  saveAsTemplate: (name: string, description?: string, category?: TemplateCategory) => Promise<void>;
  deleteCustomTemplate: (templateId: string) => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;
  clearError: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  templates: [],
  selectedId: null,
  tabs: [],
  collections: [],
  sessions: [],
  activity: [],
  duplicates: [],
  loading: false,
  error: null,

  initialize: async () => {
    set({ loading: true, error: null });
    try {
      const [workspaces, templates] = await Promise.all([
        workspaceService.listWorkspaces({ includeArchived: true }),
        workspaceService.listTemplates(),
      ]);
      const currentSelected = get().selectedId;
      const stillExists = currentSelected && workspaces.some((ws) => ws.id === currentSelected);
      const firstActive = workspaces.find((ws) => !ws.isArchived);
      const selectedId = stillExists
        ? currentSelected
        : firstActive?.id ?? workspaces[0]?.id ?? null;

      set({ workspaces, templates, selectedId, loading: false });
      if (selectedId) await get().refreshWorkspaceData();
    } catch (error) {
      set({
        loading: false,
        error: error instanceof Error ? error.message : "Could not load workspaces.",
      });
    }
  },

  select: async (id) => {
    set({ selectedId: id, error: null });
    void workspaceService.touchWorkspaceAccess(id);
    await get().refreshWorkspaceData();
  },

  create: async (input) => {
    const created = await workspaceService.createWorkspace(input);
    const [workspaces, templates] = await Promise.all([
      workspaceService.listWorkspaces({ includeArchived: true }),
      workspaceService.listTemplates(),
    ]);
    set({ workspaces, templates, selectedId: created.id, error: null });
    await get().refreshWorkspaceData();
    return created;
  },

  update: async (id, patch) => {
    await workspaceService.updateWorkspace(id, patch);
    await get().initialize();
  },

  rename: async (id, name) => {
    await workspaceService.renameWorkspace(id, name);
    await get().initialize();
  },

  remove: async (id) => {
    await workspaceService.deleteWorkspace(id);
    const remaining = get().workspaces.filter((ws) => ws.id !== id);
    const nextSelected = remaining.find((ws) => !ws.isArchived)?.id ?? remaining[0]?.id ?? null;
    set({
      workspaces: remaining,
      selectedId: get().selectedId === id ? nextSelected : get().selectedId,
      tabs: [],
      collections: [],
      sessions: [],
      activity: [],
      duplicates: [],
    });
    await get().initialize();
  },

  togglePin: async (id) => {
    await workspaceService.togglePinWorkspace(id);
    await get().initialize();
  },

  toggleFavorite: async (id) => {
    await workspaceService.toggleFavoriteWorkspace(id);
    await get().initialize();
  },

  archive: async (id) => {
    await workspaceService.archiveWorkspace(id);
    const workspaces = await workspaceService.listWorkspaces({ includeArchived: true });
    const nextActive = workspaces.find((ws) => !ws.isArchived);
    set({
      workspaces,
      selectedId: get().selectedId === id ? nextActive?.id ?? id : get().selectedId,
    });
    await get().refreshWorkspaceData();
  },

  unarchive: async (id) => {
    await workspaceService.unarchiveWorkspace(id);
    await get().initialize();
  },

  duplicate: async (id) => {
    const copy = await workspaceService.duplicateWorkspace(id);
    const workspaces = await workspaceService.listWorkspaces({ includeArchived: true });
    set({ workspaces, selectedId: copy.id });
    await get().refreshWorkspaceData();
    return copy;
  },

  reorder: async (orderedIds) => {
    await workspaceService.reorderWorkspaces(orderedIds);
    const workspaces = await workspaceService.listWorkspaces({ includeArchived: true });
    set({ workspaces });
  },

  updateBehavior: async (id, patch) => {
    await workspaceService.updateWorkspace(id, { behavior: patch });
    await get().initialize();
  },

  updateAppearance: async (id, patch) => {
    const updated = await customizationService.updateWorkspaceAppearance(id, patch);
    set({
      workspaces: get().workspaces.map((ws) => (ws.id === id ? updated : ws)),
    });
    if (get().selectedId === id) {
      const activity = await workspaceService.listWorkspaceActivity(id);
      set({ activity });
    }
  },

  clearAppearance: async (id) => {
    const updated = await customizationService.clearWorkspaceAppearance(id);
    set({
      workspaces: get().workspaces.map((ws) => (ws.id === id ? updated : ws)),
    });
    if (get().selectedId === id) {
      const activity = await workspaceService.listWorkspaceActivity(id);
      set({ activity });
    }
  },

  saveCurrent: async (sessionName) => {
    const id = get().selectedId;
    if (!id) return 0;
    const { count } = await workspaceService.saveCurrentTabs(id, { sessionName });
    await get().initialize();
    return count;
  },

  restore: async () => {
    const id = get().selectedId;
    if (!id) return 0;
    const count = await workspaceService.restoreWorkspace(id);
    await get().refreshWorkspaceData();
    return count;
  },

  restoreSessionSnapshot: async (sessionId) => {
    const count = await workspaceService.restoreSession(sessionId);
    await get().refreshWorkspaceData();
    return count;
  },

  deleteSessionSnapshot: async (sessionId) => {
    await workspaceService.deleteSession(sessionId);
    await get().refreshWorkspaceData();
  },

  createCollection: async (name, color) => {
    const id = get().selectedId;
    if (!id) return;
    await workspaceService.createCollection(id, name, color);
    await get().refreshWorkspaceData();
  },

  deleteCollection: async (collectionId) => {
    await workspaceService.deleteCollection(collectionId);
    await get().refreshWorkspaceData();
  },

  removeTab: async (tabId) => {
    await workspaceService.removeSavedTab(tabId);
    await get().refreshWorkspaceData();
  },

  toggleTabFavorite: async (tabId) => {
    await workspaceService.toggleTabFavorite(tabId);
    await get().refreshWorkspaceData();
  },

  toggleTabPinned: async (tabId) => {
    await workspaceService.toggleTabPinned(tabId);
    await get().refreshWorkspaceData();
  },

  assignTabCollection: async (tabId, collectionId) => {
    await workspaceService.assignTabCollection(tabId, collectionId);
    await get().refreshWorkspaceData();
  },

  saveAsTemplate: async (name, description, category) => {
    const id = get().selectedId;
    if (!id) return;
    await workspaceService.saveWorkspaceAsTemplate(id, name, description, category);
    const templates = await workspaceService.listTemplates();
    set({ templates });
  },

  deleteCustomTemplate: async (templateId) => {
    await workspaceService.deleteTemplate(templateId);
    const templates = await workspaceService.listTemplates();
    set({ templates });
  },

  refreshWorkspaceData: async () => {
    const id = get().selectedId;
    if (!id) {
      set({ tabs: [], collections: [], sessions: [], activity: [], duplicates: [] });
      return;
    }
    const [tabs, collections, sessions, activity] = await Promise.all([
      workspaceService.getWorkspaceTabs(id),
      workspaceService.listCollections(id),
      workspaceService.listWorkspaceSessions(id),
      workspaceService.listWorkspaceActivity(id),
    ]);
    const duplicates = workspaceService.findDuplicateTabs(tabs);
    set({ tabs, collections, sessions, activity, duplicates });
  },

  clearError: () => set({ error: null }),
}));

import { create } from "zustand";
import { DEFAULT_PREFERENCES } from "../database/defaults";
import * as customizationService from "../services/customization";
import type {
  AppPreferences,
  CustomizationProfile,
  DashboardWidgetConfig,
} from "../types";

interface CustomizationState {
  preferences: AppPreferences;
  profiles: CustomizationProfile[];
  systemPrefersDark: boolean;
  initialized: boolean;
  error: string | null;
  initialize: () => Promise<void>;
  setSystemPrefersDark: (prefersDark: boolean) => void;
  updateGlobal: (patch: Partial<Omit<AppPreferences, "id">>) => Promise<void>;
  updateWidgets: (widgets: DashboardWidgetConfig[]) => Promise<void>;
  applyProfile: (profileId: string) => Promise<void>;
  saveCurrentAsProfile: (name: string, description?: string) => Promise<CustomizationProfile>;
  deleteProfile: (profileId: string) => Promise<void>;
  resetAll: () => Promise<void>;
  clearError: () => void;
}

const detectSystemDark = (): boolean => {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
};

export const useCustomizationStore = create<CustomizationState>((set, get) => ({
  preferences: DEFAULT_PREFERENCES,
  profiles: [],
  systemPrefersDark: detectSystemDark(),
  initialized: false,
  error: null,

  initialize: async () => {
    try {
      const [preferences, profiles] = await Promise.all([
        customizationService.getPreferences(),
        customizationService.listProfiles(),
      ]);
      set({
        preferences,
        profiles,
        systemPrefersDark: detectSystemDark(),
        initialized: true,
        error: null,
      });
    } catch (error) {
      set({
        initialized: true,
        error: error instanceof Error ? error.message : "Could not load customization preferences.",
      });
    }
  },

  setSystemPrefersDark: (prefersDark) => set({ systemPrefersDark: prefersDark }),

  updateGlobal: async (patch) => {
    const previous = get().preferences;
    const optimistic: AppPreferences = {
      ...previous,
      ...patch,
      activeProfileId:
        "activeProfileId" in patch ? (patch.activeProfileId ?? null) : null,
      id: "global",
      updatedAt: Date.now(),
    };
    set({ preferences: optimistic, error: null });
    try {
      const saved = await customizationService.updatePreferences({
        ...patch,
        activeProfileId: optimistic.activeProfileId,
      });
      set({ preferences: saved });
    } catch (error) {
      set({
        preferences: previous,
        error: error instanceof Error ? error.message : "Failed to save appearance setting.",
      });
    }
  },

  updateWidgets: async (widgets) => {
    const previous = get().preferences;
    set({
      preferences: { ...previous, widgets, updatedAt: Date.now() },
      error: null,
    });
    try {
      const saved = await customizationService.updateWidgets(widgets);
      set({ preferences: saved });
    } catch (error) {
      set({
        preferences: previous,
        error: error instanceof Error ? error.message : "Failed to update widgets.",
      });
    }
  },

  applyProfile: async (profileId) => {
    try {
      const saved = await customizationService.applyProfile(profileId);
      set({ preferences: saved, error: null });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Could not apply profile.",
      });
    }
  },

  saveCurrentAsProfile: async (name, description) => {
    const profile = await customizationService.saveCurrentAsProfile(name, description);
    const [preferences, profiles] = await Promise.all([
      customizationService.getPreferences(),
      customizationService.listProfiles(),
    ]);
    set({ preferences, profiles, error: null });
    return profile;
  },

  deleteProfile: async (profileId) => {
    await customizationService.deleteProfile(profileId);
    const [preferences, profiles] = await Promise.all([
      customizationService.getPreferences(),
      customizationService.listProfiles(),
    ]);
    set({ preferences, profiles, error: null });
  },

  resetAll: async () => {
    const saved = await customizationService.resetPreferences();
    set({ preferences: saved, error: null });
  },

  clearError: () => set({ error: null }),
}));

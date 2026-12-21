import { db, ensureDatabaseSeeded } from "../database/db";
import {
  DEFAULT_APPEARANCE,
  DEFAULT_PREFERENCES,
  GRADIENT_PRESETS,
  hexToRgb,
  isValidHexColor,
} from "../database/defaults";
import type {
  AppearanceSettings,
  AppPreferences,
  CustomizationProfile,
  DashboardWidgetConfig,
  EffectiveAppearance,
  LayoutMode,
  Workspace,
  WorkspaceAppearance,
} from "../types";

export const MAX_WALLPAPER_BYTES = 2 * 1024 * 1024;
const ALLOWED_WALLPAPER_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export function resolveEffectiveAppearance(
  preferences: AppPreferences,
  workspace: Workspace | null | undefined,
  systemPrefersDark: boolean,
): EffectiveAppearance {
  const wsOverride = workspace?.appearance ?? {};
  const hasWorkspaceOverride = Boolean(
    workspace?.appearance &&
      Object.values(workspace.appearance).some((value) => value !== undefined),
  );

  const merged: AppearanceSettings = {
    themeMode: wsOverride.themeMode ?? preferences.themeMode ?? DEFAULT_APPEARANCE.themeMode,
    accentColor: isValidHexColor(wsOverride.accentColor ?? "")
      ? wsOverride.accentColor!
      : isValidHexColor(preferences.accentColor)
        ? preferences.accentColor
        : DEFAULT_APPEARANCE.accentColor,
    backgroundStyle:
      wsOverride.backgroundStyle ?? preferences.backgroundStyle ?? DEFAULT_APPEARANCE.backgroundStyle,
    gradientPreset:
      wsOverride.gradientPreset ?? preferences.gradientPreset ?? DEFAULT_APPEARANCE.gradientPreset,
    wallpaperDataUrl: wsOverride.wallpaperDataUrl ?? preferences.wallpaperDataUrl,
    wallpaperDim:
      typeof wsOverride.wallpaperDim === "number"
        ? wsOverride.wallpaperDim
        : preferences.wallpaperDim ?? DEFAULT_APPEARANCE.wallpaperDim,
    wallpaperBlur:
      typeof wsOverride.wallpaperBlur === "number"
        ? wsOverride.wallpaperBlur
        : preferences.wallpaperBlur ?? DEFAULT_APPEARANCE.wallpaperBlur,
    fontFamily: wsOverride.fontFamily ?? preferences.fontFamily ?? DEFAULT_APPEARANCE.fontFamily,
    uiStyle: wsOverride.uiStyle ?? preferences.uiStyle ?? DEFAULT_APPEARANCE.uiStyle,
    density: wsOverride.density ?? preferences.density ?? DEFAULT_APPEARANCE.density,
    surfaceStyle:
      wsOverride.surfaceStyle ?? preferences.surfaceStyle ?? DEFAULT_APPEARANCE.surfaceStyle,
    sidebarStyle:
      wsOverride.sidebarStyle ?? preferences.sidebarStyle ?? DEFAULT_APPEARANCE.sidebarStyle,
    motion: wsOverride.motion ?? preferences.motion ?? DEFAULT_APPEARANCE.motion,
    layout: resolveEffectiveLayout(preferences, workspace),
  };

  const resolvedTheme: "dark" | "light" =
    merged.themeMode === "system" ? (systemPrefersDark ? "dark" : "light") : merged.themeMode;

  const { r, g, b } = hexToRgb(merged.accentColor);
  const accentSoft = `rgba(${r}, ${g}, ${b}, ${resolvedTheme === "dark" ? 0.14 : 0.12})`;
  const accentBorder = `rgba(${r}, ${g}, ${b}, ${resolvedTheme === "dark" ? 0.32 : 0.28})`;

  return {
    ...merged,
    resolvedTheme,
    accentSoft,
    accentBorder,
    hasWorkspaceOverride,
  };
}

export function resolveEffectiveLayout(
  preferences: AppPreferences,
  workspace: Workspace | null | undefined,
): LayoutMode {
  if (workspace?.behavior?.defaultLayout && workspace.behavior.defaultLayout !== "inherit") {
    return workspace.behavior.defaultLayout;
  }
  if (workspace?.appearance?.layout) {
    return workspace.appearance.layout;
  }
  return preferences.layout ?? DEFAULT_APPEARANCE.layout;
}

export function resolveGradientCss(effective: EffectiveAppearance): string {
  if (effective.backgroundStyle !== "gradient") return "none";
  const preset =
    GRADIENT_PRESETS.find((item) => item.id === effective.gradientPreset) ?? GRADIENT_PRESETS[0];
  return effective.resolvedTheme === "dark" ? preset.dark : preset.light;
}

export function buildAppearanceCssVars(effective: EffectiveAppearance): Record<string, string> {
  const { r, g, b } = hexToRgb(effective.accentColor);
  const gradient = resolveGradientCss(effective);
  const contrastText = r * 0.299 + g * 0.587 + b * 0.114 > 155 ? "#0e1118" : "#ffffff";

  return {
    "--accent": effective.accentColor,
    "--accent-rgb": `${r}, ${g}, ${b}`,
    "--accent-soft": effective.accentSoft,
    "--accent-border": effective.accentBorder,
    "--accent-ink": contrastText,
    "--bg-gradient": gradient,
    "--wallpaper-dim": String(Math.min(0.85, Math.max(0, effective.wallpaperDim))),
    "--wallpaper-blur": `${Math.min(20, Math.max(0, effective.wallpaperBlur))}px`,
  };
}

export function validateWallpaperFile(file: { type: string; size: number }): string | null {
  if (!ALLOWED_WALLPAPER_TYPES.has(file.type)) {
    return "Please choose a PNG, JPG, WebP, or GIF image.";
  }
  if (file.size > MAX_WALLPAPER_BYTES) {
    return "Wallpaper image must be 2 MB or smaller.";
  }
  return null;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  const validationError = validateWallpaperFile(file);
  if (validationError) return Promise.reject(new Error(validationError));

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image file."));
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

export async function getPreferences(): Promise<AppPreferences> {
  await ensureDatabaseSeeded();
  const prefs = await db.preferences.get("global");
  if (prefs) return prefs;
  const fallback = { ...DEFAULT_PREFERENCES, updatedAt: Date.now() };
  await db.preferences.put(fallback);
  return fallback;
}

export async function updatePreferences(
  patch: Partial<Omit<AppPreferences, "id">>,
): Promise<AppPreferences> {
  const current = await getPreferences();
  const next: AppPreferences = {
    ...current,
    ...patch,
    id: "global",
    updatedAt: Date.now(),
  };
  await db.preferences.put(next);
  return next;
}

export async function updateWidgets(widgets: DashboardWidgetConfig[]): Promise<AppPreferences> {
  const normalized = [...widgets]
    .sort((a, b) => a.order - b.order)
    .map((widget, index) => ({ ...widget, order: index }));
  return updatePreferences({ widgets: normalized });
}

export async function resetPreferences(): Promise<AppPreferences> {
  const next: AppPreferences = {
    ...DEFAULT_PREFERENCES,
    widgets: DEFAULT_PREFERENCES.widgets.map((widget) => ({ ...widget })),
    updatedAt: Date.now(),
  };
  await db.preferences.put(next);
  return next;
}

export async function listProfiles(): Promise<CustomizationProfile[]> {
  await ensureDatabaseSeeded();
  const profiles = await db.customizationProfiles.toArray();
  return profiles.sort((a, b) => {
    if (a.isBuiltIn !== b.isBuiltIn) return a.isBuiltIn ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export async function applyProfile(profileId: string): Promise<AppPreferences> {
  await ensureDatabaseSeeded();
  const profile = await db.customizationProfiles.get(profileId);
  if (!profile) throw new Error("Customization profile not found.");
  return updatePreferences({
    ...profile.settings,
    activeProfileId: profile.id,
  });
}

export async function saveCurrentAsProfile(
  name: string,
  description = "Custom saved preset",
): Promise<CustomizationProfile> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Profile name cannot be empty.");
  const prefs = await getPreferences();
  const now = Date.now();
  const profile: CustomizationProfile = {
    id: `profile-${crypto.randomUUID()}`,
    name: cleanName,
    description: description.trim() || "Custom saved preset",
    isBuiltIn: false,
    settings: {
      themeMode: prefs.themeMode,
      accentColor: prefs.accentColor,
      backgroundStyle: prefs.backgroundStyle,
      gradientPreset: prefs.gradientPreset,
      wallpaperDataUrl: prefs.wallpaperDataUrl,
      wallpaperDim: prefs.wallpaperDim,
      wallpaperBlur: prefs.wallpaperBlur,
      fontFamily: prefs.fontFamily,
      uiStyle: prefs.uiStyle,
      density: prefs.density,
      surfaceStyle: prefs.surfaceStyle,
      sidebarStyle: prefs.sidebarStyle,
      motion: prefs.motion,
      layout: prefs.layout,
    },
    createdAt: now,
    updatedAt: now,
  };
  await db.customizationProfiles.add(profile);
  await updatePreferences({ activeProfileId: profile.id });
  return profile;
}

export async function deleteProfile(profileId: string): Promise<void> {
  const profile = await db.customizationProfiles.get(profileId);
  if (!profile) return;
  if (profile.isBuiltIn) throw new Error("Built-in profiles cannot be deleted.");
  await db.customizationProfiles.delete(profileId);
  const prefs = await getPreferences();
  if (prefs.activeProfileId === profileId) {
    await updatePreferences({ activeProfileId: null });
  }
}

export async function updateWorkspaceAppearance(
  workspaceId: string,
  patch: WorkspaceAppearance,
): Promise<Workspace> {
  const workspace = await db.workspaces.get(workspaceId);
  if (!workspace) throw new Error("Workspace not found.");
  const now = Date.now();
  const nextAppearance: WorkspaceAppearance = {
    ...(workspace.appearance ?? {}),
    ...patch,
  };
  const updated: Workspace = {
    ...workspace,
    appearance: nextAppearance,
    updatedAt: now,
  };
  await db.transaction("rw", db.workspaces, db.activity, async () => {
    await db.workspaces.put(updated);
    await db.activity.add({
      id: crypto.randomUUID(),
      workspaceId,
      type: "customized",
      summary: `Updated appearance for "${workspace.name}"`,
      timestamp: now,
    });
  });
  return updated;
}

export async function clearWorkspaceAppearance(workspaceId: string): Promise<Workspace> {
  const workspace = await db.workspaces.get(workspaceId);
  if (!workspace) throw new Error("Workspace not found.");
  const now = Date.now();
  const updated: Workspace = {
    ...workspace,
    appearance: undefined,
    updatedAt: now,
  };
  await db.transaction("rw", db.workspaces, db.activity, async () => {
    await db.workspaces.put(updated);
    await db.activity.add({
      id: crypto.randomUUID(),
      workspaceId,
      type: "customized",
      summary: `Reset "${workspace.name}" to global theme`,
      timestamp: now,
    });
  });
  return updated;
}

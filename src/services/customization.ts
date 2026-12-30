import { db, ensureDatabaseSeeded } from "../database/db";
import {
  DEFAULT_APPEARANCE,
  DEFAULT_PREFERENCES,
  hexToRgb,
  isValidHexColor,
} from "../database/defaults";
import type {
  AppearanceSettings,
  AppPreferences,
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
    textScale: wsOverride.textScale ?? preferences.textScale ?? 1,
    dockWidth: wsOverride.dockWidth ?? preferences.dockWidth ?? 224,
    shadow: wsOverride.shadow ?? preferences.shadow ?? 0.3,
    contrast: wsOverride.contrast ?? preferences.contrast ?? "normal",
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

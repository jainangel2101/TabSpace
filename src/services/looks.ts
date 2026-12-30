/** Looks people save, share as files and reuse. */
import { db } from "../database/db";
import type { AppearanceSettings, CustomizationProfile } from "../types";
import { appearance } from "./backup";

export const LOOK_KEYS = [
  "themeMode", "backgroundStyle", "gradientPreset", "wallpaperDataUrl", "wallpaperDim", "wallpaperBlur", "fontFamily", "uiStyle",
  "density", "surfaceStyle", "motion", "layout", "textScale", "dockWidth", "shadow", "contrast",
] as const satisfies ReadonlyArray<keyof AppearanceSettings>;

export const pickLook = (look: Partial<AppearanceSettings>): Partial<AppearanceSettings> =>
  Object.fromEntries(LOOK_KEYS.filter((key) => look[key] !== undefined).map((key) => [key, look[key]]));

export async function saveLook(name: string, look: AppearanceSettings): Promise<CustomizationProfile> {
  const clean = name.trim().slice(0, 40);
  if (!clean) throw new Error("Give the look a name.");
  const now = Date.now();
  const saved: CustomizationProfile = {
    id: crypto.randomUUID(), name: clean, description: "", isBuiltIn: false,
    settings: { ...look, ...pickLook(look) }, createdAt: now, updatedAt: now,
  };
  await db.customizationProfiles.add(saved);
  return saved;
}

export const lookFile = (look: Pick<CustomizationProfile, "name" | "settings">) =>
  JSON.stringify({ format: "tabspace-look", version: 1, name: look.name, settings: pickLook(look.settings) }, null, 2);

export async function readLookFile(source: string, base: AppearanceSettings): Promise<CustomizationProfile> {
  let raw: { format?: unknown; name?: unknown; settings?: unknown } | null = null;
  try { raw = JSON.parse(source); } catch { /* handled below */ }
  const settings = raw?.format === "tabspace-look" ? appearance.parse(raw.settings) : undefined;
  if (!settings || !Object.keys(settings).length) throw new Error("This isn't a TabSpace look. Choose a file exported from Customise.");
  return saveLook(typeof raw!.name === "string" && raw!.name.trim() ? raw!.name : "Imported look", { ...base, ...pickLook(settings) } as AppearanceSettings);
}

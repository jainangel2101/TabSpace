import { liveQuery } from "dexie";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { db } from "../database/db";
import { DEFAULT_PREFERENCES } from "../database/defaults";
import { getOpenWindows, onTabsChanged, type OpenWindow } from "../services/browser";
import { resolveEffectiveAppearance } from "../services/customization";
import { getSpaceState, onSpaceStateChanged, type SpaceState } from "../services/spaces";
import type { EffectiveAppearance, Workspace } from "../types";

/** Reads from the database and re-reads whenever any TabSpace page or the background writes. */
export function useLive<T>(read: () => Promise<T>, deps: unknown[], initial: T): T {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const subscription = liveQuery(read).subscribe({ next: setValue, error: console.error });
    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

/** The time, refreshed on an interval while the page is in use. */
export function useNow(every: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

/** A small setting in extension storage, shared live between pages. */
export function useStored<T>(key: string, initial: T, kind: "local" | "session" = "local"): [T, (value: T) => Promise<void>] {
  const store = (browser.storage as unknown as Record<string, typeof browser.storage.local>)[kind];
  const [value, setValue] = useState(initial);
  useEffect(() => {
    void store.get(key).then((saved) => setValue((saved[key] as T | undefined) ?? initial));
    const listen = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === kind && changes[key]) setValue((changes[key].newValue as T | undefined) ?? initial);
    };
    browser.storage.onChanged.addListener(listen);
    return () => browser.storage.onChanged.removeListener(listen);
  }, [key]);
  return [value, (next) => store.set({ [key]: next })];
}

export function useOpenWindows(): OpenWindow[] {
  const [windows, setWindows] = useState<OpenWindow[]>([]);
  useEffect(() => {
    let timer = 0;
    const refresh = () => void getOpenWindows().then(setWindows, console.error);
    const soon = () => { clearTimeout(timer); timer = window.setTimeout(refresh, 120); };
    refresh();
    const stop = onTabsChanged(soon);
    return () => { clearTimeout(timer); stop(); };
  }, []);
  return windows;
}

export function useSpaceState(): SpaceState {
  const [state, setState] = useState<SpaceState>({ current: null, windows: {} });
  useEffect(() => {
    void getSpaceState().then(setState);
    return onSpaceStateChanged(setState);
  }, []);
  return state;
}

/** Applies a space's look to the whole page. */
export function useLook(space: Workspace | null): EffectiveAppearance {
  const preferences = useLive(async () => (await db.preferences.get("global")) ?? DEFAULT_PREFERENCES, [], DEFAULT_PREFERENCES);
  const [prefersDark, setPrefersDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setPrefersDark(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const look = useMemo(() => resolveEffectiveAppearance(preferences, space, prefersDark), [preferences, space, prefersDark]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    Object.assign(root.dataset, {
      theme: look.resolvedTheme, corners: look.uiStyle, density: look.density,
      contrast: look.contrast ?? "normal", surface: look.surfaceStyle, layout: look.layout, tint: look.gradientPreset,
      font: look.fontFamily, motion: look.motion, backdrop: look.backgroundStyle,
    });
    root.style.setProperty("--text-scale", String(look.textScale ?? 1));
    root.style.setProperty("--dock-width", `${look.dockWidth ?? 224}px`);
    root.style.setProperty("--shadow", String(look.shadow ?? 0.3));
    root.style.setProperty("--space", space?.color ?? "#8b9cf6");
  }, [look, space?.color]);
  return look;
}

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
      font: look.fontFamily, motion: look.motion, backdrop: look.backgroundStyle,
    });
    root.style.setProperty("--space", space?.color ?? "#8b9cf6");
  }, [look, space?.color]);
  return look;
}

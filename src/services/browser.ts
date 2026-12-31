/** The only module that talks to the browser's tab and window APIs. */
export interface OpenTab {
  id: number;
  windowId: number;
  title: string;
  url: string;
  favicon?: string;
  pinned: boolean;
  active: boolean;
}

export interface OpenWindow {
  id: number;
  focused: boolean;
  minimized: boolean;
  tabs: OpenTab[];
}

export const isSupportedUrl = (url?: string): url is string =>
  Boolean(url && /^(https?|file):\/\//i.test(url));

/** Normal, non-incognito windows with the pages TabSpace is able to reopen. */
export async function getOpenWindows(): Promise<OpenWindow[]> {
  const windows = await browser.windows.getAll({ populate: true, windowTypes: ["normal"] });
  return windows
    .filter((win) => win.id !== undefined && !win.incognito)
    .map((win) => ({
      id: win.id!,
      focused: Boolean(win.focused),
      minimized: win.state === "minimized",
      tabs: (win.tabs ?? []).flatMap((tab) => {
        // A tab that is still loading only has pendingUrl in Chromium.
        const url = tab.url || (tab as { pendingUrl?: string }).pendingUrl;
        if (!isSupportedUrl(url) || tab.id === undefined) return [];
        return [{
          id: tab.id,
          windowId: win.id!,
          title: tab.title?.trim() || url,
          url,
          favicon: tab.favIconUrl || undefined,
          pinned: Boolean(tab.pinned),
          active: Boolean(tab.active),
        }];
      }),
    }));
}

/** Tabs TabSpace has just placed itself, so site rules leave them where they were put. */
const placed = new Map<number, number>();
export const wasJustPlaced = (id: number) => Date.now() - (placed.get(id) ?? 0) < 30_000;

/** Moves a tab to another window, unless it's the last one and its window would close. */
export async function moveTab(id: number, from: number, to: number): Promise<boolean> {
  if ((await browser.tabs.query({ windowId: from })).length < 2) return false;
  await browser.tabs.move(id, { windowId: to, index: -1 });
  return true;
}

/** Closes tabs but never a window's last one. Returns those that did close. */
export async function closeTabs(tabs: OpenTab[]): Promise<OpenTab[]> {
  const closed: OpenTab[] = [];
  for (const tab of tabs) {
    if ((await browser.tabs.query({ windowId: tab.windowId })).length < 2) continue;
    await browser.tabs.remove(tab.id);
    closed.push(tab);
  }
  return closed;
}

type Openable = { url: string; pinned?: boolean };

/** Opens tabs in order. One page the browser refuses does not stop the rest. */
export async function openTabsIn(windowId: number, tabs: Openable[]): Promise<number> {
  let opened = 0;
  for (const tab of tabs) {
    if (!isSupportedUrl(tab.url)) continue;
    try {
      const made = await browser.tabs.create({ windowId, url: tab.url, active: false, pinned: Boolean(tab.pinned) });
      if (made?.id !== undefined) placed.set(made.id, Date.now());
      opened += 1;
    } catch (error) {
      console.warn("TabSpace could not reopen", tab.url, error);
    }
  }
  return opened;
}

export async function openWindow(tabs: Openable[]): Promise<{ id: number; opened: number }> {
  const win = await browser.windows.create({ focused: true });
  const id = win.id!;
  const placeholder = win.tabs?.[0]?.id ?? (await browser.tabs.query({ windowId: id }))[0]?.id;
  const opened = await openTabsIn(id, tabs);
  if (opened && placeholder !== undefined) await browser.tabs.remove(placeholder);
  return { id, opened };
}

export async function showWindow(id: number): Promise<void> {
  await browser.windows.update(id, { state: "normal" }).catch(() => undefined);
  await browser.windows.update(id, { focused: true });
}

export async function minimizeWindow(id: number): Promise<void> {
  await browser.windows.update(id, { state: "minimized" }).catch(() => undefined);
}

export async function focusTab(tab: Pick<OpenTab, "id" | "windowId">): Promise<void> {
  await browser.tabs.update(tab.id, { active: true });
  const win = await browser.windows.get(tab.windowId);
  if (win.state === "minimized") await showWindow(tab.windowId);
  else await browser.windows.update(tab.windowId, { focused: true });
}

/** Frees a tab's memory. It stays in the tab bar and reloads when visited. Returns how many slept. */
export async function sleepTabs(tabs: OpenTab[]): Promise<number> {
  let slept = 0;
  for (const tab of tabs) {
    if (tab.active) continue;
    try { await browser.tabs.discard(tab.id); slept += 1; } catch { /* Playing sound, or already asleep. */ }
  }
  return slept;
}

export async function closeTab(id: number): Promise<void> {
  await browser.tabs.remove(id);
}

export async function openLink(url: string): Promise<void> {
  if (isSupportedUrl(url)) await browser.tabs.create({ url });
}

/** Reuses a dashboard in this window. One in another window belongs to that space. */
export async function openDashboard(hash = "", windowId?: number): Promise<void> {
  const base = browser.runtime.getURL("/dashboard.html");
  const existing = (await browser.tabs.query(windowId === undefined ? { currentWindow: true } : { windowId })).find((tab) => tab.url?.startsWith(base));
  if (existing?.id !== undefined && existing.windowId !== undefined) {
    await browser.tabs.update(existing.id, { active: true, url: base + hash });
    await focusTab({ id: existing.id, windowId: existing.windowId });
  } else {
    await browser.tabs.create({ url: base + hash, windowId });
  }
}

export function onTabsChanged(listener: () => void): () => void {
  const { tabs, windows } = browser;
  const events = [
    tabs.onCreated, tabs.onRemoved, tabs.onUpdated, tabs.onMoved, tabs.onAttached,
    tabs.onDetached, tabs.onActivated, windows.onCreated, windows.onRemoved, windows.onFocusChanged,
  ] as Array<{ addListener(cb: () => void): void; removeListener(cb: () => void): void }>;
  events.forEach((event) => event.addListener(listener));
  return () => events.forEach((event) => event.removeListener(listener));
}

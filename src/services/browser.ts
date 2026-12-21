import type { SavedTab, SessionTabEntry } from "../types";

export interface BrowserTabSnapshot {
  title: string;
  url: string;
  favicon?: string;
  pinned: boolean;
  windowId?: number;
}

export const isSupportedUrl = (url?: string): url is string =>
  Boolean(
    url &&
      (url.startsWith("http://") ||
        url.startsWith("https://") ||
        url.startsWith("file://")),
  );

export async function getCurrentWindowTabs(): Promise<BrowserTabSnapshot[]> {
  const tabs = await browser.tabs.query({ currentWindow: true });
  return tabs
    .filter((tab) => isSupportedUrl(tab.url))
    .map((tab) => ({
      title: tab.title?.trim() || tab.url || "Untitled tab",
      url: tab.url!,
      favicon: tab.favIconUrl,
      pinned: Boolean(tab.pinned),
      windowId: tab.windowId,
    }));
}

export async function openTab(url: string, active = true): Promise<void> {
  if (!isSupportedUrl(url)) return;
  await browser.tabs.create({ url, active });
}

export async function restoreTabs(
  tabs: Array<Pick<SavedTab, "url" | "position" | "isPinned">>,
  options: { batchSize?: number } = {},
): Promise<number> {
  const batchSize = Math.max(1, options.batchSize ?? 5);
  const sorted = [...tabs]
    .filter((tab) => isSupportedUrl(tab.url))
    .sort((a, b) => a.position - b.position);

  for (let i = 0; i < sorted.length; i += batchSize) {
    const chunk = sorted.slice(i, i + batchSize);
    await Promise.all(
      chunk.map((tab) =>
        browser.tabs.create({
          url: tab.url,
          active: false,
          pinned: Boolean(tab.isPinned),
        }),
      ),
    );
  }
  return sorted.length;
}

export async function restoreSessionEntries(
  entries: SessionTabEntry[],
  options: { batchSize?: number } = {},
): Promise<number> {
  return restoreTabs(
    entries.map((entry) => ({
      url: entry.url,
      position: entry.position,
      isPinned: entry.pinned,
    })),
    options,
  );
}

export async function restoreUrls(urls: string[]): Promise<number> {
  const valid = urls.filter((url) => isSupportedUrl(url));
  for (const url of valid) {
    await browser.tabs.create({ url, active: false });
  }
  return valid.length;
}

export async function openDashboard(): Promise<void> {
  await browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
}

export async function openSidePanelPage(): Promise<void> {
  await browser.tabs.create({ url: browser.runtime.getURL("/sidepanel.html") });
}

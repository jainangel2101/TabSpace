import type { SavedTab } from "../types";

export interface BrowserTabSnapshot {
  title: string;
  url: string;
  favicon?: string;
}

const isSupportedUrl = (url?: string): url is string =>
  Boolean(url && (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("file://")));

export async function getCurrentWindowTabs(): Promise<BrowserTabSnapshot[]> {
  const tabs = await browser.tabs.query({ currentWindow: true });
  return tabs
    .filter((tab) => isSupportedUrl(tab.url))
    .map((tab) => ({
      title: tab.title?.trim() || tab.url || "Untitled tab",
      url: tab.url!,
      favicon: tab.favIconUrl,
    }));
}

export async function restoreTabs(tabs: SavedTab[]): Promise<void> {
  for (const tab of [...tabs].sort((a, b) => a.position - b.position)) {
    await browser.tabs.create({ url: tab.url, active: false });
  }
}

export async function openDashboard(): Promise<void> {
  await browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
}

export async function openSidePanelPage(): Promise<void> {
  await browser.tabs.create({ url: browser.runtime.getURL("/sidepanel.html") });
}

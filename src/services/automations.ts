/** "When this happens, do that." Nothing here ever closes, moves or deletes. */
import { db } from "../database/db";
import { savedUrlKey } from "../database/defaults";
import type { Automation, AutomationAction, AutomationTrigger, SavedTab } from "../types";
import { isSupportedUrl, openTabsIn } from "./browser";
import { addTask } from "./planner";
import { excludedSites, isExcluded, matchRule, normalizeSite } from "./rules";
import { changeLinks, readTags } from "./shelf";
import { readLater, saveTabs } from "./workspaces";

export const TRIGGERS: Record<AutomationTrigger, { name: string; actions: AutomationAction[] }> = {
  "page-opened": { name: "I open a page", actions: ["keep", "read-later", "add-task", "remind"] },
  "page-kept": { name: "I keep a page", actions: ["tag", "add-task", "remind"] },
  "space-entered": { name: "I switch to a space", actions: ["open-links", "add-task", "remind"] },
};
export const ACTIONS: Record<AutomationAction, { name: string; asks?: string }> = {
  keep: { name: "Keep it on the shelf" },
  "read-later": { name: "Add it to Read later" },
  tag: { name: "Tag it", asks: "Tags, separated by commas" },
  "add-task": { name: "Add a task", asks: "Task. {title} becomes the page's name" },
  "open-links": { name: "Open pages", asks: "One address per line" },
  remind: { name: "Show a reminder", asks: "What it should say" },
};

export interface AutomationEvent {
  trigger: AutomationTrigger;
  spaceId: string | null;
  page?: { title: string; url: string; favicon?: string; linkId?: string };
  windowId?: number;
}

export function matches(rule: Automation, event: AutomationEvent): boolean {
  if (rule.trigger !== event.trigger || (rule.inSpace && rule.inSpace !== event.spaceId)) return false;
  if (event.trigger === "space-entered") return true;
  if (!event.page) return false;
  if (rule.site && !isExcluded(event.page.url, [rule.site])) return false;
  return !rule.titleHas || event.page.title.toLowerCase().includes(rule.titleHas.toLowerCase());
}

export function checkAutomation(rule: Omit<Automation, "id" | "createdAt">): Omit<Automation, "id" | "createdAt"> {
  const name = rule.name.trim().slice(0, 80);
  const text = rule.text?.trim();
  if (!name) throw new Error("Give the automation a name.");
  if (!TRIGGERS[rule.trigger].actions.includes(rule.action)) throw new Error("That action doesn't go with that moment.");
  if (ACTIONS[rule.action].asks && !text) throw new Error(`Fill in: ${ACTIONS[rule.action].asks!.toLowerCase()}.`);
  if (rule.action === "open-links" && !text!.split("\n").some((line) => isSupportedUrl(line.trim()))) throw new Error("Add at least one address that starts with https://.");
  let site: string | undefined;
  if (rule.trigger !== "space-entered" && rule.site?.trim()) {
    site = normalizeSite(rule.site) ?? undefined;
    if (!site) throw new Error("Type a site, like github.com.");
  }
  const titleHas = rule.trigger === "space-entered" ? undefined : rule.titleHas?.trim() || undefined;
  if (rule.trigger === "page-opened" && !site && !titleHas) throw new Error("Say which site or title, so it doesn't run on every page.");
  return { ...rule, name, text, site, titleHas };
}

async function act(rule: Automation, event: AutomationEvent): Promise<string | null> {
  const { page } = event;
  const text = (rule.text ?? "").replaceAll("{title}", page?.title ?? "").trim();
  const target = rule.toSpace ?? event.spaceId;
  if (rule.action === "remind") {
    if (!(await browser.permissions.contains({ permissions: ["notifications"] }))) throw new Error("Notifications aren't allowed.");
    await browser.notifications.create({ type: "basic", iconUrl: browser.runtime.getURL("/icon/128.png" as "/dashboard.html"), title: rule.name, message: text });
    return "Showed a reminder";
  }
  if (rule.action === "open-links") {
    if (event.windowId === undefined) return null;
    const open = new Set((await browser.tabs.query({ windowId: event.windowId })).map((tab) => savedUrlKey(tab.url ?? "")));
    const pages = text.split("\n").map((url) => url.trim()).filter((url) => isSupportedUrl(url) && !open.has(savedUrlKey(url)));
    const opened = await openTabsIn(event.windowId, pages.map((url) => ({ url })));
    return opened ? `Opened ${opened} page${opened === 1 ? "" : "s"}` : null;
  }
  if (!target) return null;
  if (rule.action === "add-task") {
    const repeated = await db.tasks.where("workspaceId").equals(target).filter((task) => !task.doneAt && task.title === text.slice(0, 300) && task.url === page?.url).count();
    if (repeated) return null;
    await addTask(target, { title: text, due: null, important: false, url: page?.url });
    return `Added the task "${text.slice(0, 80)}"`;
  }
  if (!page) return null;
  if (rule.action === "tag") {
    if (!page.linkId) return null;
    await changeLinks([page.linkId], (link) => ({ tags: [...new Set([...link.tags, ...readTags(text)])] }));
    return `Tagged ${page.title.slice(0, 80)}`;
  }
  if (rule.action === "read-later") {
    const key = savedUrlKey(page.url);
    // A page already read stays read.
    if (await db.tabs.where("workspaceId").equals(target).filter((link) => savedUrlKey(link.url) === key).count()) return null;
    await readLater(target, page);
    return `Set aside ${page.title.slice(0, 80)}`;
  }
  const { added } = await saveTabs(target, [page]);
  return added ? `Kept ${page.title.slice(0, 80)}` : null;
}

/** Runs every matching automation. One that fails is recorded and doesn't stop the others. */
export async function runAutomations(event: AutomationEvent): Promise<number> {
  const rules = (await db.automations.toArray()).filter((rule) => rule.enabled && matches(rule, event));
  if (!rules.length) return 0;
  const spaces = new Map((await db.workspaces.toArray()).map((space) => [space.id, space]));
  if (event.spaceId && spaces.get(event.spaceId)?.isPrivate) return 0;
  if (event.page && isExcluded(event.page.url, await excludedSites())) return 0;
  let ran = 0;
  for (const rule of rules) {
    const target = rule.toSpace ? spaces.get(rule.toSpace) : undefined;
    let summary: string | null;
    let failed = false;
    try {
      if (rule.toSpace && (!target || target.isArchived)) throw new Error("Its space is archived.");
      summary = await act(rule, event);
    } catch (error) {
      failed = true;
      summary = error instanceof Error ? error.message : "It couldn't finish.";
    }
    if (!summary) continue;
    ran += 1;
    await db.runs.add({ id: crypto.randomUUID(), automationId: rule.id, name: rule.name, summary, failed, at: Date.now() });
  }
  if (ran) await db.runs.bulkDelete((await db.runs.orderBy("at").reverse().offset(100).toArray()).map((run) => run.id));
  return ran;
}

export async function afterKeeping(spaceId: string, ids: string[]): Promise<void> {
  for (const link of (await db.tabs.bulkGet(ids)).filter((row): row is SavedTab => row !== undefined)) {
    await runAutomations({ trigger: "page-kept", spaceId, page: { title: link.title, url: link.url, linkId: link.id } });
  }
}

/** The space a page most likely belongs to: a site rule first, then where that site's links are kept. */
export function suggestSpace(url: string, links: SavedTab[], rules: Parameters<typeof matchRule>[1]): { spaceId: string; why: string } | null {
  const rule = matchRule(url, rules);
  if (rule) return { spaceId: rule.workspaceId, why: `${rule.site} belongs there` };
  if (!URL.canParse(url)) return null;
  const domain = new URL(url).hostname.replace(/^www\./i, "");
  const counts = new Map<string, number>();
  for (const link of links) if (link.domain === domain) counts.set(link.workspaceId, (counts.get(link.workspaceId) ?? 0) + 1);
  const [best, second] = [...counts].sort((a, b) => b[1] - a[1]);
  // Only when it's clear: at least two links, and twice as many as anywhere else.
  if (!best || best[1] < 2 || best[1] < (second?.[1] ?? 0) * 2) return null;
  return { spaceId: best[0], why: `${best[1]} links from ${domain} are there` };
}

import { db } from "../database/db";
import type { SiteRule } from "../types";

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** Turns what someone types or pastes into "github.com" or "github.com/acme". */
export function normalizeSite(input: string): string | null {
  const text = input.trim();
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    if (!/^https?:$/.test(url.protocol)) return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return bare(url.host) + url.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** The most specific rule for a page: longer paths first, then longer hosts. */
export function matchRule(address: string, rules: SiteRule[]): SiteRule | null {
  let url: URL;
  try { url = new URL(address); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = bare(url.host);
  const split = (site: string) => {
    const slash = site.indexOf("/");
    return slash < 0 ? [site, ""] : [site.slice(0, slash), site.slice(slash)];
  };
  const matching = rules.filter((rule) => {
    const [site, path] = split(rule.site);
    return (host === site || host.endsWith(`.${site}`))
      && (!path || url.pathname === path || url.pathname.startsWith(`${path}/`));
  });
  return matching.sort((a, b) => {
    const [hostA, pathA] = split(a.site);
    const [hostB, pathB] = split(b.site);
    return pathB.length - pathA.length || hostB.length - hostA.length;
  })[0] ?? null;
}

/** Sites that TabSpace never records on its own. Keeping a page by hand still works. */
export async function excludedSites(): Promise<string[]> {
  return ((await browser.storage.local.get("excludedSites")) as { excludedSites?: string[] }).excludedSites ?? [];
}

export const isExcluded = (url: string, sites: string[]) =>
  matchRule(url, sites.map((site) => ({ site }) as SiteRule)) !== null;

export async function addRule(workspaceId: string, input: string): Promise<SiteRule> {
  const site = normalizeSite(input);
  if (!site) throw new Error("Type a site, like github.com.");
  return db.transaction("rw", db.rules, db.workspaces, async () => {
    const taken = await db.rules.where("site").equals(site).first();
    if (taken) {
      const owner = await db.workspaces.get(taken.workspaceId);
      throw new Error(`${site} already belongs to ${owner?.name ?? "another space"}.`);
    }
    const rule: SiteRule = { id: crypto.randomUUID(), site, workspaceId, collectionId: null, move: false, createdAt: Date.now() };
    await db.rules.add(rule);
    return rule;
  });
}

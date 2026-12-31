export type SearchKind = "command" | "space" | "open tab" | "link" | "task" | "note" | "snapshot";

export interface SearchItem {
  id: string;
  kind: SearchKind;
  title: string;
  detail?: string;
  color?: string;
  space?: string;
  tags?: string[];
  domain?: string;
  run: () => unknown;
}

const KIND_WEIGHT: Record<SearchKind, number> = {
  space: 8, command: 6, "open tab": 5, task: 4, link: 3, note: 2, snapshot: 0,
};

function scoreWord(word: string, title: string, detail: string): number {
  const at = title.indexOf(word);
  if (at === 0) return 40;
  if (at > 0) return /[\s\-_/.:]/.test(title[at - 1]) ? 30 : 18;
  if (detail.includes(word)) return 10;
  // Loose match: letters in order, for typing "ghb" to find GitHub.
  if (word.length < 3) return 0;
  let index = 0;
  for (const char of title) if (char === word[index]) index += 1;
  return index === word.length ? 4 : 0;
}

const FILTERS = /(?:^|\s)(type|in|space|workspace|tag|site|domain):(?:"([^"]*)"|(\S*))/gi;
const same = (text: string) => text.toLowerCase().replace(/[\s-]+/g, "").replace(/s$/, "");

/** Pulls out filters like type:task, in:"Side project", tag:docs and site:github.com. */
export function readQuery(query: string): { words: string; keep: (item: SearchItem) => boolean; filtered: boolean } {
  const tests: Array<(item: SearchItem) => boolean> = [];
  const words = query.replace(FILTERS, (_whole, key: string, quoted?: string, plain?: string) => {
    const value = (quoted ?? plain ?? "").toLowerCase();
    if (!value) return " ";
    const kind = key.toLowerCase();
    if (kind === "type") tests.push((item) => same(item.kind).startsWith(same(value)) || (same(value) === "tab" && item.kind === "open tab"));
    else if (kind === "tag") tests.push((item) => Boolean(item.tags?.some((tag) => tag.startsWith(value.replace(/^#/, "")))));
    else if (kind === "site" || kind === "domain") tests.push((item) => Boolean(item.domain?.includes(value)));
    else tests.push((item) => Boolean(item.space && same(item.space).startsWith(same(value))));
    return " ";
  });
  return { words, keep: (item) => tests.every((test) => test(item)), filtered: tests.length > 0 };
}

/** Every word must match somewhere. With no query, commands and spaces come first. */
export function search(items: SearchItem[], query: string, limit = 40): SearchItem[] {
  const { words: rest, keep, filtered } = readQuery(query);
  const words = rest.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length && filtered) return items.filter(keep).slice(0, limit);
  if (!words.length) {
    return items.filter((item) => item.kind === "space" || item.kind === "command").slice(0, limit);
  }
  return items
    .filter(keep)
    .flatMap((item) => {
      const title = item.title.toLowerCase();
      const detail = `${item.detail ?? ""} ${item.kind}`.toLowerCase();
      let total = KIND_WEIGHT[item.kind];
      for (const word of words) {
        const score = scoreWord(word, title, detail);
        if (!score) return [];
        total += score;
      }
      return [{ item, total }];
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, limit)
    .map(({ item }) => item);
}

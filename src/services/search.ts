export type SearchKind = "command" | "space" | "open tab" | "link" | "task" | "note" | "snapshot";

export interface SearchItem {
  id: string;
  kind: SearchKind;
  title: string;
  detail?: string;
  color?: string;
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

/** Every word must match somewhere. With no query, commands and spaces come first. */
export function search(items: SearchItem[], query: string, limit = 40): SearchItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return items.filter((item) => item.kind === "space" || item.kind === "command").slice(0, limit);
  }
  return items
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

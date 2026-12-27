export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function dayLabel(timestamp: number, now = new Date()): string {
  const date = new Date(timestamp);
  const startOf = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return date.toLocaleDateString([], { weekday: "long" });
  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}

export const timeLabel = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** For the middle of a sentence: "today, 9:41". */
export const momentPhrase = (timestamp: number) =>
  momentLabel(timestamp).replace(/^(Today|Yesterday)/, (word) => word.toLowerCase());

export const momentLabel = (timestamp: number) => `${dayLabel(timestamp)}, ${timeLabel(timestamp)}`;

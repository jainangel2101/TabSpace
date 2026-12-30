/** Hands a file to the browser's own download. */
export function saveFile(name: string, content: string, type = "text/plain"): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  Object.assign(document.createElement("a"), { href: url, download: name.replace(/[\\/:*?"<>|]+/g, "-") }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

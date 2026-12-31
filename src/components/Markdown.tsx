import { Fragment, type ReactNode } from "react";
import { isSupportedUrl, openLink } from "../services/browser";

/** Builds elements, never HTML, so nothing in a note can run. */
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*\s][^*]*)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"')\]]*[^\s<>"')\].,;:!?])/g)) {
    parts.push(text.slice(last, match.index));
    const [whole, code, bold, struck, italic, label, target, bare] = match;
    const url = target ?? bare;
    parts.push(
      code ? <code>{code}</code> : bold ? <strong>{bold}</strong> : struck ? <s>{struck}</s> : italic ? <em>{italic}</em>
        : <a href={url} onClick={(event) => { event.preventDefault(); if (isSupportedUrl(url)) void openLink(url); }}>{label ?? bare}</a>,
    );
    last = match.index + whole.length;
  }
  parts.push(text.slice(last));
  return parts.map((part, index) => <Fragment key={index}>{part}</Fragment>);
}

export function Markdown({ text, onToggle }: { text: string; onToggle?: (line: number) => void }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at];
    if (!line.trim()) continue;
    if (/^\s*```/.test(line)) {
      const start = at + 1;
      do at += 1; while (at < lines.length && !/^\s*```/.test(lines[at]));
      blocks.push(<pre key={start}>{lines.slice(start, at).join("\n")}</pre>);
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)/);
    const check = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)/);
    const bullet = line.match(/^\s*(?:[-*]|(\d+)[.)])\s+(.*)/);
    if (heading) blocks.push(<h4 key={at}>{inline(heading[2])}</h4>);
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) blocks.push(<hr key={at} />);
    else if (check) blocks.push(<label key={at} className="md-item"><input type="checkbox" checked={check[1] !== " "} disabled={!onToggle} onChange={() => onToggle?.(at)} /><span>{inline(check[2])}</span></label>);
    else if (bullet) blocks.push(<div key={at} className="md-item"><span aria-hidden="true">{bullet[1] ? `${bullet[1]}.` : "•"}</span><span>{inline(bullet[2])}</span></div>);
    else if (line.startsWith(">")) blocks.push(<blockquote key={at}>{inline(line.replace(/^>\s?/, ""))}</blockquote>);
    else blocks.push(<p key={at}>{inline(line)}</p>);
  }
  return <div className="markdown">{blocks}</div>;
}

export const toggleLine = (text: string, line: number) =>
  text.split("\n").map((row, index) => (index === line ? row.replace(/\[([ xX])\]/, (_all, mark: string) => (mark === " " ? "[x]" : "[ ]")) : row)).join("\n");

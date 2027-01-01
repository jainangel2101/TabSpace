import { useMemo, useState } from "react";
import { db } from "../database/db";
import { useLive, useStored } from "../hooks/live";
import { durationLabel } from "../services/focus";
import { insights, lastDays, topSites } from "../services/insights";
import type { SavedSession, SavedTab, Task, UsageRow, Workspace } from "../types";
import { plural } from "./format";

export function Insights({ spaces, tasks, links, onSelect }: { spaces: Workspace[]; tasks: Task[]; links: SavedTab[]; onSelect: (id: string) => void }) {
  const [span, setSpan] = useState(7);
  const [counting, setCounting] = useStored("countTime", true);
  const usage = useLive(() => db.usage.toArray(), [], [] as UsageRow[]);
  const sessions = useLive(() => db.sessions.toArray(), [], [] as SavedSession[]);
  const days = useMemo(() => lastDays(span), [span]);
  const rows = useMemo(() => insights(spaces, usage, tasks, links, days), [spaces, usage, tasks, links, days]);
  const ids = new Set(spaces.map((space) => space.id));
  const sites = topSites(sessions.filter((session) => ids.has(session.workspaceId)), days);
  const most = Math.max(1, ...rows.map((row) => row.open));
  const total = (key: "open" | "focus" | "done") => rows.reduce((sum, row) => sum + row[key], 0);
  const perDay = days.map((day) => ({ day, seconds: usage.filter((row) => row.kind === "open" && row.day === day && ids.has(row.workspaceId)).reduce((sum, row) => sum + row.seconds, 0) }));
  const tallest = Math.max(1, ...perDay.map((row) => row.seconds));
  const needs = rows.filter((row) => row.late || row.repeated || row.idle);
  return (
    <>
      <section className="title">
        <div><h1>Insights</h1><p>{total("open") ? `${durationLabel(total("open"))} in your spaces, ${durationLabel(total("focus"))} focused, ${plural(total("done"), "task")} finished` : "Time shows up here as you use your spaces."}</p></div>
        <div className="title-actions segments">{[7, 30].map((count) => <button key={count} type="button" aria-pressed={span === count} onClick={() => setSpan(count)}>{count} days</button>)}</div>
      </section>
      <div className="insights">
        <section><h2>Time in each space</h2>
          <ul className="plain bars">{rows.map((row) => (
            <li key={row.space.id} style={{ "--own": row.space.color } as React.CSSProperties}>
              <button type="button" onClick={() => onSelect(row.space.id)}>{row.space.name}</button>
              <span className="bar-track"><i style={{ width: `${(row.open / most) * 100}%` }} /></span>
              <span>{durationLabel(row.open)}{row.focus ? `, ${durationLabel(row.focus)} focused` : ""}</span>
            </li>
          ))}</ul>
        </section>
        <section><h2>Day by day</h2>
          <div className="day-bars" role="img" aria-label={perDay.map((row) => `${row.day}: ${durationLabel(row.seconds)}`).join(", ")}>
            {perDay.map((row, index) => <div key={row.day} title={`${new Date(`${row.day}T12:00`).toLocaleDateString()}: ${durationLabel(row.seconds)}`}><i style={{ height: `${(row.seconds / tallest) * 100}%` }} /><span>{span === 7 || index % 7 === 1 ? new Date(`${row.day}T12:00`).toLocaleDateString([], span === 7 ? { weekday: "short" } : { day: "numeric", month: "short" }) : ""}</span></div>)}
          </div>
        </section>
        <section><h2>Worth a look</h2>
          {needs.length ? <ul className="plain">{needs.map((row) => <li key={row.space.id} className="row"><button type="button" className="row-main" onClick={() => onSelect(row.space.id)}><span className="row-title">{row.space.name}</span><span className="tag">{[row.late && `${plural(row.late, "late task")}`, row.repeated && `${plural(row.repeated, "repeated link")}`, row.idle && `${plural(row.idle, "idle link")}`].filter(Boolean).join(", ")}</span></button></li>)}</ul> : <p>Nothing late, repeated or forgotten.</p>}
        </section>
        <section><h2>Sites you return to</h2>
          {sites.length ? <ul className="plain">{sites.map((site) => <li key={site.site} className="line"><span>{site.site}</span><span className="tag">in {plural(site.count, "snapshot")}</span></li>)}</ul> : <p>Counted from your snapshots, once there are some.</p>}
        </section>
        <label className="reminder"><input type="checkbox" checked={counting} onChange={(event) => void setCounting(event.target.checked)} /> Count time in spaces. It stays on this device, and private spaces are never counted.</label>
      </div>
    </>
  );
}

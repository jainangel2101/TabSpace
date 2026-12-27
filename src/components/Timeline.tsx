import { Camera } from "lucide-react";
import type { SavedSession } from "../types";
import { dayLabel, momentLabel, plural } from "./format";

interface Props {
  sessions: SavedSession[];
  momentId: string | null;
  openCount: number;
  onScrub: (id: string | null) => void;
  onSnapshot: () => void;
}

/** Every bar is a snapshot, as tall as the number of tabs. The last stop is now. */
export function Timeline({ sessions, momentId, openCount, onScrub, onSnapshot }: Props) {
  const found = sessions.findIndex((session) => session.id === momentId);
  const at = found < 0 ? sessions.length : found;
  const tallest = Math.max(openCount, 4, ...sessions.map((session) => session.tabs.length));
  const height = (tabs: number) => `${14 + (tabs / tallest) * 86}%`;
  const label = found < 0 ? "Now" : momentLabel(sessions[found].savedAt);

  return (
    <footer className="timeline">
      <div className="timeline-label">
        <strong>{label}</strong>
        <span>
          {found >= 0
            ? sessions[found].name || plural(sessions[found].tabs.length, "tab")
            : sessions.length ? "Drag left to go back" : "No history yet"}
        </span>
      </div>
      <div className="track" style={{ "--stops": sessions.length + 1 } as React.CSSProperties}>
        {sessions.map((session, index) => {
          const day = dayLabel(session.savedAt);
          const newDay = index === 0 || dayLabel(sessions[index - 1].savedAt) !== day;
          return (
            <span key={session.id} className={`stop ${index === at ? "is-at" : ""} ${session.trigger === "auto" && !session.name ? "" : "is-manual"}`}>
              <i style={{ height: height(session.tabs.length) }} />
              {newDay && <em>{day}</em>}
            </span>
          );
        })}
        <span className={`stop is-now ${at === sessions.length ? "is-at" : ""}`}><i style={{ height: height(openCount) }} /></span>
        <input
          type="range"
          min={0}
          max={sessions.length}
          step={1}
          value={at}
          disabled={!sessions.length}
          aria-label="Travel through this space's history"
          aria-valuetext={label}
          onChange={(event) => onScrub(sessions[Number(event.target.value)]?.id ?? null)}
        />
      </div>
      {found < 0 ? (
        <button type="button" className="button" disabled={!openCount} onClick={onSnapshot}><Camera size={15} /> Take snapshot</button>
      ) : (
        <button type="button" className="button" onClick={() => onScrub(null)}>Back to now</button>
      )}
    </footer>
  );
}

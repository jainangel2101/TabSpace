import { useEffect, useState } from "react";
import {
  Clock,
  Globe2,
  Pin,
  Search,
  Star,
  Target,
  Activity,
} from "lucide-react";
import type {
  DashboardWidgetConfig,
  DuplicateGroup,
  SavedSession,
  SavedTab,
  Workspace,
  WorkspaceActivity,
} from "../types";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface DashboardWidgetsProps {
  widgets: DashboardWidgetConfig[];
  focusGoal: string;
  workspaces: Workspace[];
  tabs: SavedTab[];
  sessions: SavedSession[];
  activity: WorkspaceActivity[];
  duplicates: DuplicateGroup[];
  query: string;
  onQueryChange: (value: string) => void;
  onSelectWorkspace: (id: string) => void;
  onOpenTab: (url: string) => void;
  onUpdateFocusGoal: (value: string) => void;
}

function formatRelative(timestamp: number): string {
  const diffSec = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function DashboardWidgets({
  widgets,
  focusGoal,
  workspaces,
  tabs,
  sessions,
  activity,
  duplicates,
  query,
  onQueryChange,
  onSelectWorkspace,
  onOpenTab,
  onUpdateFocusGoal,
}: DashboardWidgetsProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const enabled = [...widgets]
    .filter((w) => w.enabled)
    .sort((a, b) => a.order - b.order);

  if (!enabled.length) return null;

  const activeWorkspaces = workspaces.filter((ws) => !ws.isArchived);
  const pinnedOrFav = activeWorkspaces.filter((ws) => ws.isPinned || ws.isFavorite);
  const pinnedTabs = tabs.filter((tab) => tab.isPinned || tab.isFavorite);
  const duplicateCount = duplicates.reduce((sum, group) => sum + (group.count - 1), 0);

  return (
    <section className="widgets-grid" aria-label="Workspace dashboard widgets">
      {enabled.map((widget) => {
        const sizeClass = `widget-card widget-${widget.size}`;

        switch (widget.id) {
          case "stats":
            return (
              <div key={widget.id} className={`${sizeClass} stats-widget`}>
                <div className="stat-mini">
                  <span>Saved tabs</span>
                  <strong>{tabs.length.toString().padStart(2, "0")}</strong>
                  <small>{duplicateCount ? `${duplicateCount} duplicate${duplicateCount === 1 ? "" : "s"}` : "No duplicates"}</small>
                </div>
                <div className="stat-mini">
                  <span>Workspaces</span>
                  <strong>{activeWorkspaces.length.toString().padStart(2, "0")}</strong>
                  <small>{workspaces.length - activeWorkspaces.length} archived</small>
                </div>
                <div className="stat-mini">
                  <span>Snapshots</span>
                  <strong>{sessions.length.toString().padStart(2, "0")}</strong>
                  <small>Time Machine</small>
                </div>
                <div className="stat-mini">
                  <span>Storage</span>
                  <strong>Local</strong>
                  <small>IndexedDB v2</small>
                </div>
              </div>
            );

          case "clock":
            return (
              <div key={widget.id} className={`${sizeClass} clock-widget`}>
                <div className="widget-title">
                  <Clock size={14} /> <span>Local time</span>
                </div>
                <strong className="clock-time">
                  {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </strong>
                <span className="clock-date">
                  {now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}
                </span>
              </div>
            );

          case "focus-goal":
            return (
              <div key={widget.id} className={sizeClass}>
                <div className="widget-title">
                  <Target size={14} /> <span>Daily focus goal</span>
                </div>
                <input
                  className="focus-goal-input"
                  value={focusGoal}
                  onChange={(event) => onUpdateFocusGoal(event.target.value)}
                  placeholder="Set one intention for this session..."
                  maxLength={120}
                />
              </div>
            );

          case "favorites":
            return (
              <div key={widget.id} className={sizeClass}>
                <div className="widget-title">
                  <Star size={14} /> <span>Pinned & favourites</span>
                </div>
                {pinnedOrFav.length ? (
                  <div className="chip-list">
                    {pinnedOrFav.slice(0, 6).map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        className="workspace-pill"
                        onClick={() => onSelectWorkspace(ws.id)}
                      >
                        <span style={{ color: ws.color }}>
                          <WorkspaceIcon name={ws.icon} size={13} />
                        </span>
                        <span>{ws.name}</span>
                        {ws.isPinned && <Pin size={10} className="muted-icon" />}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="widget-empty">Pin or favourite workspaces for quick jumps.</p>
                )}
              </div>
            );

          case "activity":
            return (
              <div key={widget.id} className={sizeClass}>
                <div className="widget-title">
                  <Activity size={14} /> <span>Recent activity</span>
                </div>
                {activity.length ? (
                  <ul className="activity-list">
                    {activity.slice(0, 4).map((item) => (
                      <li key={item.id}>
                        <span>{item.summary}</span>
                        <time>{formatRelative(item.timestamp)}</time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="widget-empty">No activity logged yet.</p>
                )}
              </div>
            );

          case "recent-tabs":
            return (
              <div key={widget.id} className={sizeClass}>
                <div className="widget-title">
                  <Globe2 size={14} /> <span>Recent saved tabs</span>
                </div>
                {tabs.length ? (
                  <div className="mini-tab-links">
                    {tabs.slice(0, 4).map((tab) => (
                      <button key={tab.id} type="button" onClick={() => onOpenTab(tab.url)}>
                        <strong>{tab.title}</strong>
                        <span>{tab.domain}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="widget-empty">Save tabs to surface them here.</p>
                )}
              </div>
            );

          case "pinned-resources":
            return (
              <div key={widget.id} className={sizeClass}>
                <div className="widget-title">
                  <Pin size={14} /> <span>Pinned resources</span>
                </div>
                {pinnedTabs.length ? (
                  <div className="mini-tab-links">
                    {pinnedTabs.slice(0, 4).map((tab) => (
                      <button key={tab.id} type="button" onClick={() => onOpenTab(tab.url)}>
                        <strong>{tab.title}</strong>
                        <span>{tab.domain}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="widget-empty">Pin or star saved tabs for one-click access.</p>
                )}
              </div>
            );

          case "search":
            return (
              <div key={widget.id} className={sizeClass}>
                <label className="widget-search">
                  <Search size={15} />
                  <input
                    value={query}
                    onChange={(event) => onQueryChange(event.target.value)}
                    placeholder="Filter saved tabs by title, domain, or URL..."
                  />
                </label>
              </div>
            );

          default:
            return null;
        }
      })}
    </section>
  );
}

import { CalendarCheck2, LayoutGrid, Plus } from "lucide-react";
import { useState } from "react";
import type { Workspace } from "../types";
import { dropTarget, type Dragged } from "./drag";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface Props {
  spaces: Workspace[];
  selectedId: string | null;
  openCounts: Map<string, number>;
  currentId: string | null;
  todayCount: number;
  page: string | null;
  onHome: () => void;
  onToday: () => void;
  onSelect: (id: string) => void;
  onSwitch: (id: string) => void;
  onCreate: () => void;
  onDropItem: (spaceId: string, item: Dragged) => void;
  onReorder: (ids: string[]) => void;
}

export function Dock({ spaces, selectedId, openCounts, currentId, todayCount, page, onHome, onToday, onSelect, onSwitch, onCreate, onDropItem, onReorder }: Props) {
  const [moving, setMoving] = useState<string | null>(null);

  function moveTo(targetId: string) {
    if (!moving || moving === targetId) return;
    const ids = spaces.map((space) => space.id);
    const to = ids.indexOf(targetId);
    ids.splice(ids.indexOf(moving), 1);
    ids.splice(to, 0, moving);
    onReorder(ids);
  }

  return (
    <nav className="dock" aria-label="Spaces">
      <button type="button" className="dock-new dock-today" aria-current={page === "home" ? "page" : undefined} title="All spaces" onClick={onHome}>
        <LayoutGrid size={17} /> <span className="dock-name">All spaces</span>
      </button>
      <button type="button" className="dock-new dock-today" aria-current={page === "today" ? "page" : undefined} title={todayCount ? `${todayCount} due` : "Nothing due"} onClick={onToday}>
        <CalendarCheck2 size={17} /> <span className="dock-name">Today</span>
        {todayCount > 0 && <span className="dock-count is-due">{todayCount}</span>}
      </button>
      <div className="dock-tabs">
        {spaces.map((space) => {
          const open = openCounts.get(space.id) ?? 0;
          const drop = dropTarget((item) => onDropItem(space.id, item));
          return (
            <button
              key={space.id}
              type="button"
              className={`dock-tab ${space.parentId && spaces.some((item) => item.id === space.parentId) ? "is-child" : ""}`}
              style={{ "--own": space.color } as React.CSSProperties}
              aria-current={space.id === selectedId && !page ? "page" : undefined}
              title={open ? `${space.name}: ${open} tabs open` : `${space.name}: not open. Double-click to switch.`}
              draggable
              onDragStart={(event) => {
                if (event.target === event.currentTarget) setMoving(space.id);
                event.dataTransfer.setData("text/plain", space.name);
              }}
              onDragEnd={() => setMoving(null)}
              {...drop}
              onDragOver={(event) => { if (moving) event.preventDefault(); else drop.onDragOver(event); }}
              onDrop={(event) => { if (moving) { event.preventDefault(); moveTo(space.id); } else drop.onDrop(event); }}
              onClick={() => onSelect(space.id)}
              onDoubleClick={() => onSwitch(space.id)}
            >
              {space.coverImage && <img className="dock-cover" src={space.coverImage} alt="" />}
              <WorkspaceIcon name={space.icon} size={17} />
              <span className="dock-name">{space.name}</span>
              {open > 0 && <span className={`dock-count ${space.id === currentId ? "is-current" : ""}`}>{open}</span>}
            </button>
          );
        })}
      </div>
      <button type="button" className="dock-new" onClick={onCreate}>
        <Plus size={16} /> <span className="dock-name">New space</span>
      </button>
    </nav>
  );
}

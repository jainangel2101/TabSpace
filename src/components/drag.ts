import type { IncomingLink } from "../services/workspaces";

const TYPE = "application/x-tabspace";
export type Dragged = IncomingLink & { savedId?: string };

export const startDrag = (item: Dragged) => (event: React.DragEvent) => {
  event.dataTransfer.setData(TYPE, JSON.stringify(item));
  event.dataTransfer.effectAllowed = "copyMove";
};

/** Props for anything a tab or link can be dropped on. */
export const dropTarget = (onItem: (item: Dragged) => void) => ({
  onDragOver: (event: React.DragEvent) => {
    if (!event.dataTransfer.types.includes(TYPE)) return;
    event.preventDefault();
    // A folder inside another takes the drop for itself.
    event.stopPropagation();
    (event.currentTarget as HTMLElement).dataset.over = "true";
  },
  onDragLeave: (event: React.DragEvent) => { delete (event.currentTarget as HTMLElement).dataset.over; },
  onDrop: (event: React.DragEvent) => {
    delete (event.currentTarget as HTMLElement).dataset.over;
    const data = event.dataTransfer.getData(TYPE);
    if (!data) return;
    event.preventDefault();
    event.stopPropagation();
    onItem(JSON.parse(data) as Dragged);
  },
});

export interface Workspace {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  createdAt: number;
  updatedAt: number;
}

export interface SavedTab {
  id: string;
  workspaceId: string;
  title: string;
  url: string;
  favicon?: string;
  position: number;
  createdAt: number;
}

export interface SavedSession {
  id: string;
  workspaceId: string;
  tabs: SavedTab[];
  savedAt: number;
}

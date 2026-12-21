import Dexie, { type Table } from "dexie";
import type { SavedSession, SavedTab, Workspace } from "../types";

class TabSpaceDatabase extends Dexie {
  workspaces!: Table<Workspace, string>;
  tabs!: Table<SavedTab, string>;
  sessions!: Table<SavedSession, string>;

  constructor() {
    super("tabspace-local");
    this.version(1).stores({
      workspaces: "id, name, updatedAt",
      tabs: "id, workspaceId, position, url",
      sessions: "id, workspaceId, savedAt",
    });
  }
}

export const db = new TabSpaceDatabase();

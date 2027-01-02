import Dexie, { type Table } from "dexie";
import type {
  AppPreferences,
  Automation,
  AutomationRun,
  ClosedTab,
  CustomizationProfile,
  LegacySavedSessionV1,
  LegacySavedTabV1,
  LegacyWorkspaceV1,
  Note,
  ParkedTab,
  SavedSession,
  SavedTab,
  SiteRule,
  TabCollection,
  Task,
  UsageRow,
  Workspace,
  WorkspaceActivity,
  WorkspaceTemplate,
} from "../types";
import {
  BUILT_IN_PROFILES,
  BUILT_IN_TEMPLATES,
  cloneBehavior,
  DEFAULT_PREFERENCES,
  DEFAULT_WORKSPACES_SEED,
  upgradeV1Session,
  upgradeV1Tab,
  upgradeV1Workspace,
} from "./defaults";

export class TabSpaceDatabase extends Dexie {
  workspaces!: Table<Workspace, string>;
  collections!: Table<TabCollection, string>;
  tabs!: Table<SavedTab, string>;
  sessions!: Table<SavedSession, string>;
  templates!: Table<WorkspaceTemplate, string>;
  customizationProfiles!: Table<CustomizationProfile, string>;
  preferences!: Table<AppPreferences, string>;
  activity!: Table<WorkspaceActivity, string>;
  tasks!: Table<Task, string>;
  notes!: Table<Note, string>;
  rules!: Table<SiteRule, string>;
  parked!: Table<ParkedTab, string>;
  usage!: Table<UsageRow, string>;
  automations!: Table<Automation, string>;
  runs!: Table<AutomationRun, string>;
  closed!: Table<ClosedTab, string>;

  constructor(name = "tabspace-local") {
    super(name);

    // Legacy v0.1.0 schema retained intact so existing profiles upgrade cleanly.
    this.version(1).stores({
      workspaces: "id, name, updatedAt",
      tabs: "id, workspaceId, position, url",
      sessions: "id, workspaceId, savedAt",
    });

    // Revised v2 schema backing the full TabSpace architecture & Customization Studio.
    this.version(2)
      .stores({
        workspaces:
          "id, name, parentId, order, isPinned, isFavorite, isArchived, templateId, lastAccessedAt, updatedAt",
        collections: "id, workspaceId, parentId, order, isStarred, updatedAt",
        tabs:
          "id, workspaceId, collectionId, position, url, domain, isFavorite, isPinned, createdAt",
        sessions: "id, workspaceId, savedAt, trigger",
        templates: "id, category, isBuiltIn, updatedAt",
        customizationProfiles: "id, isBuiltIn, updatedAt",
        preferences: "id",
        activity: "id, workspaceId, type, timestamp",
      })
      .upgrade(async (tx) => {
        const wsTable = tx.table("workspaces");
        const tabTable = tx.table("tabs");
        const sessionTable = tx.table("sessions");

        const legacyWorkspaces = (await wsTable.toArray()) as LegacyWorkspaceV1[];
        legacyWorkspaces.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
        const upgradedWorkspaces = legacyWorkspaces.map((ws, index) =>
          "order" in ws && typeof (ws as unknown as Workspace).order === "number"
            ? (ws as unknown as Workspace)
            : upgradeV1Workspace(ws, index),
        );
        if (upgradedWorkspaces.length) {
          await wsTable.bulkPut(upgradedWorkspaces);
        }

        await tabTable.toCollection().modify((record: LegacySavedTabV1 & Partial<SavedTab>) => {
          if (typeof record.domain === "string" && Array.isArray(record.tags)) return;
          Object.assign(record, upgradeV1Tab(record));
        });

        await sessionTable
          .toCollection()
          .modify((record: LegacySavedSessionV1 & Partial<SavedSession>) => {
            if (typeof record.trigger === "string" && typeof record.windowCount === "number") return;
            Object.assign(record, upgradeV1Session(record));
          });
      });

    // v3 only adds tables. Everything from v2 is carried over untouched.
    this.version(3).stores({
      tasks: "id, workspaceId",
      notes: "id, workspaceId",
    });
    this.version(4).stores({ rules: "id, workspaceId, site" });
    this.version(5).stores({
      parked: "id, workspaceId, wakeAt",
      usage: "id, day, workspaceId",
      automations: "id",
      runs: "id, at",
    });
    this.version(6).stores({ closed: "id, workspaceId" });
  }
}

export const db = new TabSpaceDatabase();

let seedingPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(database: TabSpaceDatabase = db): Promise<void> {
  if (seedingPromise && database === db) return seedingPromise;

  const run = async () => {
    await database.transaction(
      "rw",
      database.workspaces,
      database.templates,
      database.customizationProfiles,
      database.preferences,
      database.activity,
      async () => {
        // Written every time so new built-in looks and templates reach existing installs.
        await database.customizationProfiles.bulkPut(BUILT_IN_PROFILES);
        await database.templates.bulkPut(BUILT_IN_TEMPLATES);

        const existingPrefs = await database.preferences.get("global");
        if (!existingPrefs) {
          await database.preferences.put({
            ...DEFAULT_PREFERENCES,
            widgets: DEFAULT_PREFERENCES.widgets.map((widget) => ({ ...widget })),
            updatedAt: Date.now(),
          });
        }

        const existingWorkspaces = await database.workspaces.count();
        if (existingWorkspaces === 0) {
          const now = Date.now();
          const workspaces: Workspace[] = DEFAULT_WORKSPACES_SEED.map((seed, index) => ({
            id: crypto.randomUUID(),
            name: seed.name,
            description: seed.description,
            color: seed.color,
            icon: seed.icon,
            parentId: null,
            order: index,
            isFavorite: seed.isFavorite,
            isPinned: seed.isPinned,
            isArchived: false,
            isPrivate: false,
            behavior: cloneBehavior(),
            createdAt: now,
            updatedAt: now,
            lastAccessedAt: now - index * 1000,
          }));
          await database.workspaces.bulkAdd(workspaces);
          await database.activity.bulkAdd(
            workspaces.map((ws) => ({
              id: crypto.randomUUID(),
              workspaceId: ws.id,
              type: "created" as const,
              summary: `Workspace "${ws.name}" initialized`,
              timestamp: now,
            })),
          );
        }
      },
    );
  };

  if (database === db) {
    seedingPromise = run().finally(() => {
      seedingPromise = null;
    });
    return seedingPromise;
  }
  return run();
}

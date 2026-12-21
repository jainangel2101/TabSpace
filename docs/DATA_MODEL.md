# Data Model & Dexie Schema

**Database name:** `tabspace-local`  
**Current version:** `2` (migrates cleanly from v0.1.0 `version(1)`)

---

## 1. Core Design Principle: Separate Entities

TabSpace strictly distinguishes between three objects that must **never** be conflated into one record:

1. **Live Browser Tab (`BrowserTabSnapshot`)** — ephemeral representation returned by the browser adapter from `browser.tabs.query`. Exists only in memory during inspection, saving, or live display.
2. **Saved Resource (`SavedTab` / collection item)** — persistent URL resource belonging to a workspace (and optionally a `TabCollection` / folder), with metadata such as tags, favourite/pinned flags, custom label, notes, and order.
3. **Historical Session (`SavedSession`)** — immutable point-in-time snapshot capturing a workspace's tabs, window layout metadata, timestamp, source (`manual` / `auto` / `restore-backup`), and optional name/notes for Workspace Time Machine.

## 2. Entity Relationship Overview

```mermaid
erDiagram
  WORKSPACE ||--o{ WORKSPACE : "parentId (sub-workspaces)"
  WORKSPACE ||--o{ SAVED_TAB : contains
  WORKSPACE ||--o{ TAB_COLLECTION : organizes
  TAB_COLLECTION ||--o{ SAVED_TAB : groups
  WORKSPACE ||--o{ SAVED_SESSION : snapshots
  WORKSPACE ||--o{ WORKSPACE_ACTIVITY : logs
  WORKSPACE_TEMPLATE ||--o{ WORKSPACE : seeds
  CUSTOMIZATION_PROFILE ||--o{ APP_PREFERENCES : "activeProfileId"
```

## 3. Dexie v1 Schema (Legacy v0.1.0 — Preserved for Migration)

```ts
this.version(1).stores({
  workspaces: "id, name, updatedAt",
  tabs: "id, workspaceId, position, url",
  sessions: "id, workspaceId, savedAt",
});
```

Legacy fields:
- `workspaces`: `{ id, name, description?, color, icon, createdAt, updatedAt }`
- `tabs`: `{ id, workspaceId, title, url, favicon?, position, createdAt }`
- `sessions`: `{ id, workspaceId, tabs: SavedTab[], savedAt }`

## 4. Dexie v2 Schema (Revised Foundation)

```ts
this.version(2)
  .stores({
    workspaces: "id, name, parentId, order, isPinned, isFavorite, isArchived, templateId, lastAccessedAt, updatedAt",
    collections: "id, workspaceId, parentId, order, isStarred, updatedAt",
    tabs: "id, workspaceId, collectionId, position, url, domain, isFavorite, isPinned, createdAt",
    sessions: "id, workspaceId, savedAt, trigger",
    templates: "id, category, isBuiltIn, updatedAt",
    customizationProfiles: "id, isBuiltIn, updatedAt",
    preferences: "id",
    activity: "id, workspaceId, type, timestamp",
  })
  .upgrade(async (tx) => {
    // Backfill v1 records with non-destructive v2 defaults
  });
```

### Reserved Tables (Planned for Later Milestones — Added in v3+)

- `notes` — rich/Markdown workspace & tab-attached notes (Phase 3)
- `tasks` — checklists with priority, due dates, linked notes (Phase 3)
- `rules` — workflow automation rules (Phase 4)
- `syncQueue` — offline mutation log for optional cloud sync (Phase 5)

Keeping these out of v2 avoids unused empty stores while keeping table naming reserved and conflict-free.

## 5. Table Specifications

### `workspaces` (`Workspace`)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | UUID |
| `name` | `string` | 1–60 chars, trimmed |
| `description` | `string?` | Optional subtitle/context |
| `color` | `string` | Hex accent badge colour (default `#8B9CF6`) |
| `icon` | `string` | Lucide icon key (e.g. `code`, `book-open`, `coffee`, `folder`) |
| `coverImage` | `string?` | Optional gradient preset ID or local data URL |
| `parentId` | `string \| null` | Supports nested sub-workspaces |
| `order` | `number` | Manual drag-and-drop sort order |
| `isFavorite` | `boolean` | Highlighted in favourites |
| `isPinned` | `boolean` | Pinned to top of workspace navigation |
| `isArchived` | `boolean` | Soft-archived without losing resources/sessions |
| `isPrivate` | `boolean` | Marks workspace privacy preference |
| `templateId` | `string?` | Template used to create this workspace |
| `appearance` | `WorkspaceAppearance?` | Optional overrides: themeMode, accentColor, backgroundStyle, wallpaper, fontFamily, uiStyle, density, surfaceStyle, layout |
| `behavior` | `WorkspaceBehavior` | defaultLayout, startPage, autoSaveMinutes, inactiveTabDays, notificationsEnabled, startupBehavior, defaultUrls |
| `createdAt` | `number` | Epoch ms |
| `updatedAt` | `number` | Epoch ms |
| `lastAccessedAt` | `number` | Epoch ms |

### `collections` (`TabCollection`)
Organizes saved resources inside a workspace (supports nested folders via `parentId`).

### `tabs` (`SavedTab`)
Saved resources (not live tabs): includes `id`, `workspaceId`, `collectionId?`, `title`, `customLabel?`, `url`, `domain`, `favicon?`, `position`, `tags: string[]`, `notes?`, `isFavorite`, `isPinned`, `status: "active" | "inactive" | "broken"`, `lastOpenedAt?`, `createdAt`, `updatedAt`.

### `sessions` (`SavedSession`)
Immutable snapshot records: includes `id`, `workspaceId`, `name?`, `notes?`, `trigger: "manual" | "auto" | "pre-restore"`, `tabs: SessionTabEntry[]`, `windowCount`, `pinnedCount`, `savedAt`.

### `templates` (`WorkspaceTemplate`)
Built-in and user-created reusable templates with `id`, `name`, `description`, `category`, `icon`, `color`, `isBuiltIn`, `defaultCollections`, `starterLinks`, `appearance?`, `behavior?`, `createdAt`, `updatedAt`.

### `customizationProfiles` (`CustomizationProfile`)
Reusable appearance presets (`midnight`, `focus`, `studio`, `professional`, plus custom user profiles).

### `preferences` (`AppPreferences`)
Singleton record (`id: "global"`) holding global appearance settings, active `layout` (`sidebar` | `topbar` | `cards` | `compact`), `activeProfileId`, sidebar preferences, enabled/ordered dashboard `widgets`, `reducedMotion`, and `updatedAt`.

### `activity` (`WorkspaceActivity`)
Append-only workspace timeline entries (`created`, `renamed`, `duplicated`, `archived`, `restored`, `customized`, `tabs-saved`, `session-restored`, `template-applied`, `reordered`) indexed by `workspaceId` and `timestamp`.

## 6. v1 → v2 Migration Rules

When upgrading an existing `tabspace-local` v1 database:
- Every v1 `Workspace` retains its `id`, `name`, `description`, `color`, `icon`, `createdAt`, `updatedAt`, and receives `parentId: null`, deterministic `order` (preserving recent-first order), `isFavorite: false`, `isPinned: false`, `isArchived: false`, `isPrivate: false`, `lastAccessedAt: updatedAt`, and `DEFAULT_WORKSPACE_BEHAVIOR`.
- Every v1 `SavedTab` retains its `id`, `workspaceId`, `title`, `url`, `favicon`, `position`, `createdAt`, and receives `domain` parsed from `url`, `tags: []`, `isFavorite: false`, `isPinned: false`, `status: "active"`, `updatedAt: createdAt`.
- Every v1 `SavedSession` retains its `id`, `workspaceId`, `savedAt`, converts its embedded `tabs` into `SessionTabEntry[]` (preserving pinned/position defaults), and sets `trigger: "manual"`, `windowCount: 1`, `pinnedCount: 0`.
- Built-in templates, customization profiles, and global preferences are seeded lazily and idempotently on initialization without overwriting existing user edits.

## 7. Export / Backup Envelope

Full backup exports use a versioned JSON envelope:
```json
{
  "format": "tabspace-backup",
  "schemaVersion": 2,
  "exportedAt": 0,
  "workspaces": [],
  "collections": [],
  "tabs": [],
  "sessions": [],
  "templates": [],
  "customizationProfiles": [],
  "preferences": null
}
```

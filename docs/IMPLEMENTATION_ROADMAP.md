# Implementation Roadmap

TabSpace follows the full-vision architecture while shipping in **six disciplined phases**.

---

## Phase Overview

| Phase | Name | Focus | Status |
| --- | --- | --- | --- |
| **1** | Foundation & Customization Core | Dexie v2 + v1 migration, browser adapter, Workspace Engine, Customization Studio | **Active (Milestone 1)** |
| **2** | Enhanced Customization & Templates | Full template builder, widget drag-resize polish, cover image library, keyboard layout switching | Planned |
| **3** | Productivity Suite | Notes, tasks, full collections/bookmarks manager, reading list, command palette, import/export | Planned |
| **4** | Intelligence & Automation | Workflow rules builder, smart workspace suggestions, inactive/broken tab detection, optional AI | Planned |
| **5** | Cloud & Collaboration | Optional accounts, OAuth, encrypted sync, offline queue, shared templates & read-only collections | Planned |
| **6** | Ecosystem | Plugins/integrations, automation marketplace, public template library, developer API | Planned |

---

## Milestone 1 Breakdown (Active)

### 1. Documentation Package (`docs/`)
- [x] Finalize PRD, Architecture, Data Model, Feature Specs, UI/UX Spec, Roadmap, ADRs, and index.

### 2. Revised Data Model & Persistence (`src/types/`, `src/database/`)
- [ ] Expand TypeScript domain models for workspaces, collections, saved tabs, sessions, templates, customization profiles, preferences, and activity logs.
- [ ] Upgrade Dexie schema from `version(1)` to `version(2)` with non-destructive upgrade logic preserving all v0.1.0 data.
- [ ] Add idempotent seeding for built-in workspaces, templates, customization profiles, and global preferences.
- [ ] Add pure defaults and customization resolver (`resolveEffectiveAppearance`, `resolveEffectiveLayout`).

### 3. Browser Adapter & Application Core (`src/services/`)
- [ ] Harden `browser.ts` adapter (URL validation, pinned-tab metadata, batched restoration, safe tab discarding helper, window metadata).
- [ ] Build `workspaces.ts` engine: CRUD, pin/favourite, archive/restore, duplicate, reorder, collections CRUD, templates CRUD/apply/save-from-workspace, activity logging, duplicate URL detection, session snapshots & non-destructive restore, workspace behaviour updates, JSON export.
- [ ] Build `customization.ts` service: global preference updates, profile apply/create/delete, workspace-level appearance overrides & reset, wallpaper validation.

### 4. State Stores (`src/stores/`)
- [ ] Upgrade `useWorkspaceStore` for active/archived/pinned sorting, collections, sessions, activity, templates, and safe error handling.
- [ ] Add `useCustomizationStore` for preferences, profiles, system color-scheme tracking, and active CSS token projection.

### 5. Design System & UI (`src/styles/`, `src/components/`)
- [ ] Rebuild `global.css` around dark/light semantic tokens, UI styles, density scales, typography options, glass/solid surfaces, and all 4 layouts.
- [ ] Build modular `CustomizationStudio` component (Global vs Workspace scope, Appearance, Layouts, Widgets, Profiles, Behaviour tabs).
- [ ] Build `WorkspaceModal` (create from scratch or template, edit metadata, icon/colour picker).
- [ ] Build `WorkspaceDirectory` (Card layout / Archive management / template launcher).
- [ ] Build `DashboardWidgets` (modular toggleable widgets: Clock, Stats, Favourites, Activity, Recent Tabs, Focus Goal).
- [ ] Upgrade `WorkspaceApp` shell supporting Classic Sidebar, Top Nav, Card Layout, and Compact Layout plus Sessions snapshot drawer/view.

### 6. Verification & Tests
- [ ] Unit tests with Vitest covering customization resolver, duplicate detection, workspace defaults, and Dexie v1→v2 migration (using `fake-indexeddb` if installed, or pure transformation helpers).
- [ ] Typecheck (`npm run typecheck`) passes cleanly.
- [ ] Chrome/Edge production build (`npm run build`) and Firefox production build (`npm run build:firefox`) succeed.

---

## Browser Verification Matrix (Per Milestone)

| Browser | Minimum | Build Script | Key Checks |
| --- | --- | --- | --- |
| Chrome | MV3 latest | `npm run build` | Popup, dashboard, sidepanel page, IndexedDB persistence, save/restore |
| Edge | MV3 latest | `npm run build` | Same Chromium bundle; shortcut conflicts |
| Firefox | 115+ (Gecko) | `npm run build:firefox` | `browser_specific_settings`, MV3 event page, IndexedDB, tab query/restore |

# Feature Specifications

Detailed behaviour, rules, and acceptance criteria. **Milestone 1** modules are specified in implementation-ready detail; later modules capture functional contracts.

---

## Module A — Workspace Management (Milestone 1 Priority)

### A.1 Workspace CRUD & Lifecycle
- **Create:** Name required (1–60 chars, trimmed). Users may select icon, accent colour, description, optional parent workspace, or initialize from a template.
- **Rename & Edit Metadata:** Update name, description, icon, accent colour, cover image, privacy flag, and parent workspace.
- **Duplicate:** Deep-copies workspace settings, appearance, behaviour, collections, and saved tabs inside one transaction. Names the copy `"<Name> (Copy)"` and logs `duplicated` activity. Does not copy historical sessions.
- **Pin & Favourite:** Toggle `isPinned` and `isFavorite`. Pinned workspaces sort above unpinned active workspaces; drag-and-drop reordering updates `order` inside the group.
- **Archive & Unarchive:** Archived workspaces move out of the primary active list into an Archive section, preserving all tabs, collections, and sessions. Users can restore or permanently delete archived workspaces.
- **Delete:** Permanently deletes the workspace plus its dependent collections, tabs, sessions, and activity logs in one transaction, after explicit confirmation. Sub-workspaces are either re-parented to `null` (preserving user data) or deleted only when explicitly confirmed.

### A.2 Workspace Templates
Built-in templates shipped with Milestone 1:
- **Software Development** — folders for Repositories, Docs & References, Testing & Deploy.
- **University Semester** — Courses, Assignments, Research Papers.
- **Research Project** — Reading Queue, Primary Sources, Notes & Citations.
- **Job Applications** — Boards & Portals, Companies, Prep & Interviews.
- **Content Creation** — Inspiration, Publishing, Analytics.
- **Business Operations** — Sales & CRM, Finance, Operations.
- **Travel Planning** — Flights & Stays, Itinerary, Maps & Guides.

Users can also **save any existing workspace as a reusable custom template** (stripping private sessions).

### A.3 Workspace Activity Timeline
Every significant mutation appends a concise `WorkspaceActivity` record (`created`, `renamed`, `duplicated`, `archived`, `restored`, `tabs-saved`, `session-restored`, `customized`, `reordered`). The UI displays the most recent events per workspace.

### A.4 Per-Workspace Behaviour Settings
Each workspace configures:
- Default layout override (`inherit` | `sidebar` | `topbar` | `cards` | `compact`)
- Start page (`overview` | `tabs` | `collections`)
- Auto-save interval in minutes (0 = disabled, default 2)
- Inactive tab warning threshold in days (default 7)
- Notifications toggle
- Startup behaviour (`restore-last` | `open-defaults` | `do-nothing`)
- Default launchpad URLs (list of HTTP/HTTPS URLs)

### Acceptance Criteria (Module A)
- Creating, renaming, duplicating, pinning, favouring, archiving, restoring, and deleting persist across full reloads.
- Reordering workspaces via drag-and-drop (or keyboard move controls) updates `order` in IndexedDB and survives reload.
- Deleting a workspace removes orphan tabs, sessions, collections, and activity records transactionally.
- Applying a template creates the workspace with pre-populated collections and starter links in one transaction.

---

## Module B — Core Tab & Resource Management (Milestone 1 Baseline + Phase 3 Expansion)

- Save all supported open tabs from the current window into the active workspace as `SavedTab` records (while automatically appending an immutable `SavedSession` snapshot).
- Restore all saved tabs or individual saved tabs via the browser adapter.
- Remove individual saved tabs, toggle favourite/pinned resource flags, and filter saved tabs by title, URL, domain, or tag.
- **Duplicate detection (baseline):** Highlight duplicate URLs within a workspace and offer a count badge.
- Organize saved tabs into workspace `TabCollection` folders (Phase 1 baseline + drag-and-drop expansion).
- **Later phases:** Bulk close/move, broken URL checks, inactive tab detection, bookmark import, CSV/JSON/Markdown/HTML export.

---

## Module C — Session Management & Time Machine (Milestone 1 Baseline + Phase 3 Expansion)

- Every "Save current tabs" creates an immutable `SavedSession` snapshot containing ordered `SessionTabEntry` items, `windowCount`, `pinnedCount`, and `trigger`.
- Users can browse past snapshots for a workspace, view tab counts and timestamps, and **restore any historical snapshot without overwriting the current saved tab list**.
- **Later phases:** Automatic scheduled snapshots, crash recovery prompt, session diff view, selective tab restoration from a snapshot, backup retention rules.

---

## Module D — Customization Studio (Milestone 1 Priority)

The Customization Studio is a dedicated, first-class workspace module (accessible from primary navigation and per-workspace controls).

### D.1 Appearance Controls
- **Theme mode:** `dark` | `light` | `system`
- **Accent colour:** Curated presets (Indigo, Iris, Mint, Amber, Rose, Sky, Graphite) plus custom hex picker with live preview.
- **Background style:** Solid, subtle gradient, or uploaded personal wallpaper (image file validated locally, max 2 MB, optional dim/blur overlay).
- **Typography:** System/Inter, Plus Jakarta/Geometric Sans, Serif, or Monospace.
- **UI style:** `minimal` | `rounded` | `sharp`
- **Density:** `compact` | `comfortable` | `spacious`
- **Surface style:** `solid` | `glass` (glassmorphism using subtle blur + translucent borders; degrades cleanly on low-motion/solid).
- **Animations:** `normal` | `reduced` | `off` (respects `prefers-reduced-motion`).
- **Sidebar style:** `standard` | `compact` | `translucent`.

### D.2 Layout Modes (All 4 Supported)
1. **Classic Sidebar** — Arc/Linear-style left rail with pinned/active/archived workspaces.
2. **Top Navigation** — horizontal workspace selector bar giving full viewport width to content.
3. **Card Layout** — visual workspace tile grid with accent glow, cover/wallpaper preview, and quick stats.
4. **Compact Layout** — high-density list optimized for power users managing many tabs and spaces.

### D.3 Modular Dashboard Widgets
Users can toggle, reorder, and resize (`sm` | `md` | `lg`) dashboard widgets independently of their chosen layout:
- Clock & Date
- Quick Stats (tabs, workspaces, snapshots, duplicates)
- Favourite Workspaces
- Workspace Activity
- Quick Bookmarks / Pinned Resources
- Recently Saved Tabs
- Focus Goal (local daily note/target)
- Search Bar

*(Weather, Calendar, Today's Tasks, and Notes widgets plug into the same registry in Phase 3+ without altering layout code.)*

### D.4 Customization Profiles
Built-in profiles:
- **Midnight** — Dark, minimal, indigo/purple accent, subtle gradient, glass panels.
- **Focus** — Dark, compact, muted neutral accent, solid surfaces, reduced motion.
- **Studio** — Light/dark friendly, rounded, spacious, expressive violet/teal accent, soft gradient.
- **Professional** — Clean neutral slate, sharp/subtle geometry, solid surfaces, comfortable density.

Users can **Save Current as Profile**, apply any profile in one click, duplicate/delete custom profiles, or reset to defaults.

### D.5 Scope Toggle: Global vs Current Workspace
The Studio clearly distinguishes **Global defaults** from **This workspace overrides**, allowing users to reset a workspace back to inheriting global styles with one click.

### Acceptance Criteria (Module D)
- Every appearance, layout, and profile change previews **immediately** via CSS variables and persists in IndexedDB across reloads.
- Switching between `dark`, `light`, and `system` preserves readable contrast on text, borders, buttons, and inputs.
- Applying a per-workspace override changes the look when that workspace is active without mutating other workspaces.
- Clearing a workspace override reverts cleanly to the active global profile/preferences.
- Wallpapers over 2 MB or non-image MIME types are rejected with a clear message.

---

## Modules E–L (Contract Summary for Later Milestones)

- **Module E (Smart Productivity Engine):** Non-destructive rule-based suggestions first (domain/title matching, duplicate & stale counts); optional pluggable AI summaries later.
- **Module F (Notes, Tasks & Bookmarks):** Workspace-scoped Markdown notes, prioritized checklists, tab-attached notes, and tagged bookmark library.
- **Module G (Search & Command Centre):** Unified search index over open tabs, saved resources, workspaces, collections, notes, tasks, and commands (`Ctrl+Shift+K`).
- **Module H (Performance & Memory):** Virtualized large lists, lazy widget mounting, controlled batch tab restoration, optional `tabs.discard`.
- **Module I (Cloud Sync):** Strictly optional account & encrypted sync with offline queue and conflict resolution.
- **Module J (Sharing & Collaboration):** Explicit export/share of templates and read-only collections; live tabs stay private.
- **Module K (Import & Export Centre):** Parsers for Chrome/Firefox/Edge HTML bookmarks, OneTab, Session Buddy, Toby, JSON, CSV, Markdown.
- **Module L (Privacy & Security Centre):** Transparent permission docs, sensitive-URL snapshot exclusions, workspace lock where feasible, one-click export & wipe.

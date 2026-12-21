<div align="center">

<a href="https://github.com/jainangel2101/TabSpace">
  <img src="./docs/assets/hero-banner.svg" alt="TabSpace — Your browser. Your spaces. Your workflow." width="100%" />
</a>

<br />
<br />

[![Milestone 1](https://img.shields.io/badge/Milestone_1-Complete-5fc497?style=flat-square&labelColor=0d111a)](./docs/IMPLEMENTATION_ROADMAP.md)
[![Dexie v2](https://img.shields.io/badge/IndexedDB-Dexie_v2-8b9cf6?style=flat-square&labelColor=0d111a)](./docs/DATA_MODEL.md)
[![Browsers](https://img.shields.io/badge/Browsers-Chrome_%7C_Edge_%7C_Firefox-a78bfa?style=flat-square&labelColor=0d111a)](./docs/ARCHITECTURE.md)
[![Stack](https://img.shields.io/badge/WXT_%2B_React_%2B_TS-58b4e8?style=flat-square&labelColor=0d111a)](./package.json)
[![Tests](https://img.shields.io/badge/Vitest-12_Passing-5fc497?style=flat-square&labelColor=0d111a)](./src/__tests__/foundation.test.ts)

</div>

<br />

A local-first, cross-browser workspace and tab manager for Chrome, Edge, and Firefox.

TabSpace lets you split browsing contexts into separate workspaces, save and restore tab sessions, keep snapshots over time, and customize how each workspace looks and behaves. All data lives locally in IndexedDB—no account, no backend, and no telemetry.

<br />

<div align="center">
  <img src="./docs/assets/workspace-flow.svg" alt="TabSpace workflow: capture live tabs, organize into spaces, personalize in Customization Studio, persist locally in IndexedDB v2" width="100%" />
</div>

---

## Why TabSpace

Most tab managers flatten URLs into a list. TabSpace keeps each project or role as its own workspace with saved tabs, folders, snapshots, and custom appearance.

| Ordinary tab manager | TabSpace |
| --- | --- |
| Saves loose URLs | Saves complete workspaces |
| Flat link lists | Folders, templates, and snapshot history |
| One fixed theme | Per-workspace themes, layouts, and widgets |
| Browser-specific | Built for Chrome, Edge, and Firefox via WXT |
| Cloud account required | Local-first in IndexedDB (sync optional later) |

---

## What's built (Milestone 1)

### Workspaces
- Create, rename, edit, duplicate, pin, star, archive, restore, and delete workspaces
- Drag-and-drop workspace ordering persisted in IndexedDB
- 7 built-in templates (Software Development, University Semester, Research Project, Job Applications, Content Creation, Business Operations, Travel Planning), plus saving any workspace as a custom template
- Collections/folders inside each workspace with filtering and tab assignment
- Duplicate URL detection (ignores `www.`, trailing slashes, and `#hash` fragments)
- Per-workspace activity timeline and full JSON backup export

### Sessions
- Separate models for live browser tabs, saved resources, and historical session snapshots
- Snapshot history with pinned-tab metadata and domain summaries
- Non-destructive snapshot restore (reopens older sessions without overwriting current saved tabs)
- Batched tab restoration behind `src/services/browser.ts`

### Customization Studio
- Global defaults and per-workspace theme overrides (with one-click reset to global)
- Dark, light, and system theme modes
- Accent presets and custom hex colour picker
- Solid background, gradient presets, or local wallpaper upload (PNG/JPG/WebP/GIF, max 2 MB) with dim and blur sliders
- Four layouts: classic sidebar, top navigation, card grid, and compact
- Font selection, UI radius (`minimal`, `rounded`, `sharp`), density (`compact`, `comfortable`, `spacious`), glass/solid surfaces, sidebar style, and motion controls
- Configurable dashboard widgets (toggle, reorder, resize)
- Built-in profiles (`Midnight`, `Focus`, `Studio`, `Professional`) plus custom saved profiles
- Per-workspace behavior settings (layout override, start page, autosave interval, inactive threshold, startup behavior, default launchpad URLs)

---

## Architecture

```mermaid
flowchart TD
  UI["UI Layer · Popup · Side Panel · Dashboard · Studio"]
  State["Zustand Stores · Workspace · Customization"]
  Core["Services · Workspaces · Sessions · Customization · Templates"]
  Adapter["Browser Adapter · src/services/browser.ts"]
  Data["IndexedDB · Dexie v2 (v1 -> v2 migration)"]

  UI --> State
  State --> Core
  Core --> Adapter
  Core --> Data
```

Browser-specific APIs stay inside `src/services/browser.ts` rather than inside React components. Side panel pages currently run as extension pages until native `sidePanel` / `sidebar_action` wiring is tested across all three browsers.

<details>
<summary><strong>Project structure</strong></summary>

```text
TabSpace/
├── docs/
│   ├── assets/                  # README SVG graphics
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── DATA_MODEL.md
│   ├── FEATURE_SPECIFICATIONS.md
│   ├── UI_UX_SPEC.md
│   ├── IMPLEMENTATION_ROADMAP.md
│   └── DECISIONS.md
├── entrypoints/
│   ├── background.ts
│   ├── popup/
│   ├── sidepanel/
│   └── dashboard/
├── src/
│   ├── types/                   # Domain, customization, template & legacy v1 types
│   ├── database/                # Dexie v2 schema, v1->v2 migration, defaults & seeds
│   ├── services/                # browser.ts, workspaces.ts, customization.ts
│   ├── stores/                  # useWorkspaceStore, useCustomizationStore
│   ├── components/              # WorkspaceApp, Studio, Widgets, Directory, Modal, Icons
│   ├── styles/                  # CSS variable token system + Tailwind v4
│   └── __tests__/               # Vitest unit tests
├── wxt.config.ts
├── tsconfig.json
└── package.json
```

</details>

<details>
<summary><strong>IndexedDB tables (Dexie v2)</strong></summary>

| Table | Purpose |
| --- | --- |
| `workspaces` | Metadata, order, pin/star/archive/privacy flags, appearance overrides, behavior |
| `collections` | Folders inside workspaces |
| `tabs` | Saved resources with domain, tags, pin/favorite flags, notes, status |
| `sessions` | Immutable session snapshots |
| `templates` | Built-in and custom workspace templates |
| `customizationProfiles` | Built-in and user-saved theme profiles |
| `preferences` | Global theme, layout, widgets, and focus goal |
| `activity` | Per-workspace event timeline |

</details>

---

## Getting started

Requires Node.js 20.11+ and npm.

```bash
git clone https://github.com/jainangel2101/TabSpace.git
cd TabSpace
npm install
npm run dev            # Chrome / Edge
npm run dev:firefox    # Firefox
```

### Scripts

```bash
npm run typecheck      # tsc --noEmit
npm test               # vitest run
npm run build          # Production Chromium build -> .output/chrome-mv3
npm run build:firefox  # Production Firefox build  -> .output/firefox-mv2
npm run zip            # Archive Chromium bundle
npm run zip:firefox    # Archive Firefox bundle
```

Load `.output/chrome-mv3` in `chrome://extensions` or `edge://extensions` (Developer mode), or load `.output/firefox-mv2` via `about:debugging`.

### Permissions

- `tabs` — query active window tabs and reopen saved URLs
- `storage` — reserved for lightweight extension flags (workspace data stays in IndexedDB)

---

## Roadmap

1. **Foundation & Customization Core** (done) — Dexie v2 + v1 migration, browser adapter, workspace engine, Customization Studio
2. **Templates & Layout Polish** — expanded template editor, cover presets, keyboard navigation
3. **Productivity Suite** — notes, tasks, reading list, command palette (`Ctrl+Shift+K`), import/export
4. **Rules & Assistance** — domain/title rules, cleanup suggestions, optional AI summaries
5. **Sync & Sharing** (optional) — accounts, encrypted sync, offline queue, shared templates
6. **Ecosystem** — integrations and plugin support

---

## Docs

- [PRD](./docs/PRD.md) — scope, target users, competitor notes, and feature modules
- [Architecture](./docs/ARCHITECTURE.md) — layers, cross-browser notes, and customization pipeline
- [Data Model](./docs/DATA_MODEL.md) — entity separation, Dexie v1 → v2 schema, and backup format
- [Feature Specs](./docs/FEATURE_SPECIFICATIONS.md) — behavior and acceptance criteria
- [UI/UX Spec](./docs/UI_UX_SPEC.md) — design tokens, layouts, widgets, and shortcuts
- [Roadmap](./docs/IMPLEMENTATION_ROADMAP.md) — phased plan and browser verification matrix
- [Decisions](./docs/DECISIONS.md) — ADRs 001–008

## Contributing

1. Branch from `main`.
2. Keep WebExtension API calls inside `src/services/browser.ts`.
3. Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run build:firefox` before opening a PR.

## License

Not yet specified.

<br />

<img src="./docs/assets/footer-wave.svg" alt="" width="100%" />

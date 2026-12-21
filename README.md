# TabSpace

**Your browser, organised.**

TabSpace is a local-first, cross-browser workspace and tab manager. Create focused workspaces, save browsing sessions, and restore them when you return to a task.

## Documentation

Full product & engineering specifications live in [`docs/`](./docs/README.md):
- [PRD](./docs/PRD.md) · [Architecture](./docs/ARCHITECTURE.md) · [Data Model (Dexie v2)](./docs/DATA_MODEL.md)
- [Feature Specifications](./docs/FEATURE_SPECIFICATIONS.md) · [UI/UX Spec](./docs/UI_UX_SPEC.md) · [Roadmap](./docs/IMPLEMENTATION_ROADMAP.md) · [ADRs](./docs/DECISIONS.md)

## Current milestone (Milestone 1)

- WXT + React + TypeScript extension scaffold (Chrome, Edge, Firefox)
- Popup, side-panel page, and full dashboard page
- Revised Dexie v2 schema with non-destructive v1 → v2 migration
- Strict separation between live tabs, saved resources, and historical snapshots
- Workspace engine: CRUD, pin/favourite, archive/restore, duplicate, drag reorder, collections, templates, activity log, duplicate detection, JSON backup export
- Customization Studio: Global & per-workspace theme overrides, dark/light/system mode, accents, gradients, local wallpaper upload, typography, UI style, density, glass/solid surfaces, 4 layouts, modular widgets, and reusable profiles
- Browser API access isolated behind `src/services/browser.ts`

## Requirements

- Node.js 20.11 or newer
- npm

## Run locally

```bash
npm install
npm run dev
```

WXT prints the development browser profile/output location. Load the generated extension in the browser's extensions page.

## Build

```bash
npm run build
npm run build:firefox
```

Create distributable archives:

```bash
npm run zip
npm run zip:firefox
```

## Browser notes

The extension uses the WebExtension `browser` API exposed by WXT. The core workspace and tab flows are intentionally kept browser-neutral. The side-panel page is included as an extension page in this first foundation; opening it automatically from the toolbar is browser-specific and will be wired up in a later compatibility pass.

## Storage

Workspace data is stored locally in IndexedDB. No account, backend, analytics, or cloud sync is required. Closing and reopening the browser does not remove saved workspaces.

## Project structure

```text
entrypoints/
  background.ts
  popup/
  sidepanel/
  dashboard/
src/
  components/
  database/
  services/
  stores/
  styles/
  types/
```

## Roadmap

1. Foundation: extension shell, local database, workspace CRUD, save/restore.
2. Productivity: groups, drag-and-drop, duplicate detection, recently closed tabs.
3. Sync: optional accounts, encrypted sync, workspace sharing.

## License

Not yet specified.

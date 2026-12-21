# TabSpace

**Your browser, organised.**

TabSpace is a local-first, cross-browser workspace and tab manager. Create focused workspaces, save browsing sessions, and restore them when you return to a task.

## Current foundation

- WXT + React + TypeScript extension scaffold
- Popup, side-panel page, and full dashboard page
- IndexedDB persistence through Dexie
- Workspace create, rename, delete, save-tabs, and restore-tabs flows
- Browser API access isolated behind a service module
- Chrome/Edge and Firefox build scripts
- Minimal responsive interface with a dark visual system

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

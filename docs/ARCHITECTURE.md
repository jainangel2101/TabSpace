# System Architecture

**TabSpace v1.0** — Modular, local-first, cross-browser extension architecture.

---

## 1. Architectural Layers

```mermaid
flowchart TD
  UI["UI Layer: Popup · Side Panel · Dashboard · (New Tab later)"]
  Stores["State Layer: Zustand Stores (Workspace · Customization · Search)"]
  Core["Application Core: Workspace Engine · Tab/Session Engine · Customization Engine · Template Engine · Activity Logger"]
  Adapter["Browser Adapter: Chrome · Edge · Firefox (WebExtension API)"]
  Data["Local Data Layer: IndexedDB (Dexie v2) · Schema Migrations · Backup/Export"]
  Future["Future Layers: Intelligence (Rules/Optional AI) · Cloud Sync (Optional FastAPI + Postgres)"]

  UI --> Stores
  Stores --> Core
  Core --> Adapter
  Core --> Data
  Core -.-> Future
```

### Layer Responsibilities

| Layer | Directory | Responsibility | Constraints |
| --- | --- | --- | --- |
| **UI Layer** | `src/components/`, `entrypoints/` | Presentation, interaction, accessibility, keyboard triggers | No direct `browser.*` or Dexie calls inside React components |
| **State Layer** | `src/stores/` | Reactive slices synced with local DB, derived selectors, optimistic/error state | Thin orchestration over services; no raw persistence logic |
| **Application Core** | `src/services/` | Domain rules: workspace CRUD, templates, session snapshots, customization resolution, duplicate checks | Browser-neutral TypeScript; testable in Node/Vitest |
| **Browser Adapter** | `src/services/browser.ts` | Wraps `browser.tabs`, `browser.runtime`, `browser.commands`, window APIs | Single boundary handling Chrome/Edge/Firefox differences |
| **Local Data Layer** | `src/database/` | Dexie schema definitions, versioned migrations (`v1 → v2`), transactional writes, seeding | Explicit entity separation; schema versioned from day one |
| **Types** | `src/types/` | Shared domain contracts, enums, defaults, config types | Zero runtime browser dependencies |

## 2. Entrypoints

| Entrypoint | Surface | Purpose |
| --- | --- | --- |
| `entrypoints/background.ts` | Service worker / background script | Minimal install hook, keyboard command routing (`open-dashboard`), future alarm-based autosave |
| `entrypoints/popup/` | Extension action popup | Fast launchpad into Dashboard or Side Panel; compact status & quick actions |
| `entrypoints/sidepanel/` | Side panel / extension page | Narrow-width workspace switcher & active tab capture |
| `entrypoints/dashboard/` | Full browser tab | Primary TabSpace workspace environment & Customization Studio |

## 3. Cross-Browser Compatibility Strategy

WXT provides unified `browser.*` access across Chromium (Chrome, Edge) and Gecko (Firefox), but runtime APIs still differ:

- **Side Panel API:** Chromium supports `chrome.sidePanel`; Firefox uses `sidebar_action`. Until native wiring is tested on all three targets, the sidepanel page remains a standard extension page (`sidepanel.html`) reachable via the adapter.
- **Background execution:** Manifest V3 service workers in Chrome/Edge are ephemeral; Firefox MV3 uses event pages. Never hold authoritative state solely in memory—persist to Dexie.
- **Tab URLs & discarding:** Filter unsupported internal schemes (`chrome://`, `about:`, `edge://`, `moz-extension://`) cleanly before saving. Use feature detection before invoking optional APIs (`tabs.discard`, `tabGroups`, `sidePanel`).
- **Keyboard shortcuts:** Avoid browser-reserved combinations; handle command registration via manifest + `browser.commands?.onCommand`.

### Minimal Permissions

Initial manifest permissions stay intentionally minimal:
- `tabs` — query active window tabs and restore saved URLs.
- `storage` — lightweight extension preferences when needed (authoritative data lives in IndexedDB).

Optional permissions (`bookmarks`, `tabGroups`, `alarms`) are requested only when those modules ship.

## 4. Customization Resolution Pipeline

Visual and behavioural settings resolve deterministically from lowest to highest precedence:

1. **System Defaults** (`DEFAULT_CUSTOMIZATION`) — premium minimal dark baseline.
2. **Active Global Profile** (`CustomizationProfile`, e.g. Midnight, Focus, Studio, Professional, or Custom).
3. **Global User Preferences** (`AppPreferences`) — theme mode, font, UI style, density, surface, motion, layout, sidebar appearance, enabled widgets.
4. **Workspace-Specific Override** (`workspace.appearance` & `workspace.behavior`) — optional per-workspace accent, background/wallpaper, layout, theme override, density, autosave interval, inactive-tab threshold, default tabs, startup behaviour.

A pure resolver (`resolveEffectiveTheme(preferences, workspace, systemPrefersDark)`) outputs resolved CSS custom properties and layout metadata so the UI stays consistent across Dashboard and Side Panel.

## 5. Error Handling & Recovery

- **Transactional integrity:** Multi-table mutations (deleting a workspace with dependent rows, saving a session snapshot and replacing workspace resources, duplicating a workspace) run inside Dexie `rw` transactions.
- **Non-destructive migrations:** Dexie `v1 → v2` upgrade transforms legacy records in place, assigning defaults without dropping user workspaces, tabs, or sessions.
- **Graceful UI errors:** Service failures surface structured messages in store state with retry/dismiss controls rather than blank screens.
- **Input validation:** Workspace names, template names, URL filters, and hex colours validate at the service boundary.

## 6. Performance & Privacy Principles

- **Offline & zero network:** Core workflows never perform outbound fetches.
- **Lazy & bounded rendering:** Large tab lists and activity timelines support search filtering and future virtualization; uploaded wallpapers are validated for size/type and stored locally as data URLs/blobs.
- **Batch restoration:** Tab restoration uses controlled sequential/batched creation inside the browser adapter to avoid freezing the browser on large sessions.
- **No silent telemetry:** Zero analytics SDKs, zero ad trackers, zero background history uploads.

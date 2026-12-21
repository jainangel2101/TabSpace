# Architecture Decision Records (ADRs)

Record of locked architectural and technical choices for TabSpace.

---

## ADR-001: Use WXT for Cross-Browser WebExtension Builds
- **Status:** Accepted
- **Context:** TabSpace targets Chrome, Edge, and Firefox with shared React/TypeScript UI and browser-specific manifest outputs.
- **Decision:** Keep WXT (`wxt` + `@wxt-dev/module-react`) as the build and extension framework.
- **Consequences:** Unified `browser.*` API, separate Chromium and Firefox builds from one codebase, fast HMR. Browser-specific APIs (e.g. `sidePanel` vs `sidebar_action`) remain isolated in the adapter.

## ADR-002: Local-First Persistence with IndexedDB via Dexie
- **Status:** Accepted
- **Context:** Core workflows require structured relational queries (tabs by workspace/collection, ordered sessions, activity logs) and offline reliability without accounts.
- **Decision:** Use Dexie v4 over IndexedDB (`tabspace-local`) as the authoritative local store.
- **Consequences:** Handles thousands of saved tabs cleanly, supports versioned migrations and transactions, and imposes zero backend cost. `browser.storage` is reserved for tiny runtime flags only.

## ADR-003: Non-Destructive Dexie v1 → v2 Migration & Strict Entity Separation
- **Status:** Accepted
- **Context:** The v0.1.0 scaffold stored minimal `workspaces`, `tabs`, and `sessions`. The full vision requires customization, templates, collections, activity logs, and clear separation between live tabs, saved resources, and historical snapshots.
- **Decision:** Upgrade to Dexie `version(2)` with an explicit `.upgrade(tx)` handler that preserves all v1 rows and backfills defaults. Keep live tabs (`BrowserTabSnapshot`), saved resources (`SavedTab`), and snapshots (`SavedSession`) strictly typed as separate structures.
- **Consequences:** Zero data loss for existing v0.1.0 profiles; safe foundation for future v3+ tables (`notes`, `tasks`, `rules`, `syncQueue`).

## ADR-004: Isolate Browser APIs Behind a Single Service Adapter
- **Status:** Accepted
- **Context:** Scattering `chrome.*` / `browser.*` calls inside React components breaks testability and complicates Firefox compatibility.
- **Decision:** Route all tab queries, tab creation/restoration, URL filtering, and extension page navigation through `src/services/browser.ts`.
- **Consequences:** Components and domain services stay pure and testable; future browser-specific APIs (`sidePanel`, `tabGroups`, `tabs.discard`) have one integration point.

## ADR-005: Modular CSS Variable Token Engine for Customization Studio
- **Status:** Accepted
- **Context:** Users must customize dark/light/system mode, accents, wallpapers, typography, UI style, density, surface style (solid/glass), motion, and layout—globally or per workspace—without runtime CSS-in-JS overhead.
- **Decision:** Define semantic CSS custom properties and `data-*` attribute scales in `src/styles/global.css`. Compute resolved tokens via a pure helper (`resolveEffectiveAppearance`) and apply them to the root shell container.
- **Consequences:** Instant zero-flicker live previews, crisp dark/light parity, minimal extension bundle overhead, easy profile presets.

## ADR-006: Zustand for Thin Client State Slices
- **Status:** Accepted
- **Context:** UI views (Dashboard, Side Panel, Customization Studio) need synchronized state without boilerplate or heavy context re-renders.
- **Decision:** Use Zustand (`useWorkspaceStore`, `useCustomizationStore`) delegating all persistence and business rules to `src/services/*`.
- **Consequences:** Simple, predictable data flow and easy separation between UI state and IndexedDB logic.

## ADR-007: Tailwind CSS v4 + Semantic Component Styles
- **Status:** Accepted
- **Context:** The starter scaffold already configures `@tailwindcss/vite` v4 alongside `src/styles/global.css`.
- **Decision:** Retain Tailwind v4 for utility layout needs while centralizing design tokens, dynamic theme variables, and core surface primitives in `src/styles/global.css`.
- **Consequences:** Avoids fighting theme overrides with hardcoded utility palettes and keeps the premium minimal visual language consistent.

## ADR-008: Optional-Only Cloud Sync and AI Intelligence
- **Status:** Accepted
- **Context:** Users want privacy guarantees and predictable performance; forcing accounts or API keys undermines adoption and trust.
- **Decision:** Ship full local functionality with zero network dependencies. Cloud sync (Phase 5) and AI summaries/categorisation (Phase 4) must remain strictly opt-in modules layered on top of local data.
- **Consequences:** Clear privacy story, zero mandatory hosting costs for MVP, resilient offline UX.

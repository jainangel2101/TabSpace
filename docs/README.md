# TabSpace Product Specification v1.0

**Your browser. Your spaces. Your workflow.**

> Direction: **Finalized** · Scope: **Full productivity platform (phased execution)** · Design: **Premium minimal (Linear + Arc + Raycast inspiration)** · First priority: **Customization Studio & Workspace Management** · Model: **Local-first, cross-browser, privacy-first**

This directory is the single source of truth for designing, building, and reviewing TabSpace.

## Document Index

| Document | Purpose |
| --- | --- |
| [PRD.md](./PRD.md) | Product vision, positioning, personas, competitive analysis, 12 modules, and MVP scope |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System layers, browser adapter strategy, state flow, performance, and privacy boundaries |
| [DATA_MODEL.md](./DATA_MODEL.md) | Entity separation, Dexie v1 → v2 schema, indexes, migration rules, and customization types |
| [FEATURE_SPECIFICATIONS.md](./FEATURE_SPECIFICATIONS.md) | Behaviour, edge cases, and acceptance criteria across modules (with Milestone 1 in full detail) |
| [UI_UX_SPEC.md](./UI_UX_SPEC.md) | Design tokens, Linear/Arc/Raycast aesthetic, layout modes, screens, widgets, and shortcuts |
| [IMPLEMENTATION_ROADMAP.md](./IMPLEMENTATION_ROADMAP.md) | Six-phase roadmap, Milestone 1 engineering breakdown, dependencies, and test matrix |
| [DECISIONS.md](./DECISIONS.md) | Architecture Decision Records (ADRs) documenting key technical and product trade-offs |

## Locked Product Decisions

1. **Full productivity platform from the start** — architecture and schema support all 12 modules from day one, while implementation proceeds in disciplined milestones.
2. **Premium minimal design with deep customization** — calm, crisp default inspired by Linear (clarity), Arc (distinct workspace identity), and Raycast (command-driven speed), paired with modular theming, layouts, density, typography, wallpapers, and widget configuration.
3. **Milestone 1 priority** — revised data model (Dexie v2 with v1 migration), browser adapter, workspace engine, and Customization Studio come before notes, tasks, reading lists, intelligence, or cloud sync.
4. **Local-first by default** — zero mandatory account, zero tracking, zero network dependency for core workflows.
5. **Cross-browser target** — Chrome, Edge, and Firefox via WXT and a strict browser adapter layer.

## Repository Layout

```text
tabspace/
├── docs/                     # Product & engineering specifications (v1.0)
├── entrypoints/
│   ├── background.ts         # Service worker / background script
│   ├── popup/                # Toolbar quick-access popup
│   ├── sidepanel/            # Side panel workspace view
│   └── dashboard/            # Full-page workspace & customization dashboard
├── src/
│   ├── types/                # Domain models, customization & template types
│   ├── database/             # Dexie v2 database, v1→v2 migration & seed helpers
│   ├── services/             # Browser adapter, workspace engine, customization, sessions
│   ├── stores/               # Zustand stores (workspace, customization)
│   ├── components/           # Shell, workspace views, Customization Studio, UI primitives
│   └── styles/               # Tailwind v4 + CSS variable token system
├── wxt.config.ts
├── tsconfig.json
└── package.json
```

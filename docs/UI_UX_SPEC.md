# UI / UX Specification

**Design Philosophy:** Premium minimal — combining **Linear's** typographic precision and calm hierarchy, **Arc's** distinct workspace identity, and **Raycast's** fast, keyboard-first utility.

---

## 1. Visual Design Tokens

All surfaces, text, borders, accents, radii, spacing, and motion are driven by CSS custom properties declared in `src/styles/global.css` and dynamically overridden by the Customization Engine.

### Base Dark Theme (Default — *Midnight*)
| Token | Value | Usage |
| --- | --- | --- |
| `--bg` | `#0b0d12` | Application canvas |
| `--panel` | `#11141c` | Primary surfaces, sidebar |
| `--panel-2` | `#161a24` | Elevated cards, inputs, modals |
| `--line` | `rgba(255, 255, 255, 0.08)` | Hairline dividers & borders |
| `--line-strong` | `rgba(255, 255, 255, 0.14)` | Hover & focus borders |
| `--text` | `#eef0f6` | Primary text |
| `--text-secondary` | `#b8bfcf` | Secondary copy |
| `--muted` | `#7d8699` | Captions, metadata, icons |
| `--accent` | `#8b9cf6` | Primary brand/workspace accent |
| `--accent-soft` | computed tint | Active pills, subtle focus rings |
| `--danger` | `#f08080` | Destructive actions |
| `--success` | `#5fc497` | Local-first status, confirmations |

### Base Light Theme
| Token | Value | Usage |
| --- | --- | --- |
| `--bg` | `#f5f6f9` | Application canvas |
| `--panel` | `#ffffff` | Primary surfaces, sidebar |
| `--panel-2` | `#f0f2f7` | Elevated cards, inputs |
| `--line` | `rgba(15, 23, 42, 0.09)` | Hairline dividers |
| `--line-strong` | `rgba(15, 23, 42, 0.16)` | Hover & focus borders |
| `--text` | `#10141f` | Primary text |
| `--text-secondary` | `#3d4558` | Secondary copy |
| `--muted` | `#697387` | Captions & metadata |

### Dynamic Style Tokens
- **UI Style (`data-ui-style`):** `minimal` (6–8px radius, crisp borders), `rounded` (12–16px radius, soft pills), `sharp` (2–4px radius, architectural lines).
- **Density (`data-density`):** `compact`, `comfortable`, `spacious` — scales padding, row heights, and card gaps.
- **Surface (`data-surface`):** `solid` (crisp opaque panels) vs `glass` (translucent backdrop-blur surfaces).
- **Font (`data-font`):** `inter` (clean sans), `geometric` (modern rounded sans), `serif` (editorial reading feel), `mono` (developer precision).
- **Motion (`data-motion`):** `normal`, `reduced`, `off`.

## 2. Information Architecture

### Primary Views (Milestone 1)
1. **Workspace View** — active workspace overview, modular dashboard widgets, saved tabs, duplicate badges, collections filter, recent snapshots, activity timeline, and quick workspace settings.
2. **All Workspaces (Card/Directory View)** — manage active, pinned, favourite, and archived workspaces; launch from templates; drag/reorder.
3. **Sessions (Time Machine Preview)** — browse saved snapshots for the active workspace and restore non-destructively.
4. **Customization Studio** — dedicated visual & behavioural editor with **Global** vs **Current Workspace** scope toggle, live preview banner, Appearance / Layouts / Widgets / Profiles / Behaviour tabs.

### Planned Full Navigation (Subsequent Milestones)
Home · Workspaces · All Tabs · Collections · Sessions · Notes · Tasks · Reading List · Search · Insights · Customization · Settings.

## 3. Layout Modes

| Layout | Description | Best For |
| --- | --- | --- |
| **Classic Sidebar** | Fixed/collapsible left rail showing pinned, active, and archived workspaces + Studio link | Everyday multi-workspace switching |
| **Top Navigation** | Horizontal pill strip of workspaces under the top bar; maximizes main width | Focused single-monitor dashboards |
| **Card Layout** | Responsive tile grid of workspaces showing accent/cover, counts, and quick launch | Visual browsing across projects |
| **Compact Layout** | Slim rail + tight row spacing for high information density | Power users with dozens of spaces/tabs |

## 4. Interaction Patterns

- **Instant visual feedback:** Customization edits apply immediately via root CSS variables; errors roll back and display an inline banner.
- **Non-destructive confirmation:** Deleting a workspace uses explicit confirmation; archiving and session restoring are safe and reversible.
- **Keyboard accessibility:** Full focus outlines, Esc to close modals, semantic `<button>` / `<nav>` / `<main>` landmarks, accessible labels on icon buttons.
- **Responsive breakpoints:**
  - Desktop dashboard (`>= 960px`): full sidebar/topbar + multi-column widget grid.
  - Narrow / tablet (`640px–959px`): compact rail + single/two-column grids.
  - Side panel (`320px–480px`): stacked single-column shell without horizontal overflow.

## 5. Planned Keyboard Shortcuts (Module G)

Configurable and checked against browser-reserved shortcuts:
- `Ctrl + Shift + K` — Command palette
- `Ctrl + Shift + S` — Save current session
- `Ctrl + Shift + W` — Workspace quick switcher
- `Ctrl + Shift + F` — Universal search
- `Ctrl + Shift + N` — New workspace

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/spaces-still.svg" />
  <img src="./docs/assets/spaces.svg" alt="TabSpace: three spaces take turns coming to the front, each with its own browser windows" width="100%" />
</picture>

# TabSpace

**Your browser. Your spaces. Your workflow.**

TabSpace is a browser extension that gives every part of your life its own windows, links, tasks, notes and history. Switch to Thesis and its windows come forward while the others are minimised. Nothing is closed, and there is no account, no server and no tracking.

[Download](#download) | [What it does](#what-it-does) | [Get started](#get-started) | [Privacy](#privacy-and-permissions) | [How it is built](#how-it-is-built)

> **Latest update, 2 January 2027**
>
> - The optional AI helper works with your own key and shows what it sends first.
> - Folders can sit inside folders, and smart folders fill themselves.

## What it does

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/features-still.svg" />
  <img src="./docs/assets/features.svg" alt="The features so far as a board of tiles, with the newest ones raised" width="100%" />
</picture>

### Organise

| Feature | What you can do |
| --- | --- |
| **Spaces** | Each has its own browser windows, colour, look and behaviour. After a restart, windows are matched back to their space. |
| **Shelf** | Keep links in folders. Keeping never replaces what is there and skips links you already have. Drag tabs onto a folder or another space. Tag, annotate, rename or change many at once. |
| **Site rules** | Give a site to a space and pages you keep from it are filed there. It can also move its tabs to that space's window, if you turn that on. |
| **All spaces** | Every space as a card, with covers, pins, sub-spaces and starter setups. |
| **Dashboard** | Clock, focus timer, goal, calendar, tasks, notes, weather, news feeds and more. Add, resize and move them with Arrange. |
| **Smart folders** | Folders that fill themselves by site, tag, words or state. Ordinary folders can have colours and sit inside each other. |

### Remember

| Feature | What you can do |
| --- | --- |
| **Timeline** | Open spaces are recorded automatically, every 2 minutes by default and only when something changed. Drag back to see a space as it was, and reopen just the tabs you have closed since. |
| **Backups** | Export everything to a file. Importing shows what would be added first and never changes what you have. Encrypt a backup with a password, or export links, tasks and notes as bookmarks, Markdown or CSV. |
| **Read later** | Press the clock on a tab to set it aside and close it. The queue is on Today, oldest first. |
| **Park and sleep** | Put tabs away until you want them or until a set time, or put them to sleep in the tab bar. |

### Plan

| Feature | What you can do |
| --- | --- |
| **Tasks** | Type `finish essay by friday !` to set the day and importance, or drop a tab on the list to come back to it. Today collects what is due. Add steps and repeats, or work from a board. |
| **Notes** | Every space has its own, saved as you type. They take Markdown, checklists and `#tags`. |
| **Automations** | When you open a page, keep one or switch space: keep, tag, set aside, add a task, open pages or remind. Try each one first. None can close, move or delete. |
| **Insights** | Time per space, focus time, finished and late tasks, and forgotten links. |

### Find and tidy

| Feature | What you can do |
| --- | --- |
| **Search** | Open tabs, kept links, notes, tasks, spaces, history and commands in one place. Narrow it with `type:task`, `in:Research`, `tag:docs` or `site:github.com`. |
| **Import links** | From this browser's bookmarks, a bookmarks file or a pasted list such as a OneTab export. Choose the folders first, undo afterwards. |
| **Tidy up** | Finds repeated tabs, repeated links and links you haven't opened in a while. Nothing goes until you say so. It can also look for pages that no longer exist. |
| **AI helper** | Optional. Connect your own API key to catch up on a space, sort loose links, plan a goal or ask a question. You see the exact text before it is sent, and it only suggests. |

### Make it yours

| Feature | What you can do |
| --- | --- |
| **Customise** | Colour, light or dark, backdrop or picture, lettering, corners, spacing, layout and motion, for one space or all of them. Save looks and share them as files. |
| **Privacy** | Leave sites out of snapshots, take back permissions, cover a space with a PIN or erase everything. The PIN hides a space but doesn't encrypt it. |

### Go back in time

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/timeline-still.svg" />
  <img src="./docs/assets/timeline.svg" alt="Dragging back along the timeline of a space, from now to last week and back" width="100%" />
</picture>

Drag along the bottom of the page and the space turns into what it was. Colours fade while you look at the past, so you always know which one you are in. The newest 60 automatic snapshots per space are kept. Ones you take or name yourself are not removed.

### Shortcuts

| Keys | What they do |
| --- | --- |
| `Alt+Shift+K` | Search everything, from any page |
| `Alt+Shift+S` | Keep the current page |
| `Alt+Shift+D` | Open TabSpace |
| `Ctrl/Cmd+K` | Search, inside TabSpace |

Change the first three in your browser's extension shortcut settings.

## Get started

### Download

<a href="https://github.com/jainangel2101/TabSpace/releases/download/v1.0.0/tabspace-1.0.0-chrome-edge.zip">
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/download-still.svg" />
  <img src="./docs/assets/download.svg" alt="Download TabSpace 1.0.0 for Chrome and Edge" width="420" />
</picture>
</a>

For Chrome or Edge 123 or later. Extract the file to a folder you will keep, then:

1. Open `chrome://extensions` or `edge://extensions` and turn on Developer mode.
2. Choose **Load unpacked** and pick the folder with `manifest.json` in it.
3. Press `Alt+Shift+D`.

To update, extract the newer version and choose **Load unpacked** again. Your spaces stay. Don't press Remove first, because that deletes what TabSpace has saved. [All versions and notes](https://github.com/jainangel2101/TabSpace/releases)

The download has every feature of version 1.0.0. The code and the list above are still catching up, with more added each day.

### Build it yourself

You need Node.js 20.11 or later, and Chrome or Edge, or Firefox 128 or later.

```bash
git clone https://github.com/jainangel2101/TabSpace.git
cd TabSpace
npm install
npm run build
```

1. Open `chrome://extensions` or `edge://extensions` and turn on Developer mode.
2. Choose **Load unpacked** and pick `.output/chrome-mv3`.
3. Press `Alt+Shift+D`.

For Firefox, run `npm run build:firefox` and load `.output/firefox-mv2/manifest.json` from `about:debugging`. The Firefox build compiles but hasn't been tried by hand yet.

<details>
<summary>Commands for working on it</summary>

```bash
npm run dev              # Chrome or Edge, reloads as you edit
npm run dev:firefox      # Firefox
npm run typecheck        # Check types
npm test                 # Unit tests
npm run build            # Chrome and Edge, in .output/chrome-mv3
npm run build:firefox    # Firefox, in .output/firefox-mv2
npm run zip              # Package for Chrome and Edge
npm run zip:firefox      # Package for Firefox
```

</details>

## Privacy and permissions

Everything is stored in your browser. Private spaces take no automatic snapshots and stay out of search. Incognito windows are never read.

| Permission | When it is asked for | Why |
| --- | --- | --- |
| `tabs` | Always | Read the titles and addresses of open tabs, and reopen them |
| `storage` | Always | Remember which window belongs to which space |
| `alarms` | Always | Take automatic snapshots |
| `idle` | Always | Stop counting time when you step away |
| `contextMenus` | Always | Keep pages, links and text from the right-click menu |
| `notifications` | If you turn on reminders | Remind you |
| `bookmarks` | If you import bookmarks | Read this browser's bookmarks |
| `tabGroups` | If you import tab groups | Read open tab groups, in Chrome and Edge |
| Access to sites | If you add a feed or look for dead links | Load those pages |

Two things can go online without that access, and only if you set them up:

- **Weather** sends the town you typed and its position to open-meteo.com.
- **The AI helper** calls api.anthropic.com with your own key, only when you press Send, and your account is charged. It sends titles, shortened addresses, tasks and, if ticked, notes from one space. It never sends page contents, private or locked spaces, or sites you leave out. The key is kept unencrypted in extension storage, or in memory only if you choose, and is not in backups.

## How it is built

```mermaid
flowchart LR
  page["Page and popup<br/>React"] -- "window commands" --> background["Background<br/>one change at a time"]
  background --> windows["Your browser windows"]
  windows -- "tab events" --> background
  background -- "snapshots" --> data[("IndexedDB<br/>on your device")]
  page <-- "live data" --> data
```

WXT, React 18, TypeScript, Dexie, Zod and plain CSS variables. The background is the only place that changes windows, and every change goes through one queue there.

<details>
<summary>Where things are</summary>

```text
entrypoints/background.ts     Every window change and snapshot, one at a time
src/services/browser.ts       Tab and window calls
src/services/spaces.ts        Which windows belong to which space, and switching
src/services/sessions.ts      Snapshots, retention and comparison
src/services/workspaces.ts    Spaces, folders, kept links, templates
src/services/planner.ts       Tasks and notes
src/services/links.ts         Link import
src/services/rules.ts         Sites that belong to a space
src/services/tidy.ts          Repeats and idle links
src/services/automations.ts   Automations and space suggestions
src/services/parking.ts       Parked tabs
src/services/folders.ts       Nested and smart folders
src/services/shelf.ts         Editing many links, and finding dead ones
src/services/export.ts        CSV, Markdown, bookmarks and single-space files
src/services/vault.ts         Encrypted backups and the PIN
src/services/web.ts           Weather and feeds, the only automatic requests
src/services/assistant.ts     What the AI helper sends, and using a suggestion
src/services/backup.ts        Checked import
src/services/search.ts        Ranking
src/hooks/live.ts             Live database and tab state for React
src/components/               Interface
src/database/                 Tables, versions and defaults
```

</details>

## Documents

- [Architecture](./docs/ARCHITECTURE.md): how the parts fit together
- [Data model](./docs/DATA_MODEL.md): what is stored, and the backup format
- [Decisions](./docs/DECISIONS.md): why it is built this way
- [Roadmap](./docs/IMPLEMENTATION_ROADMAP.md): what comes next
- [Original plan](./docs/PRD.md): the full idea

## Contributing

Keep browser calls inside `src/services/browser.ts`. Run `npm run typecheck`, `npm test`, `npm run build` and `npm run build:firefox` before opening a pull request.

## License

Not chosen yet, so all rights are reserved for now.

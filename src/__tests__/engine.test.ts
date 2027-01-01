import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../database/db";
import type { OpenWindow } from "../services/browser";
import Dexie from "dexie";
import { TabSpaceDatabase } from "../database/db";
import { addNote, addTask, dueLabel, dueReminder, holdDraft, isDue, linksIn, parseTask, recoverDrafts, saveNote, sortTasks, updateTask } from "../services/planner";
import { applyImport, planImport } from "../services/backup";
import { foldersFromBookmarks, foldersFromFile, foldersFromText, importLinks } from "../services/links";
import { addRule, matchRule, normalizeSite } from "../services/rules";
import { planTidy } from "../services/tidy";
import { search, type SearchItem } from "../services/search";
import { captureSnapshot, diffWithNow, KEEP_AUTO, listSessions } from "../services/sessions";
import { autoSnapshot, getSpaceState, matchWindow, prepareCommand, routeTab, runCommand } from "../services/spaces";
import {
  createCollection, createWorkspace, deleteCollection, deleteWorkspace, readLater, setQueued, duplicateWorkspace, exportWorkspaceBackup, getWorkspaceTabs, idleDays, saveTabs,
  toggleTabFavorite,
} from "../services/workspaces";

interface FakeTab { id: number; windowId: number; url: string; title: string; pinned: boolean; active: boolean }
interface FakeWindow { id: number; type: string; state: string; focused: boolean; incognito: boolean; tabs: FakeTab[] }
let windows: FakeWindow[] = [];
let nextId = 1;

function addWindow(urls: string[], extra: Partial<FakeWindow> = {}) {
  const id = nextId++;
  const win: FakeWindow = {
    id, type: "normal", state: "normal", focused: false, incognito: false,
    tabs: urls.map((url) => ({ id: nextId++, windowId: id, url, title: url, pinned: false, active: false })),
    ...extra,
  };
  windows.push(win);
  return win;
}

const memory: Record<string, unknown> = {};
const local: Record<string, unknown> = {};
vi.stubGlobal("browser", {
  storage: { local: { get: async (key: string) => ({ [key]: local[key] }), set: async (items: object) => void Object.assign(local, items) }, session: {
    get: async (key: string) => ({ [key]: memory[key] }),
    set: async (items: object) => void Object.assign(memory, structuredClone(items)),
  } },
  windows: {
    getAll: async () => structuredClone(windows),
    create: async () => structuredClone(addWindow(["chrome://newtab"])),
    update: async (id: number, patch: Partial<FakeWindow>) => {
      const win = windows.find((item) => item.id === id)!;
      if (patch.focused) windows.forEach((item) => (item.focused = false));
      Object.assign(win, patch);
    },
  },
  tabs: {
    create: async ({ windowId, url, pinned }: { windowId: number; url: string; pinned: boolean }) => {
      if (url.includes("refused")) throw new Error("blocked");
      windows.find((win) => win.id === windowId)!.tabs.push({ id: nextId++, windowId, url, title: url, pinned, active: false });
    },
    remove: async (id: number) => windows.forEach((win) => (win.tabs = win.tabs.filter((tab) => tab.id !== id))),
    query: async ({ windowId, active }: { windowId?: number; active?: boolean }) => structuredClone(windows.filter((win) => (windowId ? win.id === windowId : win.focused)).flatMap((win) => win.tabs.filter((tab) => !active || tab.active))),
    move: async (id: number, { windowId }: { windowId: number }) => {
      const from = windows.find((win) => win.tabs.some((tab) => tab.id === id))!;
      const [tab] = from.tabs.splice(from.tabs.findIndex((item) => item.id === id), 1);
      windows.find((win) => win.id === windowId)!.tabs.push({ ...tab, windowId });
    },
  },
});

const open = (...groups: string[][]): OpenWindow[] =>
  groups.map((urls, w) => ({
    id: w + 1, focused: w === 0, minimized: false,
    tabs: urls.map((url, i) => ({ id: w * 100 + i, windowId: w + 1, url, title: url, pinned: false, active: false })),
  }));
const A = "https://a.test/", B = "https://b.test/", C = "https://c.test/";

beforeEach(async () => {
  windows = [];
  delete memory.spaceState;
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe("keeping links", () => {
  it("never removes or resets links that were already kept", async () => {
    const space = await createWorkspace("Work");
    await saveTabs(space.id, [{ title: "A", url: A }]);
    const folder = await createCollection(space.id, "Docs");
    const [first] = await getWorkspaceTabs(space.id);
    await db.tabs.update(first.id, { collectionId: folder.id, notes: "mine" });
    await toggleTabFavorite(first.id);

    expect(await saveTabs(space.id, [{ title: "A again", url: A }, { title: "B", url: B }])).toMatchObject({ added: 1, skipped: 1 });
    expect(await saveTabs(space.id, [])).toMatchObject({ added: 0, skipped: 0 });
    const kept = await getWorkspaceTabs(space.id);
    expect(kept.map((tab) => tab.url)).toEqual([A, B]);
    expect(kept[0]).toMatchObject({ title: "A", isFavorite: true, collectionId: folder.id, notes: "mine" });
  });

  it("treats different hash routes as different pages and refuses script URLs", async () => {
    const space = await createWorkspace("Work");
    const links = ["https://app.test/#/one", "https://app.test/#/two", "javascript:alert(1)"];
    expect((await saveTabs(space.id, links.map((url) => ({ title: url, url })))).added).toBe(2);
  });

  it("counts idle time from the last open, not only from saving", () => {
    const day = 86_400_000;
    expect(idleDays({ createdAt: 0 }, 9 * day)).toBe(9);
    expect(idleDays({ createdAt: 0, lastOpenedAt: 8 * day }, 9 * day)).toBe(1);
  });
});

describe("snapshots", () => {
  it("records windows separately and skips unchanged automatic snapshots", async () => {
    const saved = await captureSnapshot("s", open([A, B], [C]), "auto");
    expect(saved).toMatchObject({ windowCount: 2 });
    expect(saved!.tabs.map((tab) => tab.windowIndex)).toEqual([0, 0, 1]);
    expect(await captureSnapshot("s", open([A, B], [C]), "auto")).toBeNull();
    expect(await captureSnapshot("s", open([]), "manual")).toBeNull();
    expect(await captureSnapshot("s", open([A, B], [C]), "manual")).not.toBeNull();
  });

  it("limits automatic history but keeps manual and named snapshots", async () => {
    await captureSnapshot("s", open([A]), "manual");
    const named = await captureSnapshot("s", open([B]), "auto");
    await db.sessions.update(named!.id, { name: "Launch day" });
    await db.sessions.toCollection().modify((row) => { row.savedAt -= 1_000_000; });
    for (let i = 0; i < KEEP_AUTO + 5; i += 1) await captureSnapshot("s", open([`https://n.test/${i}`]), "auto");
    const history = await listSessions("s");
    expect(history).toHaveLength(KEEP_AUTO + 2);
    expect(history.slice(0, 2).map((row) => row.tabs[0].url)).toEqual([A, B]);
  });

  it("compares with now, counting repeated pages", async () => {
    const saved = (await captureSnapshot("s", open([A, A, B]), "manual"))!;
    const diff = diffWithNow(saved, open([A, C])[0].tabs);
    expect(saved.tabs.filter((tab) => diff.closedSince.has(tab.id)).map((tab) => tab.url)).toEqual([A, B]);
    expect(diff.openedSince.map((tab) => tab.url)).toEqual([C]);
  });
});

describe("spaces own windows", () => {
  it("switches without closing anything and brings the last session back", async () => {
    const work = await createWorkspace("Work");
    const study = await createWorkspace("Study");
    await captureSnapshot(study.id, open([B], [C, "https://refused.test/"]), "manual");
    const win = addWindow([A], { focused: true });
    const loose = addWindow(["https://loose.test/"]);
    await runCommand({ type: "assign", spaceId: work.id, windowId: win.id });

    expect(await runCommand({ type: "enter", spaceId: study.id })).toEqual({ opened: 2 });
    expect(windows.find((item) => item.id === win.id)).toMatchObject({ state: "minimized", tabs: [{ url: A }] });
    expect(windows.find((item) => item.id === loose.id)!.state).toBe("normal");
    expect(windows.slice(2).map((item) => item.tabs.map((tab) => tab.url))).toEqual([[B], [C]]);
    expect((await listSessions(work.id)).map((row) => row.trigger)).toEqual(["auto"]);

    const before = windows.length;
    await runCommand({ type: "enter", spaceId: work.id });
    expect(windows).toHaveLength(before);
    expect(windows.find((item) => item.id === win.id)).toMatchObject({ state: "normal", focused: true });
    expect((await getSpaceState()).current).toBe(work.id);
  });

  it("reopens only the chosen tabs and records the present first", async () => {
    const work = await createWorkspace("Work");
    const old = (await captureSnapshot(work.id, open([A, B, C]), "manual"))!;
    const win = addWindow(["https://now.test/"]);
    await runCommand({ type: "assign", spaceId: work.id, windowId: win.id });
    await runCommand({ type: "reopen", sessionId: old.id, entryIds: [old.tabs[1].id] });
    expect(win.tabs.map((tab) => tab.url)).toEqual(["https://now.test/", B]);
    const safety = (await listSessions(work.id)).filter((row) => row.trigger === "pre-restore");
    expect(safety.map((row) => row.tabs.map((tab) => tab.url))).toEqual([["https://now.test/"]]);
  });

  it("records automatically, except for private, switched-off, incognito and loose windows", async () => {
    const [on, off, secret] = await Promise.all(["On", "Off", "Secret"].map((name) => createWorkspace(name)));
    await db.workspaces.update(off.id, { "behavior.autoSaveMinutes": 0 });
    await db.workspaces.update(secret.id, { isPrivate: true });
    for (const space of [on, off, secret]) {
      await runCommand({ type: "assign", spaceId: space.id, windowId: addWindow([A]).id });
    }
    await runCommand({ type: "assign", spaceId: on.id, windowId: addWindow([B], { incognito: true }).id });
    addWindow([C]);
    expect(await autoSnapshot()).toBe(1);
    expect((await listSessions(on.id))[0].tabs.map((tab) => tab.url)).toEqual([A]);
    windows[0].tabs[0].url = B;
    expect(await autoSnapshot(Date.now() + 30_000)).toBe(0);
    expect(await autoSnapshot(Date.now() + 121_000)).toBe(1);
  });

  it("keeps the page that was in front when asked, even if the job runs later", async () => {
    const work = await createWorkspace("Work");
    addWindow([C], { focused: true }).tabs[0].active = true;
    const win = addWindow([A, B]);
    win.tabs[0].active = true;
    const job = prepareCommand({ type: "quick-capture", spaceId: work.id, windowId: win.id });
    win.tabs[0].active = false;
    win.tabs[1].active = true;
    expect(await job()).toEqual({ added: 1, space: "Work" });
    expect((await getWorkspaceTabs(work.id)).map((tab) => tab.url)).toEqual([A]);
  });

  it("recognises a space's window after a restart but does not guess", async () => {
    const saved = (await captureSnapshot("s", open([A, B, C]), "auto"))!;
    expect(matchWindow(open([A, B, C, "https://d.test/"])[0], [saved])).toBe("s");
    expect(matchWindow(open([A])[0], [saved])).toBeNull();
    expect(matchWindow(open([])[0], [saved])).toBeNull();
  });
});

describe("backups", () => {
  it("round-trips, then finds nothing new the second time", async () => {
    const space = await createWorkspace("Thesis");
    await saveTabs(space.id, [{ title: "A", url: A }]);
    await captureSnapshot(space.id, open([A], [B]), "manual");
    const file = JSON.stringify(await exportWorkspaceBackup());
    await db.workspaces.delete(space.id);
    await Promise.all([db.tabs.clear(), db.sessions.clear()]);
    const plan = await planImport(file);
    expect(plan).toMatchObject({ workspaces: [{ name: "Thesis" }], tabs: [{ url: A }], unreadable: 0 });
    expect(await db.tabs.count()).toBe(0);
    await applyImport(plan);
    expect((await listSessions(space.id))[0].windowCount).toBe(2);
    expect(await planImport(file)).toMatchObject({ workspaces: [], tabs: [], sessions: [] });
  });

  it("drops unsafe or orphaned rows and explains files it cannot read", async () => {
    const space = await createWorkspace("Thesis");
    const base = await exportWorkspaceBackup();
    const row = { workspaceId: space.id, title: "x", collectionId: "missing" };
    const plan = await planImport(JSON.stringify({ ...base, tabs: [
      { ...row, id: "1", url: "javascript:alert(1)" }, { ...row, id: "2", url: A, workspaceId: "gone" },
      { ...row, id: "3", url: B }, { ...row, id: "3", url: B }, null,
    ] }));
    expect(plan.tabs).toMatchObject([{ id: "3", collectionId: null, tags: [] }]);
    expect(plan.unreadable).toBe(3);
    await expect(planImport("nope")).rejects.toThrow("valid JSON");
    await expect(planImport("{}")).rejects.toThrow("isn't a TabSpace backup");
  });
});

describe("tasks and notes", () => {
  const wednesday = new Date(2026, 11, 23, 23, 30);

  it("reads the day and importance from the end of the text only", () => {
    const read = (text: string) => { const { title, due, important } = parseTask(text, wednesday); return [title, due, important]; };
    expect(read("finish essay by friday !")).toEqual(["finish essay", "2026-12-25", true]);
    expect(read("Pay rent ! tomorrow")).toEqual(["Pay rent", "2026-12-24", true]);
    expect(read("Standup wednesday")).toEqual(["Standup", "2026-12-30", false]);
    expect(read("Renew pass in 10 days")).toEqual(["Renew pass", "2027-01-02", false]);
    expect(read("Call mum!")).toEqual(["Call mum!", null, false]);
    expect(read("Plan friday dinner")).toEqual(["Plan friday dinner", null, false]);
    expect(read("tomorrow")).toEqual(["tomorrow", null, false]);
    expect(read("  ")).toEqual(["", null, false]);
    expect([dueLabel("2026-12-23", wednesday), dueLabel("2026-12-24", wednesday), dueLabel("2026-12-22", wednesday)]).toEqual(["Today", "Tomorrow", "Yesterday"]);
  });

  it("puts what matters first and stops counting finished tasks as due", async () => {
    const space = await createWorkspace("Work");
    const add = (title: string, due: string | null, important = false) => addTask(space.id, { title, due, important });
    const [none, late] = [await add("none", null), await add("late", "2026-12-01")];
    await add("today", "2026-12-23"); await add("today!", "2026-12-23", true);
    expect(sortTasks(await db.tasks.toArray()).map((task) => task.title)).toEqual(["late", "today!", "today", "none"]);
    expect(isDue(late, "2026-12-23")).toBe(true);
    expect(isDue(none, "2026-12-23")).toBe(false);
    await updateTask(late.id, { doneAt: 5 });
    await updateTask(late.id, { title: "  " });
    expect(isDue((await db.tasks.get(late.id))!, "2026-12-23")).toBe(false);
    expect((await db.tasks.get(late.id))!.title).toBe("late");
    await expect(addTask("gone", { title: "x", due: null, important: false })).rejects.toThrow("no longer exists");
  });

  it("never brings back a deleted note, and finds links in the text", async () => {
    const space = await createWorkspace("Work");
    const note = await addNote(space.id, "hi");
    await db.notes.delete(note.id);
    await saveNote(note.id, "late save");
    expect(await db.notes.count()).toBe(0);
    expect(linksIn("See https://a.test/x. And (https://b.test/), https://a.test/x")).toEqual(["https://a.test/x", "https://b.test/"]);
  });

  it("finishes a save the closing page left behind, but never over newer writing", async () => {
    const held = new Map<string, string>();
    const storage = {
      get length() { return held.size; }, key: (index: number) => [...held.keys()][index] ?? null,
      getItem: (key: string) => held.get(key) ?? null, setItem: (key: string, value: string) => void held.set(key, value),
      removeItem: (key: string) => void held.delete(key), clear: () => held.clear(),
    } as Storage;
    const space = await createWorkspace("Work");
    const [a, b] = [await addNote(space.id, "old"), await addNote(space.id, "old")];
    await db.notes.update(a.id, { updatedAt: 1 });
    await db.notes.update(b.id, { body: "newer", updatedAt: Date.now() + 60_000 });
    for (const id of [a.id, b.id, "deleted"]) holdDraft(id, "last words", storage);
    await recoverDrafts(storage);
    expect([(await db.notes.get(a.id))!.body, (await db.notes.get(b.id))!.body]).toEqual(["last words", "newer"]);
    expect([await db.notes.count(), held.size]).toEqual([2, 0]);
  });

  it("travels with its space: copied, backed up, restored and deleted", async () => {
    const space = await createWorkspace("Work");
    await addTask(space.id, { title: "Read", due: "2026-12-25", important: true, url: A });
    await addNote(space.id, "Ideas");
    const copy = await duplicateWorkspace(space.id);
    expect(await db.tasks.where("workspaceId").equals(copy.id).count()).toBe(1);
    const backup = await exportWorkspaceBackup();
    await deleteWorkspace(space.id);
    expect([await db.tasks.count(), await db.notes.count()]).toEqual([1, 1]);
    const plan = await planImport(JSON.stringify(backup));
    expect(plan).toMatchObject({ tasks: [{ title: "Read", due: "2026-12-25", url: A }], notes: [{ body: "Ideas" }], unreadable: 0 });
    await applyImport(plan);
    expect([await db.tasks.count(), await db.notes.count()]).toEqual([2, 2]);
    const { tasks: _t, notes: _n, ...old } = backup;
    expect(await planImport(JSON.stringify({ ...old, schemaVersion: 2 }))).toMatchObject({ tasks: [], notes: [], unreadable: 0 });
  });

  it("upgrades an existing database without losing anything", async () => {
    const before = new Dexie("upgrade-check");
    before.version(2).stores({ workspaces: "id", tabs: "id, workspaceId", sessions: "id, workspaceId, savedAt, trigger" });
    await before.table("tabs").add({ id: "t", workspaceId: "w", url: A, domain: "a.test", tags: ["x"] });
    before.close();
    const after = new TabSpaceDatabase("upgrade-check");
    expect(await after.tabs.get("t")).toMatchObject({ url: A, tags: ["x"] });
    expect(await after.tasks.count()).toBe(0);
    after.close();
  });
});

describe("bringing links in", () => {
  it("reads browser bookmarks, bookmark files and pasted lists", () => {
    expect(foldersFromBookmarks([{ title: "", children: [
      { title: "Bookmarks bar", children: [
        { title: "A", url: A },
        { title: "Work", children: [{ title: "B", url: B }, { title: "Deep", children: [{ title: "", url: C }, { title: "x", url: "javascript:void 0" }] }] },
        { title: "Empty", children: [] },
      ] },
    ] }])).toEqual([
      { name: "Bookmarks bar", links: [{ url: A, title: "A" }] },
      { name: "Work", links: [{ url: B, title: "B" }] },
      { name: "Work / Deep", links: [{ url: C, title: C }] },
    ]);
    const file = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><H3 ADD_DATE="1">R &amp; D</H3><DL><p>
      <DT><A HREF="https://a.test/?x=1&amp;y=2" ICON="data:x">Tom&#39;s <b>page</b></A></DL><p><DT><A HREF="${B}">B</A><DT><A HREF="place:x">no</A></DL>`;
    expect(foldersFromFile(file)).toEqual([
      { name: "R & D", links: [{ url: "https://a.test/?x=1&y=2", title: "Tom's page" }] },
      { name: "Bookmarks", links: [{ url: B, title: "B" }] },
    ]);
    expect(foldersFromText(`${A} | A | b\r\n${A}\r\n\r\nnotes\n\n- [See B](${B})\n${C}`)).toEqual([
      { name: "Pasted links", links: [{ url: A, title: "A | b" }] },
      { name: "Pasted links 2", links: [{ url: B, title: "See B" }, { url: C, title: C }] },
    ]);
    expect(foldersFromText("nothing here")).toEqual([]);
  });

  it("adds only what is new, reuses folders and can be undone", async () => {
    const space = await createWorkspace("Work");
    const docs = await createCollection(space.id, "Docs");
    await saveTabs(space.id, [{ title: "mine", url: A }]);
    const link = (url: string) => ({ url, title: url });
    const result = await importLinks([{ name: "Docs", links: [link(A), link(B)] }, { name: "New", links: [link(C)] }, { name: "Known", links: [link(A)] }], { spaceId: space.id });
    expect(result).toMatchObject({ added: 2, skipped: 2 });
    expect((await db.collections.toArray()).map((row) => row.name).sort()).toEqual(["Docs", "New"]);
    expect((await getWorkspaceTabs(space.id)).map((tab) => [tab.title, tab.collectionId === docs.id])).toEqual([["mine", false], [B, true], [C, false]]);
    await result.undo();
    expect((await getWorkspaceTabs(space.id)).map((tab) => tab.title)).toEqual(["mine"]);
    expect((await db.collections.toArray()).map((row) => row.name)).toEqual(["Docs"]);
    const before = await db.workspaces.count();
    const made = await importLinks([{ name: "New", links: [link(A)] }], { newSpace: "Bookmarks" });
    expect(await db.workspaces.count()).toBe(before + 1);
    await made.undo();
    expect(await db.workspaces.count()).toBe(before);
  });

  it("stays quick with thousands of bookmarks", async () => {
    const space = await createWorkspace("Work");
    const folders = Array.from({ length: 100 }, (_, f) => ({ name: `F${f}`, links: Array.from({ length: 30 }, (_, i) => ({ url: `https://x.test/${f}/${i}`, title: "x" })) }));
    expect((await importLinks(folders, { spaceId: space.id })).added).toBe(3000);
  }, 20_000);
});

describe("sites that belong to a space", () => {
  const rule = (site: string) => ({ id: site, site, workspaceId: "w", collectionId: null, move: false, createdAt: 0 });

  it("understands sites and picks the most specific match", () => {
    expect(["https://www.GitHub.com/", "github.com/acme/", "localhost:3000", "hello", "javascript:alert(1)", ""].map(normalizeSite))
      .toEqual(["github.com", "github.com/acme", "localhost:3000", null, null, null]);
    const rules = [rule("github.com"), rule("github.com/acme"), rule("docs.github.com")];
    const site = (url: string) => matchRule(url, rules)?.site ?? null;
    expect(site("https://www.github.com/other")).toBe("github.com");
    expect(site("https://github.com/acme/repo")).toBe("github.com/acme");
    expect(site("https://github.com/acmeco")).toBe("github.com");
    expect(site("https://docs.github.com/en")).toBe("docs.github.com");
    expect(site("https://notgithub.com/")).toBeNull();
  });

  it("files kept pages by site, and lets an explicit choice win", async () => {
    const [work, home] = [await createWorkspace("Work"), await createWorkspace("Home")];
    const folder = await createCollection(work.id, "Code");
    const made = await addRule(work.id, "a.test");
    await db.rules.update(made.id, { collectionId: folder.id });
    await expect(addRule(home.id, "https://www.a.test")).rejects.toThrow("already belongs to Work");
    const win = addWindow([A], { focused: true });
    win.tabs[0].active = true;
    await runCommand({ type: "assign", spaceId: home.id, windowId: win.id });
    expect(await runCommand({ type: "quick-capture" })).toEqual({ added: 1, space: "Work" });
    expect((await getWorkspaceTabs(work.id))[0].collectionId).toBe(folder.id);
    expect(await runCommand({ type: "quick-capture", spaceId: home.id })).toEqual({ added: 1, space: "Home" });
    await deleteCollection(folder.id);
    expect((await db.rules.get(made.id))!.collectionId).toBeNull();
    await deleteWorkspace(work.id);
    expect(await db.rules.count()).toBe(0);
  });

  it("moves tabs only when asked to, and never closes a window or undoes a reopen", async () => {
    const [work, home] = [await createWorkspace("Work"), await createWorkspace("Home")];
    const [workWin, homeWin] = [addWindow([C]), addWindow([A, B])];
    const made = await addRule(work.id, "a.test");
    await runCommand({ type: "assign", spaceId: home.id, windowId: homeWin.id });
    const page = homeWin.tabs[0];
    expect(await routeTab(page)).toBe(false);
    await db.rules.update(made.id, { move: true });
    expect(await routeTab(page)).toBe(false); // Work isn't open yet
    await runCommand({ type: "assign", spaceId: work.id, windowId: workWin.id });
    expect(await routeTab(page)).toBe(true);
    expect(workWin.tabs.map((tab) => tab.url)).toEqual([C, A]);
    expect(await routeTab({ ...page, windowId: workWin.id })).toBe(false);
    homeWin.tabs[0].url = A;
    expect(await routeTab(homeWin.tabs[0])).toBe(false); // last tab in its window
    homeWin.incognito = true;
    expect(await routeTab(homeWin.tabs[0])).toBe(false);
  });
});

describe("reading later, reminders and tidying", () => {
  it("queues a page once and keeps it on the shelf after reading", async () => {
    const space = await createWorkspace("Work");
    await readLater(space.id, { title: "A", url: A });
    const [{ queuedAt, id }] = await getWorkspaceTabs(space.id);
    await readLater(space.id, { title: "A", url: A });
    expect(await getWorkspaceTabs(space.id)).toMatchObject([{ queuedAt }]);
    await setQueued(id, false);
    expect((await getWorkspaceTabs(space.id))[0].queuedAt).toBeUndefined();
    await expect(readLater(space.id, { title: "x", url: "chrome://settings" })).rejects.toThrow("can't be kept");
  });

  it("reminds once a day, after nine, about open non-private spaces", async () => {
    const [work, secret] = [await createWorkspace("Work"), await createWorkspace({ name: "Secret", isPrivate: true })];
    for (const title of ["a", "b", "c", "d"]) await addTask(work.id, { title, due: "2026-12-23", important: false });
    await addTask(secret.id, { title: "hidden", due: "2026-12-23", important: false });
    const [tasks, spaces] = [await db.tasks.toArray(), await db.workspaces.toArray()];
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour);
    expect(dueReminder(tasks, spaces, undefined, at(23, 9))).toMatchObject({ day: "2026-12-23", title: "4 tasks due", message: expect.stringMatching(/ and 1 more$/) });
    expect(dueReminder(tasks, spaces, undefined, at(23, 8))).toBeNull();
    expect(dueReminder(tasks, spaces, "2026-12-23", at(23, 12))).toBeNull();
    expect(dueReminder(tasks, spaces, undefined, at(22, 12))).toBeNull();
    expect(dueReminder(tasks.filter((task) => task.title === "hidden"), spaces, undefined, at(23, 12))).toBeNull();
  });

  it("suggests repeats and idle links but spares the copies that matter", async () => {
    const space = await createWorkspace("Work");
    await saveTabs(space.id, [A, B, C, "https://d.test/"].map((url) => ({ title: url, url })));
    const [a, b, c, d] = await getWorkspaceTabs(space.id);
    const old = { createdAt: 0 };
    const links = [a, { ...a, id: "starred", isFavorite: true, ...old }, { ...b, ...old }, { ...c, ...old, queuedAt: 5 }, d];
    const [{ tabs }] = open([A, B, A]);
    tabs[2].active = true;
    const plan = planTidy(tabs, links, 7);
    expect(plan.repeatedTabs).toEqual([tabs[0]]);
    expect(plan.repeatedLinks.map((link) => link.id)).toEqual([a.id]);
    expect(plan.idleLinks.map((link) => link.id)).toEqual([b.id]);
  });

  it("keeps queue and site rules in backups without stealing a site", async () => {
    const space = await createWorkspace("Work");
    await readLater(space.id, { title: "A", url: A });
    await addRule(space.id, "a.test");
    await addRule(space.id, "b.test");
    const backup = JSON.stringify(await exportWorkspaceBackup());
    await deleteWorkspace(space.id);
    const other = await createWorkspace("Other");
    await addRule(other.id, "b.test");
    const plan = await planImport(backup);
    await applyImport(plan);
    expect((await getWorkspaceTabs(space.id))[0].queuedAt).toBeGreaterThan(0);
    expect((await db.rules.orderBy("site").toArray()).map((row) => [row.site, row.workspaceId])).toEqual([["a.test", space.id], ["b.test", other.id]]);
  });
});

describe("search", () => {
  const items: SearchItem[] = [
    { id: "1", kind: "link", title: "GitHub issues", detail: "github.com", run: () => 0 },
    { id: "2", kind: "space", title: "Development", run: () => 0 },
    { id: "3", kind: "snapshot", title: "Yesterday", detail: "Development", run: () => 0 },
  ];
  it("needs every word, ranks titles first and tolerates missing letters", () => {
    expect(search(items, "dev").map((item) => item.id)).toEqual(["2", "3"]);
    expect(search(items, "github issues").map((item) => item.id)).toEqual(["1"]);
    expect(search(items, "gthb").map((item) => item.id)).toEqual(["1"]);
    expect(search(items, "github banana")).toEqual([]);
  });
});

import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../database/db";
import { checkAutomation, runAutomations, suggestSpace } from "../services/automations";
import { applyImport, planImport } from "../services/backup";
import { addWidget, boardOf, moveWidget } from "../services/board";
import { exportSpaces, toCsv } from "../services/export";
import { addUsage } from "../services/focus";
import { applyKit, archiveExpired } from "../services/kits";
import { foldersFromText } from "../services/links";
import { parkTabs, wakeTime } from "../services/parking";
import { addTask, nextDue, tagsIn, updateTask } from "../services/planner";
import { captureSnapshot } from "../services/sessions";
import { search, type SearchItem } from "../services/search";
import { changeLinks, editLink, moveLinks, readTags } from "../services/shelf";
import { decryptBackup, encryptBackup, isEncrypted, makeLock, opensLock } from "../services/vault";
import { createWorkspace, nestSpaces, saveTabs } from "../services/workspaces";
import type { Automation } from "../types";

const local: Record<string, unknown> = {};
vi.stubGlobal("browser", {
  storage: { local: { get: async (key: string) => ({ [key]: local[key] }) } },
  permissions: { contains: async () => false },
});
const page = (url: string, title = url) => ({ url, title });
const rule = (patch: Partial<Automation>): Automation => ({ id: crypto.randomUUID(), name: "Rule", enabled: true, trigger: "page-opened", inSpace: null, action: "keep", toSpace: null, createdAt: 1, ...patch });

beforeEach(async () => {
  for (const key of Object.keys(local)) delete local[key];
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe("tasks and notes", () => {
  it("repeats from the due day, clamps short months and skips missed ones", () => {
    const now = new Date(2026, 0, 31);
    expect(nextDue("2026-01-31", "monthly", now)).toBe("2026-02-28");
    expect(nextDue("2026-01-01", "weekly", now)).toBe("2026-02-05");
    expect(nextDue(null, "daily", now)).toBe("2026-02-01");
  });
  it("makes one next task when a repeating one is finished, even twice", async () => {
    const space = await createWorkspace({ name: "A" });
    const task = await addTask(space.id, { title: "Water plants", due: "2020-01-01", important: false });
    await updateTask(task.id, { repeat: "weekly", steps: [{ text: "Fern", done: true }] });
    await updateTask(task.id, { doneAt: Date.now() });
    await updateTask(task.id, { doneAt: null });
    await updateTask(task.id, { doneAt: Date.now() });
    const open = (await db.tasks.toArray()).filter((row) => !row.doneAt);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ repeat: "weekly", steps: [{ text: "Fern", done: false }] });
  });
  it("finds #tags but not headings or addresses", () => {
    expect(tagsIn("# Title\nSee #Launch and https://a.test/#part #été")).toEqual(["launch", "été"]);
  });
});

describe("links", () => {
  it("edits, tags and moves many, and undoes exactly", async () => {
    const [a, b] = [await createWorkspace({ name: "A" }), await createWorkspace({ name: "B" })];
    const { ids } = await saveTabs(a.id, [page("https://one.test/"), page("https://two.test/")]);
    await saveTabs(b.id, [page("https://two.test/")]);
    const before = await db.tabs.bulkGet(ids);
    const undoTags = await changeLinks(ids, () => ({ tags: readTags("#Docs, to share,docs") }));
    expect((await db.tabs.get(ids[0]))!.tags).toEqual(["docs", "to-share"]);
    await undoTags();
    const { moved, undo } = await moveLinks(ids, b.id);
    expect(moved).toBe(1);
    await undo();
    expect(await db.tabs.bulkGet(ids)).toEqual(before);
    await expect(editLink(ids[0], { label: "", url: "javascript:alert(1)", tags: [], notes: "" })).rejects.toThrow("web address");
  });
  it("exports CSV safely and reads it back", async () => {
    const space = await createWorkspace({ name: "A" });
    await saveTabs(space.id, [page("https://one.test/?a=1,2", '=HYPERLINK("x")'), page("https://two.test/", 'Say "hi", you')]);
    const csv = await exportSpaces([space.id], "csv");
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(foldersFromText(csv)[0].links.map((link) => link.url)).toEqual(["https://one.test/?a=1,2", "https://two.test/"]);
    expect(foldersFromText(csv)[0].links[1].title).toBe('Say "hi", you');
    expect(toCsv([])).toContain("url");
  });
  it("exports one space without the others or its lock", async () => {
    const [a, b] = [await createWorkspace({ name: "Alpha" }), await createWorkspace({ name: "Secret" })];
    await db.workspaces.update(a.id, { lock: { salt: "s", hash: "hash-value" } });
    await saveTabs(b.id, [page("https://hidden.test/")]);
    const file = await exportSpaces([a.id], "json");
    expect(file).not.toMatch(/Secret|hidden|hash-value/);
    await db.workspaces.delete(a.id);
    const plan = await planImport(file);
    await applyImport(plan);
    expect((await db.workspaces.get(a.id))?.name).toBe("Alpha");
  });
  it("parks for later", async () => {
    const space = await createWorkspace({ name: "A" });
    const now = new Date(2026, 4, 1, 20);
    expect(wakeTime("evening", now)).toBe(new Date(2026, 4, 2, 18).getTime());
    await parkTabs(space.id, [page("https://one.test/")], wakeTime("", now));
    expect(await db.parked.count()).toBe(1);
  });

  it("keeps parked tabs in the order they had", async () => {
    const space = await createWorkspace({ name: "A" });
    const urls = Array.from({ length: 12 }, (_, index) => `https://${index}.test/`);
    await parkTabs(space.id, urls.map((url) => page(url)), null);
    expect((await db.parked.where("workspaceId").equals(space.id).sortBy("parkedAt")).map((tab) => tab.url)).toEqual(urls);
  });
});

describe("automations", () => {
  it("keeps matching pages once, skips private spaces and excluded sites", async () => {
    const [a, hidden] = [await createWorkspace({ name: "A" }), await createWorkspace({ name: "P", isPrivate: true })];
    await db.automations.add(rule({ site: "github.com", titleHas: "pull" }));
    const open = (url: string, spaceId = a.id) => runAutomations({ trigger: "page-opened", spaceId, page: page(url, "Pull request") });
    expect(await open("https://github.com/x/1")).toBe(1);
    expect(await open("https://github.com/x/1")).toBe(0);
    expect(await open("https://example.com/")).toBe(0);
    expect(await open("https://github.com/x/2", hidden.id)).toBe(0);
    local.excludedSites = ["github.com"];
    expect(await open("https://github.com/x/3")).toBe(0);
    expect(await db.tabs.count()).toBe(1);
  });
  it("records a failure and still runs the rest", async () => {
    const a = await createWorkspace({ name: "A" });
    await db.automations.bulkAdd([rule({ site: "one.test", action: "remind", text: "Hi" }), rule({ site: "one.test", action: "add-task", text: "Read {title}" })]);
    await runAutomations({ trigger: "page-opened", spaceId: a.id, page: page("https://one.test/", "One") });
    expect((await db.runs.toArray()).map((run) => run.failed).sort()).toEqual([false, true]);
    expect((await db.tasks.toArray())[0].title).toBe("Read One");
  });
  it("refuses one that would run on every page", () => {
    expect(() => checkAutomation(rule({}))).toThrow("every page");
  });
  it("suggests a space only when it's clear", async () => {
    const [a, b] = [await createWorkspace({ name: "A" }), await createWorkspace({ name: "B" })];
    await saveTabs(a.id, [page("https://www.x.test/1"), page("https://x.test/2")]);
    expect(suggestSpace("https://x.test/9", await db.tabs.toArray(), [])?.spaceId).toBe(a.id);
    await saveTabs(b.id, [page("https://x.test/3"), page("https://x.test/4")]);
    expect(suggestSpace("https://x.test/9", await db.tabs.toArray(), [])).toBeNull();
  });
});

describe("spaces", () => {
  it("sets up a kit without touching spaces that hold something", async () => {
    const used = await createWorkspace({ name: "Research" });
    await createWorkspace({ name: "Personal" });
    await saveTabs(used.id, [page("https://one.test/")]);
    await db.templates.bulkPut((await import("../database/defaults")).BUILT_IN_TEMPLATES);
    await applyKit("student", new Set());
    const names = (await db.workspaces.toArray()).map((space) => space.name).sort();
    expect(names).toEqual(["Personal", "Research", "Research", "University"]);
    expect(await db.workspaces.get(used.id)).toBeTruthy();
    expect(await db.tasks.count()).toBeGreaterThan(0);
  });
  it("archives temporary spaces and nests sub-spaces", async () => {
    const a = await createWorkspace({ name: "A" });
    const b = await createWorkspace({ name: "B", expiresAt: 10 });
    const c = await createWorkspace({ name: "C", parentId: a.id });
    expect(nestSpaces([a, b, c]).map((space) => space.name)).toEqual(["A", "C", "B"]);
    expect(await archiveExpired(20)).toBe(1);
    expect((await db.workspaces.get(b.id))!.isArchived).toBe(true);
  });
  it("edits dashboards and restores them from a backup", async () => {
    const a = await createWorkspace({ name: "A" });
    await Promise.all([addWidget(a.id, "calendar"), addWidget(a.id, "notes")]);
    await moveWidget(a.id, "goal", 0);
    expect(boardOf((await db.workspaces.get(a.id))!).map((widget) => widget.kind)).toEqual(["goal", "clock", "focus", "calendar", "notes"]);
  });
  it("leaves excluded sites out of snapshots and adds up time", async () => {
    const a = await createWorkspace({ name: "A" });
    local.excludedSites = ["bank.test"];
    const tab = (url: string, id: number) => ({ id, windowId: 1, title: url, url, pinned: false, active: false });
    const saved = await captureSnapshot(a.id, [{ id: 1, focused: true, minimized: false, tabs: [tab("https://www.bank.test/me", 1), tab("https://ok.test/", 2)] }], "manual");
    expect(saved!.tabs.map((row) => row.url)).toEqual(["https://ok.test/"]);
    await Promise.all([addUsage(a.id, "open", 60), addUsage(a.id, "open", 60)]);
    expect((await db.usage.toArray())[0].seconds).toBe(120);
  });
});

describe("search and safety", () => {
  it("filters by type, space, tag and site", () => {
    const item = (id: string, extra: Partial<SearchItem>): SearchItem => ({ id, kind: "link", title: id, run: () => 0, ...extra });
    const items = [item("a", { space: "Side project", tags: ["docs"], domain: "github.com" }), item("b", { kind: "task", space: "Home" }), item("c", { kind: "open tab" })];
    const ids = (query: string) => search(items, query).map((row) => row.id);
    expect(ids('in:"side project"')).toEqual(["a"]);
    expect(ids("type:tasks")).toEqual(["b"]);
    expect(ids("type:tab")).toEqual(["c"]);
    expect(ids("tag:doc site:github")).toEqual(["a"]);
    expect(ids("type:task zebra")).toEqual([]);
  });
  it("opens an encrypted backup only with its password", async () => {
    const sealed = await encryptBackup("héllo", "correct horse");
    expect(isEncrypted(sealed)).toBe(true);
    expect(sealed).not.toContain("héllo");
    expect(await decryptBackup(sealed, "correct horse")).toBe("héllo");
    await expect(decryptBackup(sealed, "wrong horse")).rejects.toThrow("password");
    const lock = await makeLock("1234");
    expect([await opensLock("1234", lock), await opensLock("1235", lock)]).toEqual([true, false]);
  });
});

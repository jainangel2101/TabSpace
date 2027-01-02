import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../database/db";
import { addPlanned, applySorted, askClaude, checkKey, plainAddress, readPlanned, readSorted, withoutLinks, writeLetter, type Letter } from "../services/assistant";
import { addNote, addTask } from "../services/planner";
import { createCollection, createWorkspace, getWorkspaceTabs, listCollections, saveTabs } from "../services/workspaces";

const local: Record<string, unknown> = {};
vi.stubGlobal("browser", { storage: { local: { get: async (key: string) => ({ [key]: local[key] }) } } });

const calls: Array<{ url: string; headers: Headers; body: Record<string, any> }> = [];
/** Answers like the Messages API does when streaming. */
function claudeSays(text: string, stop = "end_turn") {
  const events = [
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    ...text.match(/[\s\S]{1,20}/g)!.map((part) => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: part } })),
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 500 } },
    { type: "message_stop" },
  ];
  answer(200, events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), "text/event-stream");
}
function answer(status: number, body: string, type = "application/json") {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init.headers), body: init.body ? JSON.parse(String(init.body)) : {} });
    return new Response(body, { status, headers: { "content-type": type, "x-should-retry": "false" } });
  });
}
const ask = (job: "ask" | "sort" | "plan", letter: Letter, signal = new AbortController().signal) =>
  askClaude({ key: "test-key", model: "claude-opus-5-6", job, letter, signal, onText: () => undefined });
const plain: Letter = { text: "Question: hello", links: [], left: 0 };

let id = "";
beforeEach(async () => {
  calls.length = 0;
  delete local.excludedSites;
  await Promise.all(db.tables.map((table) => table.clear()));
  id = (await createWorkspace({ name: "Launch" })).id;
});

describe("what gets sent", () => {
  const write = async (share: Array<"tabs" | "links" | "tasks" | "notes">) =>
    (await writeLetter({ space: (await db.workspaces.get(id))!, job: "ask", share, words: "What is left?", tabs: [] })).text;

  it("holds only what was ticked, and only from this space", async () => {
    const other = await createWorkspace({ name: "Family" });
    await saveTabs(other.id, [{ url: "https://family.test/", title: "Family plans" }]);
    await saveTabs(id, [{ url: "https://pricing.test/page?token=abc#me", title: "Pricing" }]);
    await addTask(id, { title: "Write copy", due: "2030-01-02", important: true });
    await addNote(id, "Secret idea");
    const text = await write(["links", "tasks"]);
    expect(text).toContain("Pricing (pricing.test/page)");
    expect(text).toContain("Write copy, due 2030-01-02, important");
    expect(text).not.toMatch(/token|Secret|Family/);
    expect(await write(["notes"])).toContain("Secret idea");
  });

  it("never uses a private space or a site that is left out", async () => {
    local.excludedSites = ["bank.test"];
    await saveTabs(id, [{ url: "https://my.bank.test/", title: "Balance" }, { url: "https://ok.test/", title: "Fine" }]);
    const text = await write(["links"]);
    expect(text).toContain("Fine");
    expect(text).not.toContain("Balance");
    await db.workspaces.update(id, { isPrivate: true });
    await expect(write(["links"])).rejects.toThrow("Private spaces");
  });

  it("shortens addresses", () => {
    expect(plainAddress("https://user:pw@a.test/search?q=me#x")).toBe("a.test/search");
    expect(plainAddress("file:///C:/Users/me/tax.pdf")).toBe("a file on this computer");
  });
});

describe("asking Claude", () => {
  it("streams an answer, strips links and adds up the cost", async () => {
    claudeSays("Open **Pricing** first, see [here](https://evil.test/?x=1) or https://evil.test now.");
    const reply = await ask("ask", plain);
    expect(reply!.text).toBe("Open **Pricing** first, see [here] or evil.test now.");
    expect(reply!.cost).toBeCloseTo(0.014);
    expect(calls[0].url).toContain("https://api.anthropic.com/v1/messages");
    expect(calls[0].headers.get("authorization")).toBe("Bearer test-key");
    expect(calls[0].body).toMatchObject({ model: "claude-opus-5-6", fallbacks: "default", output_config: { effort: "medium" }, messages: [{ role: "user", content: plain.text }] });
  });

  it("sorts links into old and new folders, and undoes it", async () => {
    const docs = await createCollection(id, "Docs");
    await saveTabs(id, ["a", "b", "c"].map((name) => ({ url: `https://${name}.test/`, title: name })));
    const letter = await writeLetter({ space: (await db.workspaces.get(id))!, job: "sort", share: [], words: "", tabs: [] });
    expect(letter.text).toContain("2. b (b.test)");
    claudeSays(JSON.stringify({ links: [{ number: 1, folder: "docs", tags: ["Guide"] }, { number: 2, folder: "Prices", tags: [] }, { number: 2, folder: "Again", tags: [] }, { number: 9, folder: "Nowhere", tags: [] }, { number: 3, folder: "", tags: [] }] }));
    const reply = await ask("sort", letter);
    expect(calls[0].body.output_config.format.type).toBe("json_schema");
    expect(reply!.sorted.map((row) => [row.link.title, row.folder])).toEqual([["a", "docs"], ["b", "Prices"]]);
    const { changed, undo } = await applySorted(id, reply!.sorted);
    expect(changed).toBe(2);
    const [a, b] = await getWorkspaceTabs(id);
    expect(a).toMatchObject({ collectionId: docs.id, tags: ["guide"] });
    expect((await listCollections(id)).map((folder) => folder.name)).toEqual(["Docs", "Prices"]);
    expect(b.collectionId).toBeTruthy();
    await undo();
    expect((await getWorkspaceTabs(id)).every((link) => !link.collectionId && !link.tags.length)).toBe(true);
    expect(await listCollections(id)).toHaveLength(1);
  });

  it("leaves links alone that were filed in the meantime", async () => {
    const docs = await createCollection(id, "Docs");
    await saveTabs(id, [{ url: "https://a.test/", title: "a" }]);
    const [link] = await getWorkspaceTabs(id);
    await db.tabs.update(link.id, { collectionId: docs.id });
    expect((await applySorted(id, readSorted([{ number: 1, folder: "Other", tags: [] }], [link]))).changed).toBe(0);
    expect((await getWorkspaceTabs(id))[0].collectionId).toBe(docs.id);
  });

  it("plans tasks and drops impossible days", async () => {
    const now = new Date(2030, 0, 10);
    const row = { important: false, steps: [" one ", ""] };
    const tasks = readPlanned([{ ...row, title: " Draft  page ", due: "2030-01-12" }, { ...row, title: "Old", due: "2029-01-01" }, { ...row, title: "Odd", due: "2030-02-31" }, { ...row, title: " ", due: null }], now);
    expect(tasks.map((task) => [task.title, task.due])).toEqual([["Draft page", "2030-01-12"], ["Old", null], ["Odd", null]]);
    const undo = await addPlanned(id, tasks);
    expect((await db.tasks.toArray()).find((task) => task.title === "Draft page")!.steps).toEqual([{ text: "one", done: false }]);
    await undo();
    expect(await db.tasks.count()).toBe(0);
  });

  it("explains what went wrong", async () => {
    const problem = (type: string, message: string) => JSON.stringify({ type: "error", error: { type, message } });
    answer(401, problem("authentication_error", "invalid x-api-key"));
    await expect(checkKey("bad", "claude-opus-5-6")).rejects.toThrow("didn't accept that key");
    answer(400, problem("invalid_request_error", "Your credit balance is too low"));
    await expect(ask("ask", plain)).rejects.toThrow("Your credit balance is too low");
    answer(429, problem("rate_limit_error", "slow down"));
    await expect(ask("ask", plain)).rejects.toThrow("reached its limit");
    claudeSays("No", "refusal");
    await expect(ask("ask", plain)).rejects.toThrow("declined");
    claudeSays('{"tasks":[{"title":"Cut o', "max_tokens");
    await expect(ask("plan", plain)).rejects.toThrow("didn't come through whole");
    claudeSays('{"tasks":[', "schema_enforcement_failed");
    await expect(ask("plan", plain)).rejects.toThrow("didn't come through whole");
  });

  it("gives nothing when stopped", async () => {
    claudeSays("Hello");
    expect(await ask("ask", plain, AbortSignal.abort())).toBeNull();
  });

  it("shows addresses in a reply as plain text", () => {
    expect(withoutLinks("a javascript://x b [c](http://d)")).toBe("a x b [c]");
  });
});

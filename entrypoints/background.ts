import { db, ensureDatabaseSeeded } from "../src/database/db";
import { openDashboard } from "../src/services/browser";
import {
  adoptNewWindow, autoSnapshot, forgetWindow, reconnectIfNeeded, reconnectWindows, prepareCommand, type SpaceCommand,
} from "../src/services/spaces";
import { idleDays } from "../src/services/workspaces";

const TICK = "tabspace-tick";
const DAY = 86_400_000;

export default defineBackground(() => {
  // One job at a time, so window ownership is never written from two places.
  let queue: Promise<unknown> = ensureDatabaseSeeded().catch(console.error);
  const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
    const result = queue.then(job);
    queue = result.catch((error) => console.error("TabSpace:", error));
    return result;
  };
  const background = (job: () => Promise<unknown>) => void enqueue(job).catch(() => undefined);

  background(reconnectIfNeeded);
  void browser.alarms.get(TICK).then((alarm) => {
    if (!alarm) browser.alarms.create(TICK, { periodInMinutes: 1 });
  });

  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === "install") void openDashboard();
  });
  browser.runtime.onStartup.addListener(() => {
    // The browser may still be bringing its own windows back.
    setTimeout(() => background(reconnectWindows), 5_000);
  });

  browser.windows.onCreated.addListener((win) => {
    if (win.id !== undefined && win.type === "normal" && !win.incognito) {
      background(() => adoptNewWindow(win.id!));
    }
  });
  browser.windows.onRemoved.addListener((id) => background(() => forgetWindow(id)));

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== TICK) return;
    background(() => autoSnapshot());
    background(remindAboutIdleLinks);
  });

  browser.commands.onCommand.addListener((command, tab?: { windowId?: number }) => {
    const windowId = tab?.windowId;
    if (command === "open-dashboard") void openDashboard("", windowId);
    if (command === "open-palette") void openDashboard("#search", windowId);
    if (command === "quick-capture") {
      enqueue(prepareCommand({ type: "quick-capture", windowId })).then(() => flash("✓"), () => flash("!"));
    }
  });

  browser.runtime.onMessage.addListener((message: unknown, sender: { id?: string }) => {
    if (sender.id !== browser.runtime.id) return undefined;
    return enqueue(prepareCommand(message as SpaceCommand)).then(
      (value) => ({ ok: true, value }),
      (error) => ({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    );
  });
});

function flash(text: string) {
  const action = browser.action ?? browser.browserAction;
  void action.setBadgeText({ text });
  setTimeout(() => void action.setBadgeText({ text: "" }), 1_800);
}

async function remindAboutIdleLinks() {
  if (!(await browser.permissions.contains({ permissions: ["notifications"] }))) return;
  const { lastReminder = 0 } = (await browser.storage.local.get("lastReminder")) as { lastReminder?: number };
  if (Date.now() - lastReminder < DAY) return;
  const spaces = (await db.workspaces.toArray()).filter(
    (space) => space.behavior.notificationsEnabled && !space.isArchived && !space.isPrivate,
  );
  for (const space of spaces) {
    const links = await db.tabs.where("workspaceId").equals(space.id).toArray();
    const idle = links.filter((link) => idleDays(link) >= space.behavior.inactiveTabDays).length;
    if (!idle) continue;
    await browser.storage.local.set({ lastReminder: Date.now() });
    await browser.notifications.create({
      type: "basic",
      iconUrl: browser.runtime.getURL("/icon/128.png" as "/dashboard.html"),
      title: `${idle} untouched link${idle === 1 ? "" : "s"} in ${space.name}`,
      message: `Not opened for ${space.behavior.inactiveTabDays} days or more. Open TabSpace to tidy up.`,
    });
  }
}

import { db, ensureDatabaseSeeded } from "../src/database/db";
import { openDashboard } from "../src/services/browser";
import {
  adoptNewWindow, autoSnapshot, forgetWindow, reconnectIfNeeded, reconnectWindows, getSpaceState, prepareCommand, routeTab, type SpaceCommand,
} from "../src/services/spaces";
import { dueReminder } from "../src/services/planner";
import { addUsage, finishFocus, FOCUS_ALARM } from "../src/services/focus";
import { archiveExpired } from "../src/services/kits";
import { idleDays } from "../src/services/workspaces";

const TICK = "tabspace-tick";
const DAY = 86_400_000;
const DUE = "tabspace-due";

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
    if (reason === "install") void browser.storage.local.set({ welcome: true }).then(() => openDashboard());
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

  browser.tabs.onUpdated.addListener((id, change, tab) => {
    const { url } = change;
    if (!url || tab.incognito || tab.windowId === undefined) return;
    background(async () => { if (await routeTab({ id, windowId: tab.windowId!, url })) flash("↷"); });
  });

  // Notifications only exist here once they have been allowed.
  let listening = false;
  const listenForClicks = () => {
    if (listening || !browser.notifications) return;
    listening = true;
    browser.notifications.onClicked.addListener((id) => {
      if (id !== DUE) return;
      void browser.notifications.clear(id);
      void openDashboard("#today");
    });
  };
  listenForClicks();
  browser.permissions.onAdded.addListener(listenForClicks);

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === FOCUS_ALARM) background(endFocus);
    if (alarm.name !== TICK) return;
    background(archiveExpired);
    background(countTime);
    background(() => autoSnapshot());
    background(remindAboutIdleLinks);
    background(remindAboutTasks);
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

async function endFocus() {
  const focus = await finishFocus();
  if (!focus || !(await browser.permissions.contains({ permissions: ["notifications"] }))) return;
  const minutes = Math.round((focus.until - focus.startedAt) / 60_000);
  await browser.notifications.create({
    type: "basic", iconUrl: browser.runtime.getURL("/icon/128.png" as "/dashboard.html"),
    title: "Focus session finished", message: `${minutes} minutes done. Time for a break.`,
  });
}

/** Adds the last minute to the space in front, unless the person has stepped away. */
async function countTime() {
  const { countTime: wanted = true } = (await browser.storage.local.get("countTime")) as { countTime?: boolean };
  if (!wanted || (await browser.idle.queryState(120)) !== "active") return;
  const win = await browser.windows.getLastFocused();
  if (!win.focused || win.incognito || win.id === undefined) return;
  const owner = (await getSpaceState()).windows[win.id];
  const space = owner ? await db.workspaces.get(owner) : undefined;
  if (space && !space.isPrivate) await addUsage(space.id, "open", 60);
}

async function remindAboutTasks() {
  const saved = (await browser.storage.local.get(["taskReminders", "lastTaskReminder"])) as { taskReminders?: boolean; lastTaskReminder?: string };
  if (!saved.taskReminders || !(await browser.permissions.contains({ permissions: ["notifications"] }))) return;
  const reminder = dueReminder(await db.tasks.toArray(), await db.workspaces.toArray(), saved.lastTaskReminder);
  if (!reminder) return;
  await browser.storage.local.set({ lastTaskReminder: reminder.day });
  await browser.notifications.create(DUE, {
    type: "basic",
    iconUrl: browser.runtime.getURL("/icon/128.png" as "/dashboard.html"),
    title: reminder.title,
    message: reminder.message,
  });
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

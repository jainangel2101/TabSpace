import { MoreHorizontal, Palette as PaletteIcon, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { db, ensureDatabaseSeeded } from "../database/db";
import { savedUrlKey } from "../database/defaults";
import { useLive, useLook, useOpenWindows, useSpaceState, useStored } from "../hooks/live";
import { planImport, type ImportPlan } from "../services/backup";
import { closeTabs, focusTab, openLink, openTabsIn, type OpenTab } from "../services/browser";
import type { SearchItem } from "../services/search";
import { addNote, dueLabel, isDue, noteTitle, recoverDrafts } from "../services/planner";
import { listSessions } from "../services/sessions";
import { planTidy, type TidyPlan } from "../services/tidy";
import { send } from "../services/spaces";
import {
  archiveWorkspace, assignTabCollection, deleteWorkspace, duplicateWorkspace, exportWorkspaceBackup, getWorkspaceTabs,
  listCollections, markTabOpened, nestSpaces, readLater, reorderWorkspaces, saveTabs, saveWorkspaceAsTemplate, sortWorkspaces, unarchiveWorkspace,
} from "../services/workspaces";
import type { Note, SavedSession, SavedTab, TabCollection, Task, Workspace, WorkspaceTemplate } from "../types";
import { Board } from "./Board";
import { Dock } from "./Dock";
import type { Dragged } from "./drag";
import { momentLabel, momentPhrase, plural } from "./format";
import { Home } from "./Home";
import { ImportDialog } from "./ImportDialog";
import { LinkImportDialog } from "./LinkImportDialog";
import { Palette } from "./Palette";
import { Planner, Today } from "./Planner";
import { Shelf } from "./Shelf";
import { SpaceDialog } from "./SpaceDialog";
import { StageNow, StagePast } from "./Stage";
import { Studio } from "./Studio";
import { TidyDialog } from "./TidyDialog";
import { Timeline } from "./Timeline";

import { Welcome } from "./Welcome";

type Page = "home" | "today";
interface Toast { text: string; undo?: () => unknown; isError?: boolean }

export function App({ narrow = false }: { narrow?: boolean }) {
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [momentId, setMomentId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"create" | "edit" | "search" | "links" | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [startWith, setStartWith] = useState<string>();
  const [welcome, setWelcome] = useStored("welcome", false);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [studio, setStudio] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [tidy, setTidy] = useState<TidyPlan | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const fail = useCallback((error: unknown) => {
    console.error(error);
    setToast({ text: error instanceof Error ? error.message : "Something went wrong. Try again.", isError: true });
  }, []);

  useEffect(() => { ensureDatabaseSeeded().then(() => recoverDrafts().catch(fail)).then(() => setReady(true), fail); }, [fail]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.isError || toast.undo ? 8_000 : 3_500);
    return () => clearTimeout(timer);
  }, [toast]);

  const all = useLive(() => db.workspaces.toArray().then(sortWorkspaces), [ready], [] as Workspace[]);
  const spaces = useMemo(() => nestSpaces(all.filter((space) => !space.isArchived)), [all]);
  const archived = useMemo(() => all.filter((space) => space.isArchived), [all]);
  const templates = useLive(() => db.templates.toArray(), [ready], [] as WorkspaceTemplate[]);
  const windows = useOpenWindows();
  const state = useSpaceState();
  const space = spaces.find((item) => item.id === selectedId) ?? spaces.find((item) => item.id === state.current) ?? spaces[0] ?? null;
  const id = space?.id ?? "";
  const look = useLook(space);
  const links = useLive(() => getWorkspaceTabs(id), [id], [] as SavedTab[]);
  const folders = useLive(() => listCollections(id), [id], [] as TabCollection[]);
  const sessions = useLive(() => listSessions(id), [id], [] as SavedSession[]);

  const allTasks = useLive(() => db.tasks.toArray(), [ready], [] as Task[]);
  const notes = useLive(() => db.notes.where("workspaceId").equals(id).toArray(), [id], [] as Note[]);
  const tasks = allTasks.filter((task) => task.workspaceId === id);
  const openSpaces = useMemo(() => spaces.filter((item) => !item.isPrivate), [spaces]);
  const todayTasks = allTasks.filter((task) => openSpaces.some((item) => item.id === task.workspaceId));

  const queued = useLive(() => db.tabs.filter((link) => Boolean(link.queuedAt)).toArray(), [ready], [] as SavedTab[]);
  const queue = queued.filter((link) => openSpaces.some((item) => item.id === link.workspaceId)).sort((a, b) => a.queuedAt! - b.queuedAt!);

  const allLinks = useLive(() => (page === "home" ? db.tabs.toArray() : Promise.resolve([])), [page], [] as SavedTab[]);

  const owners = useMemo(() => new Set(all.map((item) => item.id)), [all]);
  const mine = windows.filter((win) => state.windows[win.id] === id);
  const loose = windows.filter((win) => !owners.has(state.windows[win.id]));
  const openTabs = mine.flatMap((win) => win.tabs);
  const openCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const win of windows) {
      const owner = state.windows[win.id];
      if (owner) counts.set(owner, (counts.get(owner) ?? 0) + win.tabs.length);
    }
    return counts;
  }, [windows, state]);
  const keptKeys = useMemo(() => new Set(links.map((link) => savedUrlKey(link.url))), [links]);
  const moment = sessions.find((session) => session.id === momentId) ?? null;

  useEffect(() => {
    document.documentElement.toggleAttribute("data-past", Boolean(moment));
  }, [moment]);

  useEffect(() => {
    const onHash = () => {
      const { hash } = location;
      if (hash !== "#search" && hash !== "#today") return;
      history.replaceState(null, "", location.pathname);
      if (hash === "#search") setDialog("search");
      else { setMomentId(null); setPage("today"); }
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setDialog((open) => (open === "search" ? null : "search"));
      }
    };
    onHash();
    addEventListener("hashchange", onHash);
    addEventListener("keydown", onKey);
    return () => { removeEventListener("hashchange", onHash); removeEventListener("keydown", onKey); };
  }, []);

  const select = (next: string) => { setSelectedId(next); setMomentId(null); setPage(null); setNoteId(null); };
  const create = (templateId?: string) => { setStartWith(templateId); setDialog("create"); };
  const switchTo = (next: string) => {
    select(next);
    send({ type: "enter", spaceId: next }).catch(fail);
  };
  const keep = async (tabs: Array<OpenTab | Dragged>, target = id, folder: string | null = null) => {
    try {
      const { added } = await saveTabs(target, tabs, folder);
      const name = all.find((item) => item.id === target)?.name;
      setToast({ text: added ? `Kept ${plural(added, "link")} in ${name}` : `Already on the shelf in ${name}` });
    } catch (error) { fail(error); }
  };
  const later = async (tab: OpenTab) => {
    try {
      await readLater(id, tab);
      const [closed] = await closeTabs([tab]);
      setToast({ text: `${tab.title} is in Read later`, undo: closed && (() => openTabsIn(closed.windowId, [closed])) });
    } catch (error) { fail(error); }
  };
  const openTidy = () => { if (space) setTidy(planTidy(openTabs, links, space.behavior.inactiveTabDays)); };
  const tidyUp = async (tabs: OpenTab[], gone: SavedTab[]) => {
    try {
      await db.tabs.bulkDelete(gone.map((link) => link.id));
      const closed = await closeTabs(tabs);
      const done = [closed.length && `Closed ${plural(closed.length, "tab")}`, gone.length && `${closed.length ? "removed" : "Removed"} ${plural(gone.length, "link")}`];
      setToast({
        text: done.filter(Boolean).join(", ") || "Those were the last tabs in their windows, so they stayed open",
        undo: closed.length || gone.length ? async () => {
          await db.tabs.bulkPut(gone);
          for (const tab of closed) await openTabsIn(tab.windowId, [tab]);
        } : undefined,
      });
    } catch (error) { fail(error); }
  };
  const snapshot = () => send<{ tabs: number }>({ type: "snapshot", spaceId: id })
    .then(({ tabs }) => setToast({ text: tabs ? `Snapshot taken with ${plural(tabs, "tab")}` : "No web pages are open here to snapshot" }))
    .catch(fail);
  const reopen = (session: SavedSession, entryIds: string[]) => {
    setMomentId(null);
    send<{ opened: number }>({ type: "reopen", sessionId: session.id, entryIds })
      .then(({ opened }) => setToast({
        text: opened === entryIds.length ? `Reopened ${plural(opened, "tab")}` : `Reopened ${opened} of ${plural(entryIds.length, "tab")}. The browser refused the rest.`,
      }))
      .catch(fail);
  };
  const removeLink = async (link: SavedTab) => {
    await db.tabs.delete(link.id);
    setToast({ text: `Removed ${link.title}`, undo: () => db.tabs.put(link) });
  };
  const removeTask = async (task: Task) => {
    await db.tasks.delete(task.id);
    setToast({ text: `Deleted ${task.title}`, undo: () => db.tasks.put(task) });
  };
  const removeNote = async (note: Note) => {
    setNoteId(null);
    await db.notes.delete(note.id);
    if (note.body.trim()) setToast({ text: "Note deleted", undo: () => db.notes.put(note) });
  };
  const writeNote = () => addNote(id).then((note) => { select(id); setNoteId(note.id); }, fail);
  const removeSnapshot = async (session: SavedSession) => {
    setMomentId(null);
    await db.sessions.delete(session.id);
    setToast({ text: "Snapshot deleted", undo: () => db.sessions.put(session) });
  };
  const exportBackup = async () => {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(await exportWorkspaceBackup(), null, 2)], { type: "application/json" }));
      const link = Object.assign(document.createElement("a"), { href: url, download: `tabspace-backup-${new Date().toISOString().slice(0, 10)}.json` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setToast({ text: "Backup exported" });
    } catch (error) { fail(error); }
  };
  const act = (job: () => Promise<unknown>, done?: string) => () => {
    menu.current?.hidePopover();
    job().then(() => done && setToast({ text: done }), fail);
  };

  async function loadSearch(): Promise<SearchItem[]> {
    const visible = spaces.filter((item) => !item.isPrivate);
    const byId = new Map(visible.map((item) => [item.id, item]));
    const [allLinks, allNotes, allSessions] = await Promise.all([db.tabs.toArray(), db.notes.toArray(), db.sessions.orderBy("savedAt").reverse().toArray()]);
    const commands: Array<[string, () => unknown]> = [
      ["Keep all open tabs", () => keep(openTabs)],
      ["Take snapshot", snapshot],
      ["Write a note", writeNote],
      ["Show today's tasks", () => setPage("today")],
      ["Show all spaces", () => setPage("home")],
      ["Show what to read later", () => setPage("today")],
      ["Tidy up this space", openTidy],
      ["Import bookmarks and links", () => setDialog("links")],
      ["New space", () => create()],
      ["Customise this space", () => setStudio(true)],
      ["Export backup", exportBackup],
      ["Import backup", () => filePicker.current?.click()],
    ];
    return [
      ...visible.map((item): SearchItem => ({ id: item.id, kind: "space", title: item.name, detail: item.description, color: item.color, run: () => switchTo(item.id) })),
      ...commands.map(([title, run]): SearchItem => ({ id: title, kind: "command", title, run })),
      ...windows.flatMap((win) => {
        const owner = all.find((item) => item.id === state.windows[win.id]);
        if (owner?.isPrivate) return [];
        return win.tabs.map((tab): SearchItem => ({ id: String(tab.id), kind: "open tab", title: tab.title, detail: tab.url, color: owner?.color, run: () => focusTab(tab).catch(fail) }));
      }),
      ...allLinks.flatMap((link): SearchItem[] => {
        const owner = byId.get(link.workspaceId);
        return owner ? [{ id: link.id, kind: "link", title: link.customLabel || link.title, detail: `${link.domain} in ${owner.name}`, color: owner.color, run: () => { void markTabOpened(link.id); void openLink(link.url); } }] : [];
      }),
      ...allTasks.flatMap((task): SearchItem[] => {
        const owner = byId.get(task.workspaceId);
        return owner && !task.doneAt ? [{ id: task.id, kind: "task", title: task.title, detail: `${task.due ? `Due ${dueLabel(task.due)} in` : "In"} ${owner.name}`, color: owner.color, run: () => select(owner.id) }] : [];
      }),
      ...allNotes.flatMap((note): SearchItem[] => {
        const owner = byId.get(note.workspaceId);
        return owner ? [{ id: note.id, kind: "note", title: noteTitle(note), detail: `${owner.name}: ${note.body.replace(/\s+/g, " ").slice(0, 2_000)}`, color: owner.color, run: () => { select(owner.id); setNoteId(note.id); } }] : [];
      }),
      ...allSessions.flatMap((session): SearchItem[] => {
        const owner = byId.get(session.workspaceId);
        return owner ? [{
          id: session.id, kind: "snapshot", color: owner.color,
          title: session.name || `${owner.name}, ${momentLabel(session.savedAt)}`,
          detail: session.tabs.slice(0, 40).map((tab) => tab.title).join(", ").slice(0, 600),
          run: () => { select(owner.id); setMomentId(session.id); },
        }] : [];
      }),
    ];
  }

  if (!ready || !all.length) {
    return (
      <main className="blank">
        {ready && <><h1>No spaces yet</h1><button type="button" className="button primary" onClick={() => create()}>Create your first space</button></>}
        {dialog === "create" && <SpaceDialog templates={templates} spaces={all} onClose={() => setDialog(null)} onSaved={(made) => select(made.id)} />}
      </main>
    );
  }

  return (
    <div className={`app ${narrow ? "is-narrow" : ""} ${look.layout === "topbar" && !narrow ? "is-top" : ""} ${narrow ? "" : `is-${look.layout}`}`}>
      {look.backgroundStyle === "wallpaper" && look.wallpaperDataUrl && (
        <div className="wallpaper" aria-hidden="true">
          <img src={look.wallpaperDataUrl} alt="" style={{ filter: `blur(${look.wallpaperBlur}px)` }} />
          <div style={{ opacity: look.wallpaperDim }} />
        </div>
      )}
      <Dock
        spaces={spaces}
        selectedId={id}
        openCounts={openCounts}
        currentId={state.current}
        todayCount={todayTasks.filter((task) => isDue(task)).length}
        page={page}
        onHome={() => { setMomentId(null); setPage("home"); }}
        onToday={() => { setMomentId(null); setPage("today"); }}
        onSelect={select}
        onSwitch={switchTo}
        onCreate={() => create()}
        onDropItem={(target, item) => void keep([item], target)}
        onReorder={(ids) => void reorderWorkspaces(ids).catch(fail)}
      />

      <main className="stage">
        <header className="bar">
          {look.layout === "focus" && !narrow && (
            <select className="focus-switch" aria-label="Space" value={page ? "" : id} onChange={(event) => select(event.target.value)}>
              {page && <option value="">Choose a space</option>}
              {spaces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          )}
          <button type="button" className="search-button" onClick={() => setDialog("search")}>
            <Search size={16} /> <span>Search everything</span> <kbd>{/Mac/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd>
          </button>
          <button type="button" className="icon-button" aria-label="Customise" title="Customise" aria-pressed={studio} onClick={() => setStudio(!studio)}><PaletteIcon size={18} /></button>
          <button type="button" className="icon-button" aria-label="More" title="More" {...{ popovertarget: "space-menu" }}><MoreHorizontal size={18} /></button>
          <div id="space-menu" ref={menu} {...{ popover: "auto" }} className="menu">
            {space && <>
              <button type="button" onClick={() => { menu.current?.hidePopover(); setDialog("edit"); }}>Edit space</button>
              <button type="button" onClick={() => { menu.current?.hidePopover(); openTidy(); }}>Tidy up</button>
              <button type="button" onClick={act(async () => select((await duplicateWorkspace(id)).id), "Space duplicated")}>Duplicate space</button>
              <button type="button" onClick={act(() => saveWorkspaceAsTemplate(id, space.name), "Saved as a template")}>Save as template</button>
              <button type="button" onClick={() => { const row = space; act(() => archiveWorkspace(row.id))(); setToast({ text: `Archived ${row.name}`, undo: () => unarchiveWorkspace(row.id) }); }}>Archive space</button>
              <button type="button" className="danger" onClick={() => {
                menu.current?.hidePopover();
                if (confirm(`Delete ${space.name}? Its ${plural(links.length, "kept link")}, ${plural(tasks.length, "task")}, ${plural(notes.length, "note")} and ${plural(sessions.length, "snapshot")} go with it. Open tabs stay open.`)) deleteWorkspace(id).then(() => setSelectedId(null), fail);
              }}>Delete space</button>
              <hr />
            </>}
            {archived.map((item) => <button key={item.id} type="button" onClick={act(async () => { await unarchiveWorkspace(item.id); select(item.id); })}>Bring back {item.name}</button>)}
            {archived.length > 0 && <hr />}
            <button type="button" onClick={() => { menu.current?.hidePopover(); setDialog("links"); }}>Import links</button>
            <button type="button" onClick={act(exportBackup)}>Export backup</button>
            <button type="button" onClick={() => { menu.current?.hidePopover(); filePicker.current?.click(); }}>Import backup</button>
          </div>
        </header>

        {page === "home" ? (
          <Home spaces={spaces} archived={archived} templates={templates} tasks={allTasks} links={allLinks} openCounts={openCounts} onSelect={select} onSwitch={switchTo} onRestore={(target) => void unarchiveWorkspace(target).then(() => select(target), fail)} onCreate={create} onError={fail} />
        ) : page === "today" ? (
          <Today spaces={openSpaces} tasks={todayTasks} queue={queue} onError={fail} onSelect={select} onRemoveTask={(task) => void removeTask(task)} />
        ) : space ? (
          <>
            <section className="title">
              <div>
                <h1>{space.name}</h1>
                <p>{moment ? `As it was ${momentPhrase(moment.savedAt)}` : space.description}</p>
              </div>
              <div className="title-actions">
                {moment ? (
                  <>
                    <input
                      key={moment.id}
                      aria-label="Snapshot name"
                      placeholder="Name this moment"
                      maxLength={80}
                      defaultValue={moment.name}
                      onBlur={(event) => void db.sessions.update(moment.id, { name: event.target.value.trim() || undefined })}
                      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                    />
                    <button type="button" className="icon-button" aria-label="Delete snapshot" title="Delete snapshot" onClick={() => void removeSnapshot(moment)}><Trash2 size={17} /></button>
                  </>
                ) : (
                  <>
                    {openTabs.length > 0 && <button type="button" className="button" onClick={() => void keep(openTabs)}>Keep all tabs</button>}
                    <button type="button" className="button primary" onClick={() => switchTo(id)}>{mine.length ? "Bring to front" : `Switch to ${space.name}`}</button>
                  </>
                )}
              </div>
            </section>

            {moment ? (
              <StagePast session={moment} open={openTabs} onReopen={(ids) => reopen(moment, ids)} />
            ) : (
              <>
                <Board data={{ space, links, tasks, notes, sessions, openCount: openTabs.length, onOpenNote: setNoteId, onMoment: setMomentId, onError: fail }} />
                {!mine.length && (
                  <p className="hint">
                    {space.name} isn't open. Switching {sessions.length && space.behavior.startupBehavior === "restore-last" ? "brings back its last session" : "opens its own window"} and tucks the other spaces away. Nothing gets closed.
                  </p>
                )}
                <StageNow windows={mine} loose={loose} keptKeys={keptKeys} spaceName={space.name} onKeep={(tabs) => void keep(tabs)} onLater={(tab) => void later(tab)} onAssign={(windowId) => void send({ type: "assign", spaceId: id, windowId }).catch(fail)} />
                <Planner space={space} tasks={tasks} notes={notes} openNoteId={noteId} onOpenNote={setNoteId} onRemoveTask={(task) => void removeTask(task)} onRemoveNote={(note) => void removeNote(note)} onError={fail} />
                <Shelf
                  space={space}
                  links={links}
                  folders={folders}
                  onRemove={(link) => void removeLink(link)}
                  onError={fail}
                  onDropItem={(item, folder) => {
                    if (item.savedId) void assignTabCollection(item.savedId, folder);
                    else void keep([item], id, folder);
                  }}
                />
              </>
            )}
          </>
        ) : (
          <section className="title"><div><h1>All spaces are archived</h1><p>Bring one back from the More menu, or create a new one.</p></div></section>
        )}
      </main>

      {space && !page && <Timeline sessions={sessions} momentId={moment?.id ?? null} openCount={openTabs.length} onScrub={setMomentId} onSnapshot={() => void snapshot()} />}
      {studio && space && <Studio space={space} look={look} onClose={() => setStudio(false)} onError={fail} />}

      {(dialog === "create" || dialog === "edit") && (
        <SpaceDialog space={dialog === "edit" ? space ?? undefined : undefined} templates={templates} spaces={spaces} startWith={startWith} onClose={() => setDialog(null)} onSaved={(saved) => select(saved.id)} />
      )}
      {dialog === "search" && <Palette load={loadSearch} onClose={() => setDialog(null)} />}
      {tidy && space && <TidyDialog space={space} plan={tidy} onClose={() => setTidy(null)} onTidy={(tabs, gone) => void tidyUp(tabs, gone)} />}
      {dialog === "links" && (
        <LinkImportDialog
          spaces={spaces}
          spaceId={id}
          onClose={() => setDialog(null)}
          onDone={({ spaceId, added, skipped, undo }) => {
            select(spaceId);
            setToast({ text: added ? `Added ${plural(added, "link")}${skipped ? `, skipped ${skipped} already here` : ""}` : "Everything there is already on the shelf", undo: added ? undo : undefined });
          }}
        />
      )}
      {welcome && !narrow && !dialog && <Welcome inUse={new Set(Object.values(state.windows))} onClose={() => void setWelcome(false)} onReady={select} />}
      {plan && <ImportDialog plan={plan} onClose={() => setPlan(null)} onDone={(text) => setToast({ text })} />}
      <input ref={filePicker} type="file" hidden accept="application/json,.json" data-testid="import-file" onChange={(event) => {
        const chosen = event.target.files?.[0];
        event.target.value = "";
        if (chosen) chosen.text().then(planImport).then(setPlan, fail);
      }} />
      {toast && (
        <div className={`toast ${toast.isError ? "is-error" : ""}`} role={toast.isError ? "alert" : "status"}>
          {toast.text}
          {toast.undo && <button type="button" onClick={() => { void toast.undo!(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

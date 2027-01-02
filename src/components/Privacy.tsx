import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { db } from "../database/db";
import { useLive, useStored } from "../hooks/live";
import { saveFile } from "../services/files";
import { normalizeSite } from "../services/rules";
import { encryptBackup } from "../services/vault";
import { exportWorkspaceBackup } from "../services/workspaces";
import { plural } from "./format";

const NAMES: Array<[string, string]> = [["workspaces", "space"], ["tabs", "kept link"], ["sessions", "snapshot"], ["tasks", "task"], ["notes", "note"], ["parked", "parked tab"], ["automations", "automation"]];
const NEEDED = [
  ["Tabs", "to show, group and reopen your windows and tabs"], ["Storage", "to save your spaces on this device"], ["Alarms", "to take snapshots and reminders on time"],
  ["Idle", "to stop counting time when you step away"], ["Context menus", "to keep pages from the right-click menu"],
];
type Asked = { permissions?: string[]; origins?: string[] };

export function Privacy({ onNotice, onError }: { onNotice: (text: string) => void; onError: (error: unknown) => void }) {
  const [sites, setSites] = useStored<string[]>("excludedSites", []);
  const [site, setSite] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<Asked>({});
  const [size, setSize] = useState<number>();
  const counts = useLive(() => Promise.all(NAMES.map(([table]) => db.table(table).count())), [], [] as number[]);
  const refresh = () => void browser.permissions.getAll().then((all) => setAsked(all as Asked));
  useEffect(() => { refresh(); void navigator.storage?.estimate().then((found) => setSize(found.usage)); }, []);
  const granted = [
    ...(["notifications", "bookmarks"] as const).filter((name) => asked.permissions?.includes(name)).map((name) => ({ key: name, label: name === "bookmarks" ? "Read your bookmarks" : "Show notifications", request: { permissions: [name] } })),
    ...(asked.origins ?? []).map((origin) => ({ key: origin, label: `Contact ${origin === "https://*/*" || origin === "http://*/*" ? `any ${origin.split(":")[0]} site` : origin.replace(/\/\*$/, "")}`, request: { origins: [origin] } })),
  ];

  async function backup() {
    setBusy(true);
    try {
      if (password !== again) throw new Error("The two passwords don't match.");
      saveFile(`tabspace-backup-${new Date().toISOString().slice(0, 10)}.encrypted.json`, await encryptBackup(JSON.stringify(await exportWorkspaceBackup()), password), "application/json");
      setPassword(""); setAgain("");
      onNotice("Encrypted backup exported");
    } catch (error) { onError(error); }
    setBusy(false);
  }
  async function erase() {
    if (prompt("This erases every space, link, snapshot, task and note in TabSpace. Open tabs stay open. There is no undo. Type DELETE to go on.") !== "DELETE") return;
    try {
      await db.transaction("rw", db.tables, () => Promise.all(db.tables.map((table) => table.clear())));
      localStorage.clear();
      await browser.storage.local.clear();
      await browser.storage.session.remove("claudeKey");
      await browser.storage.local.set({ welcome: true });
      location.reload();
    } catch (error) { onError(error); }
  }

  return (
    <>
      <section className="title"><div><h1>Privacy and data</h1><p>Everything is saved on this device. There is no account, no tracking and no TabSpace server.</p></div></section>
      <div className="privacy">
        <section><h2>What's stored</h2><p>{NAMES.map(([, name], index) => plural(counts[index] ?? 0, name)).join(", ")}.{size !== undefined && ` About ${(size / 1_048_576).toFixed(1)} MB.`}</p></section>
        <section><h2>What goes online</h2><p>Only what you set up yourself: the weather widget asks open-meteo.com about your town, a news feed loads from its own site, and "Look for dead links" contacts the sites you kept. The AI helper, if you connect it, sends Anthropic the text it shows you, each time you press Send. Page icons load from the sites they belong to.</p></section>
        <section className="form"><h2>Sites to leave out</h2><p>Snapshots and automations skip these. You can still keep a page by hand.</p>
          {sites.map((name) => <div key={name} className="line"><strong>{name}</strong><button type="button" className="icon-button" aria-label={`Record ${name} again`} title="Remove" onClick={() => void setSites(sites.filter((item) => item !== name))}><X size={15} /></button></div>)}
          <form className="inline" onSubmit={(event) => {
            event.preventDefault();
            const clean = normalizeSite(site);
            if (!clean) return onError(new Error("Type a site, like mybank.com."));
            void setSites([...new Set([...sites, clean])]).then(() => setSite(""));
          }}><input value={site} maxLength={300} aria-label="Site to leave out" placeholder="mybank.com" onChange={(event) => setSite(event.target.value)} /><button type="submit" className="button">Leave out</button></form>
          <small>Snapshots already taken keep what they have.</small></section>
        <section><h2>Permissions</h2><ul>{NEEDED.map(([name, why]) => <li key={name}><strong>{name}</strong> {why}</li>)}</ul>
          {granted.map((item) => <div key={item.key} className="line"><span>{item.label}, allowed by you</span><button type="button" className="button small" onClick={() => void browser.permissions.remove(item.request as Parameters<typeof browser.permissions.remove>[0]).then(refresh, onError)}>Take back</button></div>)}</section>
        <section><form className="form" onSubmit={(event) => { event.preventDefault(); void backup(); }}><h2>Encrypted backup</h2><p>Holds everything, locked with a password only you know. Without it the file can't be opened by anyone, including you.</p>
          <label>Password<input type="password" className="text" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <label>Password again<input type="password" className="text" autoComplete="new-password" value={again} onChange={(event) => setAgain(event.target.value)} /></label>
          <div><button type="submit" className="button primary" disabled={busy || !password}>{busy ? "Encrypting" : "Export encrypted backup"}</button></div></form></section>
        <section><h2>Start over</h2><p>Erases everything TabSpace has saved. Export a backup first if you might want it back.</p><button type="button" className="button danger" onClick={() => void erase()}>Erase everything</button></section>
      </div>
    </>
  );
}

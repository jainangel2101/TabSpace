import { useEffect, useRef, useState } from "react";
import { useLive, useStored } from "../hooks/live";
import {
  addPlanned, applySorted, askClaude, checkKey, MODELS, modelOf, money, sendingCost, SORT_LIMIT, writeLetter,
  type Job, type Letter, type ModelId, type Reply, type Share,
} from "../services/assistant";
import { openLink, type OpenTab } from "../services/browser";
import { addNote, dueLabel } from "../services/planner";
import type { Workspace } from "../types";
import { plural } from "./format";
import { Markdown } from "./Markdown";

const JOBS: Array<{ id: Job; name: string; about: string }> = [
  { id: "catch-up", name: "Catch me up", about: "What you were in the middle of here, and what to do next." },
  { id: "sort", name: "Sort loose links", about: "Suggests a folder and tags for links that aren't in a folder." },
  { id: "plan", name: "Plan a goal", about: "Turns something you want to get done into tasks." },
  { id: "ask", name: "Ask a question", about: "Anything about what's in this space." },
];
const SHARES: Array<[Share, string]> = [["tabs", "Open tabs"], ["links", "Kept links"], ["tasks", "Tasks"], ["notes", "Notes"]];
const EMPTY: Letter = { text: "", links: [], left: 0 };

interface Props {
  /** Null when the space in view is private or locked. */
  space: Workspace | null;
  tabs: OpenTab[];
  onNotice: (text: string, undo?: () => unknown) => void;
  onError: (error: unknown) => void;
}

export function Assistant({ space, tabs, onNotice, onError }: Props) {
  const [kept, setKept] = useStored("claudeKey", "");
  const [brief, setBrief] = useStored("claudeKey", "", "session");
  const [model, setModel] = useStored<ModelId>("claudeModel", MODELS[0].id);
  const key = kept || brief;
  const forget = () => void Promise.all([setKept(""), setBrief("")]).then(() => onNotice("Key removed from this device"), onError);

  if (!key) return <Connect model={model} onError={onError} onKey={(value, remember) => (remember ? setKept(value) : setBrief(value))} />;
  return (
    <>
      <section className="title">
        <div><h1>AI helper</h1><p>{space ? `Working on ${space.name}. It only suggests, and you decide what to use.` : "This space is private or locked, so the helper can't see it. Choose another space, then open the helper again."}</p></div>
        <div className="title-actions">
          <select aria-label="Model" className="model" value={model} onChange={(event) => void setModel(event.target.value as ModelId)}>{MODELS.map((item) => <option key={item.id} value={item.id}>{item.name}, {item.about}</option>)}</select>
          <button type="button" className="button" onClick={forget}>Remove key</button>
        </div>
      </section>
      {space && <Desk key={space.id} space={space} tabs={tabs} apiKey={key} model={model} onNotice={onNotice} onError={onError} />}
    </>
  );
}

function Connect({ model, onKey, onError }: { model: ModelId; onKey: (key: string, remember: boolean) => Promise<void>; onError: (error: unknown) => void }) {
  const [text, setText] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <section className="title"><div><h1>AI helper</h1><p>Catches you up on a space, sorts loose links, and turns goals into tasks. It's off until you connect it.</p></div></section>
      <div className="privacy">
        <form className="form" onSubmit={(event) => {
          event.preventDefault();
          const key = text.trim();
          setBusy(true);
          checkKey(key, model).then(() => onKey(key, remember)).catch(onError).finally(() => setBusy(false));
        }}>
          <h2>Connect your Claude account</h2>
          <p>The helper runs on Claude, made by Anthropic. You need an API key from the Claude Console, and Anthropic charges your account there for each request.</p>
          <div><button type="button" className="button" onClick={() => void openLink("https://platform.claude.com/settings/keys").catch(onError)}>Open the Claude Console</button></div>
          <label>API key<input type="password" className="text" autoComplete="off" spellCheck={false} value={text} onChange={(event) => setText(event.target.value)} /></label>
          <label className="reminder"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Remember it on this device</label>
          <small>{remember ? "It's saved unencrypted in this browser profile, so leave this off on a shared computer." : "It's forgotten when the browser closes."} It's never put in backups.</small>
          <div><button type="submit" className="button primary" disabled={busy || !text.trim()}>{busy ? "Checking" : "Check and connect"}</button></div>
        </form>
        <section><h2>What it can see</h2>
          <ul><li>Nothing until you press Send, and you see the exact text first.</li><li>Titles and addresses, tasks, and notes if you tick them. Never what's on a page.</li><li>Addresses go without the part after a question mark, where searches and private codes tend to be.</li><li>Private spaces, locked spaces and sites you leave out are never sent.</li></ul>
          <p>What you send goes straight to Anthropic, which stores it for a time under its own data policy.</p>
        </section>
      </div>
    </>
  );
}

function Desk({ space, tabs, apiKey, model, onNotice, onError }: Omit<Props, "space"> & { space: Workspace; apiKey: string; model: ModelId }) {
  const [job, setJob] = useState<Job>("catch-up");
  const [share, setShare] = useState<Share[]>(["tabs", "links", "tasks"]);
  const [words, setWords] = useState("");
  const [running, setRunning] = useState(false);
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState<Reply | null>(null);
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const stop = useRef<AbortController | null>(null);
  const open = tabs.map((tab) => `${tab.title} ${tab.url}`).join("\n");
  const letter = useLive(() => writeLetter({ space, job, share, words, tabs }), [space, job, share, words, open], EMPTY);
  useEffect(() => () => stop.current?.abort(), []);

  const needsWords = job === "plan" || job === "ask";
  const ready = job === "sort" ? letter.links.length > 0 : needsWords ? Boolean(words.trim()) : share.length > 0;
  const pick = (next: Job) => { stop.current?.abort(); setJob(next); setReply(null); setDraft(""); setWords(""); };
  const send = async () => {
    const control = new AbortController();
    stop.current = control;
    setRunning(true); setReply(null); setDraft(""); setSkipped(new Set());
    try {
      const answer = await askClaude({ key: apiKey, model, job, letter, signal: control.signal, onText: (text) => { if (!control.signal.aborted) setDraft(text); } });
      if (!control.signal.aborted) setReply(answer);
    } catch (error) { if (!control.signal.aborted) onError(error); }
    if (stop.current === control) setRunning(false);
  };
  const flip = (index: number) => setSkipped((now) => { const next = new Set(now); if (!next.delete(index)) next.add(index); return next; });
  const chosen = <T,>(rows: T[]) => rows.filter((_row, index) => !skipped.has(index));
  const use = (work: () => Promise<{ text: string; undo: () => unknown }>) => work().then(({ text, undo }) => { setReply(null); setDraft(""); onNotice(text, undo); }, onError);
  const text = reply?.text || draft;

  return (
    <div className="assistant">
      <div className="segments" role="group" aria-label="What to do">{JOBS.map((item) => <button key={item.id} type="button" aria-pressed={job === item.id} onClick={() => pick(item.id)}>{item.name}</button>)}</div>
      <form className="form" onSubmit={(event) => { event.preventDefault(); if (ready && !running) void send(); }}>
        <p>{JOBS.find((item) => item.id === job)!.about}</p>
        {needsWords && <label>{job === "plan" ? "What do you want to get done?" : "Your question"}<textarea rows={3} maxLength={4_000} value={words} placeholder={job === "plan" ? "Launch the portfolio site by the end of the month" : "Which of these links are about pricing?"} onChange={(event) => setWords(event.target.value)} /></label>}
        {job !== "sort" && <fieldset className="shares"><legend>Share from {space.name}</legend>{SHARES.map(([id, name]) => <label key={id} className="reminder"><input type="checkbox" checked={share.includes(id)} onChange={(event) => setShare(event.target.checked ? [...share, id] : share.filter((item) => item !== id))} /> {name}</label>)}</fieldset>}
        {job === "sort" && !letter.links.length && <p>Every link here is already in a folder.</p>}
        {letter.left > 0 && <p>This sorts the first {SORT_LIMIT}. The other {letter.left} can go next.</p>}
        <details><summary>See exactly what will be sent</summary><pre>{letter.text}</pre></details>
        <div className="send">
          {/* Keys keep these two separate elements. As one, a click on Stop would turn it into Send and send again. */}
          {running ? <button key="stop" type="button" className="button" onClick={() => { stop.current?.abort(); setRunning(false); }}>Stop</button> : <button key="send" type="submit" className="button primary" disabled={!ready}>Send to Claude</button>}
          <small>{running ? "Claude is working on it" : `Sending costs ${money(sendingCost(letter.text, model))}. The reply is charged on top.`}</small>
        </div>
      </form>

      {(text || reply) && (
        <section className="reply" aria-live="polite" aria-busy={running}>
          {text && <Markdown text={text} />}
          {reply && job === "sort" && (reply.sorted.length ? <>
            <h2>Suggested places</h2>
            <ul className="plain">{reply.sorted.map((row, index) => <li key={row.link.id}><label className="suggestion"><input type="checkbox" checked={!skipped.has(index)} onChange={() => flip(index)} /><span>{row.link.customLabel || row.link.title}</span><span className="tag">{[row.folder || "No folder", ...row.tags.map((tag) => `#${tag}`)].join(" ")}</span></label></li>)}</ul>
          </> : <p>Claude couldn't tell where these belong.</p>)}
          {reply && job === "plan" && (reply.planned.length ? <>
            <h2>Suggested tasks</h2>
            <ul className="plain">{reply.planned.map((row, index) => <li key={index}><label className="suggestion"><input type="checkbox" checked={!skipped.has(index)} onChange={() => flip(index)} /><span>{row.title}{row.steps.length > 0 && <small>{row.steps.join(", ")}</small>}</span><span className="tag">{[row.due && dueLabel(row.due), row.important && "Important"].filter(Boolean).join(", ")}</span></label></li>)}</ul>
          </> : <p>Claude had no tasks to suggest. Try describing the goal in more detail.</p>)}
          {reply && <div className="send">
            {job === "sort" && reply.sorted.length > 0 && <button type="button" className="button primary" disabled={!chosen(reply.sorted).length} onClick={() => void use(async () => { const { changed, undo } = await applySorted(space.id, chosen(reply.sorted)); return { text: `Sorted ${plural(changed, "link")}`, undo }; })}>Sort {plural(chosen(reply.sorted).length, "link")}</button>}
            {job === "plan" && reply.planned.length > 0 && <button type="button" className="button primary" disabled={!chosen(reply.planned).length} onClick={() => void use(async () => { const rows = chosen(reply.planned); return { undo: await addPlanned(space.id, rows), text: `Added ${plural(rows.length, "task")} to ${space.name}` }; })}>Add {plural(chosen(reply.planned).length, "task")}</button>}
            {reply.text && <button type="button" className="button" onClick={() => void addNote(space.id, reply.text).then(() => onNotice(`Saved as a note in ${space.name}`), onError)}>Save as note</button>}
            <small>Cost {money(reply.cost)} with {modelOf(model).name}. AI can be wrong, so check before relying on it.</small>
          </div>}
        </section>
      )}
    </div>
  );
}

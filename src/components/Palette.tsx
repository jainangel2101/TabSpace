import { AppWindow, Bookmark, Camera, CircleCheck, Layers, NotebookPen, Search, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { search, type SearchItem, type SearchKind } from "../services/search";
import { Modal } from "./Modal";

const ICONS: Record<SearchKind, typeof Search> = {
  command: Zap, space: Layers, "open tab": AppWindow, link: Bookmark, task: CircleCheck, note: NotebookPen, snapshot: Camera,
};
const NAMES: Record<SearchKind, string> = {
  command: "Command", space: "Space", "open tab": "Open tab", link: "Shelf", task: "Task", note: "Note", snapshot: "History",
};

export function Palette({ load, onClose }: { load: () => Promise<SearchItem[]>; onClose: () => void }) {
  const [items, setItems] = useState<SearchItem[]>([]);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { void load().then(setItems); }, []);
  const results = useMemo(() => search(items, query), [items, query]);
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: "nearest" }); }, [at]);

  const choose = (item?: SearchItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <Modal label="Search everything" className="palette" onClose={onClose}>
      <div className="palette-field">
        <Search size={19} />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={results[at] ? `result-${at}` : undefined}
          aria-label="Search tabs, links, notes, tasks, spaces, history and commands"
          placeholder="Search tabs, links, notes, tasks, history"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setAt(0); }}
          onKeyDown={(event) => {
            const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
            if (step && results.length) {
              event.preventDefault();
              setAt((at + step + results.length) % results.length);
            }
            if (event.key === "Enter") { event.preventDefault(); choose(results[at]); }
          }}
        />
      </div>
      {!query && <div className="palette-hints">{["type:task", "in:", "tag:", "site:"].map((hint) => <button key={hint} type="button" className="chip" onClick={(event) => { setQuery(hint); setAt(0); (event.currentTarget.closest(".palette")?.querySelector("input"))?.focus(); }}>{hint}</button>)}</div>}
      <ul id="palette-results" role="listbox" ref={list}>
        {results.map((item, index) => {
          const Icon = ICONS[item.kind];
          return (
            <li
              key={`${item.kind}-${item.id}`}
              id={`result-${index}`}
              role="option"
              aria-selected={index === at}
              onMouseMove={() => { if (index !== at) setAt(index); }}
              onClick={() => choose(item)}
            >
              <Icon size={16} style={item.color ? { color: item.color } : undefined} />
              <span className="row-title">{item.title}</span>
              {item.detail && <span className="palette-detail">{item.detail}</span>}
              <span className="palette-kind">{NAMES[item.kind]}</span>
            </li>
          );
        })}
      </ul>
      {!results.length && query && <p className="palette-empty">Nothing matches "{query}". Try part of a title or a site name.</p>}
    </Modal>
  );
}

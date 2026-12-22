import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { Note, SearchHit } from "../../../shared/types.ts";
import { useAct, useApi, useBooks } from "../lib.ts";
import { AddBook } from "./BookForms.tsx";
import { KIND_LABEL, pathOf } from "./Connect.tsx";
import { QuickIdea } from "./Slips.tsx";
import { Dialog } from "./ui.tsx";

export function Palette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [at, setAt] = useState(0);
  const [form, setForm] = useState<"book" | "idea" | null>(null);
  const go = useNavigate();
  const act = useAct();
  const books = useBooks() ?? [];
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 120);
    return () => clearTimeout(t);
  }, [q]);
  const hits = useApi<SearchHit[]>(term ? `/search?q=${encodeURIComponent(term)}` : null).data ?? [];
  const actions: { kind: string; label: string; detail?: string; run: () => void }[] = [
    { kind: "Do", label: "Write a note", run: () => void act<Note>("POST", "/notes", { kind: "free" }).then((n) => { onClose(); void go(`/notebook/${n.id}`); }, () => {}) },
    { kind: "Do", label: "Keep an idea, question or quote", run: () => setForm("idea") },
    { kind: "Do", label: "Add books", run: () => setForm("book") },
    ...[["Home", "/"], ["Library", "/library"], ["Plan", "/plan"], ["Notebook", "/notebook"], ["Ideas", "/ideas"], ["Map of ideas", "/ideas?view=map"], ["Progress", "/progress"], ["Settings", "/settings"]].map(([label, to]) => ({ kind: "Go to", label, run: () => { onClose(); void go(to); } })),
  ];
  const words = q.trim().toLowerCase();
  const list = [
    ...(term ? hits.map((h) => ({ kind: KIND_LABEL[h.kind], label: h.label, detail: h.type === "book" ? books.find((b) => b.id === h.id)?.author : h.snippet && !h.label.startsWith(h.snippet.slice(0, 20)) ? h.snippet : books.find((b) => b.id === h.book_id)?.title, run: () => { onClose(); void go(pathOf(h.type, h.id)); } })) : []),
    ...actions.filter((a) => !words || a.label.toLowerCase().includes(words)),
  ];
  const active = Math.min(at, list.length - 1);
  if (form === "book") return <AddBook onClose={onClose} />;
  if (form === "idea") return <QuickIdea onClose={onClose} />;
  return (
    <Dialog label="Search" onClose={onClose}>
      <div className="palette">
        <input
          className="input" autoFocus placeholder="Search books, notes and ideas" value={q} role="combobox" aria-label="Search books, notes and ideas" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={list.length ? `hit-${active}` : undefined}
          onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(active + 1, list.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(active - 1, 0)); }
            if (e.key === "Enter") { e.preventDefault(); list[active]?.run(); }
          }}
        />
        <ul id="palette-list" role="listbox" className="pick-list">
          {list.map((r, i) => (
            <li key={i} id={`hit-${i}`} role="option" aria-selected={i === active} ref={(el) => { if (i === active) el?.scrollIntoView({ block: "nearest" }); }} onMouseMove={() => i !== active && setAt(i)} onClick={r.run}>
              <span className="kind">{r.kind}</span><span className="serif">{r.label}</span>{r.detail && <span className="soft small">{r.detail}</span>}
            </li>
          ))}
        </ul>
        {term && !hits.length && <p className="soft" style={{ padding: "0 20px 18px" }}>Nothing in the library matches “{term}”.</p>}
      </div>
    </Dialog>
  );
}

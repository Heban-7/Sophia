import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { SearchHit } from "../../../shared/types.ts";
import { useApi, useBooks } from "../lib.ts";
import { KIND_LABEL, pathOf } from "./Connect.tsx";
import { Sheet } from "./ui.tsx";

/** One search over books, notes and ideas. */
export function SearchSheet({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const go = useNavigate();
  const books = useBooks() ?? [];
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 120);
    return () => clearTimeout(t);
  }, [q]);
  const hits = useApi<SearchHit[]>(term ? `/search?q=${encodeURIComponent(term)}` : null).data ?? [];
  const recent = books.filter((b) => b.status === "reading" || b.status === "paused").slice(0, 6);
  const detail = (h: SearchHit) => (h.type === "book" ? books.find((b) => b.id === h.id)?.author : h.snippet && !h.label.startsWith(h.snippet.slice(0, 20)) ? h.snippet : books.find((b) => b.id === h.book_id)?.title);
  const open = (to: string) => { onClose(); void go(to); };
  return (
    <Sheet title="Search" onClose={onClose} tall>
      <form className="sheet-body" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <input className="input" type="search" data-focus enterKeyHint="search" autoComplete="off" placeholder="Books, notes and ideas" aria-label="Search books, notes and ideas" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="pick-list">
          {term
            ? hits.map((h) => <li key={h.type + h.id}><button type="button" onClick={() => open(pathOf(h.type, h.id))}><span className="kind">{KIND_LABEL[h.kind]}</span><span className="serif">{h.label}</span>{detail(h) && <span className="soft small">{detail(h)}</span>}</button></li>)
            : recent.map((b) => <li key={b.id}><button type="button" onClick={() => open(`/library/${b.id}`)}><span className="kind">Reading</span><span className="serif">{b.title}</span><span className="soft small">{b.author}</span></button></li>)}
        </ul>
        {term && !hits.length && <p className="soft">Nothing in the library matches “{term}”.</p>}
      </form>
    </Sheet>
  );
}

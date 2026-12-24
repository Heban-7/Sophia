import { useState } from "react";
import { Link } from "react-router";
import { relativeDay } from "../../../shared/dates.ts";
import type { Idea, IdeaKind, Note } from "../../../shared/types.ts";
import { intOrNull, plural, useAct, useBooks } from "../lib.ts";
import { KIND_LABEL } from "./Connect.tsx";
import { BookSelect, NotebookSelect } from "./Sessions.tsx";
import { Choice, Sheet, Field } from "./ui.tsx";

/** Markdown as plain lines, for a preview. */
const strip = (s: string) => s.replace(/^\s*(?:[-*+]|\d+[.)]|#{1,6}|>)\s+/gm, "").replace(/[*_`]/g, "").replace(/\n{2,}/g, "\n").trim();

/** The line that says most about a note: the one it asked you to remember, or the first thing written. */
export function noteLead(n: Note): string {
  const answer = (k: string) => n.answers.find((a) => a.id === k)?.values.find((v) => v.trim());
  return strip(answer("sentence") ?? answer("stayed") ?? answer("message") ?? n.answers.flatMap((a) => a.values).find((v) => v.trim()) ?? n.body);
}

export function NoteSlip({ note, hideBook }: { note: Note; hideBook?: boolean }) {
  const book = (useBooks() ?? []).find((b) => b.id === note.book_id);
  const lead = noteLead(note);
  return (
    <Link className="slip" to={`/notebook/${note.id}`}>
      {note.title && <h3>{note.title}</h3>}
      {lead ? <p className="words clamp">{lead}</p> : !note.title && <p className="soft">Nothing written yet</p>}
      <p className="from"><span className="kind">{KIND_LABEL[note.kind]}</span>{!hideBook && book && <span>{book.title}</span>}<span>{relativeDay(note.date)}</span>{note.pinned && <span>Pinned</span>}</p>
    </Link>
  );
}

export function IdeaSlip({ idea, hideBook }: { idea: Idea; hideBook?: boolean }) {
  const book = (useBooks() ?? []).find((b) => b.id === idea.book_id);
  return (
    <Link className={`slip ${idea.kind}`} to={`/ideas/${idea.id}`}>
      <p className="words clamp">{idea.text}</p>
      <p className="from"><span className="kind">{KIND_LABEL[idea.kind]}</span>{!hideBook && book && <span>{book.title}</span>}{idea.page ? <span>page {idea.page}</span> : null}{idea.link_count > 0 && <span>{plural(idea.link_count, "connection")}</span>}</p>
    </Link>
  );
}

export function IdeaFields({ bookId, page, onSaved, fixedBook, kind: first = "idea", field = null }: { field?: string | null; bookId?: string | null; page?: number | null; onSaved?: (i: Idea) => void; fixedBook?: boolean; kind?: IdeaKind }) {
  const [kind, setKind] = useState<IdeaKind>(first);
  const [text, setText] = useState("");
  const [book, setBook] = useState<string | null>(bookId ?? null);
  const [at, setAt] = useState(page?.toString() ?? "");
  const [notebook, setNotebook] = useState<string | null>(field);
  const act = useAct();
  return (
    <form className="stack" onSubmit={(e) => {
      e.preventDefault();
      void act<Idea>("POST", "/ideas", { kind, text, book_id: book, category_id: notebook, page: intOrNull(at) }, `${KIND_LABEL[kind]} kept`).then((i) => { setText(""); onSaved?.(i); }, () => {});
    }}>
      <div><Choice label="Kind" value={kind} onChange={setKind} options={[["idea", "Idea"], ["question", "Question"], ["quote", "Quote"]]} /></div>
      <textarea className="input serif" rows={4} style={{ fontSize: 19 }} data-focus value={text} onChange={(e) => setText(e.target.value)} aria-label={KIND_LABEL[kind]} placeholder={{ idea: "In your own words", question: "What do you want to find out?", quote: "Copy the line exactly" }[kind]} />
      <div className="row nowrap">
        {!fixedBook && <div style={{ flex: 1, minWidth: 0 }}><Field label="Book"><BookSelect value={book} onChange={setBook} none="No book" field={field} /></Field></div>}
        {book && <div style={{ width: 90 }}><Field label="Page"><input className="input" inputMode="numeric" value={at} onChange={(e) => setAt(e.target.value)} /></Field></div>}
      </div>
      {/* A book already says which field it is for. Without one, you can. */}
      {!fixedBook && !book && <Field label="Notebook"><NotebookSelect value={notebook} onChange={setNotebook} /></Field>}
      <button className="btn main wide" disabled={!text.trim()}>Keep it</button>
    </form>
  );
}

export function QuickIdea({ bookId, page, onClose, kind, fixedBook, field }: { field?: string | null; bookId?: string | null; page?: number | null; onClose: () => void; kind?: IdeaKind; fixedBook?: boolean }) {
  return <Sheet title="Keep a thought" onClose={onClose}><div className="sheet-body"><IdeaFields bookId={bookId} page={page} kind={kind} fixedBook={fixedBook} field={field} onSaved={onClose} /></div></Sheet>;
}

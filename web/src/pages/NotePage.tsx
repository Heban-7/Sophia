import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RATING_KEYS, RATING_LABEL, type Answer, type LinkedItem, type Note } from "../../../shared/types.ts";
import { Connections } from "../components/Connect.tsx";
import { BookSelect } from "../components/Sessions.tsx";
import { noteLead } from "../components/Slips.tsx";
import { Prose, Rating, Topics, Write } from "../components/ui.tsx";
import { api, intOrNull, useAct, useApi, useAutosave, useBooks, useBoot, useRemove } from "../lib.ts";

type Fields = Pick<Note, "kind" | "title" | "body" | "answers" | "ratings" | "book_id" | "from_page" | "to_page" | "date" | "topics" | "pinned">;
const pick = (n: Note): Fields => ({ kind: n.kind, title: n.title, body: n.body, answers: n.answers, ratings: n.ratings, book_id: n.book_id, from_page: n.from_page, to_page: n.to_page, date: n.date, topics: n.topics, pinned: n.pinned });

/** Writing that could not be saved waits in the browser until Sophia is running again. */
const draftKey = (id: string) => `sophia-draft-${id}`;
function unsaved(note: Note): Fields | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(note.id)) ?? "null") as { at: string; fields: Fields } | null;
    return d && d.at > note.updated_at ? d.fields : null;
  } catch {
    return null;
  }
}

export function NotePage() {
  const { id = "" } = useParams();
  const { data, error } = useApi<{ note: Note; links: LinkedItem[] }>(`/notes/${id}`);
  if (error) return <div className="empty"><h1>That note is not here</h1><p>If it was deleted, you can restore it in <Link to="/settings/data">Settings</Link>.</p><Link className="btn" to="/notebook">Back to the notebook</Link></div>;
  if (!data || data.note.id !== id) return null;
  return <Editor key={id} note={data.note} links={data.links} />;
}

function Editor({ note, links }: { note: Note; links: LinkedItem[] }) {
  const [recovered] = useState(() => unsaved(note));
  const [original] = useState(() => pick(note));
  const [f, setF] = useState<Fields>(original);
  const [state, setState] = useState<"" | "Saving" | "Saved" | "Not saved yet. Sophia is not running, and will keep trying.">("");
  const [reading, setReading] = useState(false);
  const removed = useRef(false);
  const qc = useQueryClient();
  const act = useAct();
  const remove = useRemove();
  const go = useNavigate();
  const boot = useBoot();
  const book = (useBooks() ?? []).find((b) => b.id === f.book_id);
  const set = (p: Partial<Fields>) => setF((x) => ({ ...x, ...p }));

  const flush = useAutosave(f, async (v, closing) => {
    if (removed.current) return;
    setState("Saving");
    const size = JSON.stringify(v).length;
    try {
      // The browser only finishes a request from a closing page if it is small.
      await api("PATCH", `/notes/${note.id}`, v, { keepalive: closing && size < 20_000 });
      localStorage.removeItem(draftKey(note.id));
      setState("Saved");
      void qc.invalidateQueries({ refetchType: "none" });
    } catch (e) {
      localStorage.setItem(draftKey(note.id), JSON.stringify({ at: new Date().toISOString(), fields: v }));
      setState("Not saved yet. Sophia is not running, and will keep trying.");
      throw e;
    }
  });
  useEffect(() => {
    if (recovered) setF(recovered);
  }, [recovered]);
  useEffect(() => () => {
    if (removed.current) return;
    // Leaving a note that was opened and never written in should not leave an empty page behind.
    void flush().then(() => api("DELETE", `/notes/${note.id}/if-empty`)).catch(() => {}).finally(() => void qc.invalidateQueries());
  }, [flush, note.id, qc]);

  const answer = (id: string, values: string[]) => set({ answers: f.answers.map((a) => (a.id === id ? { ...a, values } : a)) });
  const template = boot?.templates.find((t) => t.purpose === "reading");
  const blank = f.answers.every((a) => a.values.every((v) => !v.trim()));
  const self = { type: "note" as const, id: note.id, label: f.title || noteLead({ ...note, ...f }) || "This note", kind: f.kind };
  const connections = <Connections links={links} from={self} />;
  const hasPrompt = f.answers.some((a) => a.id === "connections");

  return (
    <article className="note">
      <h1 className="visually-hidden">{self.label}</h1>
      <div className="note-bar">
        <Link className="soft" to={book ? `/library/${book.id}` : "/notebook"}>{book ? book.title : "Notebook"}</Link>
        <span className="soft small" role="status">{state === "Saving" ? "Saving…" : state}</span>
      </div>
      <Write className="note-title" value={f.title} onChange={(title) => set({ title: title.replace(/\n/g, " ") })} placeholder={f.kind === "review" ? `Review${book ? ` of ${book.title}` : ""}` : "Title, if it needs one"} aria-label="Title" />
      <div className="note-meta">
        <label>Book <BookSelect value={f.book_id} onChange={(book_id) => set({ book_id })} none="No book" /></label>
        <label>Date <input type="date" className="input" value={f.date} onChange={(e) => e.target.value && set({ date: e.target.value })} /></label>
        {f.book_id && f.kind !== "review" && (
          <span className="pages-from">
            <label>Pages <input className="input" inputMode="numeric" aria-label="From page" value={f.from_page ?? ""} onChange={(e) => set({ from_page: intOrNull(e.target.value) })} /></label>
            <label>to <input className="input" inputMode="numeric" aria-label="To page" value={f.to_page ?? ""} onChange={(e) => set({ to_page: intOrNull(e.target.value) })} /></label>
          </span>
        )}
      </div>

      {f.kind === "review" && (
        <dl className="ratings">
          {RATING_KEYS.map((k) => (
            <div key={k}><dt>{RATING_LABEL[k]}</dt><dd><Rating label={RATING_LABEL[k]} value={f.ratings[k]} onChange={(v) => { const { [k]: _, ...rest } = f.ratings; set({ ratings: v ? { ...rest, [k]: v } : rest }); }} /></dd></div>
          ))}
          {book && <div><dt>Overall</dt><dd><Rating label="Overall" value={book.rating} onChange={(rating) => void act("PATCH", `/books/${book.id}`, { rating }).catch(() => {})} /></dd></div>}
        </dl>
      )}

      {f.answers.map((a) => (
        <section className="prompt" key={a.id}>
          <h2 id={`q-${a.id}`}>{a.label}</h2>
          {a.hint && <p className="soft small">{a.hint}</p>}
          <Lines answer={a} onChange={(v) => answer(a.id, v)} />
          {a.id === "connections" && connections}
        </section>
      ))}

      <section className="prompt">
        {f.answers.length > 0 && <h2 id="q-body">Anything else</h2>}
        {reading ? <Prose text={f.body || "Nothing written yet."} /> : (
          <Write value={f.body} onChange={(body) => set({ body })} minRows={f.answers.length ? 3 : 10} aria-label={f.answers.length ? "Anything else" : "Note"} placeholder={f.answers.length ? "Write freely" : "Start writing. **Bold**, lists and > quotes work if you want them."} autoFocus={!f.answers.length && !f.body} />
        )}
      </section>

      {!hasPrompt && <section className="prompt"><h2>Connections</h2>{connections}</section>}
      <section className="prompt"><h2>Topics</h2><Topics value={f.topics} onChange={(topics) => set({ topics })} all={boot?.topics ?? []} /></section>

      <footer className="row wide note-foot">
        {f.body.trim() && <button className="quiet soft" onClick={() => setReading(!reading)}>{reading ? "Edit the text" : "See it formatted"}</button>}
        <button className="quiet soft" onClick={() => set({ pinned: !f.pinned })}>{f.pinned ? "Unpin" : "Pin to the top"}</button>
        {f.kind === "free" && template && <button className="quiet soft" onClick={() => set({ kind: "reading", answers: template.prompts.map((p) => ({ id: p.id, label: p.label, hint: p.hint, kind: p.kind, values: Array(p.kind === "text" ? 1 : p.count).fill("") })) })}>Use the reading questions</button>}
        {f.kind === "reading" && blank && <button className="quiet soft" onClick={() => set({ kind: "free", answers: [] })}>Write freely instead</button>}
        <button className="quiet soft" onClick={() => {
          void flush().then(() => { removed.current = true; return remove("notes", note.id, "Note deleted"); }).then(() => go(book ? `/library/${book.id}` : "/notebook"), () => { removed.current = false; });
        }}>Delete note</button>
      </footer>
    </article>
  );
}

function Lines({ answer: a, onChange }: { answer: Answer; onChange: (v: string[]) => void }) {
  const set = (i: number, v: string) => onChange(a.values.map((x, j) => (j === i ? v : x)));
  if (a.values.length === 1) return <Write className={a.kind === "quote" ? "quote" : ""} value={a.values[0]} onChange={(v) => set(0, v)} minRows={a.kind === "text" ? 2 : 1} aria-labelledby={`q-${a.id}`} />;
  return (
    <>
      <ol className="write-list">{a.values.map((v, i) => <li key={i}><Write value={v} onChange={(x) => set(i, x)} aria-label={`${a.label}, ${i + 1}`} /></li>)}</ol>
      {a.values.length < 12 && a.values.at(-1)?.trim() && <div><button className="quiet soft small" onClick={() => onChange([...a.values, ""])}>Add another</button></div>}
    </>
  );
}

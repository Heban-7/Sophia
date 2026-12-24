import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RATING_KEYS, RATING_LABEL, type Answer, type LinkedItem, type Note } from "../../../shared/types.ts";
import { Connections } from "../components/Connect.tsx";
import { BookSelect, NotebookSelect } from "../components/Sessions.tsx";
import { noteLead } from "../components/Slips.tsx";
import { Icon } from "../components/Icon.tsx";
import { Actions, PageBar, Prose, Rating, Topics, useBack, Write } from "../components/ui.tsx";
import { api, intOrNull, useAct, useApi, useAutosave, useBooks, useBoot, useRemove } from "../lib.ts";

type Fields = Pick<Note, "kind" | "title" | "body" | "answers" | "ratings" | "book_id" | "category_id" | "from_page" | "to_page" | "date" | "topics" | "pinned">;
const pick = (n: Note): Fields => ({ kind: n.kind, title: n.title, body: n.body, answers: n.answers, ratings: n.ratings, book_id: n.book_id, category_id: n.category_id, from_page: n.from_page, to_page: n.to_page, date: n.date, topics: n.topics, pinned: n.pinned });

/** Writing that could not be saved, for example because the phone is full, waits here until it can be. */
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
  const [state, setState] = useState<"" | "Saving" | "Saved" | "Not saved yet. Sophia will keep trying.">("");
  const [reading, setReading] = useState(false);
  const [more, setMore] = useState(false);
  const removed = useRef(false);
  const qc = useQueryClient();
  const act = useAct();
  const remove = useRemove();
  const go = useNavigate();
  const back = useBack("/notebook");
  const boot = useBoot();
  const book = (useBooks() ?? []).find((b) => b.id === f.book_id);
  const theirs = boot?.categories.filter((c) => book?.category_ids.includes(c.id)).map((c) => c.name).join(" and ");
  const set = (p: Partial<Fields>) => setF((x) => ({ ...x, ...p }));

  const flush = useAutosave(f, async (v) => {
    if (removed.current) return;
    setState("Saving");
    try {
      await api("PATCH", `/notes/${note.id}`, v);
      localStorage.removeItem(draftKey(note.id));
      setState("Saved");
      void qc.invalidateQueries({ refetchType: "none" });
    } catch (e) {
      localStorage.setItem(draftKey(note.id), JSON.stringify({ at: new Date().toISOString(), fields: v }));
      setState("Not saved yet. Sophia will keep trying.");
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
      <PageBar home="/notebook" title={<span role="status">{state === "Saving" ? "Saving…" : state}</span>}><button className="tool" onClick={() => setMore(true)} aria-label="More"><Icon name="more" /></button></PageBar>
      <Write className="note-title" value={f.title} onChange={(title) => set({ title: title.replace(/\n/g, " ") })} placeholder={f.kind === "review" ? `Review${book ? ` of ${book.title}` : ""}` : "Title, if it needs one"} aria-label="Title" />
      <div className="note-meta">
        <label>Book <BookSelect value={f.book_id} onChange={(book_id) => set({ book_id })} none="No book" field={f.category_id} /></label>
        <label>Notebook <NotebookSelect value={f.category_id} onChange={(category_id) => set({ category_id })} none={theirs ? `${theirs}, like its book` : "None"} /></label>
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

      {more && (
        <Actions
          title="This note" onClose={() => setMore(false)}
          items={[
            f.body.trim() && [reading ? "edit" : "today", reading ? "Edit the text" : "See it formatted", () => setReading(!reading)],
            ["read", f.pinned ? "Unpin" : "Pin to the top", () => set({ pinned: !f.pinned })],
            book && ["library", `Open ${book.title}`, () => void go(`/library/${book.id}`)],
            f.kind === "free" && template && ["notebook", "Use the reading questions", () => set({ kind: "reading", answers: template.prompts.map((p) => ({ id: p.id, label: p.label, hint: p.hint, kind: p.kind, values: Array(p.kind === "text" ? 1 : p.count).fill("") })) })],
            f.kind === "reading" && blank && ["edit", "Write freely instead", () => set({ kind: "free", answers: [] })],
            ["close", "Delete note", () => {
              void flush().then(() => { removed.current = true; return remove("notes", note.id, "Note deleted"); }).then(back, () => { removed.current = false; });
            }],
          ] as Parameters<typeof Actions>[0]["items"]}
        />
      )}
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

import { useState } from "react";
import { useNavigate } from "react-router";
import type { Note, NoteKind } from "../../../shared/types.ts";
import { NoteSlip } from "../components/Slips.tsx";
import { BookSelect } from "../components/Sessions.tsx";
import { PlaceHead, Views } from "../components/ui.tsx";
import { useAct, useApi, useBoot } from "../lib.ts";

export function Notebook() {
  const notes = useApi<Note[]>("/notes").data;
  const boot = useBoot();
  const [kind, setKind] = useState<NoteKind | "all">("all");
  const [book, setBook] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [q, setQ] = useState("");
  const act = useAct();
  const go = useNavigate();
  if (!notes || !boot) return null;
  const write = async (k: NoteKind) => {
    const n = await act<Note>("POST", "/notes", { kind: k, book_id: book });
    void go(`/notebook/${n.id}`);
  };
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = notes.filter((n) => (kind === "all" || n.kind === kind) && (!book || n.book_id === book) && (!topic || n.topics.includes(topic)))
    .filter((n) => { const hay = [n.title, n.body, ...n.answers.flatMap((a) => a.values), ...n.topics].join(" ").toLowerCase(); return words.every((w) => hay.includes(w)); });
  const topics = [...new Set(notes.flatMap((n) => n.topics))].sort();
  return (
    <>
      <NotebookHead />
      {notes.length > 0 ? (
        <>
          <div className="chips" role="group" aria-label="Kind of note">
            {([["all", "All"], ["reading", "Reading notes"], ["free", "Free notes"], ["review", "Reviews"]] as const).map(([k, name]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{name}</button>)}
          </div>
          {notes.length > 5 && (
            <div className="bar">
              <input className="input" type="search" enterKeyHint="search" placeholder="Search notes" aria-label="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />
              <BookSelect label="Book" value={book} onChange={setBook} none="Any book" />
              {topics.length > 0 && <select className="input" aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}><option value="">Any topic</option>{topics.map((t) => <option key={t}>{t}</option>)}</select>}
            </div>
          )}
          {shown.length ? <div className="slips">{shown.map((n) => <NoteSlip key={n.id} note={n} />)}</div> : <p>No note matches these filters.</p>}
        </>
      ) : (
        <div className="empty">
          <h2>What did you read today?</h2>
          <p>A reading note asks eight short questions, from what you read to one sentence worth remembering. Answer the ones that matter that day. Your ideas, questions and quotes are collected for you.</p>
          <p>Or write freely, about a book or about nothing in particular.</p>
        </div>
      )}
      <div className="page-foot"><button className="btn main" onClick={() => void write("reading")}>New reading note</button><button className="btn" onClick={() => void write("free")}>Write freely</button></div>
    </>
  );
}

/** Notes, and what gathers from them, are one place with four views. */
export function NotebookHead() {
  return <><PlaceHead title="Notebook" /><Views label="Notebook" items={[["/notebook", "Notes"], ["/ideas", "Questions"], ["/ideas?view=all", "Ideas"], ["/ideas?view=map", "Map"]]} /></>;
}

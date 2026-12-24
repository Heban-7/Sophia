import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { inNotebook, roman } from "../../../shared/journey.ts";
import type { Category, Idea, Note, NoteKind } from "../../../shared/types.ts";
import { NoteSlip } from "../components/Slips.tsx";
import { BookSelect } from "../components/Sessions.tsx";
import { Icon } from "../components/Icon.tsx";
import { useShell } from "../components/shell.ts";
import { PageBar, PlaceHead, Views } from "../components/ui.tsx";
import { bodyFile } from "../scene/bodies.ts";
import { cloth, plural, useAct, useApi, useBooks, useBoot, useSettings } from "../lib.ts";
import { Ideas } from "./Ideas.tsx";

/** Begins a page. In the notebook of a field it is about the book you are reading there, if there is one. */
export function useWrite(field?: string): (kind: NoteKind) => Promise<void> {
  const act = useAct(), go = useNavigate(), books = useBooks() ?? [];
  const mine = field ? books.filter((b) => b.status === "reading" && b.category_ids.includes(field)).sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] : undefined;
  return async (kind) => {
    const n = await act<Note>("POST", "/notes", { kind, category_id: field ?? null, book_id: kind === "reading" ? (mine?.id ?? null) : null });
    void go(`/notebook/${n.id}`);
  };
}

/** The front of a notebook. The more you write, the thicker it gets. */
export function NotebookCover({ field, numeral, pages, small }: { field: Category; numeral?: string; pages: number; small?: boolean }) {
  const { world } = useSettings();
  const picture = field.figure && world !== "plain" ? (world === "sky" ? `/sky/${bodyFile(field.figure)}-small.webp` : `/hall/${field.figure}-small.webp`) : null;
  return (
    <span className={small ? "nb small" : "nb"} style={{ ...cloth(field.color), "--thick": Math.min(9, pages ? 2 + Math.sqrt(pages) * 1.6 : 1.4) } as React.CSSProperties} aria-hidden="true">
      <span className="nb-front">{numeral && <i className="numeral">{numeral}</i>}{picture && <img src={picture} alt="" loading="lazy" />}</span>
    </span>
  );
}

/** A shelf of notebooks, one for each field. */
export function Notebooks() {
  const notes = useApi<Note[]>("/notes").data, ideas = useApi<Idea[]>("/ideas").data, boot = useBoot(), books = useBooks();
  const write = useWrite();
  if (!notes || !ideas || !boot || !books) return null;
  let n = -1;
  const shelf = boot.categories.map((c) => ({ c, numeral: c.question.trim() ? roman(++n) : undefined, pages: notes.filter((x) => inNotebook(x, c.id, books)).length, thoughts: ideas.filter((x) => inNotebook(x, c.id, books)).length }));
  const loose = notes.filter((x) => inNotebook(x, "loose", books)).length;
  const row = (to: string, name: string, about: string) => <li><Link to={to}><span><strong>{name}</strong><span className="soft">{about}</span></span><Icon name="next" /></Link></li>;
  return (
    <>
      <PlaceHead title="Notebook" below="One for each field" />
      <ul className="notebooks">{shelf.map(({ c, numeral, pages, thoughts }) => (
        <li key={c.id}><Link to={`/notebook/in/${c.id}`}><NotebookCover field={c} numeral={numeral} pages={pages + thoughts} /><strong>{c.name}</strong><span className="soft small">{pages || thoughts ? [pages && plural(pages, "page"), thoughts && plural(thoughts, "thought")].filter(Boolean).join(", ") : "Still empty"}</span></Link></li>
      ))}</ul>
      <section className="section">
        <h2>Across all of them</h2>
        <ul className="menu">
          {row("/notebook/in/all", "All pages", notes.length ? plural(notes.length, "page") : "Nothing written yet")}
          {row("/ideas", "Questions", "What I want to find out")}
          {row("/ideas?view=all", "Ideas and quotes", plural(ideas.length, "thought"))}
          {row("/ideas?view=map", "Map", "How it all connects")}
          {loose > 0 && row("/notebook/in/loose", "Loose pages", `${plural(loose, "page")} not in a notebook yet`)}
        </ul>
      </section>
      <div className="page-foot"><button className="btn main" onClick={() => void write("reading")}>New reading note</button><button className="btn" onClick={() => void write("free")}>Write freely</button></div>
    </>
  );
}

/** One notebook: its pages, and the questions, ideas and connections that gather in it. */
export function Notebook() {
  const { field = "all" } = useParams(), [params] = useSearchParams();
  return params.get("view") ? <Ideas key={field} field={field} /> : <Pages key={field} field={field} />;
}

function Pages({ field }: { field: string }) {
  const notes = useApi<Note[]>("/notes").data;
  const boot = useBoot(), books = useBooks();
  const [kind, setKind] = useState<NoteKind | "all">("all");
  const [book, setBook] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [q, setQ] = useState("");
  const own = boot?.categories.find((c) => c.id === field);
  const write = useWrite(own?.id);
  if (!notes || !boot || !books) return null;
  const mine = notes.filter((n) => inNotebook(n, field, books));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = mine.filter((n) => (kind === "all" || n.kind === kind) && (!book || n.book_id === book) && (!topic || n.topics.includes(topic)))
    .filter((n) => { const hay = [n.title, n.body, ...n.answers.flatMap((a) => a.values), ...n.topics].join(" ").toLowerCase(); return words.every((w) => hay.includes(w)); });
  const topics = [...new Set(mine.flatMap((n) => n.topics))].sort();
  return (
    <>
      <NotebookHead field={field} />
      {mine.length > 0 ? (
        <>
          <div className="chips" role="group" aria-label="Kind of note">
            {([["all", "All"], ["reading", "Reading notes"], ["free", "Free notes"], ["review", "Reviews"]] as const).map(([k, name]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{name}</button>)}
          </div>
          {mine.length > 5 && (
            <div className="bar">
              <input className="input" type="search" enterKeyHint="search" placeholder="Search notes" aria-label="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />
              <BookSelect label="Book" value={book} onChange={setBook} none="Any book" field={own?.id} />
              {topics.length > 0 && <select className="input" aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}><option value="">Any topic</option>{topics.map((t) => <option key={t}>{t}</option>)}</select>}
            </div>
          )}
          {shown.length ? <div className="slips">{shown.map((n) => <NoteSlip key={n.id} note={n} />)}</div> : <p>No note matches these filters.</p>}
        </>
      ) : (
        <div className="empty">
          <h2>{own?.question.trim() ? "What did this question teach me today?" : "What did you read today?"}</h2>
          <p>A reading note asks eight short questions, from what you read to one sentence worth remembering. Answer the ones that matter that day. Your ideas, questions and quotes are collected for you.</p>
          <p>Or write freely, about a book or about nothing in particular.</p>
        </div>
      )}
      <div className="page-foot"><button className="btn main" onClick={() => void write("reading")}>New reading note</button><button className="btn" onClick={() => void write("free")}>Write freely</button></div>
    </>
  );
}

/** The top of a notebook: whose it is, and four ways to look at it. */
export function NotebookHead({ field = "all" }: { field?: string }) {
  const boot = useBoot(), own = boot?.categories.find((c) => c.id === field), { search } = useShell();
  const at = `/notebook/in/${field}`, ideas = (view: string, short: string) => (field === "all" ? short : `${at}?view=${view}`);
  const fields = (boot?.categories ?? []).filter((c) => c.question.trim()), n = fields.findIndex((c) => c.id === field);
  return (
    <>
      <PageBar home="/notebook" title="Notebook"><button className="tool" onClick={search} aria-label="Search"><Icon name="search" /></button></PageBar>
      <header className="nb-head">
        {own && <NotebookCover field={own} numeral={n >= 0 ? roman(n) : undefined} pages={3} small />}
        <div><h1>{own?.name ?? (field === "loose" ? "Loose pages" : "All pages")}</h1>{own?.question && <p className="soft"><Link to={`/journey/${own.id}`}>{own.question}</Link></p>}{field === "loose" && <p className="soft">Open one and choose its notebook, and it moves there.</p>}</div>
      </header>
      {field !== "loose" && <Views label="Notebook" items={[[at, "Notes"], [ideas("questions", "/ideas"), "Questions"], [ideas("all", "/ideas?view=all"), "Ideas"], [ideas("map", "/ideas?view=map"), "Map"]]} />}
    </>
  );
}

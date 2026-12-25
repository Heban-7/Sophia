import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { inNotebook } from "../../../shared/journey.ts";
import type { Idea, Note } from "../../../shared/types.ts";
import { figureOf, Glyph, GLYPHS } from "../figures.tsx";
import { AddBook } from "../components/BookForms.tsx";
import { pageText, pointOut, Shelves } from "../components/Books.tsx";
import { AnswerBox, LightLine, progressOf } from "../components/Journey.tsx";
import { Scene, useFields } from "../components/Scene.tsx";
import { IdeaSlip, NoteSlip } from "../components/Slips.tsx";
import { PageBar } from "../components/ui.tsx";
import { useAct, useApi, useBoot, useSettings } from "../lib.ts";
import { tap } from "../phone.ts";
import { useWrite } from "./Notebook.tsx";

/** One field: its question, your answer, and the books that help you find a better one. */
export function FieldPage() {
  const { id = "" } = useParams();
  const fields = useFields(), boot = useBoot(), ideas = useApi<Idea[]>("/ideas").data, notes = useApi<Note[]>("/notes").data;
  const { world } = useSettings(), act = useAct(), go = useNavigate();
  const [adding, setAdding] = useState(false), write = useWrite(id);
  if (!fields || !boot) return null;
  const f = fields.find((x) => x.field.id === id);
  if (!f) return <><PageBar home="/journey" /><div className="empty"><h1>That field is not here</h1><p>It may have been deleted, or it has no question yet.</p><Link className="btn" to="/journey">All fields</Link></div></>;
  const next = fields[f.index + 1], figure = figureOf(f.field.figure);
  const book = f.books.find((b) => b.status === "reading") ?? f.books.find((b) => b.status === "want" || b.status === "paused");
  const pages = (notes ?? []).filter((n) => inNotebook(n, id, f.books)), thoughts = (ideas ?? []).filter((i) => inNotebook(i, id, f.books) && !i.note_id);
  const read = async () => {
    if (!boot.timer) await act("POST", "/timer", { book_id: book!.id });
    tap(true);
    void go("/read");
  };
  return (
    <div className="field-page">
      <PageBar home="/journey" title={f.field.name} />
      <Scene key={id} mode="field" at={f.index} />
      <div className="field-head">
        <p className="field-name">{world === "sky" ? <Glyph path={GLYPHS[figure.body.glyph]} size={19} /> : <span className="numeral">{f.numeral}</span>}{world === "sky" ? figure.body.name : world === "hall" ? figure.stone.name : f.field.name}</p>
        <h1>{f.field.question}</h1>
        {world === "hall" && <p className="soft">{figure.stone.why}</p>}
        {world === "sky" && <p className="soft">{figure.body.why}{figure.body.sign && ` In astrology it stands for ${figure.body.sign}.`}</p>}
      </div>
      <div className="field-light"><LightLine field={f} /><p className="soft small">{progressOf(f)}</p></div>

      <section className="section">
        <h2>My answer so far</h2>
        <AnswerBox key={id} field={id} question={f.field.question} />
      </section>

      <section className="section">
        <div className="section-head"><h2>Books</h2><button className="quiet" onClick={() => setAdding(true)}>Add books</button></div>
        {f.books.length ? <Shelves books={f.books} /> : <p className="soft">None yet. Add the first one you want to read for this question.</p>}
        {book && <button className="btn main big" style={{ marginTop: 18 }} onClick={() => void read().catch(() => {})}>{boot.timer ? "Back to the reading room" : `Read ${book.title}`}</button>}
        {book && !boot.timer && <p className="soft small" style={{ marginTop: 8 }}>{pageText(book)}</p>}
      </section>

      <section className="section">
        <div className="section-head"><h2>My notebook</h2><Link to={`/notebook/in/${id}`}>Open it</Link></div>
        {pages.length + thoughts.length > 0 ? <div className="slips">{pages.slice(0, 3).map((n) => <NoteSlip key={n.id} note={n} />)}{thoughts.slice(0, 3).map((i) => <IdeaSlip key={i.id} idea={i} />)}</div> : <p className="soft">Still empty. What you write about this question, and about its books, is kept here.</p>}
        <div className="page-foot"><button className="btn" onClick={() => void write("reading")}>New reading note</button><button className="btn" onClick={() => void write("free")}>Write freely</button></div>
      </section>

      <section className="section">
        <h2>What this field is about</h2>
        <p className="lede">{f.field.description}</p>
        {f.field.connection && <><h3 style={{ marginTop: 22 }}>Why it comes here</h3><p className="lede">{f.field.connection}</p></>}
      </section>

      {next && <Link className="next-field" to={`/journey/${next.field.id}`}><span className="soft">Next, {next.field.name}</span><strong>{next.field.question}</strong></Link>}
      {!next && <Link className="next-field" to="/journey"><span className="soft">The last of them</span><strong>What does it all add up to?</strong></Link>}
      {adding && <AddBook category={id} onClose={() => setAdding(false)} onAdded={pointOut} />}
    </div>
  );
}

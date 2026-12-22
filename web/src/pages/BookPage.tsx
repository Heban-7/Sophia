import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { formatDay, formatMinutes, formatTime } from "../../../shared/dates.ts";
import { RATING_KEYS, RATING_LABEL, STATUS_LABEL, type Book, type BookStatus, type Idea, type LinkedItem, type Note, type Reading, type Session } from "../../../shared/types.ts";
import { Cover, PageLine, pageText } from "../components/Books.tsx";
import { EditBook } from "../components/BookForms.tsx";
import { Connections, ConnectDialog } from "../components/Connect.tsx";
import { SessionDialog } from "../components/Sessions.tsx";
import { IdeaSlip, NoteSlip, QuickIdea } from "../components/Slips.tsx";
import { Confirm, Rating } from "../components/ui.tsx";
import { cloth, intOrNull, plural, useAct, useApi, useBooks, useBoot, useH24, useRemove, useReorder } from "../lib.ts";

interface Detail { book: Book; readings: Reading[]; sessions: Session[]; notes: Note[]; ideas: Idea[]; links: LinkedItem[] }

export function BookPage() {
  const { id = "" } = useParams();
  const { data, error } = useApi<Detail>(`/books/${id}`);
  const boot = useBoot();
  const act = useAct();
  const remove = useRemove();
  const go = useNavigate();
  const h24 = useH24();
  const books = useBooks();
  const reorder = useReorder();
  const [open, setOpen] = useState<"edit" | "log" | "delete" | "idea" | "connect" | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [allSessions, setAll] = useState(false);
  if (error) return <div className="empty"><h1>That book is not here</h1><p>It may have been deleted. Deleted books can be restored in <Link to="/settings/data">Settings</Link>.</p><Link className="btn" to="/library">Back to the library</Link></div>;
  if (!data || data.book.id !== id || !boot) return null;
  const { book, readings, sessions, notes, ideas, links } = data;
  const save = (p: object, done?: string) => void act("PATCH", `/books/${id}`, p, done).catch(() => {});
  const next = books?.filter((b) => b.status === "want").sort((a, b) => a.position - b.position)[0];
  const review = notes.find((n) => n.kind === "review");
  const rest = notes.filter((n) => n !== review);
  const write = async (kind: Note["kind"]) => {
    const n = await act<Note>("POST", "/notes", { kind, book_id: id, ...(kind === "reading" ? { to_page: book.current_page || null } : {}) });
    void go(`/notebook/${n.id}`);
  };
  const read = async () => {
    if (!boot.timer) await act("POST", "/timer", { book_id: id });
    void go("/read");
  };
  const isWeb = /^https?:\/\//i.test(book.link);
  const past = readings.filter((r) => r.finished_on);

  return (
    <>
      <div className="book-head">
        <div className="book-cover"><Cover book={book} /></div>
        <div className="stack" style={{ gap: 18 }}>
          <div>
            <h1>{book.title}</h1>
            {book.subtitle && <p className="serif subtitle">{book.subtitle}</p>}
            <p className="byline">{book.author}{book.year ? `, ${book.year}` : ""}</p>
          </div>
          <div className="row" style={{ gap: "6px 16px" }}>
            {boot.categories.filter((c) => book.category_ids.includes(c.id)).map((c) => <span key={c.id} className="row" style={{ gap: 7 }}><span className="swatch" style={cloth(c.color)} />{c.name}</span>)}
            {boot.collections.filter((c) => book.collection_ids.includes(c.id)).map((c) => <span key={c.id} className="soft">{c.name}</span>)}
            {book.topics.map((t) => <span key={t} className="topic">{t}</span>)}
          </div>
          {book.description && <p className="lede">{book.description}</p>}
          <div className="progress-box">
            <PageLine book={book} />
            <div className="row spread">
              <PageField book={book} onSave={(current_page) => save({ current_page }, "Page updated")} />
              <label className="row" style={{ gap: 8 }}>
                <span className="visually-hidden">Status</span>
                <select className="input" style={{ width: "auto" }} value={book.status} onChange={(e) => save({ status: e.target.value as BookStatus }, `Moved to ${STATUS_LABEL[e.target.value as BookStatus]}`)}>
                  {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
            </div>
          </div>
          <div className="row">
            {book.status !== "finished" && <button className="btn main" onClick={() => void read()}>{boot.timer ? "Back to the reading room" : "Start reading"}</button>}
            {book.status === "finished" && !review && <button className="btn main" onClick={() => void write("review")}>Write a review</button>}
            {book.total_pages !== null && book.current_page >= book.total_pages && book.status === "reading" && <button className="btn" onClick={() => save({ status: "finished" }, "Finished")}>I finished this book</button>}
            {book.status === "finished" && <button className="btn" onClick={() => save({ status: "reading" }, "Back to page one")}>Read it again</button>}
            {book.status === "want" && next && next.id !== id && <button className="btn" onClick={() => reorder(id, next.id, false, "It is first in line now")}>Read this next</button>}
            <button className="btn" onClick={() => setOpen("log")}>Log reading</button>
            <button className="btn" onClick={() => setOpen("edit")}>Edit</button>
            <button className="quiet soft" onClick={() => setOpen("delete")}>Delete</button>
          </div>
          <div className="soft small stack" style={{ gap: 4 }}>
            {book.link && <span>{isWeb ? <a href={book.link} target="_blank" rel="noreferrer">Open the book</a> : book.link}</span>}
            {book.started_on && !book.finished_on && <span>Started {formatDay(book.started_on, { year: true })}</span>}
            {past.map((r) => <span key={r.id}>{r.started_on ? `Read from ${formatDay(r.started_on, { year: true })} to ${formatDay(r.finished_on!, { year: true })}` : `Finished ${formatDay(r.finished_on!, { year: true })}`}</span>)}
          </div>
        </div>
      </div>

      {review && (
        <section className="section">
          <div className="section-head"><h2>My review</h2><Link to={`/notebook/${review.id}`}>Open the review</Link></div>
          <div className="review-box">
            <dl className="ratings">
              {RATING_KEYS.map((k) => (
                <div key={k}><dt>{RATING_LABEL[k]}</dt><dd><Rating label={RATING_LABEL[k]} value={review.ratings[k]} onChange={(v) => {
                  const { [k]: _, ...others } = review.ratings;
                  void act("PATCH", `/notes/${review.id}`, { ratings: v ? { ...others, [k]: v } : others }).catch(() => {});
                }} /></dd></div>
              ))}
            </dl>
            <div className="prose">{review.answers.filter((a) => a.values.some((v) => v.trim())).slice(0, 1).map((a) => <p key={a.id}>{a.values.filter(Boolean).join(" ")}</p>)}</div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Notes</h2>
          <div className="row wide"><button className="quiet" onClick={() => void write("reading")}>New reading note</button><button className="quiet" onClick={() => void write("free")}>Write freely</button></div>
        </div>
        {rest.length ? <div className="slips">{rest.map((n) => <NoteSlip key={n.id} note={n} hideBook />)}</div> : <p className="soft">Nothing yet. A reading note asks eight short questions, and you can skip any of them.</p>}
      </section>

      <section className="section">
        <div className="section-head"><h2>Ideas, questions and quotes</h2><button className="quiet" onClick={() => setOpen("idea")}>Add one</button></div>
        {ideas.length ? <div className="slips">{ideas.map((i) => <IdeaSlip key={i.id} idea={i} hideBook />)}</div> : <p className="soft">These gather here from your notes. You can also add one directly.</p>}
      </section>

      <section className="section">
        <div className="section-head"><h2>Connections</h2><button className="quiet" onClick={() => setOpen("connect")}>Connect this book</button></div>
        {links.length ? <Connections links={links} /> : <p className="soft">Link this book to another book, an idea, or a question you are following.</p>}
      </section>

      <section className="section">
        <div className="section-head"><h2>Reading sessions</h2>{sessions.length > 0 && <span className="soft">{formatMinutes(book.minutes_read)} over {plural(sessions.length, "session")}</span>}</div>
        {sessions.length ? (
          <ul className="lines">
            {(allSessions ? sessions : sessions.slice(0, 6)).map((s) => (
              <li key={s.id}>
                <span>{formatDay(s.date, { weekday: true })}{s.start_minute !== null && <span className="soft">, {formatTime(s.start_minute, h24)}</span>}</span>
                <span className="soft">{formatMinutes(s.minutes)}{s.to_page !== null && `, pages ${s.from_page ?? 0} to ${s.to_page}`}</span>
                <span className="grow">{s.remark}</span>
                <button className="quiet soft small" onClick={() => setSession(s)}>Edit<span className="visually-hidden"> session on {formatDay(s.date)}</span></button>
              </li>
            ))}
          </ul>
        ) : <p className="soft">{pageText(book)}. Time you spend in the reading room is written down here.</p>}
        {sessions.length > 6 && !allSessions && <button className="quiet" style={{ marginTop: 10 }} onClick={() => setAll(true)}>Show all {sessions.length} sessions</button>}
      </section>

      {open === "edit" && <EditBook book={book} onClose={() => setOpen(null)} />}
      {open === "log" && <SessionDialog start={{ book_id: id }} onClose={() => setOpen(null)} />}
      {open === "idea" && <QuickIdea bookId={id} page={book.current_page || null} onClose={() => setOpen(null)} />}
      {open === "connect" && <ConnectDialog from={{ type: "book", id, label: book.title, kind: "book" }} onClose={() => setOpen(null)} />}
      {session && <SessionDialog session={session} onClose={() => setSession(null)} />}
      {open === "delete" && (
        <Confirm title={`Delete ${book.title}?`} action="Delete book" onClose={() => setOpen(null)} onYes={() => void remove("books", id, `Deleted ${book.title}`).then(() => go("/library"), () => {})}>
          <p>Its notes, ideas and reading time stay. You can restore the book from Settings.</p>
        </Confirm>
      )}
    </>
  );
}

function PageField({ book, onSave }: { book: Book; onSave: (page: number) => void }) {
  const [value, setValue] = useState<string | null>(null);
  if (value === null) return <button className="quiet page-now" onClick={() => setValue(String(book.current_page))}>{pageText(book)}<span className="visually-hidden">. Change page</span></button>;
  return (
    <form className="row" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); const n = intOrNull(value); if (n !== null) onSave(n); setValue(null); }}>
      <label htmlFor="page-now">Page</label>
      <input id="page-now" className="input" style={{ width: 84 }} inputMode="numeric" value={value} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setValue(null); }} />
      <button className="btn small">Save</button>
    </form>
  );
}

import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { formatDay, formatMinutes, formatTime } from "../../../shared/dates.ts";
import { RATING_KEYS, RATING_LABEL, STATUS_LABEL, type Book, type BookStatus, type Idea, type LinkedItem, type Note, type Reading, type Session } from "../../../shared/types.ts";
import { Cover, PageLine, pageText } from "../components/Books.tsx";
import { EditBook } from "../components/BookForms.tsx";
import { Connections, ConnectSheet } from "../components/Connect.tsx";
import { SessionSheet } from "../components/Sessions.tsx";
import { IdeaSlip, NoteSlip, QuickIdea } from "../components/Slips.tsx";
import { Icon } from "../components/Icon.tsx";
import { Actions, Confirm, PageBar, Rating, useBack } from "../components/ui.tsx";
import { tap } from "../phone.ts";
import { cloth, intOrNull, plural, useAct, useApi, useBooks, useBoot, useH24, useRemove, useReorder } from "../lib.ts";

interface Detail { book: Book; readings: Reading[]; sessions: Session[]; notes: Note[]; ideas: Idea[]; links: LinkedItem[] }

export function BookPage() {
  const { id = "" } = useParams();
  const { data, error } = useApi<Detail>(`/books/${id}`);
  const boot = useBoot();
  const act = useAct();
  const remove = useRemove();
  const go = useNavigate();
  const back = useBack("/library");
  const h24 = useH24();
  const books = useBooks();
  const reorder = useReorder();
  const [open, setOpen] = useState<"edit" | "log" | "delete" | "idea" | "connect" | "more" | null>(null);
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
    tap(true);
    void go("/read");
  };
  const isWeb = /^https?:\/\//i.test(book.link);
  const past = readings.filter((r) => r.finished_on);

  return (
    <>
      <PageBar home="/library"><button className="tool" onClick={() => setOpen("edit")} aria-label="Edit"><Icon name="edit" /></button><button className="tool" onClick={() => setOpen("more")} aria-label="More"><Icon name="more" /></button></PageBar>
      <div className="book-head">
        <div className="book-cover"><Cover book={book} /></div>
        <div>
          <h1>{book.title}</h1>
          {book.subtitle && <p className="serif subtitle">{book.subtitle}</p>}
          <p className="byline">{book.author}{book.year ? `, ${book.year}` : ""}</p>
        </div>
      </div>
      <div className="book-now">
        <PageLine book={book} />
        <div className="row spread">
          <PageField book={book} onSave={(current_page) => save({ current_page }, "Page updated")} />
          <select className="input" aria-label="Status" style={{ width: "auto" }} value={book.status} onChange={(e) => save({ status: e.target.value as BookStatus }, `Moved to ${STATUS_LABEL[e.target.value as BookStatus]}`)}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {book.status !== "finished" && <button className="btn main big" onClick={() => void read().catch(() => {})}>{boot.timer ? "Back to the reading room" : "Start reading"}</button>}
        {book.status === "finished" && !review && <button className="btn main big" onClick={() => void write("review")}>Write a review</button>}
        {book.total_pages !== null && book.current_page >= book.total_pages && book.status === "reading" && <button className="btn" onClick={() => save({ status: "finished" }, "Finished")}>I finished this book</button>}
        {book.status === "want" && next && next.id !== id && <button className="btn" onClick={() => reorder(id, next.id, false, "It is first in line now")}>Read this next</button>}
      </div>
      <div className="stack about">
        {book.description && <p className="lede">{book.description}</p>}
        <div className="row" style={{ gap: "8px 14px" }}>
          {boot.categories.filter((c) => book.category_ids.includes(c.id)).map((c) => <span key={c.id} className="row" style={{ gap: 7 }}><span className="swatch" style={cloth(c.color)} />{c.name}</span>)}
          {boot.collections.filter((c) => book.collection_ids.includes(c.id)).map((c) => <span key={c.id} className="soft">{c.name}</span>)}
          {book.topics.map((t) => <span key={t} className="topic">{t}</span>)}
        </div>
        {book.link && <p>{isWeb ? <a href={book.link} target="_blank" rel="noreferrer">Open the book</a> : book.link}</p>}
        {book.started_on && !book.finished_on && <p className="soft small">Started {formatDay(book.started_on, { year: true })}</p>}
        {past.map((r) => <p key={r.id} className="soft small">{r.started_on ? `Read from ${formatDay(r.started_on, { year: true })} to ${formatDay(r.finished_on!, { year: true })}` : `Finished ${formatDay(r.finished_on!, { year: true })}`}</p>)}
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
        <h2>Notes</h2>
        {rest.length ? <div className="slips">{rest.map((n) => <NoteSlip key={n.id} note={n} hideBook />)}</div> : <p className="soft">Nothing yet. A reading note asks eight short questions, and you can skip any of them.</p>}
        <div className="row pair"><button className="btn" onClick={() => void write("reading")}>New reading note</button><button className="btn" onClick={() => void write("free")}>Write freely</button></div>
      </section>

      <section className="section">
        <div className="section-head"><h2>Ideas and quotes</h2><button className="quiet" onClick={() => setOpen("idea")}>Add one</button></div>
        {ideas.length ? <div className="slips">{ideas.map((i) => <IdeaSlip key={i.id} idea={i} hideBook />)}</div> : <p className="soft">These gather here from your notes. You can also add one directly.</p>}
      </section>

      <section className="section">
        <div className="section-head"><h2>Connections</h2><button className="quiet" onClick={() => setOpen("connect")}>Connect<span className="visually-hidden"> this book</span></button></div>
        {links.length ? <Connections links={links} /> : <p className="soft">Link this book to another book, an idea, or a question you are following.</p>}
      </section>

      <section className="section">
        <div className="section-head"><h2>Reading sessions</h2><button className="quiet" onClick={() => setOpen("log")}>Log reading</button></div>
        {sessions.length > 0 && <p className="soft">{formatMinutes(book.minutes_read)} over {plural(sessions.length, "session")}</p>}
        {sessions.length ? (
          <ul className="lines">
            {(allSessions ? sessions : sessions.slice(0, 6)).map((s) => (
              <li key={s.id}>
                <span className="grow">{formatDay(s.date, { weekday: true })}{s.start_minute !== null && <span className="soft">, {formatTime(s.start_minute, h24)}</span>}<span className="soft small">{formatMinutes(s.minutes)}{s.to_page !== null && `, pages ${s.from_page ?? 0} to ${s.to_page}`}</span>{s.remark && <span className="small">{s.remark}</span>}</span>
                <button className="quiet soft small" onClick={() => setSession(s)}>Edit<span className="visually-hidden"> session on {formatDay(s.date)}</span></button>
              </li>
            ))}
          </ul>
        ) : <p className="soft">{pageText(book)}. Time you spend in the reading room is written down here.</p>}
        {sessions.length > 6 && !allSessions && <button className="quiet" style={{ marginTop: 10 }} onClick={() => setAll(true)}>Show all {sessions.length} sessions</button>}
      </section>

      {open === "more" && (
        <Actions
          title={book.title} onClose={() => setOpen(null)}
          items={[
            ["edit", "Edit the book", () => setOpen("edit")],
            ["plan", "Log reading I did earlier", () => setOpen("log")],
            book.status === "finished" && ["read", "Read it again", () => save({ status: "reading" }, "Back to page one")],
            ["close", "Delete book", () => setOpen("delete")],
          ]}
        />
      )}
      {open === "edit" && <EditBook book={book} onClose={() => setOpen(null)} />}
      {open === "log" && <SessionSheet start={{ book_id: id }} onClose={() => setOpen(null)} />}
      {open === "idea" && <QuickIdea bookId={id} page={book.current_page || null} onClose={() => setOpen(null)} />}
      {open === "connect" && <ConnectSheet from={{ type: "book", id, label: book.title, kind: "book" }} onClose={() => setOpen(null)} />}
      {session && <SessionSheet session={session} onClose={() => setSession(null)} />}
      {open === "delete" && (
        <Confirm title={`Delete ${book.title}?`} action="Delete book" onClose={() => setOpen(null)} onYes={() => void remove("books", id, `Deleted ${book.title}`).then(back, () => {})}>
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
      <button className="btn">Save</button>
    </form>
  );
}

import { Fragment, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { formatDay, today } from "../../../shared/dates.ts";
import type { Book, HomeSection, Idea, Note, Stats } from "../../../shared/types.ts";
import { BookTile, Cover, PageLine, pageText, Shelf } from "../components/Books.tsx";
import { GoalLine, NextSession, useWeek, WeekStrip } from "../components/Plan.tsx";
import { NoteSlip } from "../components/Slips.tsx";
import { hash, plural, useAct, useApi, useBooks, useBoot } from "../lib.ts";

const partOfDay = (h: number) => (h < 5 ? "night" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening");

/** Finished, then open, then waiting: colour runs out along the shelf where your reading has got to. */
export function shelfOrder(books: Book[]): Book[] {
  const rank = { finished: 0, reading: 1, paused: 2, want: 3, set_aside: 4 };
  return books
    .filter((b) => b.status !== "set_aside")
    .sort((a, b) => rank[a.status] - rank[b.status] || (a.finished_on ?? "").localeCompare(b.finished_on ?? "") || a.position - b.position);
}

const HALF = new Set<HomeSection>(["week", "goals", "line", "questions"]);
/** Two narrow sections share a row, so the next narrow one moves up beside a lone one. One with no partner takes the row. */
function paired(ids: HomeSection[]): { id: HomeSection; alone: boolean }[] {
  const left = [...ids];
  const out: { id: HomeSection; alone: boolean }[] = [];
  while (left.length) {
    const id = left.shift()!;
    const mate = HALF.has(id) ? left.findIndex((x) => HALF.has(x)) : -1;
    out.push({ id, alone: HALF.has(id) && mate < 0 });
    if (mate >= 0) out.push({ id: left.splice(mate, 1)[0], alone: false });
  }
  return out;
}

export function Home() {
  const boot = useBoot();
  const books = useBooks();
  const notes = useApi<Note[]>("/notes").data;
  const ideas = useApi<Idea[]>("/ideas").data;
  const stats = useApi<Stats>("/stats").data;
  const { plan, days } = useWeek();
  const act = useAct();
  const go = useNavigate();
  if (!boot || !books || !notes || !ideas || !stats || !plan) return null;
  const { settings: s, timer } = boot;

  const open = books.filter((b) => b.status === "reading").sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const current = open.find((b) => b.id === timer?.book_id) ?? open[0];
  const waiting = books.filter((b) => b.status === "want").sort((a, b) => a.position - b.position);
  const start = async (book: Book) => {
    if (!timer) await act("POST", "/timer", { book_id: book.id, planned_key: plan.next?.state === "now" ? plan.next.key : null });
    void go("/read");
  };

  const left = current?.total_pages ? current.total_pages - current.current_page : null;
  const sittings = left && stats.minutes_per_page && stats.average_session ? Math.ceil((left * stats.minutes_per_page) / stats.average_session) : null;
  const quotes = ideas.filter((i) => i.kind === "quote");
  const pool = quotes.length ? quotes : ideas.filter((i) => i.kind === "idea");
  const line = pool[hash(today()) % (pool.length || 1)];
  const lineBook = books.find((b) => b.id === line?.book_id);
  const questions = ideas.filter((i) => i.kind === "question" && i.status !== "settled");

  const hero = (book: Book, reading: boolean) => (
    <section className="hero" aria-label={reading ? "Current book" : "First book in the plan"}>
      <Link to={`/library/${book.id}`} className="hero-cover"><span className="visually-hidden">{book.title}</span><Cover book={book} /></Link>
      <div className="stack" style={{ gap: 20 }}>
        <div>
          {!reading && <p className="soft">Nothing is open yet. Your plan starts with</p>}
          <h2 className="title"><Link to={`/library/${book.id}`}>{book.title}</Link></h2>
          <p className="byline">{book.author}</p>
        </div>
        {reading && (
          <div className="stack" style={{ gap: 12, maxWidth: 460 }}>
            <PageLine book={book} />
            <p className="soft">{pageText(book)}{sittings && `. About ${plural(sittings, "more sitting")} at your pace`}</p>
          </div>
        )}
        <div className="row">
          <button className="btn main" onClick={() => void start(book)}>{timer ? "Back to the reading room" : reading ? "Start reading" : "Open this book"}</button>
          {!reading && <Link className="btn" to="/library">Choose another</Link>}
        </div>
        <p><NextSession next={plan.next} pauses={plan.pauses} /></p>
        {open.length > 1 && <p className="soft">Also open: {open.filter((b) => b !== current).map((b, i) => <Fragment key={b.id}>{i > 0 && ", "}<Link to={`/library/${b.id}`}>{b.title}</Link></Fragment>)}</p>}
      </div>
    </section>
  );

  const sections: Record<HomeSection, ReactNode> = {
    current: current ? hero(current, true) : waiting[0] ? hero(waiting[0], false) : (
      <div className="empty"><h2>Your library is empty</h2><p>Add the first book you want to read.</p><Link className="btn main" to="/library">Go to the library</Link></div>
    ),
    shelf: books.length > 0 && <section className="section" aria-label="My shelf"><Shelf books={shelfOrder(books)} /></section>,
    week: <section className="section half"><div className="section-head"><h2>This week</h2><Link to="/plan">Open the plan</Link></div><WeekStrip plan={plan} days={days} /></section>,
    goals: stats.goals.length > 0 && <section className="section half"><div className="section-head"><h2>Goals</h2><Link to="/plan#goals">Change</Link></div><div className="stack">{stats.goals.map((g) => <GoalLine key={g.id} goal={g} />)}</div></section>,
    line: line && (
      <section className="section half" aria-label="A line to remember">
        <Link to={`/ideas/${line.id}`} className="line-today"><blockquote>{line.text}</blockquote>{lineBook && <p className="soft">{lineBook.title}{line.page ? `, page ${line.page}` : ""}</p>}</Link>
      </section>
    ),
    notes: notes.length > 0 && <section className="section"><div className="section-head"><h2>Recent notes</h2><Link to="/notebook">All notes</Link></div><div className="slips">{notes.slice(0, 3).map((n) => <NoteSlip key={n.id} note={n} />)}</div></section>,
    waiting: waiting.length > (current ? 0 : 1) && <section className="section"><div className="section-head"><h2>Waiting to be read</h2><Link to="/library">All books</Link></div><div className="covers few">{waiting.filter((b) => current || b !== waiting[0]).slice(0, 6).map((b) => <BookTile key={b.id} book={b} />)}</div></section>,
    recent: books.length > 0 && <section className="section"><div className="section-head"><h2>Recently added</h2></div><div className="covers few">{[...books].sort((a, b) => b.added_at.localeCompare(a.added_at)).slice(0, 6).map((b) => <BookTile key={b.id} book={b} />)}</div></section>,
    questions: questions.length > 0 && (
      <section className="section half">
        <div className="section-head"><h2>Questions I am following</h2><Link to="/ideas">All questions</Link></div>
        <ul className="lines">{questions.slice(0, 4).map((i) => <li key={i.id}><Link className="serif grow" to={`/ideas/${i.id}`}>{i.text}</Link>{i.link_count > 0 && <span className="soft small">{plural(i.link_count, "connection")}</span>}</li>)}</ul>
      </section>
    ),
  };

  return (
    <div className="home">
      <h1 className="greeting">Good {partOfDay(new Date().getHours()).replace("night", "evening")}{s.reader_name && `, ${s.reader_name}`}. <span className="soft">It is {formatDay(today(), { weekday: true })}.</span></h1>
      {paired(s.home.filter((h) => h.on && sections[h.id]).map((h) => h.id)).map(({ id, alone }) => (alone ? <div key={id} className="alone">{sections[id]}</div> : <Fragment key={id}>{sections[id]}</Fragment>))}
    </div>
  );
}

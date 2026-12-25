import { Fragment, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { formatDay, today } from "../../../shared/dates.ts";
import type { Book, HomeSection, Idea, Note, Stats } from "../../../shared/types.ts";
import { BookTile, Cover, PageLine, pageText, Shelf } from "../components/Books.tsx";
import { Icon } from "../components/Icon.tsx";
import { JourneyHero, WorldSwitch } from "../components/Journey.tsx";
import { GoalLine, NextSession, useWeek, WeekStrip } from "../components/Plan.tsx";
import { NoteSlip } from "../components/Slips.tsx";
import { PlaceHead } from "../components/ui.tsx";
import { hash, plural, useAct, useApi, useBooks, useBoot, usePictureOnTop, useRest } from "../lib.ts";
import { tap } from "../phone.ts";

const partOfDay = (h: number) => (h < 5 ? "evening" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening");

/** Finished, then open, then waiting: colour runs out along the shelf where your reading has got to. */
export function shelfOrder(books: Book[]): Book[] {
  const rank = { finished: 0, reading: 1, paused: 2, want: 3, set_aside: 4 };
  return books
    .filter((b) => b.status !== "set_aside")
    .sort((a, b) => rank[a.status] - rank[b.status] || (a.finished_on ?? "").localeCompare(b.finished_on ?? "") || a.position - b.position);
}

export function Today() {
  const boot = useBoot();
  const books = useBooks();
  const notes = useApi<Note[]>("/notes").data;
  const ideas = useApi<Idea[]>("/ideas").data;
  const stats = useApi<Stats>("/stats").data;
  const { plan, days } = useWeek();
  const act = useAct(), rest = useRest();
  const go = useNavigate();
  usePictureOnTop(() => document.querySelector(".today.over .scene"), Boolean(boot));
  if (!boot || !books || !notes || !ideas || !stats || !plan) return null;
  const { settings: s, timer } = boot;

  const open = books.filter((b) => b.status === "reading").sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  // What you are reading at this moment comes first, even before its first session is saved.
  const current = books.find((b) => b.id === timer?.book_id) ?? open[0];
  const waiting = books.filter((b) => b.status === "want").sort((a, b) => a.position - b.position);
  const start = async (book: Book) => {
    if (!timer) await act("POST", "/timer", { book_id: book.id, planned_key: plan.next?.state === "now" ? plan.next.key : null });
    tap(true);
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
      <Link to={`/library/${book.id}`} className="hero-book">
        <div className="hero-cover"><Cover book={book} /></div>
        <div>
          {!reading && <p className="soft">Your plan starts with</p>}
          <h2>{book.title}</h2>
          <p className="byline">{book.author}</p>
          {reading && <p className="soft small">{pageText(book)}{sittings && `. About ${plural(sittings, "more sitting")} at your pace`}</p>}
        </div>
      </Link>
      {reading && <PageLine book={book} />}
      <button className="btn main big" onClick={() => void start(book).catch(() => {})}>{timer ? "Back to the reading room" : reading ? "Start reading" : "Open this book"}</button>
      <p className="next"><NextSession next={plan.next} pauses={plan.pauses} /></p>
      {open.length > 1 && <p className="soft">Also open: {open.filter((b) => b !== current).map((b, i) => <Fragment key={b.id}>{i > 0 && ", "}<Link to={`/library/${b.id}`}>{b.title}</Link></Fragment>)}</p>}
    </section>
  );
  const row = (list: Book[]) => <div className="covers-row">{list.slice(0, 10).map((b) => <BookTile key={b.id} book={b} />)}</div>;

  const sections: Record<HomeSection, ReactNode> = {
    journey: <JourneyHero />,
    current: current ? hero(current, true) : waiting[0] ? hero(waiting[0], false) : (
      <div className="empty"><h2>Your library is empty</h2><p>Add the first book you want to read.</p><Link className="btn main" to="/library">Go to the library</Link></div>
    ),
    shelf: books.length > 0 && <section className="section" aria-label="My shelf"><Shelf books={shelfOrder(books)} /></section>,
    week: <section className="section"><div className="section-head"><h2>This week</h2><Link to="/plan">Open the plan</Link></div><WeekStrip plan={plan} days={days} /></section>,
    goals: stats.goals.length > 0 && <section className="section"><div className="section-head"><h2>Goals</h2><Link to="/plan#goals">Change</Link></div><div className="stack">{stats.goals.map((g) => <GoalLine key={g.id} goal={g} />)}</div></section>,
    line: line && (
      <section className="section" aria-label="A line to remember">
        <Link to={`/ideas/${line.id}`} className="line-today"><blockquote>{line.text}</blockquote>{lineBook && <p className="soft">{lineBook.title}{line.page ? `, page ${line.page}` : ""}</p>}</Link>
      </section>
    ),
    notes: notes.length > 0 && <section className="section"><div className="section-head"><h2>Recent notes</h2><Link to="/notebook/in/all">All notes</Link></div><div className="slips">{notes.slice(0, 3).map((n) => <NoteSlip key={n.id} note={n} />)}</div></section>,
    waiting: waiting.length > (current ? 0 : 1) && <section className="section"><div className="section-head"><h2>Waiting to be read</h2><Link to="/library">All books</Link></div>{row(waiting.filter((b) => current || b !== waiting[0]))}</section>,
    recent: books.length > 0 && <section className="section"><div className="section-head"><h2>Recently added</h2></div>{row([...books].sort((a, b) => b.added_at.localeCompare(a.added_at)))}</section>,
    questions: questions.length > 0 && (
      <section className="section">
        <div className="section-head"><h2>Questions I am following</h2><Link to="/ideas">All<span className="visually-hidden"> questions</span></Link></div>
        <ul className="lines">{questions.slice(0, 4).map((i) => <li key={i.id}><Link className="serif grow" to={`/ideas/${i.id}`}>{i.text}{i.link_count > 0 && <span className="soft small">{plural(i.link_count, "connection")}</span>}</Link></li>)}</ul>
      </section>
    ),
  };

  const first = s.home.find((h) => h.on && sections[h.id])?.id;
  return (
    <div className={first === "journey" && s.world !== "plain" ? "today over" : "today"}>
      <PlaceHead title={`Good ${partOfDay(new Date().getHours())}${s.reader_name ? `, ${s.reader_name}` : ""}`} below={formatDay(today(), { weekday: true })}>
        <Link className="tool" to="/" aria-label="Home page"><Icon name="home" /></Link>
        <WorldSwitch />
        <Link className="tool" to="/settings" aria-label="Settings"><Icon name="settings" /></Link>
      </PlaceHead>
      {s.home.filter((h) => h.on && sections[h.id]).slice(0, rest ? undefined : 2).map((h) => <Fragment key={h.id}>{sections[h.id]}</Fragment>)}
    </div>
  );
}

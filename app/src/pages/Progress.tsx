import { useState } from "react";
import { Link } from "react-router";
import { formatDay, formatMinutes, today } from "../../../shared/dates.ts";
import type { Book, Stats, WeekStat } from "../../../shared/types.ts";
import { Shelf } from "../components/Books.tsx";
import { GoalLine, PlanViews } from "../components/Plan.tsx";
import { PlaceHead } from "../components/ui.tsx";
import { plural, useApi, useBooks } from "../lib.ts";

export function Progress() {
  const stats = useApi<Stats>("/stats").data;
  const books = useBooks();
  if (!stats || !books) return null;
  const years = [...new Set(stats.finished.map((f) => f.finished_on.slice(0, 4)))].sort().reverse();
  const shelf = (y: string) => stats.finished.filter((f) => f.finished_on.startsWith(y)).map((f) => books.find((b) => b.id === f.book_id)).filter((b): b is Book => Boolean(b)).filter((b, i, all) => all.indexOf(b) === i);
  const open = books.filter((b) => b.status === "reading");
  const year = today().slice(0, 4);
  const parts = [stats.pages_this_year > 0 && plural(stats.pages_this_year, "page"), stats.finished_this_year > 0 && `${plural(stats.finished_this_year, "book")} finished`].filter(Boolean);
  return (
    <>
      <PlaceHead title="Plan" /><PlanViews />
      {stats.total_minutes === 0 && !stats.finished.length ? (
        <div className="empty"><h2>Your reading life starts here</h2><p>After your first session this page shows your weeks, your pace and the books you finish.</p><Link className="btn main" to="/today">Go to your book</Link></div>
      ) : (
        <>
          <p className="summary">In {year} you have read for <strong>{formatMinutes(stats.minutes_this_year)}</strong>{parts.length > 0 && <>: {parts.join(", ")}</>}.</p>
          <dl className="facts">
            <div><dt>Weeks in a row</dt><dd>{stats.week_run}</dd><dd className="soft">Any reading counts. Paused weeks are stepped over.</dd></div>
            <div><dt>Planned sessions kept</dt><dd>{stats.due ? `${stats.kept} of ${stats.due}` : "None due"}</dd><dd className="soft">In the last four weeks.</dd></div>
            <div><dt>This month</dt><dd>{formatMinutes(stats.minutes_this_month)}</dd><dd className="soft">{plural(stats.pages_this_month, "page")}</dd></div>
            {stats.minutes_per_page !== null && <div><dt>Your pace</dt><dd>{Math.round(60 / stats.minutes_per_page)} pages</dd><dd className="soft">An hour, on average.</dd></div>}
          </dl>
          <section className="section"><WeeksChart weeks={stats.weeks} /></section>
        </>
      )}
      {open.length > 0 && <section className="section"><h2 style={{ marginBottom: 4 }}>Open now</h2><Shelf books={open} /></section>}
      {years.map((y) => <section className="section" key={y}><div className="section-head" style={{ marginBottom: 4 }}><h2>Finished in {y}</h2><span className="soft">{plural(shelf(y).length, "book")}</span></div><Shelf books={shelf(y)} /></section>)}
      {stats.goals.length > 0 && <section className="section"><div className="section-head"><h2>Goals</h2><Link to="/plan#goals">Change</Link></div><div className="stack" style={{ gap: 20 }}>{stats.goals.map((g) => <GoalLine key={g.id} goal={g} />)}</div></section>}
    </>
  );
}

function WeeksChart({ weeks }: { weeks: WeekStat[] }) {
  const [table, setTable] = useState(false);
  const [over, setOver] = useState<number | null>(null);
  const most = Math.max(60, ...weeks.map((w) => Math.max(w.planned, w.read)));
  const step = most <= 180 ? 60 : most <= 360 ? 120 : most <= 720 ? 180 : 360;
  const top = Math.ceil(most / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const H = 210;
  const y = (m: number) => H - (m / top) * H;
  const name = (w: WeekStat, i: number) => (i === weeks.length - 1 ? "This week" : `Week of ${formatDay(w.week)}`);
  return (
    <figure>
      <div className="section-head"><h2>The last twelve weeks</h2><button className="quiet soft small" onClick={() => setTable(!table)}>{table ? "Show as a chart" : "Show as a table"}</button></div>
      {table ? (
        <div className="scroll-x"><table className="table"><thead><tr><th>Week</th><th className="right">Read</th><th className="right">Planned</th><th className="right">Pages</th></tr></thead><tbody>{weeks.map((w, i) => <tr key={w.week}><td>{name(w, i)}</td><td className="right num">{formatMinutes(w.read)}</td><td className="right num">{w.paused ? "Paused" : formatMinutes(w.planned)}</td><td className="right num">{w.pages}</td></tr>)}</tbody></table></div>
      ) : (
        <>
          <div className="chart" onMouseLeave={() => setOver(null)}>
            <div className="chart-axis" style={{ height: H }} aria-hidden="true">{ticks.map((t) => <span key={t} style={{ top: y(t) }}>{t / 60} h</span>)}</div>
            <div className="chart-plot" style={{ height: H }}>
              {ticks.map((t) => <i key={t} style={{ top: y(t) }} />)}
              {weeks.map((w, i) => (
                <div key={w.week} className="chart-slot" tabIndex={0} role="img" aria-label={`${name(w, i)}: ${formatMinutes(w.read)} read, ${formatMinutes(w.planned)} planned`} onMouseEnter={() => setOver(i)} onFocus={() => setOver(i)} onBlur={() => setOver(null)}>
                  {w.planned > 0 && <span className="planned" style={{ height: H - y(w.planned) }} />}
                  {w.read > 0 && <span className="read" style={{ height: Math.max(3, H - y(w.read)) }} />}
                  {over === i && <div className={`tip ${i > weeks.length / 2 ? "left" : ""}`}><strong>{name(w, i)}</strong><span>{formatMinutes(w.read)} read</span><span>{w.paused ? "Paused" : `${formatMinutes(w.planned)} planned`}</span>{w.pages > 0 && <span>{plural(w.pages, "page")}</span>}</div>}
                </div>
              ))}
            </div>
            <div className="chart-x" aria-hidden="true">{weeks.map((w, i) => <span key={w.week}>{i === weeks.length - 1 ? "Now" : i % 3 === 2 ? formatDay(w.week).replace(/(\w{3})\w*$/, "$1") : ""}</span>)}</div>
          </div>
          <figcaption className="legend small soft"><span className="key planned" /> Planned <span className="key read" /> Read</figcaption>
        </>
      )}
    </figure>
  );
}

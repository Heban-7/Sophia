import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { formatMinutes, minuteNow, toDay } from "../../../shared/dates.ts";
import type { Occurrence } from "../../../shared/types.ts";
import { Cover, pageText } from "../components/Books.tsx";
import { SessionDialog } from "../components/Sessions.tsx";
import { IdeaFields } from "../components/Slips.tsx";
import { useWeek } from "../components/Plan.tsx";
import { useAct, useBooks, useBoot, useSettings } from "../lib.ts";

/** The start time is kept by the server, so a refresh, a crash or a restart does not lose the session. */
export function useElapsed() {
  const timer = useBoot()?.timer ?? null;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!timer || timer.paused_at) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    return () => clearInterval(t);
  }, [timer]);
  const ms = timer ? Math.max(0, (timer.paused_at ?? now) - timer.started_at - timer.paused_ms) : 0;
  return { timer, ms, minutes: Math.floor(ms / 60_000), paused: Boolean(timer?.paused_at) };
}

export function ReadingRoom() {
  const { timer, ms, minutes, paused } = useElapsed();
  const [ending, setEnding] = useState(false);
  const [jotting, setJotting] = useState(false);
  const s = useSettings();
  const books = useBooks();
  const { plan } = useWeek();
  const act = useAct();
  const go = useNavigate();
  const book = books?.find((b) => b.id === timer?.book_id);
  const planned: Occurrence | undefined = plan?.occurrences.find((o) => (timer?.planned_key ? o.key === timer.planned_key : o.state === "now"));
  const goal = planned?.minutes ?? 60;

  if (!timer) {
    return (
      <main className="room" data-theme={s.night_theme}>
        <div className="empty" style={{ margin: "auto" }}>
          <h1>The room is quiet</h1>
          <p>No reading session is running.</p>
          <Link className="btn main" to="/">Go home</Link>
        </div>
      </main>
    );
  }
  const started = new Date(timer.started_at);
  const clear = async () => { await act("DELETE", "/timer"); void go(book ? `/library/${book.id}` : "/"); };
  return (
    <main className="room" data-theme={s.night_theme}>
      <div className="room-ribbon" style={{ height: `${10 + Math.min(1, ms / 60_000 / goal) * 62}vh` }} aria-hidden="true" />
      <header><Link className="quiet soft" to="/">Leave the room, keep the time running</Link></header>
      <div className="room-body">
        {book && <div className="room-cover"><Cover book={book} /></div>}
        <div className="stack" style={{ gap: 22 }}>
          <div>
            <h1>{book?.title ?? "Reading"}</h1>
            {book && <p className="soft">{pageText(book)}</p>}
          </div>
          <p className="clock" role="timer" aria-label={`${minutes} minutes`}>
            {minutes}<span>min</span>
          </p>
          <p className="soft">{paused ? "Paused." : minutes >= 300 ? "This has been running for a long time. You can correct the minutes when you finish." : planned ? `${formatMinutes(planned.minutes)} planned. The ribbon reaches the bottom when they are done.` : "The ribbon grows as you read."}</p>
          <div className="row">
            <button className="btn main" onClick={() => setEnding(true)}>Finish reading</button>
            <button className="btn" onClick={() => void act("PATCH", "/timer", { action: paused ? "resume" : "pause" }).catch(() => {})}>{paused ? "Resume" : "Pause"}</button>
            <button className="btn" aria-expanded={jotting} onClick={() => setJotting(!jotting)}>Keep a thought</button>
          </div>
          {jotting && <div className="jot"><IdeaFields bookId={timer.book_id} fixedBook page={book?.current_page || null} /></div>}
          <div><button className="quiet soft small" onClick={() => void clear().catch(() => {})}>Stop without saving</button></div>
        </div>
      </div>
      {ending && (
        <SessionDialog
          timed onClose={() => setEnding(false)}
          start={{ book_id: timer.book_id, date: toDay(started), start_minute: minuteNow(started), minutes: Math.max(1, Math.round(ms / 60_000)), from_page: timer.from_page, planned_key: timer.planned_key ?? planned?.key ?? null }}
          onSaved={async () => { await act("DELETE", "/timer"); void go(book ? `/library/${book.id}` : "/"); }}
        />
      )}
    </main>
  );
}

import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { formatMinutes, minuteNow, toDay } from "../../../shared/dates.ts";
import type { Occurrence } from "../../../shared/types.ts";
import { Cover, pageText } from "../components/Books.tsx";
import { SessionSheet } from "../components/Sessions.tsx";
import { Icon } from "../components/Icon.tsx";
import { QuickIdea } from "../components/Slips.tsx";
import { useBack } from "../components/ui.tsx";
import { useWeek } from "../components/Plan.tsx";
import { Scene, useFields } from "../components/Scene.tsx";
import { figureOf } from "../figures.tsx";
import { useAct, useBooks, useBoot, usePictureOnTop, useSettings } from "../lib.ts";
import { dim, stayAwake, tap } from "../phone.ts";

/** The start time is kept in the library, so closing the app or restarting the phone does not lose the session. */
export function useElapsed() {
  const timer = useBoot()?.timer ?? null;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!timer || timer.paused_at) return;
    // It counts minutes, so it need not look every second.
    const t = setInterval(() => setNow(Date.now()), 5000);
    setNow(Date.now());
    return () => clearInterval(t);
  }, [timer]);
  const ms = timer ? Math.max(0, (timer.paused_at ?? now) - timer.started_at - timer.paused_ms) : 0;
  return { timer, ms, minutes: Math.floor(ms / 60_000), paused: Boolean(timer?.paused_at) };
}

const DARK = 60_000;

export function ReadingRoom() {
  const { timer, ms, minutes, paused } = useElapsed();
  const [ending, setEnding] = useState(false);
  const [jotting, setJotting] = useState(false);
  const books = useBooks();
  const { plan } = useWeek();
  const fields = useFields(), { world } = useSettings();
  const act = useAct();
  const go = useNavigate();
  const leave = useBack("/");
  const book = books?.find((b) => b.id === timer?.book_id);
  const planned: Occurrence | undefined = plan?.occurrences.find((o) => (timer?.planned_key ? o.key === timer.planned_key : o.state === "now"));
  const goal = planned?.minutes ?? 60;
  const running = Boolean(timer) && !paused;
  usePictureOnTop(() => document.querySelector(".room"));
  // The screen stays lit while you read, so the page beside it does too.
  useEffect(() => {
    if (!running) return;
    stayAwake(true);
    return () => stayAwake(false);
  }, [running]);
  // Nobody looks at the phone while they read a book. After a minute the room goes dark, which saves the battery and keeps
  // the phone cool. A touch brings the light back.
  const [dark, setDark] = useState(false), sheet = ending || jotting;
  useEffect(() => {
    if (!running || sheet || dark) return;
    let t = setTimeout(() => setDark(true), DARK);
    const touched = () => { clearTimeout(t); t = setTimeout(() => setDark(true), DARK); };
    addEventListener("pointerdown", touched); addEventListener("keydown", touched);
    return () => { clearTimeout(t); removeEventListener("pointerdown", touched); removeEventListener("keydown", touched); };
  }, [running, sheet, dark]);
  useEffect(() => { if (!dark) return; dim(true); return () => dim(false); }, [dark]);
  useEffect(() => { if (!running) setDark(false); }, [running]);

  if (!timer) {
    return (
      <main className="room">
        <div className="empty" style={{ margin: "auto" }}>
          <h1>The room is quiet</h1>
          <p>No reading session is running.</p>
          <Link className="btn main" to="/today" replace>Go to Today</Link>
        </div>
      </main>
    );
  }
  const started = new Date(timer.started_at);
  const done = () => void go(book ? `/library/${book.id}` : "/", { replace: true });
  const clear = async () => { await act("DELETE", "/timer", undefined, "Stopped. Nothing was saved."); done(); };
  const field = fields?.find((f) => f.books.some((b) => b.id === timer.book_id)) ?? fields?.[0], drawn = Boolean(world !== "plain" && field);
  const far = Math.min(1, ms / 60_000 / goal), figure = figureOf(field?.field.figure ?? "");
  const name = world === "sky" ? figure.body.name : figure.stone.name, small = name.replace(/^(The|A|An) /, (w) => w.toLowerCase());
  const hope = !drawn
    ? planned ? `${formatMinutes(planned.minutes)} planned. The ribbon reaches the foot of the page when they are done.` : "The ribbon grows as you read."
    : world === "sky" ? `${name[0].toUpperCase()}${name.slice(1)} grows brighter as you read, and is full after ${goal} minutes.` : `The longer you read, the more light falls on ${small}. All of it, after ${goal} minutes.`;
  return (
    <main className={drawn ? "room drawn" : "room"}>
      {/* The light moves on once a minute. In between nothing is drawn. */}
      {drawn ? !dark && <Scene mode="room" at={field!.index} lit={Math.min(1, minutes / goal)} /> : <div className="room-ribbon" style={{ height: `${8 + far * 84}%` }} aria-hidden="true" />}
      <header><button className="tool" onClick={leave} aria-label="Leave the room and keep the time running"><Icon name="down" /></button></header>
      <div className="room-book">
        {book && <div className="room-cover"><Cover book={book} /></div>}
        <div>
          <h1>{book?.title ?? "Reading"}</h1>
          {book && <p className="soft">{pageText(book)}</p>}
        </div>
      </div>
      <div className="room-time">
        <p className="clock" role="timer" aria-label={`${minutes} minutes`}>{minutes}<span>min</span></p>
        <p className="soft">{paused ? "Paused." : minutes >= 300 ? "This has been running for a long time. You can correct the minutes when you finish." : hope}</p>
      </div>
      <div className="room-foot">
        <button className="btn main big" onClick={() => { tap(); setEnding(true); }}>Finish reading</button>
        <button className="btn" onClick={() => { tap(); void act("PATCH", "/timer", { action: paused ? "resume" : "pause" }).catch(() => {}); }}>{paused ? "Resume" : "Pause"}</button>
        <button className="btn" onClick={() => setJotting(true)}>Keep a thought</button>
      </div>
      {dark && (
        <button className="room-dark" onClick={() => setDark(false)} aria-label={`${minutes} minutes. Bring back the light`}>
          {/* It stands somewhere else every minute, so that it never marks the screen. */}
          <span style={{ transform: `translate(${((minutes * 37) % 60) - 30}px, ${((minutes * 53) % 160) - 80}px)` }}><strong>{minutes}</strong> min<small>Touch for light</small></span>
        </button>
      )}
      {jotting && <QuickIdea bookId={timer.book_id} fixedBook={Boolean(timer.book_id)} page={book?.current_page || null} onClose={() => setJotting(false)} />}
      {ending && (
        <SessionSheet
          timed onClose={() => setEnding(false)} onDrop={clear}
          start={{ book_id: timer.book_id, date: toDay(started), start_minute: minuteNow(started), minutes: Math.max(1, Math.round(ms / 60_000)), from_page: timer.from_page, planned_key: timer.planned_key ?? planned?.key ?? null }}
          onSaved={async () => { await act("DELETE", "/timer"); done(); }}
        />
      )}
    </main>
  );
}

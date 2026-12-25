import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Route, Routes, useLocation, useNavigate } from "react-router";
import { addDays, today } from "../../shared/dates.ts";
import { remindersFor } from "../../shared/reminders.ts";
import type { Book, Bootstrap, Note } from "../../shared/types.ts";
import { AddBook } from "./components/BookForms.tsx";
import { Front } from "./components/Front.tsx";
import { Icon, type IconName } from "./components/Icon.tsx";
import { weekUrl, type PlanView } from "./components/Plan.tsx";
import { SearchSheet } from "./components/Search.tsx";
import { SessionSheet } from "./components/Sessions.tsx";
import { Shell } from "./components/shell.ts";
import { QuickIdea } from "./components/Slips.tsx";
import { Actions, Toasts } from "./components/ui.tsx";
import { ask, CannotOpen, changes } from "./core.ts";
import { api, applyLook, toast, useAct, useApi, useBooks, useDay } from "./lib.ts";
import { BookPage } from "./pages/BookPage.tsx";
import { IdeaPage } from "./pages/IdeaPage.tsx";
import { Ideas } from "./pages/Ideas.tsx";
import { FieldPage } from "./pages/FieldPage.tsx";
import { Journey } from "./pages/Journey.tsx";
import { Library } from "./pages/Library.tsx";
import { Notebook, Notebooks } from "./pages/Notebook.tsx";
import { Maker } from "./pages/Maker.tsx";
import { NotePage } from "./pages/NotePage.tsx";
import { Plan } from "./pages/Plan.tsx";
import { Progress } from "./pages/Progress.tsx";
import { ReadingRoom, useElapsed } from "./pages/ReadingRoom.tsx";
import { Settings } from "./pages/Settings.tsx";
import { Today } from "./pages/Today.tsx";
import { keepCopy, onBack, onReminder, onRest, setReminders, tap } from "./phone.ts";

/** The four places, and the pages that belong to each. The home page stands before them and belongs to none. */
const PLACES: { to: string; name: string; icon: IconName; also: string[] }[] = [
  { to: "/today", name: "Today", icon: "today", also: ["/settings", "/journey"] },
  { to: "/library", name: "Library", icon: "library", also: [] },
  { to: "/plan", name: "Plan", icon: "plan", also: ["/progress"] },
  { to: "/notebook", name: "Notebook", icon: "notebook", also: ["/ideas"] },
];
const under = (path: string, at: string) => path === at || path.startsWith(`${at}/`);
const placeOf = (path: string) => PLACES.find((p) => under(path, p.to) || p.also.some((a) => under(path, a)));

export function App() {
  const { data: boot, error } = useApi<Bootstrap>("/bootstrap");
  const { pathname } = useLocation();
  const go = useNavigate();
  const [sheet, setSheet] = useState<"search" | "do" | "idea" | "log" | "book" | null>(null);
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const path = useRef(pathname);
  path.current = pathname;
  useDay();
  useKeeping(boot);

  useEffect(() => {
    if (!boot) return;
    const dark = matchMedia("(prefers-color-scheme: dark)");
    // The reading room is always lit for the night.
    const paint = () => applyLook(boot.settings, dark.matches, pathname === "/read");
    paint();
    localStorage.setItem("sophia-look", JSON.stringify(boot.settings));
    dark.addEventListener("change", paint);
    return () => dark.removeEventListener("change", paint);
  }, [boot, pathname]);

  useEffect(() => {
    document.title = pathname === "/read" ? "Reading room" : `${placeOf(pathname) ? `${placeOf(pathname)!.name} | ` : ""}Sophia`;
    window.scrollTo(0, 0);
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
  }, [pathname]);

  // Back goes back a page, then home, then out of the app.
  useEffect(() => onBack(() => {
    const at = path.current;
    if (at === "/") return false;
    const top = PLACES.some((p) => p.to === at || p.also.includes(at) && at !== "/settings");
    if (top || !((window.history.state as { idx?: number } | null)?.idx ?? 0)) void go(top ? "/" : (placeOf(at)?.to ?? "/today"), { replace: true });
    else void go(-1);
    return true;
  }), [go]);
  useEffect(() => onReminder(() => void go("/today")), [go]);
  useHomecoming(boot, pathname);
  useAhead(boot);

  const shell = useMemo(() => ({ search: () => setSheet("search") }), []);
  // The home page is there at once and waits a little for the library. Every other page needs it from the start.
  const [late, setLate] = useState(false);
  useEffect(() => { if (boot) return; const t = setTimeout(() => setLate(true), LATE); return () => clearTimeout(t); }, [Boolean(boot)]);
  if (!boot && (error || late || pathname !== "/")) return error ? <Trouble error={error} /> : <Opening late={late} />;
  if (pathname === "/read") return <><ReadingRoom /><Toasts /></>;
  const close = () => setSheet(null);

  return (
    <Shell value={shell}>
      <main ref={main} tabIndex={-1} data-open={boot ? "" : undefined}>
        <Routes>
          <Route path="/" element={<Front />} />
          <Route path="/today" element={<Today />} />
          <Route path="/journey" element={<Journey />} />
          <Route path="/journey/:id" element={<FieldPage />} />
          <Route path="/library" element={<Library />} />
          <Route path="/library/:id" element={<BookPage />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/notebook" element={<Notebooks />} />
          <Route path="/notebook/in/:field" element={<Notebook />} />
          <Route path="/notebook/:id" element={<NotePage />} />
          <Route path="/ideas" element={<Ideas />} />
          <Route path="/ideas/:id" element={<IdeaPage />} />
          <Route path="/settings/:part?" element={<Settings />} />
          <Route path="/maker" element={<Maker />} />
          <Route path="*" element={<div className="empty"><h1>Nothing here</h1><Link className="btn" to="/today">Go to Today</Link></div>} />
        </Routes>
      </main>
      <Places onDo={() => setSheet("do")} />
      {sheet === "search" && <SearchSheet onClose={close} />}
      {sheet === "do" && <Do onClose={close} open={setSheet} />}
      {sheet === "idea" && <QuickIdea onClose={close} />}
      {sheet === "log" && <SessionSheet onClose={close} />}
      {sheet === "book" && <AddBook onClose={close} />}
      <Toasts />
    </Shell>
  );
}

function Places({ onDo }: { onDo: () => void }) {
  const { pathname } = useLocation();
  const here = placeOf(pathname);
  const { minutes, paused, timer } = useElapsed();
  const link = (p: (typeof PLACES)[number]) => <Link key={p.to} to={p.to} aria-current={p === here ? (pathname === p.to ? "page" : "true") : undefined}><Icon name={p.icon} />{p.name}</Link>;
  return (
    <nav className="places" aria-label="Main">
      {PLACES.slice(0, 2).map(link)}
      {/* The lamp starts things. While you are reading it is the clock, and the way back into the room. */}
      {timer
        ? <Link className="lamp clocked" to="/read"><strong>{minutes}</strong> <span>{paused ? "paused" : "min"}</span><span className="visually-hidden">. Back to the reading room</span></Link>
        : <button className="lamp" onClick={() => { tap(); onDo(); }} aria-label="Read, write or add"><Icon name="plus" size={28} /></button>}
      {PLACES.slice(2).map(link)}
    </nav>
  );
}

function Do({ onClose, open }: { onClose: () => void; open: (s: "idea" | "log" | "book") => void }) {
  const act = useAct();
  const go = useNavigate();
  const reading = (useBooks() ?? []).filter((b) => b.status === "reading").sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const plan = useApi<PlanView>(`/plan?from=${today()}&to=${today()}`).data;
  const read = async (b: Book | null) => {
    await act("POST", "/timer", { book_id: b?.id ?? null, planned_key: plan?.next?.state === "now" ? plan.next.key : null });
    tap(true);
    void go("/read");
  };
  const write = (kind: Note["kind"], book_id: string | null = null) => void act<Note>("POST", "/notes", { kind, book_id }).then((n) => go(`/notebook/${n.id}`), () => {});
  return (
    <Actions
      title="What would you like to do?" onClose={onClose}
      items={[
        ...reading.slice(0, 3).map((b): [IconName, string, () => void] => ["read", `Read ${b.title}`, () => void read(b).catch(() => {})]),
        !reading.length && ["read", "Start reading", () => void read(null).catch(() => {})],
        ["today", "Keep a thought", () => open("idea")],
        ["notebook", "Write a reading note", () => write("reading", reading[0]?.id)],
        ["edit", "Write freely", () => write("free")],
        ["plan", "Log reading I did earlier", () => open("log")],
        ["library", "Add books", () => open("book")],
      ]}
    />
  );
}

/**
 * Android often keeps an app open for hours after you have left it. Coming back after a while counts as opening it, so
 * you come to the home page, unless the time is running or you were in the middle of writing something.
 */
const AWHILE = 20 * 60_000;
function useHomecoming(boot: Bootstrap | undefined, path: string) {
  const go = useNavigate(), left = useRef(0), now = useRef({ boot, path });
  now.current = { boot, path };
  useEffect(() => {
    const look = () => {
      if (document.hidden) { left.current = Date.now(); return; }
      const { boot, path } = now.current, busy = boot?.timer || /^\/(read$|notebook\/(?!in\/)|ideas\/)/.test(path) || document.querySelector("dialog[open]") || document.activeElement?.matches("textarea, input");
      if (left.current && Date.now() - left.current > AWHILE && !busy && path !== "/") void go("/");
      left.current = 0;
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [go]);
}

/** What the other places ask for is fetched while the home page is being read, so that they open at once. */
function useAhead(boot: Bootstrap | undefined) {
  const qc = useQueryClient(), start = boot?.settings.week_start;
  useEffect(() => {
    if (start === undefined) return;
    for (const url of ["/books", "/notes", "/ideas", "/stats", weekUrl(today(), start)]) void qc.prefetchQuery({ queryKey: [url], queryFn: () => api("GET", url) });
    const t = setTimeout(() => void import("./scene/stage.ts").catch(() => {}), 2500);
    return () => clearTimeout(t);
  }, [qc, start]);
}

/** Work that nobody is waiting for begins when the first page has long been there. Leaving the app does it at once. */
const LATER = 9000;

/** Keeps the safe copy and the reminders in step with the library. */
function useKeeping(boot: Bootstrap | undefined) {
  const qc = useQueryClient();
  const kept = useRef(-1);
  useEffect(() => {
    if (!boot) return;
    let working = false, again = false;
    const keep = async () => {
      // One copy at a time, so two never write to the same file. What was asked for meanwhile is done afterwards.
      if (working) { again = true; return; }
      working = true;
      try {
        do {
          again = false;
          if (kept.current === changes) break;
          const now = changes;
          const a = await ask("GET", "/export/library");
          await keepCopy(new Uint8Array(a.body), today());
          kept.current = now;
        } while (again);
      } finally { working = false; }
    };
    const quietly = () => void keep().catch((e: Error) => console.error("The safe copy could not be made:", e.message));
    const soon = setTimeout(quietly, LATER), every = setInterval(quietly, 10 * 60_000);
    const off = onRest(quietly);
    return () => { clearTimeout(soon); clearInterval(every); off(); };
  }, [Boolean(boot)]);

  useEffect(() => {
    if (!boot) return;
    let done = -1;
    const set = async () => {
      if (done === changes) return;
      done = changes;
      const { settings: s } = await api<Bootstrap>("GET", "/bootstrap");
      if (!s.reminders.on) return setReminders([]);
      const [plan, books] = await Promise.all([api<PlanView>("GET", `/plan?from=${today()}&to=${addDays(today(), 30)}`), api<Book[]>("GET", "/books")]);
      const book = books.filter((b) => b.status === "reading").sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
      await setReminders(remindersFor(plan.occurrences, s.reminders.before, book, s.clock === "24"));
    };
    const quietly = () => void set().catch((e: Error) => console.error("The reminders could not be set:", e.message));
    // Many small changes often come together, so this waits for a quiet moment. After opening it waits longer.
    let t = setTimeout(quietly, LATER / 2);
    const from = Date.now() + LATER / 2;
    const off = qc.getQueryCache().subscribe(() => { clearTimeout(t); t = setTimeout(quietly, Math.max(1500, from - Date.now())); });
    return () => { clearTimeout(t); off(); };
  }, [Boolean(boot), qc]);
}

/** Nearly always nothing, because the library opens faster than you can read this. A phone that is busy can need a while. */
const LATE = 4000;
function Opening({ late }: { late: boolean }) {
  const [worse, setWorse] = useState(false), slow = late ? (worse ? 2 : 1) : 0;
  useEffect(() => { const t = setTimeout(() => setWorse(true), 16_000); return () => clearTimeout(t); }, []);
  return <main className="trouble"><div role="status">{slow > 0 && <div className="empty"><p className="opening">Still opening your library</p><p>Your phone is busy. It opens by itself in a moment, and nothing is lost. If Sophia is also open in another window, close that one.</p>{slow > 1 && <button className="btn" onClick={() => window.location.reload()}>Try again</button>}</div>}</div></main>;
}

function Trouble({ error }: { error: Error }) {
  const why = error instanceof CannotOpen ? error.reason : "other";
  const [title, text] = {
    old: ["This phone needs an update first", "Sophia keeps your library in a part of Android that this version does not have yet. Open the Play Store, update “Android System WebView” and “Chrome”, then open Sophia again."],
    other: ["Your library could not be opened", "Nothing has been deleted. Close Sophia completely and open it again. If this keeps happening, a copy of your library is in Documents, in the folder Sophia."],
  }[why];
  return <main className="trouble"><div className="empty"><h1>{title}</h1><p>{text}</p>{why === "other" && <p className="soft small">{error.message}</p>}<button className="btn main" onClick={() => window.location.reload()}>Try again</button></div></main>;
}

window.addEventListener("unhandledrejection", (e) => { if (e.reason instanceof Error && e.reason.name === "QuotaExceededError") toast("Your phone is out of space, so the last change was not saved.", undefined, true); });

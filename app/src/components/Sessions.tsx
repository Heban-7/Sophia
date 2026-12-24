import { useState } from "react";
import { useNavigate } from "react-router";
import { minuteNow, today } from "../../../shared/dates.ts";
import type { Book, Note, Session } from "../../../shared/types.ts";
import { intOrNull, toast, useAct, useBooks, useBoot } from "../lib.ts";
import { tap } from "../phone.ts";
import { Sheet, Field } from "./ui.tsx";

export const toClock = (m: number | null) => (m === null ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
export const fromClock = (s: string): number | null => (/^\d{2}:\d{2}/.test(s) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) : null);

export function BookSelect({ value, onChange, none = "No particular book", label, field }: { value: string | null; onChange: (id: string | null) => void; none?: string; label?: string; field?: string | null }) {
  const books = useBooks() ?? [];
  // In the notebook of a field its own books come first.
  const own = field ? books.filter((b) => b.category_ids.includes(field)) : [];
  const reading = books.filter((b) => !own.includes(b) && (b.status === "reading" || b.status === "paused"));
  const rest = books.filter((b) => !own.includes(b) && !reading.includes(b));
  return (
    <select className="input" aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{none}</option>
      {own.length > 0 && <optgroup label="In this field">{own.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</optgroup>}
      {reading.length > 0 && <optgroup label="Reading">{reading.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</optgroup>}
      {rest.length > 0 && <optgroup label="Library">{rest.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</optgroup>}
    </select>
  );
}

/** Which notebook something goes in. */
export function NotebookSelect({ value, onChange, none = "No notebook", label }: { value: string | null; onChange: (id: string | null) => void; none?: string; label?: string }) {
  const boot = useBoot();
  return <select className="input" aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}><option value="">{none}</option>{(boot?.categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>;
}

export interface SessionStart { book_id?: string | null; date?: string; start_minute?: number | null; minutes?: number; from_page?: number | null; planned_key?: string | null }

/** One form for finishing a timed session, writing down an earlier one, and correcting a saved one. */
export function SessionSheet({ session, start = {}, timed, onClose, onSaved, onDrop }: { session?: Session; start?: SessionStart; timed?: boolean; onClose: () => void; onSaved?: () => Promise<void>; onDrop?: () => Promise<void> }) {
  const books = useBooks() ?? [];
  const from = session ?? start;
  const [bookId, setBookId] = useState(from.book_id === undefined ? (books.find((b) => b.status === "reading")?.id ?? null) : from.book_id);
  const [date, setDate] = useState(from.date ?? today());
  const [at, setAt] = useState(toClock(from.start_minute === undefined ? Math.max(0, minuteNow() - 30) : from.start_minute));
  const [minutes, setMinutes] = useState(String(from.minutes ?? 30));
  const [page, setPage] = useState(session?.to_page?.toString() ?? "");
  const [remark, setRemark] = useState(session?.remark ?? "");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = useAct();
  const go = useNavigate();
  const book: Book | undefined = books.find((b) => b.id === bookId);
  const to = intOrNull(page);
  const first = session?.from_page ?? start.from_page ?? book?.current_page ?? 0;
  const atEnd = Boolean(book?.total_pages && to !== null && to >= book.total_pages && book.status !== "finished");

  const save = async (thenNote: boolean) => {
    setBusy(true);
    try {
      const data = { book_id: bookId, date, start_minute: fromClock(at), minutes: intOrNull(minutes) ?? 0, to_page: to, remark };
      if (session) await act("PATCH", `/sessions/${session.id}`, data);
      else await act("POST", "/sessions", { ...data, from_page: bookId === start.book_id ? start.from_page : undefined, planned_key: start.planned_key ?? null });
      if (done && book) await act("PATCH", `/books/${book.id}`, { status: "finished" });
      await onSaved?.();
      tap(true);
      const read = to !== null && to > first ? to - first : 0;
      toast(session ? "Session updated" : read ? `Saved: ${minutes} minutes, ${read} pages` : `Saved: ${minutes} minutes`);
      onClose();
      if (thenNote) {
        const note = await act<Note>("POST", "/notes", { kind: "reading", book_id: bookId, from_page: read ? first : null, to_page: to, date });
        void go(`/notebook/${note.id}`);
      } else if (done && book) void go(`/library/${book.id}`);
    } catch {
      setBusy(false);
    }
  };

  return (
    <Sheet title={session ? "Edit session" : timed ? "How far did you get?" : "Log reading"} onClose={onClose}>
      <form className="sheet-body" onSubmit={(e) => { e.preventDefault(); void save(false); }}>
        <Field label="Book"><BookSelect value={bookId} onChange={setBookId} /></Field>
        <div className="fields" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
          {book && (
            <Field label="Now on page" hint={`From page ${first}${book.total_pages ? ` of ${book.total_pages}` : ""}`}>
              <input className="input" inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value)} data-focus={timed || undefined} />
            </Field>
          )}
          <Field label="Minutes"><input className="input" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} required /></Field>
          {!timed && <Field label="Date"><input type="date" className="input" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required /></Field>}
          {!timed && <Field label="Started at"><input type="time" className="input" value={at} onChange={(e) => setAt(e.target.value)} /></Field>}
        </div>
        {atEnd && <label className="check"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /> I finished this book</label>}
        <Field label="A word about it"><input className="input" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Optional" /></Field>
        <div className="sheet-foot">
          <button className="btn main" disabled={busy || !(Number(minutes) >= 1)}>{session ? "Save changes" : "Save session"}</button>
          {!session && book && <button type="button" className="btn" disabled={busy || !(Number(minutes) >= 1)} onClick={() => void save(true)}>Save and write a note</button>}
          {onDrop && <button type="button" className="quiet" onClick={() => void onDrop().catch(() => {})}>Stop without saving</button>}
          {session && <button type="button" className="quiet" onClick={() => void act("DELETE", `/sessions/${session.id}`, undefined, "Session deleted").then(onClose, () => {})}>Delete session</button>}
        </div>
      </form>
    </Sheet>
  );
}

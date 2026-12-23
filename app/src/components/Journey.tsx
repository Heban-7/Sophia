import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { formatDay, today } from "../../../shared/dates.ts";
import { WHOLE } from "../../../shared/foundation.ts";
import { moon, romanDay } from "../../../shared/heavens.ts";
import { answersTo, BOOKS_SHARE } from "../../../shared/journey.ts";
import { figureOf, Glyph, GLYPHS } from "../figures.tsx";
import { api, plural, useAutosave, useBoot, useChange, useDay, useSettings } from "../lib.ts";
import { tap } from "../phone.ts";
import { Icon } from "./Icon.tsx";
import { Scene, useFields, type FieldView } from "./Scene.tsx";
import { useQueryClient } from "@tanstack/react-query";

/** The date as each world would put it. */
export function useOldDate(): string {
  const { world } = useSettings(), day = useDay();
  if (world === "plain") return "";
  if (world === "hall") return romanDay(day);
  const m = moon(new Date());
  return `${m.phase} in ${m.sign}`;
}

/** Up through the eye of the dome, or back down into the hall. */
export function WorldSwitch() {
  const { world } = useSettings(), change = useChange();
  if (world === "plain") return null;
  const up = world === "hall";
  return <button className="tool" aria-label={up ? "Look up at the night sky" : "Go down to the library hall"} onClick={() => { tap(true); change({ world: up ? "sky" : "hall" }); }}><Icon name={up ? "sky" : "hall"} /></button>;
}

/** How far a field has come, in words. */
export function progressOf(f: FieldView): string {
  const books = f.books.length ? `${f.read} of ${plural(f.books.length, "book")} read` : "No books yet";
  return `${books}, ${f.answered ? "answered in your own words" : "not answered yet"}`;
}

// The field you last stood before, so that coming back to Today does not turn the hall round.
let stood: string | null = null;

/** The first thing you see: the field you are in, among all the others. */
export function JourneyHero() {
  const fields = useFields(), go = useNavigate(), { world } = useSettings(), boot = useBoot();
  const start = () => {
    if (!fields?.length) return 0;
    const known = fields.findIndex((f) => f.field.id === stood);
    if (known >= 0) return known;
    // Where you are reading now, or else the first field that is not fully lit.
    const open = fields.findIndex((f) => f.books.some((b) => b.id === boot?.timer?.book_id)), reading = fields.findIndex((f) => f.books.some((b) => b.status === "reading"));
    return Math.max(0, open >= 0 ? open : reading >= 0 ? reading : fields.findIndex((f) => f.light < 1));
  };
  const [at, setAt] = useState(start);
  if (!fields) return null;
  if (!fields.length) return <Begin />;
  const i = Math.min(at, fields.length - 1), f = fields[i], figure = figureOf(f.field.figure);
  const turn = (to: number) => { const n = (to + fields.length) % fields.length; stood = fields[n].field.id; setAt(n); };
  const enter = (n: number) => { stood = fields[n].field.id; tap(); void go(`/journey/${fields[n].field.id}`); };
  return (
    <section className="journey" aria-label="The journey">
      <Scene mode="journey" at={i} onAt={(n) => { tap(); turn(n); }} onEnter={enter} />
      <div className="journey-words" aria-live="polite">
        <p className="field-name">{world === "sky" ? <Glyph path={GLYPHS[figure.body.glyph]} size={19} /> : <span className="numeral">{f.numeral}</span>}{f.field.name}</p>
        <h2><Link to={`/journey/${f.field.id}`} onClick={() => { stood = f.field.id; }}>{f.field.question}</Link></h2>
        <p className="soft">{progressOf(f)}</p>
      </div>
      <div className="journey-foot">
        <button className="tool" aria-label="Field before this one" onClick={() => turn(i - 1)}><Icon name="back" /></button>
        <Link className="quiet" to="/journey">All {fields.length} fields</Link>
        <button className="tool" aria-label="Next field" onClick={() => turn(i + 1)}><Icon name="next" /></button>
      </div>
    </section>
  );
}

/** For a library that began before the journey did. */
export function Begin() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <div className="empty">
      <h2>The Human Foundation</h2>
      <p>Ten fields, each with one question, and Book Zero before them. Put them in, with the books that belong to them. What you already have stays as it is.</p>
      <button className="btn main" disabled={busy} onClick={() => { setBusy(true); void api("POST", "/journey/foundation").then(() => qc.invalidateQueries()).finally(() => setBusy(false)); }}>Lay the foundation</button>
    </div>
  );
}

/** How well lit a field is: the part that comes from reading, and the part only your own words can bring. */
export function LightLine({ field }: { field: FieldView }) {
  const words = field.answered ? 1 - BOOKS_SHARE : 0, pages = field.light - words;
  return (
    <div className="light-line" role="img" aria-label={`${Math.round(field.light * 100)}% lit`}>
      <span style={{ width: `${pages * 100}%` }} /><i style={{ left: `${BOOKS_SHARE * 100}%`, width: `${words * 100}%` }} /><b style={{ left: `${BOOKS_SHARE * 100}%` }} />
    </div>
  );
}

/** Your answer to a question. Writing on a new day begins a new answer, and the older ones stay below it. */
export function AnswerBox({ field, question }: { field: string; question: string }) {
  const boot = useBoot(), qc = useQueryClient();
  const [now, ...past] = answersTo(field, boot?.answers ?? []);
  const [text, setText] = useState(now?.text ?? "");
  const [state, setState] = useState<"" | "saving" | "saved" | "failed">("");
  const box = useRef<HTMLTextAreaElement>(null);
  useAutosave(text, async (t) => {
    setState("saving");
    try { await api("PUT", `/journey/${field}/answer`, { text: t }); await qc.invalidateQueries({ queryKey: ["/bootstrap"] }); setState("saved"); } catch (e) { setState("failed"); throw e; }
  });
  useEffect(() => { const b = box.current; if (b) { b.style.height = "auto"; b.style.height = `${b.scrollHeight + 2}px`; } }, [text]);
  return (
    <div className="answer">
      <textarea ref={box} className="write" rows={3} aria-label={`My answer: ${question}`} placeholder={field === WHOLE ? "What you would say today" : "In your own words, as well as you can today"} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="soft small" role="status">{state === "saving" ? "Saving" : state === "saved" ? "Saved" : state === "failed" ? "Not saved yet" : now ? (now.date === today() ? "Written today" : `Written ${formatDay(now.date, { year: true })}. If you change it today, that answer is kept too.`) : "It does not have to be right. You can answer again whenever you have learned more."}</p>
      {past.length > 0 && (
        <details>
          <summary>How my answer has changed ({past.length})</summary>
          <ol>{past.map((a) => <li key={a.id}><h3>{formatDay(a.date, { year: true })}</h3><p className="prose">{a.text}</p></li>)}</ol>
        </details>
      )}
    </div>
  );
}

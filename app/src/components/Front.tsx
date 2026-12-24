import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { CORE_QUESTION, PURPOSE, VISION } from "../../../shared/foundation.ts";
import type { Book, Settings } from "../../../shared/types.ts";
import { figureOf, Glyph, GLYPHS } from "../figures.tsx";
import type { Design, FrontStage, FrontView } from "../scene/home/front.ts";
import { useAct, useApi, useBooks, useBoot, useChange, useNight, usePictureOnTop, useSettings } from "../lib.ts";
import { onSheet, tap } from "../phone.ts";
import { Icon } from "./Icon.tsx";
import { standAt, stoodAt, WorldSwitch } from "./Journey.tsx";
import type { PlanView } from "./Plan.tsx";
import { stopsOf, useFields, type FieldView } from "./Scene.tsx";
import { Sheet } from "./ui.tsx";
import { today } from "../../../shared/dates.ts";

export const HOMES: { id: Design; world: "hall" | "sky"; name: string; about: string }[] = [
  { id: "gathering", world: "hall", name: "The gathering", about: "All of them together. Your finger is the lamp." },
  { id: "walk", world: "hall", name: "The way in", about: "Scroll to walk between the columns, towards the light." },
  { id: "human", world: "sky", name: "The human being", about: "The same stars, seen from eleven sides." },
  { id: "spiral", world: "sky", name: "The spiral", about: "Each question lights the next one." },
];
export const homeOf = (s: Settings): Design | null => (s.world === "plain" ? null : s.front[s.world]);

let loading: Promise<FrontStage | null> | undefined;
const theFront = () => (loading ??= import("../scene/home/front.ts").then((m) => m.frontStage(), () => null));

/** The book to go on with: the one that is open now, the last one you read, or the first one in the plan. */
export function useReading(): { book?: Book; open: boolean; start: (b: Book) => Promise<void> } {
  const boot = useBoot(), books = useBooks() ?? [], act = useAct(), go = useNavigate(), plan = useApi<PlanView>(`/plan?from=${today()}&to=${today()}`).data;
  const reading = books.filter((b) => b.status === "reading").sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const book = books.find((b) => b.id === boot?.timer?.book_id) ?? reading[0], first = books.filter((b) => b.status === "want").sort((a, b) => a.position - b.position)[0];
  return {
    book: book ?? first, open: Boolean(book),
    start: async (b) => { if (!boot?.timer) await act("POST", "/timer", { book_id: b.id, planned_key: plan?.next?.state === "now" ? plan.next.key : null }); tap(true); void go("/read"); },
  };
}

/** The first page: one question, the ten ways of asking it, and the way back to your book. */
export function Front() {
  const s = useSettings(), fields = useFields(), boot = useBoot(), night = useNight(), go = useNavigate();
  const design = homeOf(s), { book, open, start } = useReading();
  const outer = useRef<HTMLElement>(null), host = useRef<HTMLDivElement>(null), stage = useRef<FrontStage | null>(null);
  const [now, setNow] = useState(() => stoodAt(fields)), [state, setState] = useState<"waiting" | "ready" | "none">("waiting"), [choosing, setChoosing] = useState(false), [walked, setWalked] = useState(0);
  const motion = s.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stops = useMemo(() => stopsOf(fields ?? []), [fields]), n = stops.length;
  const view: FrontView | null = design && n ? { design, stops, day: !night, motion } : null;
  const latest = useRef({ view, now, enter: (_: number) => {} });
  latest.current = { view, now, enter: (i) => { tap(); standAt(fields?.[i]); void go(`/journey/${fields![i].field.id}`); } };
  usePictureOnTop(() => (design ? outer.current : null), Boolean(design));

  const shown = Boolean(view);
  useEffect(() => {
    const box = host.current;
    if (!shown || !box) return;
    let here = true;
    void theFront().then((f) => {
      if (!here) return;
      if (!f) return setState("none");
      f.attach(box, latest.current.view!, latest.current.now, { onNow: (i) => setNow(i), onEnter: (i) => latest.current.enter(i) });
      stage.current = f; setState("ready");
    });
    return () => { here = false; stage.current?.detach(box); stage.current = null; };
  }, [shown]);
  useEffect(() => { if (view) stage.current?.set(view); }, [design, stops, night, motion, state]);
  useEffect(() => { standAt(fields?.[now]); }, [now, fields]);
  useEffect(() => onSheet((on) => stage.current?.hold(on)), [state]);

  // The walk goes as far as the page is scrolled.
  useEffect(() => {
    if (design !== "walk") return;
    const look = () => { const b = outer.current?.getBoundingClientRect(); if (!b) return; const p = Math.max(0, Math.min(1, -b.top / Math.max(1, b.height - host.current!.clientHeight))); stage.current?.walkTo(p); setWalked(Math.round(p * (n + 1.2) * 20) / 20); };
    look(); addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, [design, state, n]);

  if (!boot || !fields) return null;
  if (!design || !n) return <Plain fields={fields} />;
  const walk = design === "walk", at = walk ? Math.max(0, Math.min(n - 1, Math.round(walked - 0.9))) : Math.min(now, n - 1);
  const start_ = walk && walked < 0.45, end = walk && walked > n + 0.25, f = fields[at];
  // On the way you hear why. Each line is said for as long as it takes to pass two or three of them.
  const line = !walk || start_ ? CORE_QUESTION : end ? "" : VISION[Math.min(VISION.length - 1, Math.floor((at / n) * VISION.length))];
  const down = () => document.getElementById("today")?.scrollIntoView({ behavior: motion ? "smooth" : "auto" });
  return (
    <section ref={outer} className={`front ${design} ${state} ${end ? "end" : ""}`} aria-label="Home" style={walk ? { "--steps": n * 0.62 + 1.4 } as React.CSSProperties : undefined}>
      <div className="front-in">
        <div ref={host} className="front-view">{state === "none" && <img src={`/worlds/home-${design}.webp`} alt="" />}</div>
        <header className="front-bar">
          <p>The Human Foundation</p>
          <div className="tools">
            <WorldSwitch />
            <button className="tool" aria-label="Choose another home" onClick={() => setChoosing(true)}><Icon name="homes" /></button>
            <Link className="tool" to="/settings" aria-label="Settings"><Icon name="settings" /></Link>
          </div>
        </header>
        {walk ? <><h1 className="visually-hidden">{CORE_QUESTION}</h1><p key={line} className={start_ ? "front-line big" : "front-line"} aria-hidden={start_}>{line}</p></> : <h1 className="front-line big">{CORE_QUESTION}</h1>}
        {end && <div className="front-end"><p>{PURPOSE[0]}</p><ul>{PURPOSE.slice(1).map((x) => <li key={x}>{x}</li>)}</ul></div>}
        <div className="front-words">
          {!end && (start_ ? <p className="front-hint">Scroll to walk in</p> : (
            <Link key={f.field.id} className="front-asks" to={`/journey/${f.field.id}`} onClick={() => standAt(f)}>
              <span className="field-name">{s.world === "sky" ? <Glyph path={GLYPHS[figureOf(f.field.figure).body.glyph]} size={18} /> : <span className="numeral">{f.numeral}</span>}{f.field.name}</span>
              <strong>{f.field.question}</strong>
            </Link>
          ))}
          <div className="front-go">
            {book && <button className="btn main" onClick={() => void start(book).catch(() => {})}><span>{boot.timer ? "Back to the reading room" : open ? `Continue ${book.title}` : `Begin with ${book.title}`}</span></button>}
            <button className="btn round" aria-label="Down to today" onClick={down}><Icon name="down" /></button>
          </div>
        </div>
      </div>
      {choosing && <ChooseHome onClose={() => setChoosing(false)} />}
    </section>
  );
}

/** For the simple look: the same thing, in words only. */
function Plain({ fields }: { fields: FieldView[] }) {
  return (
    <section className="front-plain" aria-label="Home">
      <div className="place-head"><p>The Human Foundation</p><div className="tools"><Link className="tool" to="/settings" aria-label="Settings"><Icon name="settings" /></Link></div></div>
      <h1>{CORE_QUESTION}</h1>
      <ol>{fields.map((f) => <li key={f.field.id}><Link to={`/journey/${f.field.id}`}>{f.field.question}</Link></li>)}</ol>
    </section>
  );
}

/** Why all of this, in a few lines. They light up as you come to them. */
export function Why() {
  return (
    <section className="why" aria-labelledby="why">
      <h2 id="why">Why I am doing this</h2>
      {VISION.map((v) => <p key={v}>{v}</p>)}
      <p>{PURPOSE[0]}</p>
      <ul>{PURPOSE.slice(1).map((x) => <li key={x}>{x}</li>)}</ul>
      <Link className="btn" to="/journey">Go through the fields</Link>
    </section>
  );
}

/** Four homes to choose from. One of the other world takes you there. */
export function Homes({ only, onChosen }: { only?: "hall" | "sky"; onChosen?: () => void }) {
  const s = useSettings(), change = useChange();
  return (
    <div className="homes">{HOMES.filter((h) => !only || h.world === only).map((h) => (
      <button key={h.id} type="button" aria-pressed={homeOf(s) === h.id} onClick={() => { tap(); change({ world: h.world, front: { ...s.front, [h.world]: h.id } }); onChosen?.(); }}>
        <img src={`/worlds/home-${h.id}.webp`} alt="" /><strong>{h.name}</strong><span className="soft small">{h.about}</span>
      </button>
    ))}</div>
  );
}
function ChooseHome({ onClose }: { onClose: () => void }) {
  return <Sheet title="Choose your home" onClose={onClose}><div className="sheet-body"><Homes onChosen={onClose} /></div></Sheet>;
}

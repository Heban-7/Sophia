import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { answersTo, fieldsOf, light, roman } from "../../../shared/journey.ts";
import type { Book, Bootstrap, Category } from "../../../shared/types.ts";
import { bodyFile } from "../scene/bodies.ts";
import { quarry } from "../scene/bits.ts";
import type { Stop } from "../scene/place.ts";
import type { Stage, View } from "../scene/stage.ts";
import { fraction, painted, useBooks, useBoot, useNight } from "../lib.ts";
import { onSheet } from "../phone.ts";

/** Everything known about a field: its number, its books, how well lit it is. */
export interface FieldView { field: Category; index: number; numeral: string; books: Book[]; light: number; read: number; answered: string | null }
export function useFields(): FieldView[] | undefined {
  const boot = useBoot(), books = useBooks();
  return useMemo(() => (boot && books ? viewsOf(boot, books) : undefined), [boot, books]);
}
function viewsOf(boot: Bootstrap, books: Book[]): FieldView[] {
  return fieldsOf(boot.categories).map((field, index) => {
    const mine = books.filter((b) => b.category_ids.includes(field.id)).sort((a, b) => a.position - b.position);
    return { field, index, numeral: roman(index), books: mine, light: light(field, books, boot.answers), read: mine.filter((b) => b.status === "finished").length, answered: answersTo(field.id, boot.answers)[0]?.date ?? null };
  });
}

/** The fields as the scenes need them. */
export const stopsOf = (fields: FieldView[]): Stop[] => fields.map((f) => ({
  id: f.field.id, figure: f.field.figure, numeral: f.numeral, color: f.field.color, light: f.light,
  books: f.books.filter((b) => b.status !== "set_aside").slice(0, 6).map((b) => ({ read: fraction(b), open: b.status === "reading" || b.status === "paused", pages: b.total_pages ?? 250, color: b.cover_color ?? f.field.color })),
}));

const writing = () => Boolean(document.activeElement?.matches("textarea, input:not([type='checkbox'], [type='range'], [type='file'])"));

// The height of the screen without the keyboard. The window keeps its size while you write, so nothing jumps or is rebuilt.
// A window that gets lower while nobody writes has really become lower: a phone may put its bars in place after the page has begun.
let wide = 0, tall = 0;
const measure = () => {
  if (innerWidth === wide && (innerHeight === tall || (innerHeight < tall && writing()))) return;
  wide = innerWidth; tall = innerHeight;
  document.documentElement.style.setProperty("--tall", `${tall}px`);
};
measure();
addEventListener("resize", measure);

// The drawing part is large, so it is fetched when it is first needed and then kept.
let loading: Promise<Stage | null> | undefined;
const theStage = () => (loading ??= Promise.all([import("../scene/stage.ts"), quarry(), document.fonts.load("40px Marcellus")]).then(([m]) => m.stage()).catch(() => null));

/**
 * The window onto the hall or the sky. It is a picture of what the page says in words beside it, so a screen reader
 * passes it by, and a phone that cannot draw it loses nothing but the view.
 */
export function Scene({ mode, at, lit, onAt, onEnter, className = "", children }: { mode: View["mode"]; at: number; lit?: number; onAt?: (i: number) => void; onEnter?: (i: number) => void; className?: string; children?: ReactNode }) {
  const boot = useBoot(), fields = useFields(), night = useNight();
  const host = useRef<HTMLDivElement>(null), now = useRef<Stage | null>(null);
  const [state, setState] = useState<"waiting" | "ready" | "none">("waiting");
  const world = boot?.settings.world ?? "hall", motion = (boot?.settings.motion ?? true) && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stops = useMemo(() => stopsOf(fields ?? []), [fields]);
  const view: View | null = world === "plain" ? null : { world, mode, stops, lit, motion, day: !night && mode !== "room" };
  const latest = useRef({ view, at, onAt, onEnter });
  latest.current = { view, at, onAt, onEnter };
  const shown = Boolean(view && stops.length);

  useEffect(() => {
    const box = host.current;
    if (!shown || !box) return;
    let here = true;
    void Promise.all([theStage(), painted()]).then(([s]) => {
      if (!here) return;
      if (!s) return setState("none");
      const l = latest.current;
      s.attach(box, l.view!, l.at, { onAt: (i) => latest.current.onAt?.(i), onEnter: (i) => latest.current.onEnter?.(i) });
      now.current = s;
      setState("ready");
    });
    return () => { here = false; now.current?.detach(box); now.current = null; };
  }, [shown]);
  useEffect(() => { if (view) now.current?.set(view); }, [world, mode, stops, lit, motion, night, state]);
  useEffect(() => { now.current?.turnTo(at); }, [at]);
  // Nobody looks at the hall while a sheet lies over it, and writing needs the phone to itself.
  useEffect(() => {
    let sheet = false;
    const look = () => now.current?.hold(sheet || writing());
    // The next field takes the focus a moment after the last one has let go.
    const soon = () => setTimeout(look);
    const off = onSheet((open) => { sheet = open; look(); });
    addEventListener("focusin", soon); addEventListener("focusout", soon);
    return () => { off(); removeEventListener("focusin", soon); removeEventListener("focusout", soon); };
  }, [state]);

  if (!shown) return null;
  const figure = stops[Math.min(at, stops.length - 1)].figure;
  return <div ref={host} className={`scene ${mode} ${state} ${className}`}>{state === "none" && figure && <img src={world === "sky" ? `/sky/${bodyFile(figure)}.webp` : `/hall/${figure}.webp`} alt="" />}{children}</div>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ABOUT, CORE_QUESTION } from "../../../shared/foundation.ts";
import { quarry } from "../scene/bits.ts";
import type { FrontStage, FrontView } from "../scene/home/front.ts";
import { painted, useBoot, useNight, usePictureOnTop, useSettings } from "../lib.ts";
import { MAKER } from "../maker.ts";
import { onSheet, tap } from "../phone.ts";
import { Icon } from "./Icon.tsx";
import { WorldSwitch } from "./Journey.tsx";
import { stopsOf, useFields } from "./Scene.tsx";

let loading: Promise<FrontStage | null> | undefined;
/** Begins to fetch the drawing part, without holding up the words. */
export const warm = (): void => void Promise.all([import("../scene/home/front.ts"), quarry()]).catch(() => {});
/** Whether the journey had begun, for the button while the library is still opening. */
const BEGUN = "sophia-begun";
const theFront = () => (loading ??= Promise.all([import("../scene/home/front.ts"), quarry()]).then(([m]) => m.frontStage()).catch(() => null));

/**
 * The home page, and the first thing you see each time. It says what this is, for anyone, while the picture goes by
 * itself past all the fields. One button leads in.
 */
export function Front() {
  const s = useSettings(), fields = useFields(), boot = useBoot(), night = useNight();
  const page = useRef<HTMLElement>(null), host = useRef<HTMLDivElement>(null), stage = useRef<FrontStage | null>(null);
  const [step, setStep] = useState(0), [drawn, setDrawn] = useState(false), [state, setState] = useState<"waiting" | "ready" | "none">("waiting");
  const motion: FrontView["motion"] = !s.motion ? "still" : matchMedia("(prefers-reduced-motion: reduce)").matches ? "steps" : "glide", world = s.world === "plain" ? null : s.world;
  const stops = useMemo(() => stopsOf(fields ?? []), [fields]);
  const view: FrontView | null = world && stops.length ? { world, stops, day: !night, motion } : null;
  const latest = useRef(view);
  latest.current = view;
  usePictureOnTop(() => (world ? page.current : null), Boolean(world));

  const shown = Boolean(view);
  useEffect(() => {
    const box = host.current;
    if (!shown || !box) return;
    let here = true;
    void Promise.all([theFront(), painted()]).then(([f]) => {
      if (!here) return;
      if (!f) return setState("none");
      f.attach(box, latest.current!, { onStep: setStep, onDrawn: setDrawn });
      stage.current = f; setState("ready");
    });
    return () => { here = false; stage.current?.detach(box); stage.current = null; };
  }, [shown]);
  useEffect(() => { if (view) stage.current?.set(view); }, [world, stops, night, motion, state]);
  useEffect(() => onSheet((on) => stage.current?.hold(on)), [state]);
  // Without the moving picture the words still go on by themselves.
  useEffect(() => {
    if (state !== "none" || motion === "still") return;
    const t = setTimeout(() => setStep((i) => (i + 1) % ABOUT.length), step ? 10_000 : 13_000);
    return () => clearTimeout(t);
  }, [state, step, motion]);

  // The still picture stays until the moving one has faded in over it.
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    if (!drawn) return setCovered(false);
    const t = setTimeout(() => setCovered(true), 1100);
    return () => clearTimeout(t);
  }, [drawn]);

  // The words do not wait for the library.
  const begun = boot && fields ? boot.answers.length > 0 || fields.some((f) => f.books.some((b) => b.status !== "want")) : localStorage.getItem(BEGUN) === "yes";
  const known = Boolean(boot && fields);
  useEffect(() => { if (known) localStorage.setItem(BEGUN, begun ? "yes" : "no"); }, [known, begun]);
  const settings = <Link className="tool" to="/settings" aria-label="Settings" onClick={() => tap()}><Icon name="settings" /></Link>;
  const go = <Link className="btn main big" to="/today" onClick={() => tap(true)}>{begun ? "Continue the journey" : "Begin the journey"}</Link>;
  const by = <Link className="front-by" to="/maker" onClick={() => tap()}>by <span>{MAKER.signature}</span></Link>;
  if (!world) return (
    <section className="front-plain" aria-label="Home"><header className="place-head"><div><p className="soft">The Human Foundation</p>{by}</div><div className="tools">{settings}</div></header><h1>{CORE_QUESTION}</h1>{ABOUT.map((t) => <p key={t}>{t}</p>)}{go}</section>
  );
  return (
    <section ref={page} className={`front ${world} ${state}`} aria-label="Home">
      <div ref={host} className="front-view">{!covered && <img key={world} decoding="sync" style={{ opacity: 0 }} onLoad={(e) => { e.currentTarget.style.opacity = "1"; }} src={`/worlds/home-${world === "hall" ? "tower" : state === "none" ? "spiral" : "sky"}.webp`} alt="" />}</div>
      <header className="front-bar"><div><p>The Human Foundation</p>{by}</div><div className="tools"><WorldSwitch />{settings}</div></header>
      <h1>{CORE_QUESTION}</h1>
      <div className="front-words">
        {/* A screen reader gets the whole text at once, and is not interrupted by it changing. */}
        <div className="visually-hidden">{ABOUT.map((t) => <p key={t}>{t}</p>)}</div>
        <p key={step} className="front-says" aria-hidden="true">{ABOUT[step]}</p>
        <div className="front-steps" role="group" aria-label="Parts of the story">{ABOUT.map((t, i) => <button key={t} type="button" aria-label={`Part ${i + 1} of ${ABOUT.length}`} aria-current={i === step || undefined} onClick={() => { tap(); setStep(i); stage.current?.show(i); }}><i /></button>)}</div>
        {go}
      </div>
    </section>
  );
}

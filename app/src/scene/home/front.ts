import type * as T from "three";
import { pace, prepare, renderer, Rhythm } from "../draw.ts";
import type { Stop } from "../place.ts";
import { Spiral } from "./spiral.ts";
import { Tower } from "./tower.ts";

export interface Frame {
  t: number; dt: number;
  /** Seconds since the page opened, or since the way began again. */
  since: number;
  /** Where the way has come to: a field for each whole number from 0. It begins a little before the first and ends past the last. */
  at: number;
  pixels: number;
}
export interface Front {
  /** What has to be here before its first picture is worth showing. Until then a still one stands in its place. */
  readonly ready: Promise<unknown>;
  readonly scene: T.Scene; readonly camera: T.PerspectiveCamera;
  set(stops: Stop[], day: boolean): void;
  resize(width: number, height: number): void;
  /** Says whether something is still on its way. */
  frame(f: Frame): boolean;
}
export interface FrontView {
  world: "hall" | "sky"; stops: Stop[]; day: boolean;
  /** Gliding all the way, one picture after another where the phone has animations switched off, or standing still. A weak phone never glides. */
  motion: "glide" | "steps" | "still";
}
interface Hooks { onStep?: (i: number) => void; /** Whether the moving picture is there, or the still one has to stand in for it. */ onDrawn?: (yes: boolean) => void }

/** Before the first field, and past the last one. */
const BEFORE = -0.9, PAST = 1.06;
/** Seconds for each field on the way, times the way is gone before it rests, and seconds for the change from the end to the beginning. */
const EACH = 3, ROUNDS = 2, TURN = 1.1;
/** Behind the words and in slow movement nobody sees more sharpness than this. */
const SHARP = 1.75;

/**
 * Draws the first page. Nobody has to touch it: it goes past all the fields by itself and tells the page which part of
 * the story it has come to. After a few rounds it rests, so that a phone left open does not lose its charge.
 */
export class FrontStage {
  private made: Partial<Record<"hall" | "sky", Front>> = {};
  private view!: FrontView; private hooks: Hooks = {}; private host: HTMLElement | null = null;
  private time = 0; private at = BEFORE; private step = 0; private round = 0; private since = 0; private clock = 0;
  private last = 0; private asked = 0; private busyUntil = 0; private later = 0;
  private calm = 0; private moved = false; private rhythm = new Rhythm(); private tick = 0; private first = 0; private steady = 0;
  private showing = true; private held = false; private fitted = "";
  private seen: IntersectionObserver; private sized: ResizeObserver;
  private r: T.WebGLRenderer;

  constructor(r: T.WebGLRenderer) {
    this.r = r;
    this.seen = new IntersectionObserver(([e]) => { this.showing = e.isIntersecting; if (this.showing) this.wake(); });
    this.sized = new ResizeObserver(() => this.fit());
    document.addEventListener("visibilitychange", () => { if (!document.hidden && this.host) { this.round = 0; this.wake(); } });
  }
  private get front(): Front { return (this.made[this.view.world] ??= new (this.view.world === "hall" ? Tower : Spiral)(() => { this.calm = performance.now() + 500; this.wake(); })); }

  /** When each part of the story begins, and how far the way has come by then. The first text is the longest, so it stays the longest. */
  private get story(): { starts: number[]; end: number; way: [number, number][] } {
    const n = this.view.stops.length, half = ((n - 1) * EACH) / 2, a = 13, b = a + 8, c = b + half, d = c + half, end = d + 12;
    return { starts: [0, a, b, c, d], end, way: [[0, BEFORE], [a, -0.3], [b, 0.55], [c, (n - 1) / 2 + 0.4], [d, n - 0.9], [d + 5, n - 1 + PAST], [end, n - 1 + PAST]] };
  }

  attach(host: HTMLElement, view: FrontView, hooks: Hooks): void {
    this.host = host; this.hooks = hooks; this.showing = true; this.fitted = "";
    delete this.r.domElement.dataset.drawn; this.first = 0;
    host.prepend(this.r.domElement);
    this.seen.observe(host); this.sized.observe(host);
    this.view = view; this.begin(); this.round = 0;
    this.set(view);
  }
  detach(host: HTMLElement): void {
    if (this.host !== host) return;
    clearTimeout(this.later); this.seen.disconnect(); this.sized.disconnect(); this.r.domElement.remove(); host.classList.remove("turning", "turned");
    if (this.asked) { cancelAnimationFrame(this.asked); this.asked = 0; }
    this.host = null; this.hooks = {}; this.held = false;
  }
  set(view: FrontView): void {
    if (this.view.world !== view.world) { this.view = view; this.fitted = ""; this.host?.classList.remove("turning", "turned"); this.begin(); if (this.r.domElement.dataset.drawn) { delete this.r.domElement.dataset.drawn; this.first = 0; this.hooks.onDrawn?.(false); } }
    this.view = view;
    this.front.set(view.stops, view.day);
    this.fit();
    this.wake();
  }
  hold(on: boolean): void { if (on !== this.held) { this.held = on; if (on) clearTimeout(this.later); else { this.fit(); this.wake(); } } }
  /** Goes to one part of the story, and on from there. */
  show(i: number): void { this.time = this.story.starts[i] + 0.01; this.round = 0; this.host?.classList.remove("turning"); this.tell(i); this.wake(); }

  private get still(): boolean { return this.view.motion !== "glide" || pace.weak; }
  private begin(): void { this.time = 0; this.at = BEFORE; this.since = this.still ? 99 : 0; this.tell(0); }
  private start(): void { this.time = this.clock = 0; this.at = this.still ? this.at : BEFORE; this.since = this.still ? 99 : 0; }
  private tell(i: number): void { if (i !== this.step) { this.step = i; this.hooks.onStep?.(i); } }
  private fit(): void {
    if (!this.host || this.held) return;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    const sharp = Math.min(SHARP, pace.pixels), size = `${w} ${h} ${sharp}`;
    if (size === this.fitted) return;
    this.fitted = size;
    this.r.setPixelRatio(sharp); this.r.setSize(w, h, false);
    // The words above and below need the same room on every phone. On a short one the scene steps back to fit between them.
    const f = this.front; f.camera.aspect = w / h; f.camera.zoom = Math.max(0.6, Math.min(1, (h - 358) / h / 0.52)); f.resize(w, h);
    // A new size empties the canvas. It is filled again at once, or the picture would be gone for a moment.
    if (this.r.domElement.dataset.drawn) { f.camera.updateProjectionMatrix(); this.r.clear(); this.r.render(f.scene, f.camera); }
    this.wake();
  }
  private wake(): void {
    clearTimeout(this.later);
    this.busyUntil = Math.max(this.busyUntil, performance.now() + (this.view && this.still ? 0 : 700));
    if (!this.asked && this.host && !document.hidden && !this.held) { this.last = this.tick = performance.now(); this.asked = requestAnimationFrame(this.draw); }
  }
  private draw = (now: number): void => {
    this.asked = 0;
    if (!this.host || this.r.getContext().isContextLost() || document.hidden || !this.showing || this.held) return;
    // How long the phone took since the last turn of the glass, whether it got a picture or not
    const took = (now - this.tick) / 1000, seen = Boolean(this.r.domElement.dataset.drawn);
    this.tick = now;
    if (seen && this.moved && !this.still && pace.took(took, now > this.calm)) this.fit();
    if (seen && !this.rhythm.due(now, 60)) { this.asked ||= requestAnimationFrame(this.draw); return; }
    const { starts, end, way } = this.story, still = this.still, raw = (now - this.last) / 1000, dt = still ? 1 : Math.min(0.1, Math.max(0.001, raw)), rests = this.round >= ROUNDS || pace.warm;
    this.last = now;
    if (!still && !rests) {
      this.time += dt; this.clock += dt;
      if (this.time > end - TURN) this.host.classList.add("turning", "turned");
      if (this.time >= end) { this.begin(); this.round++; this.host.classList.remove("turning"); }
    }
    this.since += dt;
    this.tell(starts.findLastIndex((s) => this.time >= s));
    // Without movement each part has one picture: the entrance, Book Zero, an early field, a later one, and the open.
    const n = this.view.stops.length, k = Math.max(1, way.findIndex(([s]) => s > this.time)), [t0, a0] = way[k - 1] ?? way[0], [t1, a1] = way[k] ?? way[way.length - 1];
    const goal = still ? [BEFORE, 0, Math.min(1, n - 1), Math.max(0, n - 4), n - 1 + PAST][this.step] : a0 + ((a1 - a0) * Math.min(1, (this.time - t0) / Math.max(0.01, t1 - t0)));
    // Corners in the pace are rounded off. A jump to another part is a jump.
    this.at = still || Math.abs(goal - this.at) > 2.5 ? goal : this.at + (goal - this.at) * (1 - Math.exp(-dt * 1.5));
    // Until it is shown, everything takes its place at once.
    const fading = this.front.frame({ t: this.clock, dt: seen ? dt : 1, since: this.since, at: this.at, pixels: Math.min(SHARP, pace.pixels) });
    this.front.camera.updateProjectionMatrix();
    if (!prepare(this.r, this.front.scene, this.front.camera, this.front.ready, () => this.wake())) { this.start(); this.first = 0; this.moved = false; return; }
    this.r.clear(); this.r.render(this.front.scene, this.front.camera);
    // The first pictures are the hardest for a phone. They are drawn unseen, and the way begins when they come evenly.
    if (!seen) {
      this.first ||= now; this.steady = took < 0.03 ? this.steady + 1 : 0;
      if (still || this.steady > 2 || now - this.first > 350) { this.r.domElement.dataset.drawn = "true"; this.hooks.onDrawn?.(true); }
      this.start();
    }
    this.moved = true;
    if (!this.asked && (!seen || fading || (!still && !rests) || now < this.busyUntil)) this.asked = requestAnimationFrame(this.draw);
    else if (!this.asked) {
      this.moved = false;
      if (this.view.motion !== "still" && this.round < ROUNDS) { clearTimeout(this.later); this.later = window.setTimeout(() => { const next = (this.step + 1) % starts.length; if (!next) this.round++; this.time = starts[next] + 0.01; this.tell(next); this.wake(); }, this.step ? 10_000 : 13_000); }
    }
  };
}

let one: FrontStage | null | undefined;
export function frontStage(): FrontStage | null {
  if (one === undefined) { const r = renderer(); one = r && new FrontStage(r); }
  return one;
}

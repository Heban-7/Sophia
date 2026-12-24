import type * as T from "three";
import { renderer } from "../draw.ts";
import type { Stop } from "../place.ts";
import { Gathering } from "./gathering.ts";
import { Human } from "./human.ts";
import { Spiral } from "./spiral.ts";
import { Walk } from "./walk.ts";

export type Design = "gathering" | "walk" | "human" | "spiral";
export interface Frame {
  t: number; dt: number;
  /** Seconds since the page opened, for the first movement. Very large when there is none. */
  since: number;
  /** The field that is spoken of, and the way there: between two whole numbers one becomes the other. */
  now: number; pos: number;
  /** How far the light has come on its way to the next field, 0 to 1. */
  next: number;
  /** The finger, from -1 to 1 in both directions, y upwards. `on` fades in and out with it. */
  x: number; y: number; on: number;
  /** For the walk: how far down the page is, 0 to 1. */
  walk: number;
  pixels: number;
}
export interface Front {
  readonly scene: T.Scene; readonly camera: T.PerspectiveCamera;
  /** How many fields one swipe across the screen passes, and how softly it settles. 0 means the finger is a lamp. */
  readonly swipe: number; readonly spring: [stiff: number, damp: number];
  set(stops: Stop[], day: boolean): void;
  resize(width: number, height: number): void;
  /** Says whether something is still on its way. */
  frame(f: Frame): boolean;
  /** Which field is at this place in the picture, or -1. */
  at(x: number, y: number): number;
}
export interface FrontView { design: Design; stops: Stop[]; day: boolean; motion: boolean }
interface Hooks { onNow?: (i: number) => void; onEnter?: (i: number) => void }

const make: Record<Design, (changed: () => void) => Front> = { gathering: (c) => new Gathering(c), walk: (c) => new Walk(c), human: (c) => new Human(c), spiral: (c) => new Spiral(c) };
/** How long a field stays before the light goes on to the next one by itself, in seconds. */
const STAY = 5.2;
/** Designs that have made their entrance since the app was opened. */
const entered = new Set<Design>();

/** Draws the first page. Left alone it goes once round all the fields, and then rests until it is touched. */
export class FrontStage {
  private made: Partial<Record<Design, Front>> = {};
  private view!: FrontView; private hooks: Hooks = {}; private host: HTMLElement | null = null;
  private goal = 0; private pos = 0; private speed = 0; private told = 0;
  private stay = 0; private since = 0; private clock = 0; private flow = 0; private liveUntil = 0; private busyUntil = 0; private last = 0; private asked = 0;
  private x = 0; private y = 0; private on = 0; private quietUntil = 0; private walked = 0; private walk = 0;
  private drag: { id: number; x: number; y: number; t: number; moved: number; way: "" | "x"; pos: number } | null = null;
  private slow = 0; private calm = 0; private later = 0; private moved = false; private pixels = Math.min(2, devicePixelRatio || 1);
  private showing = true; private held = false;
  private seen: IntersectionObserver; private sized: ResizeObserver;
  private r: T.WebGLRenderer;

  constructor(r: T.WebGLRenderer) {
    this.r = r;
    this.seen = new IntersectionObserver(([e]) => { this.showing = e.isIntersecting; if (this.showing) this.wake(700, 9000); });
    this.sized = new ResizeObserver(() => this.fit());
    document.addEventListener("visibilitychange", () => { if (!document.hidden && this.host) this.wake(700, 30_000); });
  }
  private get front(): Front { return (this.made[this.view.design] ??= make[this.view.design](() => { this.calm = performance.now() + 500; this.wake(1500); })); }

  attach(host: HTMLElement, view: FrontView, at: number, hooks: Hooks): void {
    this.host = host; this.hooks = hooks; this.showing = true;
    delete this.r.domElement.dataset.drawn;
    host.prepend(this.r.domElement);
    host.addEventListener("pointerdown", this.down);
    this.seen.observe(host); this.sized.observe(host);
    this.goal = this.pos = this.told = at; this.speed = this.stay = this.on = this.flow = 0;
    this.set(view, true);
  }
  detach(host: HTMLElement): void {
    if (this.host !== host) return;
    host.removeEventListener("pointerdown", this.down);
    this.lift(); clearTimeout(this.later); this.seen.disconnect(); this.sized.disconnect(); this.r.domElement.remove();
    if (this.asked) { cancelAnimationFrame(this.asked); this.asked = 0; }
    this.host = null; this.hooks = {}; this.held = false;
  }
  set(view: FrontView, first = false): void {
    const other = first || this.view?.design !== view.design;
    this.view = view;
    if (other) { this.since = entered.has(view.design) || !view.motion ? 99 : 0; entered.add(view.design); }
    this.front.set(view.stops, view.day);
    this.fit();
    this.wake(900, 62_000);
  }
  hold(on: boolean): void { if (on !== this.held) { this.held = on; clearTimeout(this.later); if (!on) { this.fit(); this.wake(700, 12_000); } } }
  /** The page was scrolled this far through the walk. */
  walkTo(p: number): void { this.walk = p; this.wake(900, 9000); }
  turn(by: number): void { this.go(this.goal + by); }

  private go(goal: number): void { this.goal = goal; this.stay = 0; this.tell(); this.wake(900, 30_000); }
  private tell(): void { const n = this.view.stops.length, i = ((Math.round(this.goal) % n) + n) % n; if (i !== this.told) { this.told = i; this.hooks.onNow?.(i); } }
  private fit(): void {
    if (!this.host || this.held) return;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.r.setPixelRatio(this.pixels); this.r.setSize(w, h, false);
    // The words above and below need the same room on every phone. On a short one the scene steps back to fit between them.
    const f = this.front; f.camera.aspect = w / h; f.camera.zoom = Math.max(0.6, Math.min(1, (h - 325) / h / 0.56)); f.resize(w, h);
    this.wake();
  }

  /* A finger */
  private place(e: PointerEvent): void { const b = this.host!.getBoundingClientRect(); this.x = ((e.clientX - b.left) / b.width) * 2 - 1; this.y = 1 - ((e.clientY - b.top) / b.height) * 2; }
  private down = (e: PointerEvent): void => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    this.lift();
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0, way: "", pos: this.pos };
    this.place(e);
    addEventListener("pointermove", this.move); addEventListener("pointerup", this.up); addEventListener("pointercancel", this.lift);
    this.wake(900, 30_000);
  };
  private move = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id || !this.host) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.moved = Math.max(d.moved, Math.hypot(dx, dy));
    if (!d.way && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) d.way = "x";
    this.place(e);
    const { swipe } = this.front;
    if (d.way && swipe) { this.pos = d.pos - (dx / this.host.clientWidth) * swipe; this.speed = 0; }
    // The lamp chooses whoever it falls on.
    else if (d.way && this.view.design !== "walk") { const i = this.front.at(this.x, this.y); if (i >= 0 && i !== this.told) this.go(i); }
    this.quietUntil = performance.now() + 5000;
    this.wake(900, 30_000);
  };
  private up = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id || !this.host) return;
    this.place(e); this.lift();
    this.quietUntil = performance.now() + 5000;
    const { swipe } = this.front, dx = e.clientX - d.x;
    if (d.moved < 9 && e.timeStamp - d.t < 600) {
      const i = this.front.at(this.x, this.y);
      if (i >= 0 && (i === this.told || this.view.design === "walk")) this.hooks.onEnter?.(i);
      else if (i >= 0) { const n = this.view.stops.length; let by = i - this.told; if (swipe) { if (by > n / 2) by -= n; if (by < -n / 2) by += n; this.go(Math.round(this.goal) + by); } else this.go(i); }
    } else if (d.way && swipe) this.go(Math.abs(dx) < 36 ? Math.round(d.pos) : dx < 0 ? Math.max(Math.round(this.pos), Math.round(d.pos) + 1) : Math.min(Math.round(this.pos), Math.round(d.pos) - 1));
    this.wake(900, 30_000);
  };
  private lift = (): void => { this.drag = null; removeEventListener("pointermove", this.move); removeEventListener("pointerup", this.up); removeEventListener("pointercancel", this.lift); };

  private wake(ms = 700, alive = 0): void {
    const now = performance.now();
    clearTimeout(this.later);
    // Without movement one picture is enough.
    this.busyUntil = Math.max(this.busyUntil, now + (this.view?.motion === false ? 0 : ms));
    if (this.view?.motion) this.liveUntil = Math.max(this.liveUntil, now + alive);
    if (!this.asked && this.host && !document.hidden && !this.held) { this.last = now; this.asked = requestAnimationFrame(this.draw); }
  }
  private draw = (now: number): void => {
    this.asked = 0;
    if (!this.host || this.r.getContext().isContextLost() || document.hidden || !this.showing || this.held) return;
    const still = !this.view.motion, front = this.front, n = this.view.stops.length, raw = (now - this.last) / 1000, dt = still ? 1 : Math.min(0.1, Math.max(0.001, raw));
    this.last = now;
    const alive = still || now > this.liveUntil ? 0 : 1;
    this.flow += (alive - this.flow) * (1 - Math.exp(-dt * (alive ? 2.4 : 0.9))); if (!alive && this.flow < 0.012) this.flow = 0;
    this.clock += dt * this.flow; this.since += dt;
    this.on += ((this.drag ? 1 : 0) - this.on) * (1 - Math.exp(-dt * (this.drag ? 9 : 2.2))); if (!this.drag && this.on < 0.004) this.on = 0;
    // Left alone, the light goes on to the next field.
    const waits = still || this.view.design === "walk" || Boolean(this.drag) || now < this.quietUntil || !alive;
    if (!waits) { this.stay += Math.min(1, raw); if (this.stay > STAY) { this.goal = Math.round(this.goal) + 1; this.stay = 0; this.tell(); } }
    if (!(this.drag?.way && front.swipe)) {
      const [k, c] = front.spring;
      if (still || (Math.abs(this.goal - this.pos) < 0.0004 && Math.abs(this.speed) < 0.002)) { this.pos = this.goal; this.speed = 0; }
      else for (let left = dt; left > 0; left -= 0.008) { const h = Math.min(0.008, left); this.speed += (k * (this.goal - this.pos) - c * this.speed) * h; this.pos += this.speed * h; }
    }
    // Steps of the scroll become a walk.
    this.walked = still || Math.abs(this.walk - this.walked) < 0.00005 ? this.walk : this.walked + (this.walk - this.walked) * (1 - Math.exp(-dt * 7));
    const fading = front.frame({ t: this.clock, dt, since: this.since, now: ((Math.round(this.goal) % n) + n) % n, pos: this.pos, next: Math.min(1, this.stay / STAY), x: this.x, y: this.y, on: this.on, walk: this.walked, pixels: this.pixels });
    front.camera.updateProjectionMatrix();
    this.r.clear(); this.r.render(front.scene, front.camera);
    this.r.domElement.dataset.drawn = "true";
    const moving = Boolean(this.drag) || fading || this.on > 0 || this.pos !== this.goal || this.walk !== this.walked;
    // A phone that cannot keep up gets fewer pixels, and in the end only the pictures it needs.
    // While a new picture is being taken in, one of them may be late. That says nothing about the phone.
    if (this.moved && now > this.calm) this.slow = raw > 0.040 ? this.slow + Math.min(14, raw / 0.040) : Math.max(0, this.slow - 0.34);
    if (this.slow > 24 && this.pixels > 0.75) { this.pixels = Math.max(0.75, this.pixels - 0.5); this.slow = 0; this.fit(); }
    this.moved = moving || this.flow > 0;
    if (!this.asked && (moving || now < this.busyUntil || (this.flow > 0 && this.slow < 60))) this.asked = requestAnimationFrame(this.draw);
    // On a phone that rests in between, the light still goes on to the next field when it is time.
    else if (!this.asked && !waits) { this.stay = Math.min(this.stay, STAY); const wait = (STAY - this.stay) * 1000; this.later = window.setTimeout(() => { this.goal = Math.round(this.goal) + 1; this.stay = 0; this.tell(); this.wake(900); }, Math.max(600, wait)); }
  };
}

let one: FrontStage | null | undefined;
export function frontStage(): FrontStage | null {
  if (one === undefined) { const r = renderer(); one = r && new FrontStage(r); }
  return one;
}

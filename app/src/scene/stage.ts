import * as T from "three";
import { pace, prepare, renderer, Rhythm } from "./draw.ts";
import { Hall } from "./hall.ts";
import { Sky } from "./sky.ts";
import type { Frame, Place, Stop } from "./place.ts";

export interface View {
  world: "hall" | "sky"; stops: Stop[]; day: boolean; motion: boolean;
  /** Turn among the fields, stand before one, or read beside it. */
  mode: "journey" | "field" | "room";
  /** For the reading room: how far the session has come, 0 to 1. */
  lit?: number;
}
interface Hooks { onAt?: (i: number) => void; onEnter?: (i: number) => void }

/**
 * One canvas for both worlds. It moves while you touch it and for a while afterwards. Then everything slows down and
 * comes to rest, the way a wheel does, and nothing is drawn until you touch it again. It never listens to the phone's
 * motion sensor: that is never quite still, and made the view tremble on a table.
 */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  private r: T.WebGLRenderer;
  private worlds: { hall?: Place; sky?: Place } = {};
  private view!: View;
  private hooks: Hooks = {};
  private host: HTMLElement | null = null;
  private at = 0; private goal = 0; private speed = 0;
  private spin = 0; private turning = 0; private home = 0;
  private near = 0; private room = 0; private lit = 0;
  private travel = 0; private going: "hall" | "sky" = "hall";
  /** How alive the scene is, from 0 at rest to 1. Its clock runs at this pace. */
  private flow = 0; private liveUntil = 0;
  private last = 0; private clock = 0; private busyUntil = 0; private asked = 0; private moved = false;
  private drag: { id: number; x: number; y: number; from: number; goal: number; spin: number; way: "" | "x"; t: number; moved: number } | null = null;
  private seen: IntersectionObserver; private sized: ResizeObserver;
  private veil = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  private veilScene = new T.Scene(); private flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private showing = false; private held = false; private fitted = "";
  private rhythm = new Rhythm(); private tick = 0; private busy = false; private on: Place | null = null;

  constructor(r: T.WebGLRenderer) {
    this.r = r; this.canvas = r.domElement;
    this.veilScene.add(this.veil);
    this.canvas.addEventListener("webglcontextrestored", () => this.wake());
    this.seen = new IntersectionObserver(([e]) => { this.showing = e.isIntersecting; if (this.showing) this.wake(700, 8_000); });
    this.sized = new ResizeObserver(() => this.fit());
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.wake(700, 8_000); });
  }

  attach(host: HTMLElement, view: View, at: number, hooks: Hooks): void {
    this.host = host; this.hooks = hooks; this.fitted = "";
    delete this.canvas.dataset.drawn;
    host.prepend(this.canvas);
    host.addEventListener("pointerdown", this.down);
    this.seen.observe(host); this.sized.observe(host);
    this.near = view.mode === "field" ? 1 : 0; this.room = view.mode === "room" ? 1 : 0; this.lit = view.lit ?? 0;
    this.travel = view.world === "sky" ? 1 : 0; this.going = view.world;
    this.at = this.goal = at; this.speed = this.spin = this.turning = 0; this.showing = true;
    this.set(view, true);
    this.fit();
  }
  detach(host: HTMLElement): void {
    if (this.host !== host) return;
    host.removeEventListener("pointerdown", this.down);
    this.lift();
    this.seen.disconnect(); this.sized.disconnect();
    this.canvas.remove();
    if (this.asked) { cancelAnimationFrame(this.asked); this.asked = 0; }
    this.host = null; this.hooks = {}; this.held = false;
  }
  set(view: View, first = false): void {
    this.view = view;
    this.going = view.world;
    this.world(view.world).set(view.stops, view.day);
    // While you read, only the light moves on, now and then. In between nothing is drawn and the battery rests.
    this.wake(700, view.mode === "room" && !first ? 0 : 15_000);
  }
  /** Stands still while something lies over it. */
  hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    if (!on) { this.fit(); this.wake(700, 8_000); }
  }
  /** Turns to a field, the short way round. */
  turnTo(i: number): void {
    const n = this.view.stops.length;
    let by = (i - this.goal) % n;
    if (this.view.stops.length >= 8) { if (by > n / 2) by -= n; if (by < -n / 2) by += n; }
    this.goal += by; this.spin = this.turning = 0;
    this.tell();
    this.wake(700, 15_000);
  }

  private world(name: "hall" | "sky"): Place {
    const known = this.worlds[name];
    if (known) return known;
    const made = name === "hall" ? new Hall(() => this.wake(1200)) : new Sky(() => this.wake(1200));
    made.set(this.view.stops, this.view.day);
    if (this.host) made.resize(this.host.clientWidth / Math.max(1, this.host.clientHeight));
    return (this.worlds[name] = made);
  }
  private fit(): void {
    if (!this.host) return;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h || this.held) return;
    const now = `${w} ${h} ${pace.pixels}`;
    if (now === this.fitted) return;
    this.fitted = now;
    this.r.setPixelRatio(pace.pixels); this.r.setSize(w, h, false);
    for (const p of Object.values(this.worlds)) p?.resize(w / h);
    // A new size empties the canvas. It is filled again at once, or the picture would be gone for a moment.
    if (this.canvas.dataset.drawn && this.on) { this.on.camera.updateProjectionMatrix(); this.r.clear(); this.r.render(this.on.scene, this.on.camera); }
    this.wake();
  }
  private tell(): void {
    const n = this.view.stops.length, i = ((Math.round(this.goal) % n) + n) % n;
    if (i !== this.home) { this.home = i; this.hooks.onAt?.(i); }
  }

  /* A finger */
  private down = (e: PointerEvent): void => {
    if ((e.target as HTMLElement).closest("a, button, input, textarea")) return;
    this.lift();
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: this.at, goal: this.goal, spin: this.turning, way: "", t: e.timeStamp, moved: 0 };
    addEventListener("pointermove", this.move); addEventListener("pointerup", this.up); addEventListener("pointercancel", this.lift);
  };
  private move = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id || !this.host) return;
    const x = e.clientX - d.x;
    d.moved = Math.max(d.moved, Math.hypot(x, e.clientY - d.y));
    if (!d.way && Math.abs(x) > 7 && Math.abs(x) > Math.abs(e.clientY - d.y)) {
      // The finger takes hold of the hall where it is now. What was left of the last turn does not count.
      d.way = "x"; d.from = this.at + (x / this.host.clientWidth) * 1.05; this.speed = 0; this.last16 = e.timeStamp - 16;
    }
    if (!d.way) return;
    const w = this.host.clientWidth;
    if (this.view.mode === "journey") {
      const next = this.within(d.from - (x / w) * 1.05);
      this.speed = this.speed * 0.6 + ((next - this.at) / Math.max(8, e.timeStamp - this.last16)) * 0.4;
      this.at = next;
    } else { const next = Math.max(-1.25, Math.min(1.25, d.spin + (x / w) * 2.6)); this.speed = (next - this.turning) / Math.max(8, e.timeStamp - this.last16); this.turning = next; }
    this.last16 = e.timeStamp;
    this.wake(700, 15_000);
  };
  private last16 = 0;
  private up = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id || !this.host) return;
    this.lift();
    if (d.moved < 9 && e.timeStamp - d.t < 500) {
      const box = this.host.getBoundingClientRect(), x = (e.clientX - box.left) / box.width;
      if (this.view.mode === "journey") { if (x < 0.2) this.turnTo(this.home - 1); else if (x > 0.8) this.turnTo(this.home + 1); else this.hooks.onEnter?.(this.home); }
      else this.turning = this.turning > 0.2 ? -0.9 : 0.9;
    } else if (this.view.mode === "journey") {
      const throwBy = Math.max(-1, Math.min(1, this.speed * 190));
      const across = e.clientX - d.x, on = Math.round(this.at + throwBy);
      // A clear swipe always goes at least one field on, even if the last turn was not over yet.
      const goal = Math.abs(across) < 40 ? on : across < 0 ? Math.max(on, d.goal + 1) : Math.min(on, d.goal - 1);
      this.goal = this.view.stops.length >= 8 ? goal : Math.max(0, Math.min(this.view.stops.length - 1, goal));
      this.tell();
    } else this.turning = this.view.world === "sky" ? 0 : Math.max(-1.25, Math.min(1.25, this.turning + this.speed * 120));
    if (this.view.mode === "journey") this.speed = Math.max(-3.2, Math.min(3.2, this.speed * 1000)); else this.speed = 0;
    this.wake(700, 15_000);
  };
  private lift = (): void => {
    this.drag = null;
    removeEventListener("pointermove", this.move); removeEventListener("pointerup", this.up); removeEventListener("pointercancel", this.lift);
  };
  /** With few fields the hall has empty bays, so it stops at the first and the last. */
  private within(at: number): number { return this.view.stops.length >= 8 ? at : Math.max(-0.2, Math.min(this.view.stops.length - 0.8, at)); }

  /* Drawing */

  /** Draws for a moment. `alive` is how long the dust, the flames and the planets keep moving after that. */
  private wake(ms = 700, alive = 0): void {
    const now = performance.now();
    this.busyUntil = Math.max(this.busyUntil, now + (this.view?.motion === false ? 0 : ms));
    if (this.view?.motion !== false) this.liveUntil = Math.max(this.liveUntil, now + alive);
    if (!this.asked && this.host && !document.hidden && !this.held) { this.last = this.tick = now; this.asked = requestAnimationFrame(this.draw); }
  }
  private draw = (now: number): void => {
    this.asked = 0;
    if (!this.host || this.r.getContext().isContextLost() || document.hidden || !this.showing || this.held) return;
    const took = (now - this.tick) / 1000;
    this.tick = now;
    if (this.moved && pace.took(took, true)) this.fit();
    // A turn of the hall is smooth. Dust, flames and planets do well with fewer pictures.
    if (this.canvas.dataset.drawn && !this.rhythm.due(now, this.busy ? 60 : 30)) { this.asked ||= requestAnimationFrame(this.draw); return; }
    const v = this.view, still = !v.motion, raw = (now - this.last) / 1000, dt = still ? 1 : Math.min(0.1, Math.max(0.001, raw));
    this.last = now;
    // It gathers pace quickly and loses it slowly. Nothing ever starts or stops with a jerk.
    const alive = still || now > this.liveUntil || pace.warm ? 0 : 1;
    this.flow += (alive - this.flow) * (1 - Math.exp(-dt * (alive ? 2.4 : 0.9))); if (!alive && this.flow < 0.012) this.flow = 0;
    this.clock += dt * this.flow;
    const go = (from: number, to: number, pace: number) => (still ? to : Math.abs(to - from) < 0.0006 ? to : from + (to - from) * (1 - Math.exp(-dt * pace)));
    if (this.drag?.way && v.mode === "journey") { /* The finger has it. */ }
    else if (still || (Math.abs(this.goal - this.at) < 0.0005 && Math.abs(this.speed) < 0.004)) { this.at = this.goal; this.speed = 0; }
    else {
      // A spring, just soft enough to settle with a breath.
      for (let left = dt; left > 0; left -= 0.008) { const h = Math.min(0.008, left); this.speed += (62 * (this.goal - this.at) - 13.4 * this.speed) * h; this.at += this.speed * h; }
    }
    this.spin = go(this.spin, this.turning, 6.5);
    this.near = go(this.near, v.mode === "field" ? 1 : 0, 3.2);
    this.room = v.mode === "room" ? 1 : 0;
    this.lit = go(this.lit, v.lit ?? 0, 0.9);
    const want = this.going === "sky" ? 1 : 0;
    // Up through the eye of the dome and out among the planets, at an even pace.
    this.travel = still || want === this.travel ? want : want > this.travel ? Math.min(1, this.travel + dt / 2) : Math.max(0, this.travel - dt / 2);

    const here = this.travel < 0.5 ? "hall" : "sky", place = this.world(here), t = this.travel < 0.5 ? this.travel * 2 : (1 - this.travel) * 2;
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    const f: Frame = { t: this.clock, dt, at: this.at, spin: this.spin, near: this.near, room: this.room, lit: this.lit, away: t, hour: v.day ? Math.max(0, Math.min(1, (h - 6) / 12)) : 0.22, pixels: pace.pixels };
    const fading = place.frame(f);
    place.camera.updateProjectionMatrix();
    if (!prepare(this.r, place.scene, place.camera, Promise.resolve(), () => this.wake())) { this.moved = false; return; }
    this.r.clear();
    this.r.render(place.scene, place.camera);
    if (t > 0.5) {
      this.veil.material.color.set(v.day && this.travel < 0.5 ? 0x9db4e8 : 0x0a1230);
      this.veil.material.opacity = Math.min(1, (t - 0.5) / 0.42);
      this.r.render(this.veilScene, this.flat);
    }
    this.canvas.dataset.drawn = "true"; this.on = place;

    const moving = Boolean(this.drag) || fading || this.at !== this.goal || this.spin !== this.turning || this.travel !== want || this.near !== (v.mode === "field" ? 1 : 0) || Math.abs(this.lit - (v.lit ?? 0)) > 0.002;
    this.moved = moving || this.flow > 0; this.busy = moving;
    if (!this.asked && (moving || now < this.busyUntil || (this.flow > 0 && !pace.weak))) this.asked = requestAnimationFrame(this.draw);
  };
}

let one: Stage | null | undefined;
/** The stage, or null on a phone that cannot draw it. */
export function stage(): Stage | null {
  if (one === undefined) { const r = renderer(); one = r && new Stage(r); }
  return one;
}

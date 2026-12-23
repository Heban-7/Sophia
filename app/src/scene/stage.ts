import * as T from "three";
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
 * One canvas for both worlds. It draws only while something moves: a finger, the phone, or for a while after that the
 * dust, the flames and the planets. Then it rests, so it costs nothing while you read what is on the page.
 */
export class Stage {
  readonly canvas = document.createElement("canvas");
  private r: T.WebGLRenderer;
  private worlds: { hall?: Place; sky?: Place } = {};
  private view!: View;
  private hooks: Hooks = {};
  private host: HTMLElement | null = null;
  private at = 0; private goal = 0; private speed = 0;
  private spin = 0; private turning = 0; private home = 0;
  private near = 0; private room = 0; private lit = 0;
  private travel = 0; private going: "hall" | "sky" = "hall";
  private lean: [number, number] = [0, 0]; private leaning: [number, number] = [0, 0];
  private last = 0; private clock = 0; private busyUntil = 0; private asked = 0; private pause = 0; private moved = false;
  private slow = 0; private pixels = Math.min(2, devicePixelRatio || 1);
  private drag: { id: number; x: number; y: number; from: number; goal: number; spin: number; way: "" | "x"; t: number; moved: number } | null = null;
  private seen: IntersectionObserver; private sized: ResizeObserver;
  private veil = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  private veilScene = new T.Scene(); private flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private showing = false;
  broken = false;

  constructor() {
    this.r = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    this.r.toneMapping = T.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap;
    this.r.setClearAlpha(0);
    this.r.autoClear = false;
    this.veilScene.add(this.veil);
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.broken = true; });
    this.canvas.addEventListener("webglcontextrestored", () => { this.broken = false; this.wake(); });
    this.seen = new IntersectionObserver(([e]) => { this.showing = e.isIntersecting; if (this.showing) this.wake(); });
    this.sized = new ResizeObserver(() => this.fit());
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.wake(); });
    window.addEventListener("deviceorientation", (e: DeviceOrientationEvent) => {
      if (!this.host || !this.view.motion || e.gamma === null || e.beta === null) return;
      const x = Math.max(-1, Math.min(1, e.gamma / 28)), y = Math.max(-1, Math.min(1, (e.beta - 48) / 32));
      if (Math.abs(x - this.leaning[0]) + Math.abs(y - this.leaning[1]) < 0.03) return;
      this.leaning = [x, y];
      this.wake(1500);
    });
  }

  attach(host: HTMLElement, view: View, at: number, hooks: Hooks): void {
    this.host = host; this.hooks = hooks;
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
    if (this.pause) { clearTimeout(this.pause); this.pause = 0; }
    this.host = null; this.hooks = {};
  }
  set(view: View, first = false): void {
    this.view = view;
    this.going = view.world;
    this.world(view.world).set(view.stops, view.day);
    // While you read, the light moves on now and then. In between, nothing is drawn and the battery rests.
    this.wake(view.mode === "room" && !first ? 900 : 6000);
  }
  /** Turns to a field, the short way round. */
  turnTo(i: number): void {
    const n = this.view.stops.length;
    let by = (i - this.goal) % n;
    if (this.view.stops.length >= 8) { if (by > n / 2) by -= n; if (by < -n / 2) by += n; }
    this.goal += by; this.speed = 0; this.spin = this.turning = 0;
    this.tell();
    this.wake(8000);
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
    if (!w || !h) return;
    this.r.setPixelRatio(this.pixels); this.r.setSize(w, h, false);
    for (const p of Object.values(this.worlds)) p?.resize(w / h);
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
    if (!d.way && Math.abs(x) > 7 && Math.abs(x) > Math.abs(e.clientY - d.y)) d.way = "x";
    if (!d.way) return;
    const w = this.host.clientWidth;
    if (this.view.mode === "journey") {
      const next = this.hold(d.from - (x / w) * 1.05);
      this.speed = this.speed * 0.6 + ((next - this.at) / Math.max(8, e.timeStamp - this.last16)) * 0.4;
      this.at = this.goal = next;
    } else { const next = d.spin + (x / w) * 4.4; this.speed = (next - this.turning) / Math.max(8, e.timeStamp - this.last16); this.turning = next; }
    this.last16 = e.timeStamp;
    this.wake();
  };
  private last16 = 0;
  private up = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id || !this.host) return;
    this.lift();
    if (d.moved < 9 && e.timeStamp - d.t < 500) {
      const box = this.host.getBoundingClientRect(), x = (e.clientX - box.left) / box.width;
      if (this.view.mode === "journey") { if (x < 0.2) this.turnTo(this.home - 1); else if (x > 0.8) this.turnTo(this.home + 1); else this.hooks.onEnter?.(this.home); }
      else this.turning += Math.PI / 2;
    } else if (this.view.mode === "journey") {
      const throwBy = Math.max(-1, Math.min(1, this.speed * 190));
      const across = e.clientX - d.x, on = Math.round(this.at + throwBy);
      // A clear swipe always goes at least one field on, even if the last turn was not over yet.
      const goal = Math.abs(across) < 40 ? on : across < 0 ? Math.max(on, d.goal + 1) : Math.min(on, d.goal - 1);
      this.goal = this.view.stops.length >= 8 ? goal : Math.max(0, Math.min(this.view.stops.length - 1, goal));
      this.tell();
    } else this.turning += this.speed * 260;
    this.speed = 0;
    this.wake(8000);
  };
  private lift = (): void => {
    this.drag = null;
    removeEventListener("pointermove", this.move); removeEventListener("pointerup", this.up); removeEventListener("pointercancel", this.lift);
  };
  /** With few fields the hall has empty bays, so it stops at the first and the last. */
  private hold(at: number): number { return this.view.stops.length >= 8 ? at : Math.max(-0.2, Math.min(this.view.stops.length - 0.8, at)); }

  /* Drawing */
  private wake(ms = 700): void {
    this.busyUntil = Math.max(this.busyUntil, performance.now() + (this.view?.motion === false ? Math.min(ms, 700) : ms));
    if (this.pause) { clearTimeout(this.pause); this.pause = 0; }
    if (!this.asked && this.host && !document.hidden) { this.last = performance.now(); this.asked = requestAnimationFrame(this.draw); }
  }
  private draw = (now: number): void => {
    this.asked = 0;
    if (!this.host || this.broken || document.hidden || !this.showing) return;
    const v = this.view, still = !v.motion, dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now; this.clock += dt;
    const go = (from: number, to: number, pace: number) => (still ? to : Math.abs(to - from) < 0.0008 ? to : from + (to - from) * (1 - Math.exp(-dt * pace)));
    if (!this.drag?.way) this.at = go(this.at, this.goal, 6.5);
    this.spin = go(this.spin, this.turning, 9);
    this.near = go(this.near, v.mode === "field" ? 1 : 0, 3.2);
    this.room = v.mode === "room" ? 1 : 0;
    this.lit = go(this.lit, v.lit ?? 0, 0.9);
    this.lean = [go(this.lean[0], this.leaning[0], 5), go(this.lean[1], this.leaning[1], 5)];
    const want = this.going === "sky" ? 1 : 0;
    // Up through the eye of the dome and out among the planets, at an even pace.
    this.travel = still ? want : want > this.travel ? Math.min(1, this.travel + dt / 1.7) : Math.max(0, this.travel - dt / 1.7);

    const here = this.travel < 0.5 ? "hall" : "sky", place = this.world(here), t = this.travel < 0.5 ? this.travel * 2 : (1 - this.travel) * 2;
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    const f: Frame = { t: this.clock, dt, at: this.at, spin: this.spin, near: this.near, room: this.room, lit: this.lit, away: t, lean: this.lean, hour: v.day ? Math.max(0, Math.min(1, (h - 6) / 12)) : 0.22, pixels: this.pixels };
    place.frame(f);
    place.camera.updateProjectionMatrix();
    this.r.clear();
    this.r.render(place.scene, place.camera);
    if (t > 0.55) {
      this.veil.material.color.set(v.day || this.travel >= 0.5 ? 0x9db4e8 : 0x0d1638); if (this.travel >= 0.5) this.veil.material.color.set(0x0d1638);
      this.veil.material.opacity = Math.min(1, (t - 0.55) / 0.4);
      this.r.render(this.veilScene, this.flat);
    }
    this.canvas.dataset.drawn = "true";

    const moving = Boolean(this.drag) || this.at !== this.goal || this.spin !== this.turning || this.travel !== want || this.near !== (v.mode === "field" ? 1 : 0) || Math.abs(this.lit - (v.lit ?? 0)) > 0.002;
    // A phone that cannot keep up gets fewer pixels, and in the end only the pictures it needs.
    if (moving && this.moved) this.slow = dt > 0.045 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 14 && this.pixels > 1) { this.pixels = Math.max(1, this.pixels - 0.5); this.slow = 0; this.fit(); }
    this.moved = moving;
    if (this.asked) return;
    if (moving) this.asked = requestAnimationFrame(this.draw);
    // Dust, flames and planets move slowly, so half the pictures are enough for them.
    else if (now < this.busyUntil && this.slow < 20) this.pause = window.setTimeout(() => { this.pause = 0; this.asked = requestAnimationFrame(this.draw); }, 24);
  };
}

let one: Stage | null | undefined;
/** The stage, or null on a phone that cannot draw it. */
export function stage(): Stage | null {
  if (one === undefined) {
    try { one = new Stage(); } catch { one = null; }
  }
  return one;
}

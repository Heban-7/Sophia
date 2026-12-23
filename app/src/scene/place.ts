import type * as T from "three";

/** One field, as the stage needs it. */
export interface Stop { id: string; figure: string; numeral: string; color: string; light: number; books: { read: number; open: boolean; pages: number; color: string }[] }

/** What a world is told for each picture it draws. */
export interface Frame {
  t: number; dt: number;
  /** Which field you face. Between two whole numbers you are turning. */
  at: number;
  /** How far you have turned the figure itself. */
  spin: number;
  /** 0 in the middle, 1 close to one figure. */
  near: number;
  /** 0 or 1: the reading room, where `lit` grows with the minutes. */
  room: number; lit: number;
  /** 0 here, 1 gone to the other world. */
  away: number;
  /** The way the phone is tilted. */
  lean: [number, number];
  /** 0 at dawn, 1 at dusk. */
  hour: number;
  pixels: number;
}
export interface Place {
  readonly scene: T.Scene; readonly camera: T.PerspectiveCamera;
  set(stops: Stop[], day: boolean): void;
  frame(f: Frame): void;
  resize(aspect: number): void;
}
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (t: number): number => t * t * (3 - 2 * t);

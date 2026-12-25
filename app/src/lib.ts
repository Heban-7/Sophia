import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Book, Bootstrap, Category, Settings } from "../../shared/types.ts";
import { today } from "../../shared/dates.ts";
import { DEFAULT_SETTINGS } from "../../shared/types.ts";
import { ask } from "./core.ts";
import { barsFor, onRest, pictureOnTop } from "./phone.ts";

export class ApiError extends Error {}

/** Asks the library for something. It is on this phone, so there is no connection to lose. */
export async function api<T = unknown>(method: string, url: string, data?: unknown): Promise<T> {
  const a = await ask(method, url, data === undefined || data instanceof Uint8Array ? data : JSON.stringify(data));
  const body = JSON.parse(new TextDecoder().decode(a.body) || "null") as { error?: string } | null;
  if (a.status >= 400) throw new ApiError(body?.error ?? `Something went wrong (${a.status}).`);
  return body as T;
}

/** Pictures are kept in the library, so each is fetched once and then held as an address the page can show. */
const pictures = new Map<string, string>();
export function useCover(id: string | null): string | undefined {
  const [url, setUrl] = useState(id ? pictures.get(id) : undefined);
  useEffect(() => {
    if (!id) return setUrl(undefined);
    let here = true;
    const known = pictures.get(id);
    if (known) setUrl(known);
    else void ask("GET", `/covers/${id}`).then((a) => {
      if (a.status !== 200) return;
      const made = URL.createObjectURL(new Blob([a.body], { type: a.type }));
      pictures.set(id, made);
      if (here) setUrl(made);
    }, () => {});
    return () => { here = false; };
  }, [id]);
  return url;
}

export const useApi = <T,>(url: string | null) =>
  useQuery<T>({ queryKey: [url], queryFn: () => api<T>("GET", url!), enabled: url !== null, placeholderData: keepPreviousData });

export const useBooks = () => useApi<Book[]>("/books").data;
export const useBoot = () => useApi<Bootstrap>("/bootstrap").data;
/** How it looked last time, for the moment before the library is open. */
export const remembered: Settings = (() => {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem("sophia-look") ?? "{}") }; } catch { return DEFAULT_SETTINGS; /* A damaged copy is replaced as soon as the settings load. */ }
})();
export const useSettings = (): Settings => useBoot()?.settings ?? remembered;
export const useH24 = () => useSettings().clock === "24";

/* Toasts */
export interface Toast { id: number; text: string; undo?: () => void; problem?: boolean }
let toasts: Toast[] = [];
const watchers = new Set<() => void>();
const emit = () => watchers.forEach((w) => w());
let nextToast = 1;
export function toast(text: string, undo?: () => void, problem = false): void {
  const id = nextToast++;
  toasts = [...toasts.slice(-2), { id, text, undo, problem }];
  emit();
  setTimeout(() => dismiss(id), undo || problem ? 9000 : 4500);
}
export function dismiss(id: number): void {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}
export const useToasts = () => useSyncExternalStore((w) => (watchers.add(w), () => watchers.delete(w)), () => toasts);

/** Sends a change, then refreshes whatever is on screen. The library is on this phone, so that is instant. */
export function useAct() {
  const qc = useQueryClient();
  return useCallback(
    async <T = unknown>(method: string, url: string, data?: unknown, done?: string): Promise<T> => {
      try {
        const out = await api<T>(method, url, data);
        await qc.invalidateQueries();
        if (done) toast(done);
        return out;
      } catch (e) {
        toast((e as Error).message, undefined, true);
        throw e;
      }
    },
    [qc],
  );
}

/** Changes a preference. It shows at once, so a slider or a tick never waits for the answer. */
export function useChange() {
  const act = useAct();
  const qc = useQueryClient();
  return useCallback(
    (p: Partial<Settings>) => {
      void qc.cancelQueries({ queryKey: ["/bootstrap"] });
      qc.setQueryData<Bootstrap>(["/bootstrap"], (b) => b && { ...b, settings: { ...b.settings, ...p } });
      void act("PATCH", "/settings", p).catch(() => void qc.invalidateQueries());
    },
    [act, qc],
  );
}

/** Puts a book just before or after another in your own order. */
export function useReorder() {
  const act = useAct();
  const qc = useQueryClient();
  return useCallback(
    (id: string, target: string, after: boolean, done?: string) => {
      const books = [...(qc.getQueryData<Book[]>(["/books"]) ?? [])].sort((a, b) => a.position - b.position);
      const ids = books.map((b) => b.id).filter((x) => x !== id);
      ids.splice(ids.indexOf(target) + (after ? 1 : 0), 0, id);
      qc.setQueryData<Book[]>(["/books"], (list) => list?.map((b) => ({ ...b, position: ids.indexOf(b.id) })));
      void act("POST", "/books/order", { ids }, done).catch(() => void qc.invalidateQueries());
    },
    [act, qc],
  );
}

/** Deletes with a way back. */
export function useRemove() {
  const act = useAct();
  const qc = useQueryClient();
  return useCallback(
    async (type: "books" | "notes" | "ideas", id: string, done: string) => {
      const item = await api<{ id: string }>("DELETE", `/${type}/${id}`).catch((e: Error) => { toast(e.message, undefined, true); throw e; });
      toast(done, () => void act("POST", `/trash/${item.id}/restore`, {}, "Restored").catch(() => {}));
      // Gone from the lists at once. The rest refreshes after the page for the deleted thing has closed.
      qc.setQueryData<{ id: string }[]>([`/${type}`], (list) => list?.filter((x) => x.id !== id));
      setTimeout(() => void qc.invalidateQueries(), 80);
    },
    [act, qc],
  );
}

/** Runs `save` shortly after the last change, again if it failed, and straight away when leaving the page. */
export function useAutosave<T>(value: T, save: (v: T) => Promise<unknown>, delay = 600) {
  const latest = useRef({ value, save });
  const saved = useRef(value);
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined);
  latest.current = { value, save };
  const flush = useCallback(async (): Promise<void> => {
    clearTimeout(retry.current);
    const { value: v, save: s } = latest.current;
    if (saved.current === v) return;
    const before = saved.current;
    saved.current = v;
    try {
      await s(v);
    } catch {
      if (saved.current === v) saved.current = before;
      retry.current = setTimeout(() => void flush(), 5000);
    }
  }, []);
  useEffect(() => {
    if (saved.current === value) return;
    const t = setTimeout(() => void flush(), delay);
    return () => clearTimeout(t);
  }, [value, delay, flush]);
  // A phone may close an app at any time once it is out of sight.
  useEffect(() => onRest(() => void flush()), [flush]);
  return flush;
}

/** After the page has been painted. Heavy work waits for this, so that a touch is answered with a page first and a moving picture second. */
export const painted = (): Promise<void> => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));

/** False for the first picture of a page, and true right after it. What lies below the screen can wait that long. */
export function useRest(): boolean {
  const [rest, setRest] = useState(false);
  useEffect(() => {
    let here = true;
    void painted().then(() => here && setRest(true));
    return () => { here = false; };
  }, []);
  return rest;
}

/** The date, which can change while the app sleeps in a pocket. */
export const useDay = (): string => useSyncExternalStore((changed) => {
  const t = setInterval(changed, 30_000);
  document.addEventListener("visibilitychange", changed);
  return () => { clearInterval(t); document.removeEventListener("visibilitychange", changed); };
}, today);

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Light or dark lettering, whichever reads better on the cloth. */
export function onCloth(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0594 ? "#ffffff" : "#1a1408";
}
export const clothOf = (b: Pick<Book, "cover_color" | "category_ids">, cats: Category[] = []): string =>
  b.cover_color ?? cats.find((c) => b.category_ids.includes(c.id))?.color ?? "#54606b";
export const motifOf = (b: Pick<Book, "cover_motif" | "category_ids">, cats: Category[] = []): string =>
  b.cover_motif ?? cats.find((c) => b.category_ids.includes(c.id))?.motif ?? "grid";
export const cloth = (hex: string) => ({ "--cloth": hex, "--on-cloth": onCloth(hex) }) as React.CSSProperties;
export const fraction = (b: Pick<Book, "current_page" | "total_pages" | "status">): number =>
  b.status === "finished" ? 1 : b.total_pages ? Math.min(1, b.current_page / b.total_pages) : 0;
export const percent = (b: Parameters<typeof fraction>[0]): number => Math.round(fraction(b) * 100);
export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
export const intOrNull = (s: string): number | null => (s.trim() === "" || Number.isNaN(Number(s)) ? null : Math.round(Number(s)));

/** The sky is always dark. The hall and the simple look follow the phone, unless you chose. */
const isNight = (s: Settings, systemDark: boolean): boolean => s.world === "sky" || s.mode === "night" || (s.mode === "auto" && systemDark);
export function useNight(): boolean {
  const s = useSettings();
  const dark = useSyncExternalStore((changed) => {
    const m = matchMedia("(prefers-color-scheme: dark)");
    m.addEventListener("change", changed);
    return () => m.removeEventListener("change", changed);
  }, () => matchMedia("(prefers-color-scheme: dark)").matches);
  return isNight(s, dark);
}
/** While `find` gives an element that reaches the top edge, the clock is drawn for a dark picture. */
export function usePictureOnTop(find: () => Element | null, on = true): void {
  const latest = useRef(find);
  latest.current = find;
  useEffect(() => {
    if (!on) return;
    const look = () => { const e = latest.current(); pictureOnTop(Boolean(e && e.getBoundingClientRect().bottom > 60)); };
    look();
    const later = setTimeout(look, 400);
    addEventListener("scroll", look, { passive: true });
    return () => { clearTimeout(later); removeEventListener("scroll", look); pictureOnTop(false); };
  }, [on]);
}
export const themeOf = (s: Settings, night: boolean): string => (s.world === "sky" ? "sky" : s.world === "hall" ? (night ? "hall-night" : "hall-day") : night ? s.night_theme : s.day_theme);

export function applyLook(s: Settings, systemDark: boolean, room = false): void {
  const night = room || isNight(s, systemDark);
  const root = document.documentElement;
  root.dataset.world = s.world;
  root.dataset.theme = themeOf(s, night);
  // For first.js, which paints the next opening before anything else is there.
  if (!room) localStorage.setItem("sophia-theme", root.dataset.theme);
  root.dataset.ribbon = s.ribbon;
  root.dataset.face = s.reading_face;
  root.dataset.motion = s.motion ? "on" : "off";
  root.style.setProperty("--reading-size", `${s.text_size}px`);
  root.style.setProperty("--measure", { narrow: "56ch", medium: "66ch", wide: "82ch" }[s.line_width]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).getPropertyValue("--room").trim());
  barsFor(night);
}

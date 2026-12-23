import { KeepAwake } from "@capacitor-community/keep-awake";
import { App } from "@capacitor/app";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Share } from "@capacitor/share";
import type { Reminder } from "../../shared/reminders.ts";

/** Everything that belongs to the phone rather than to the page. In a browser each part does the nearest thing, or nothing. */
export const onPhone = Capacitor.isNativePlatform();
const quietly = (p: Promise<unknown>) => void p.catch(() => {});

/* Files */

function toBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}

/** Hands a file to the reader: the share sheet on a phone, a download in a browser. */
export async function giveFile(name: string, type: string, bytes: Uint8Array): Promise<void> {
  if (!onPhone) {
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  const { uri } = await Filesystem.writeFile({ path: name, data: toBase64(bytes), directory: Directory.Cache });
  await Share.share({ title: name, files: [uri] }).catch((e: Error) => {
    if (!/cancel/i.test(e.message)) throw e;
  });
}

const COPY = "library-copy.db";
const DAILY = /^sophia-\d{4}-\d{2}-\d{2}\.db$/;

/**
 * The library lives in the app's web storage. This keeps a second copy in the app's own files, which Android takes
 * along to a new phone, and one a day in Documents, where it can be reached without Sophia and stays if the app is removed.
 */
export async function keepCopy(bytes: Uint8Array, day: string): Promise<void> {
  if (!onPhone) return;
  const data = toBase64(bytes);
  // Written beside the old copy first, so there is a whole one at every moment.
  await Filesystem.writeFile({ path: `${COPY}.new`, data, directory: Directory.Data });
  await Filesystem.rename({ from: `${COPY}.new`, to: COPY, directory: Directory.Data, toDirectory: Directory.Data });
  try {
    await Filesystem.writeFile({ path: `Sophia/sophia-${day}.db`, data, directory: Directory.Documents, recursive: true });
    const { files } = await Filesystem.readdir({ path: "Sophia", directory: Directory.Documents });
    for (const f of files.map((x) => x.name).filter((n) => DAILY.test(n)).sort().slice(0, -7)) await Filesystem.deleteFile({ path: `Sophia/${f}`, directory: Directory.Documents });
  } catch { /* Older phones ask for permission first. The copy inside the app is still made. */ }
}

export async function rescueCopy(): Promise<Uint8Array | null> {
  if (!onPhone) return null;
  for (const path of [COPY, `${COPY}.new`]) {
    try {
      const { data } = await Filesystem.readFile({ path, directory: Directory.Data });
      return Uint8Array.from(atob(data as string), (c) => c.charCodeAt(0));
    } catch { /* There is none, which is normal the first time. */ }
  }
  return null;
}

/* Reminders */

export async function mayRemind(ask: boolean): Promise<boolean> {
  if (!onPhone) return false;
  const now = await LocalNotifications.checkPermissions();
  return (now.display === "granted" || !ask ? now : await LocalNotifications.requestPermissions()).display === "granted";
}

/** Replaces every waiting reminder with these. */
export async function setReminders(list: Reminder[]): Promise<void> {
  if (!onPhone) return;
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
  if (!list.length || !(await mayRemind(false))) return;
  await LocalNotifications.createChannel({ id: "sessions", name: "Reading sessions", description: "Shortly before a planned session", importance: 3 });
  await LocalNotifications.schedule({
    notifications: list.map(({ id, at, title, body }) => ({ id, title, body, channelId: "sessions", isExactNotification: false, schedule: { at, allowWhileIdle: true } })),
  });
}
export const onReminder = (open: () => void): void => { if (onPhone) quietly(LocalNotifications.addListener("localNotificationActionPerformed", open)); };

/* Touch, light and Back */

export const tap = (firm = false): void => { if (onPhone) quietly(Haptics.impact({ style: firm ? ImpactStyle.Medium : ImpactStyle.Light })); };

let lock: WakeLockSentinel | null = null;
export function stayAwake(on: boolean): void {
  if (onPhone) return quietly(on ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
  if (on) quietly(Promise.resolve(navigator.wakeLock?.request("screen")).then((l) => { lock = l ?? null; }));
  else { quietly(Promise.resolve(lock?.release())); lock = null; }
}

export function barsFor(dark: boolean): void {
  if (onPhone) quietly(SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }));
}

/** What Back closes first: the newest open sheet. */
const layers: (() => void)[] = [];
export function layer(close: () => void): () => void {
  layers.push(close);
  return () => { const i = layers.lastIndexOf(close); if (i >= 0) layers.splice(i, 1); };
}
/** Listens for the phone's Back button. `leave` returns false when there is nowhere further back inside the app. */
export function onBack(leave: () => boolean): () => void {
  if (!onPhone) return () => {};
  const listening = App.addListener("backButton", () => {
    const top = layers.at(-1);
    if (top) top();
    else if (!leave()) quietly(App.minimizeApp());
  });
  return () => quietly(listening.then((l) => l.remove()));
}
/** The app went to the background, or the page is closing. */
export function onRest(rest: () => void): () => void {
  const hidden = () => { if (document.visibilityState === "hidden") rest(); };
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", rest);
  return () => { document.removeEventListener("visibilitychange", hidden); window.removeEventListener("pagehide", rest); };
}

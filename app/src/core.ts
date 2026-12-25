import CoreWorker from "../../core/worker.ts?worker";
import type { Answer, FromWorker, Step } from "../../core/worker.ts";
import { rescueCopy } from "./phone.ts";

const TRIES = "sophia-opening";

/** Talks to the library, which runs in its own thread inside the app. */
const worker = new CoreWorker();
const waiting = new Map<number, (a: Answer) => void>();
let next = 1;

export class CannotOpen extends Error {
  readonly reason: "old" | "other";
  constructor(reason: CannotOpen["reason"], message: string) {
    super(message);
    this.reason = reason;
  }
}

let step: Step | "ready" = "engine";
const ready = new Promise<void>((open, fail) => {
  worker.onmessage = async ({ data }: MessageEvent<FromWorker>) => {
    if ("id" in data) {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    } else if (data.event === "step") step = data.step;
    else if (data.event === "ready") { step = "ready"; sessionStorage.removeItem(TRIES); open(); }
    else if (data.event === "missing") {
      await rescueCopy().then((rescue) => worker.postMessage({ rescue }), (e: Error) => fail(new CannotOpen("other", `The safe copy could not be read: ${e.message}`)));
    } else {
      console.warn(`The library did not open (${data.reason}, at ${step}): ${data.message}`);
      fail(new CannotOpen(data.reason, data.message));
    }
  };
  worker.onerror = (e) => fail(new CannotOpen("other", e.message));
});
ready.catch(() => { /* Shown by the first request that needs it. */ });

/**
 * Now and then a phone's storage does not answer a page that has just been opened, and never will. A fresh page gets an
 * answer. So after a while Sophia opens itself again, twice at most, and only while the library has not been touched.
 */
const PATIENCE = 12_000;
setTimeout(() => {
  if (step === "ready" || step === "library") return;
  const tries = Number(sessionStorage.getItem(TRIES) ?? 0);
  console.warn(`Opening waits for: ${step}. Try ${tries + 1}.`);
  if (tries >= 2) return;
  sessionStorage.setItem(TRIES, String(tries + 1));
  // The thread goes first, so that the next one does not find the library still taken.
  worker.terminate();
  location.reload();
}, PATIENCE);

/** Counts changes, so a safe copy is only made when there is something new to keep. */
export let changes = 0;

export async function ask(method: string, url: string, body?: string | Uint8Array): Promise<Answer> {
  await ready;
  const id = next++;
  const answer = await new Promise<Answer>((done) => {
    waiting.set(id, done);
    worker.postMessage({ id, method, url, body });
  });
  if (method !== "GET" && answer.status < 400) changes++;
  return answer;
}

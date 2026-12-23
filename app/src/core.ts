import CoreWorker from "../../core/worker.ts?worker";
import type { Answer, FromWorker } from "../../core/worker.ts";
import { rescueCopy } from "./phone.ts";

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

const ready = new Promise<void>((open, fail) => {
  worker.onmessage = async ({ data }: MessageEvent<FromWorker>) => {
    if ("id" in data) {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    } else if (data.event === "ready") open();
    else if (data.event === "missing") {
      await rescueCopy().then((rescue) => worker.postMessage({ rescue }), (e: Error) => fail(new CannotOpen("other", `The safe copy could not be read: ${e.message}`)));
    } else {
      console.warn(`The library did not open (${data.reason}):`, data.message);
      fail(new CannotOpen(data.reason, data.message));
    }
  };
  worker.onerror = (e) => fail(new CannotOpen("other", e.message));
});
ready.catch(() => { /* Shown by the first request that needs it. */ });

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

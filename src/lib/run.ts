import type { Input, Play, Verdict } from "../engine/types.ts";

const LIMIT = 4000;
interface Job { lab: string; source: string; input?: Input }
interface Room { worker: Worker; ready: Promise<boolean> }

/** Each run gets a worker of its own, and the worker is thrown away afterwards. So code that changes
 * the world around it (JSON, Array.prototype) or never ends can't spoil a later verdict. */
function open(): Room {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const ready = new Promise<boolean>((resolve) => {
    worker.addEventListener("message", () => resolve(true), { once: true });
    worker.addEventListener("error", () => resolve(false), { once: true });
  });
  return { worker, ready };
}
/** The next one is started ahead of time, so that nobody waits for it. */
let spare: Room | undefined;

async function send<T>(job: Job, late: T, broken: T, signal?: AbortSignal): Promise<T> {
  const { worker, ready } = spare ?? open();
  spare = open();
  const stop = () => worker.terminate();
  signal?.addEventListener("abort", stop, { once: true });
  // The clock starts when the worker is there, so a slow connection isn't blamed on the code.
  if (!(await ready)) return broken;
  return new Promise<T>((resolve) => {
    const end = (result: T) => { clearTimeout(timer); signal?.removeEventListener("abort", stop); stop(); resolve(result); };
    const timer = setTimeout(() => end(late), LIMIT);
    worker.onmessage = ({ data }: MessageEvent<{ result: T }>) => end(data.result);
    worker.onerror = (event) => { event.preventDefault(); end(broken); };
    worker.postMessage(job);
  });
}
const SLOW = "This code didn't finish in four seconds, so it was stopped. Is there a loop that never ends?";
const GONE = "The code couldn't be run. Reload the page and try again.";
export const playLab = (lab: string, source: string, input: Input, signal?: AbortSignal) =>
  send<Play>({ lab, source, input }, { steps: [], won: false, say: SLOW }, { steps: [], won: false, say: GONE }, signal);
export const gradeLab = (lab: string, source: string) =>
  send<Verdict>({ lab, source }, { ok: false, error: SLOW, results: [] }, { ok: false, error: GONE, results: [] });

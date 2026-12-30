import type { Input, Play, Verdict } from "../engine/types.ts";

const LIMIT = 4000;
let worker: Worker | undefined;
let count = 0;
const waiting = new Map<number, { done: (result: unknown) => void; late: unknown; timer: ReturnType<typeof setTimeout> }>();

function start() {
  const next = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  next.onmessage = ({ data }: MessageEvent<{ id: number; result: unknown }>) => {
    const job = waiting.get(data.id);
    if (!job) return;
    clearTimeout(job.timer);
    waiting.delete(data.id);
    job.done(data.result);
  };
  return next;
}
function send<T>(job: { lab: string; source: string; input?: Input }, late: T): Promise<T> {
  worker ??= start();
  const id = ++count;
  return new Promise((resolve) => {
    // Code that never ends is stopped, together with its worker.
    const timer = setTimeout(() => {
      worker?.terminate();
      worker = undefined;
      for (const other of waiting.values()) { clearTimeout(other.timer); other.done(other.late); }
      waiting.clear();
    }, LIMIT);
    waiting.set(id, { done: resolve as (result: unknown) => void, late, timer });
    worker?.postMessage({ id, ...job });
  });
}
const SLOW = "This code didn't finish in four seconds, so it was stopped. Is there a loop that never ends?";
export const playLab = (lab: string, source: string, input: Input) => send<Play>({ lab, source, input }, { steps: [], won: false, say: SLOW });
export const gradeLab = (lab: string, source: string) => send<Verdict>({ lab, source }, { ok: false, error: SLOW, results: [] });

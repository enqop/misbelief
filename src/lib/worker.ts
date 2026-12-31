/** Runs a learner's code away from the page. Labs work with small pretend systems, so the code needs
 * nothing from outside, and we take the network away before it starts. */
import { grade, play } from "../engine/grade.ts";
import type { Input } from "../engine/types.ts";
import { labById } from "../labs/index.ts";

const scope = self as unknown as Record<string, unknown>;
const answer = self.postMessage.bind(self);
for (const name of ["fetch", "XMLHttpRequest", "WebSocket", "WebTransport", "EventSource", "importScripts", "indexedDB", "caches", "BroadcastChannel", "Worker"])
  Object.defineProperty(scope, name, { value: undefined, configurable: false, writable: false });

export type Job = { lab: string; source: string; input?: Input };
self.onmessage = ({ data }: MessageEvent<Job>) => {
  const lab = labById(data.lab);
  if (!lab) return;
  const result = data.input ? play(lab, data.source, data.input) : grade(lab, data.source);
  // A learner's code can return things that can't be sent, such as a function.
  try { answer({ result }); } catch { answer({ result: JSON.parse(JSON.stringify(result)) }); }
};
answer("ready");

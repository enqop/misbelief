import { useSyncExternalStore } from "react";
import type { BeliefId } from "../engine/types.ts";

export interface Answer { drill: string; belief: BeliefId; right: boolean; sure: number; at: number }
export interface Progress {
  /** When each part of a lab was first reached. `hints` counts the hints that were opened. */
  labs: Record<string, { broken?: number; repaired?: number; answered?: boolean; hints?: number; tries?: number; gaveUp?: boolean }>;
  /** What the learner wrote. */
  code: Record<string, string>;
  answers: Answer[];
  /** Spaced repetition: which box a drill is in, and when it comes back. */
  boxes: Record<string, { box: number; due: number }>;
  breaches: Record<string, { tried: string[] }>;
  incident?: { stars: number; lost: number; at: number };
  siege?: { best: number };
}
const KEY = "misbelief";
const empty: Progress = { labs: {}, code: {}, answers: [], boxes: {}, breaches: {} };

function load(): Progress {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return saved && typeof saved === "object" ? { ...empty, ...saved } : empty;
  } catch { return empty; }
}
let state = load();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

export function save(change: (now: Progress) => Progress) {
  state = change(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* Private windows may refuse. The page still works. */ }
  for (const listener of listeners) listener();
  if (import.meta.env.DEV) {
    clearTimeout(timer);
    timer = setTimeout(() => { fetch("/__progress", { method: "POST", body: JSON.stringify(state) }).catch(() => {}); }, 600);
  }
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useProgress = () => useSyncExternalStore(subscribe, () => state, () => empty);
export const reset = () => save(() => empty);
export const markLab = (id: string, change: Progress["labs"][string]) => save((now) => ({ ...now, labs: { ...now.labs, [id]: { ...now.labs[id], ...change } } }));

const DAY = 86_400_000;
const WAIT = [0, 1, 3, 7, 21, 60];
export function answerDrill(answer: Answer) {
  save((now) => {
    const box = answer.right ? Math.min((now.boxes[answer.drill]?.box ?? 0) + (answer.sure > 0 ? 1 : 0), WAIT.length - 1) : 0;
    // A lucky guess stays where it is, and comes back tomorrow.
    const due = answer.at + (answer.right ? Math.max(1, WAIT[box] as number) * DAY : 10 * 60_000);
    return { ...now, answers: [...now.answers, answer].slice(-500), boxes: { ...now.boxes, [answer.drill]: { box, due } } };
  });
}

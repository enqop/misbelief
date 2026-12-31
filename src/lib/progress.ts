import { useSyncExternalStore } from "react";
import type { Move } from "../engine/incident.ts";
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
  /** The morning that is still going on: each search (its minutes) and each action, in order. */
  morning?: (Move | number)[];
  siege?: { best?: number; /** What was owned after each year of the game that is going on. */ years?: string[][] };
}
/** What the browser kept may be old, damaged or written by hand. Each part is checked by itself, so
 * that one bad entry doesn't cost the rest. */
type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const only = <T>(value: unknown, keep: (item: unknown) => T | undefined): Record<string, T> =>
  Object.fromEntries(Object.entries(isObject(value) ? value : {}).map(([name, item]) => [name, keep(item)] as const).filter((pair): pair is [string, T] => pair[1] !== undefined));
const BELIEFS: BeliefId[] = ["data", "identity", "permission", "inside", "timing", "secrecy", "supply", "size", "notice"];

export function clean(saved: unknown): Progress {
  const now = isObject(saved) ? saved : {};
  const { incident, siege, morning } = now;
  const texts = (value: unknown) => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);
  const isMove = (one: unknown): one is Move => isObject(one) && ["key", "person", "laptop", "ip", "shop"].includes(String(one.kind)) && typeof one.target === "string";
  return {
    labs: only(now.labs, (one) => {
      if (!isObject(one)) return undefined;
      const lab: Progress["labs"][string] = {};
      for (const name of ["broken", "repaired", "hints", "tries"] as const) if (isNumber(one[name])) lab[name] = one[name];
      for (const name of ["answered", "gaveUp"] as const) if (typeof one[name] === "boolean") lab[name] = one[name];
      return lab;
    }),
    code: only(now.code, (one) => (typeof one === "string" ? one : undefined)),
    answers: (Array.isArray(now.answers) ? now.answers : []).filter((one): one is Answer =>
      isObject(one) && typeof one.drill === "string" && BELIEFS.includes(one.belief as BeliefId) && typeof one.right === "boolean" && isNumber(one.sure) && isNumber(one.at)),
    boxes: only(now.boxes, (one) => (isObject(one) && isNumber(one.box) && isNumber(one.due) ? { box: one.box, due: one.due } : undefined)),
    breaches: only(now.breaches, (one) => (isObject(one) && Array.isArray(one.tried) ? { tried: one.tried.filter((name): name is string => typeof name === "string") } : undefined)),
    ...(isObject(incident) && isNumber(incident.stars) && isNumber(incident.lost) && isNumber(incident.at) ? { incident: { stars: incident.stars, lost: incident.lost, at: incident.at } } : {}),
    ...(Array.isArray(morning) ? { morning: morning.filter((one): one is Move | number => isMove(one) || (isNumber(one) && one > 0 && one <= 10)).slice(0, 200) } : {}),
    ...(isObject(siege) ? { siege: { ...(isNumber(siege.best) ? { best: siege.best } : {}), ...(Array.isArray(siege.years) ? { years: siege.years.map(texts).slice(0, 5) } : {}) } } : {}),
  };
}
const KEY = "misbelief";
const empty: Progress = { labs: {}, code: {}, answers: [], boxes: {}, breaches: {} };

function load(): Progress {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? "null"));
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
/** Another tab has saved something. Taking it over here means that neither tab overwrites the other. */
globalThis.addEventListener?.("storage", (event) => {
  if ((event as StorageEvent).key !== KEY && (event as StorageEvent).key !== null) return;
  state = load();
  for (const listener of listeners) listener();
});
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useProgress = () => useSyncExternalStore(subscribe, () => state, () => empty);
export const reset = () => save(() => empty);
export const markLab = (id: string, change: Progress["labs"][string]) => save((now) => ({ ...now, labs: { ...now.labs, [id]: { ...now.labs[id], ...change } } }));

const DAY = 86_400_000;
const WAIT = [0, 1, 3, 7, 21, 60];
/** The drills that should be read again now. */
export const dueDrills = (progress: Progress, now = Date.now()) => Object.entries(progress.boxes).filter(([, one]) => one.due <= now).map(([id]) => id);
export function answerDrill(answer: Answer) {
  save((now) => {
    const known = now.boxes[answer.drill];
    // Read again before it was due, and right: that says little about next month, so nothing moves.
    if (answer.right && known && known.due > answer.at) return { ...now, answers: [...now.answers, answer].slice(-500) };
    const box = answer.right ? Math.min((now.boxes[answer.drill]?.box ?? 0) + (answer.sure > 0 ? 1 : 0), WAIT.length - 1) : 0;
    // A lucky guess stays where it is, and comes back tomorrow.
    const due = answer.at + (answer.right ? Math.max(1, WAIT[box] as number) * DAY : 10 * 60_000);
    return { ...now, answers: [...now.answers, answer].slice(-500), boxes: { ...now.boxes, [answer.drill]: { box, due } } };
  });
}

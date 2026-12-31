import { useEffect, useState } from "react";
import type { Input, Lab, Play } from "../engine/types.ts";
import { playLab } from "./run.ts";

/** Runs the lab again a moment after the last change, and keeps the newest answer. */
export function usePlay(lab: Lab, source: string, input: Input): Play | undefined {
  const [result, setResult] = useState<Play>();
  const key = JSON.stringify(input);
  useEffect(() => {
    const stop = new AbortController();
    const timer = setTimeout(() => {
      playLab(lab.id, source, JSON.parse(key), stop.signal).then((next) => { if (!stop.signal.aborted) setResult(next); });
    }, 120);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [lab, source, key]);
  return result;
}
export const hostileInputs = (lab: Lab, input: Input) => lab.fields.filter((field) => field.hostile !== false && field.kind !== "order" && field.kind !== "choice").map((field) => input[field.name] ?? "");
export const firstInput = (lab: Lab): Input => Object.fromEntries(lab.fields.map((field) => [field.name, field.value]));

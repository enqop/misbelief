/** Runs the learner's code against a lab. The browser calls this from a worker, the command line from Node. */
import { parse as parseYaml } from "yaml";
import type { Case, Code, Input, Lab, Play, Verdict } from "./types.ts";

export function compile(lab: Lab, source: string): Code {
  if (lab.lang === "json") return JSON.parse(source);
  if (lab.lang === "yaml") return parseYaml(source);
  const names = lab.entry.join(", ");
  const factory = new Function(`"use strict";\n${source}\n;return { ${names} };`);
  const made: Record<string, unknown> = factory();
  return Object.fromEntries(Object.entries(made).map(([name, value]) => [name, typeof value === "function" ? direct(value as (...args: unknown[]) => unknown) : value]));
}
/** The pretend systems answer at once, so there is nothing to wait for, and a promise would look like a yes. */
const direct = (run: (...args: unknown[]) => unknown) => (...args: unknown[]) => {
  const answer = run(...args);
  if (answer instanceof Promise) { answer.catch(() => {}); throw new Error("Return the answer directly, not a promise. Nothing here has to be awaited."); }
  return answer;
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function play(lab: Lab, source: string, input: Input): Play {
  try {
    return lab.play(compile(lab, source), input);
  } catch (error) {
    return { steps: [], won: false, broken: true, say: `The code stopped with an error: ${message(error)}` };
  }
}

export function grade(lab: Lab, source: string): Verdict {
  let code: Code;
  try {
    code = compile(lab, source);
  } catch (error) {
    return { ok: false, error: `This doesn't run yet: ${message(error)}`, results: [] };
  }
  // Plain loops, because the learner's code may have changed what lists can do.
  const results: Verdict["results"] = [];
  let ok = true;
  for (const one of lab.cases as Case[]) {
    let problem: string | undefined;
    try {
      problem = one.run(code, () => compile(lab, source));
    } catch (error) {
      // An attack that ends in an error did no harm. A user who gets an error did not get their work done.
      if (one.side === "user") problem = `The code stopped with an error: ${message(error)}`;
    }
    if (problem) ok = false;
    results[results.length] = { name: one.name, side: one.side, hidden: one.hidden ?? false, ...(problem ? { problem } : {}) };
  }
  return { ok, results };
}

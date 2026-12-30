/** Runs the learner's code against a lab. The browser calls this from a worker, the command line from Node. */
import { parse as parseYaml } from "yaml";
import type { Case, Code, Input, Lab, Play, Verdict } from "./types.ts";

export function compile(lab: Lab, source: string): Code {
  if (lab.lang === "json") return JSON.parse(source);
  if (lab.lang === "yaml") return parseYaml(source);
  const names = lab.entry.join(", ");
  const factory = new Function(`"use strict";\n${source}\n;return { ${names} };`);
  return factory();
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function play(lab: Lab, source: string, input: Input): Play {
  try {
    return lab.play(compile(lab, source), input);
  } catch (error) {
    return { steps: [], won: false, say: `The code stopped with an error: ${message(error)}` };
  }
}

export function grade(lab: Lab, source: string): Verdict {
  let code: Code;
  try {
    code = compile(lab, source);
  } catch (error) {
    return { ok: false, error: `This doesn't run yet: ${message(error)}`, results: [] };
  }
  const results = lab.cases.map((one: Case) => {
    let problem: string | undefined;
    try {
      problem = one.run(code, () => compile(lab, source));
    } catch (error) {
      // An attack that ends in an error did no harm. A user who gets an error did not get their work done.
      if (one.side === "user") problem = `The code stopped with an error: ${message(error)}`;
    }
    return { name: one.name, side: one.side, hidden: one.hidden ?? false, ...(problem ? { problem } : {}) };
  });
  return { ok: results.every((result) => !result.problem), results };
}

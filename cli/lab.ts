/** The labs in a terminal, for people and for coding agents. The verdict is the same as in the browser.
 *   npm run lab                              all labs, and what you have done
 *   npm run lab show login                   the place, the goal and the code
 *   npm run lab attack login '{"email":…}'   try an attack, and look inside
 *   npm run lab start login                  put the code in .learner/, where you can change it
 *   npm run lab check login                  run your code against everyone
 *   npm run lab hint login attack 1          one hint: attack or fix, and its number
 *   npm run lab why login                    what the code believed, once it is repaired */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { beliefById, beliefs } from "../src/content/beliefs.ts";
import type { Input, Lab, Play, Step, TreeNode, Verdict } from "../src/engine/types.ts";
import { labById, labs } from "../src/labs/index.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const mine = `${root}.learner/`;
const log = (...lines: string[]) => console.log(lines.join("\n"));
const stop = (text: string): never => { console.error(text); process.exit(2); };
const read = <T>(path: string, other: T): T => { try { return JSON.parse(readFileSync(path, "utf8")) as T; } catch { return other; } };
const fileOf = (lab: Lab) => `${mine}${lab.id}${extname(lab.file)}`;

/** Learner's code gets a process that can read this repository and do nothing else to the computer. */
function away<T>(job: { id: string; source: string; input?: Input }): T {
  const child = spawnSync(process.execPath, ["--permission", `--allow-fs-read=${root}*`, "--disable-warning=ExperimentalWarning", `${root}cli/run.ts`], {
    input: JSON.stringify(job), encoding: "utf8", timeout: 8000, env: {}, maxBuffer: 50_000_000,
  });
  if (child.error && "code" in child.error && child.error.code === "ETIMEDOUT") stop("This code didn't finish, so it was stopped. Is there a loop that never ends?");
  if (child.status !== 0) stop(child.stderr || "The code ended its own process.");
  return JSON.parse(child.stdout.slice(child.stdout.lastIndexOf("\n") + 1)) as T;
}

type Done = Record<string, { broken?: number; repaired?: number }>;
const inBrowser = read<{ labs?: Done }>(`${mine}progress.json`, {}).labs ?? {};
const inTerminal = read<Done>(`${mine}terminal.json`, {});
const done = (id: string) => ({ ...inBrowser[id], ...inTerminal[id] });
function note(id: string, what: "broken" | "repaired") {
  mkdirSync(mine, { recursive: true });
  inTerminal[id] = { ...inTerminal[id], [what]: inTerminal[id]?.[what] ?? Date.now() };
  writeFileSync(`${mine}terminal.json`, JSON.stringify(inTerminal, null, 2));
}

const indent = (text: string, by = "     ") => text.split("\n").map((line) => by + line).join("\n");
const branch = (node: TreeNode, deep = 0): string => [`${"  ".repeat(deep)}${node.label}`, ...node.children.map((child) => branch(child, deep + 1))].join("\n");
function draw(step: Step): string {
  switch (step.kind) {
    case "text": return step.text;
    case "hop": return `${step.from} -> ${step.to}\n${step.text}`;
    case "tree": return branch(step.tree);
    case "rows": return [step.columns, ...step.rows].map((row) => row.map((cell) => String(cell ?? "")).join("  |  ")).join("\n") || "nothing";
    case "lanes": return step.moves.map((move, i) => `${i + 1}. ${step.lanes[move.lane]}: ${move.text}`).join("\n");
    case "memory": return step.cells.map((cell, i) => `${i % 16 === 0 ? `${i ? "\n" : ""}${String(i).padStart(3)}  ` : ""}${cell.byte > 32 && cell.byte < 127 ? String.fromCharCode(cell.byte) : "."}${cell.written || cell.read ? "*" : " "}`).join("");
  }
}
const inside = (result: Play) => {
  for (const [i, step] of result.steps.entries()) log(`  ${i + 1}. ${step.title}`, indent(draw(step)), ...(step.note ? [indent(step.note)] : []), "");
  log(result.won ? `The attack works. ${result.say}` : `The attack fails. ${result.say}`);
};

const [command = "list", id = "", ...rest] = process.argv.slice(2);
const lab = labById(id);
const need = (): Lab => lab ?? stop(`There is no lab called "${id}". These exist: ${labs.map((one) => one.id).join(", ")}`);
const code = (one: Lab) => existsSync(fileOf(one)) ? readFileSync(fileOf(one), "utf8") : one.source;

if (command === "list") {
  for (const belief of beliefs) {
    log("", `"${belief.says}"`);
    for (const one of labs.filter((each) => each.belief === belief.id)) {
      const { broken, repaired } = done(one.id);
      log(`  ${one.id.padEnd(12)} ${(repaired ? "repaired" : broken ? "broken" : "").padEnd(9)} ${one.title}. ${one.topic}, ${one.minutes} min`);
    }
  }
} else if (command === "show") {
  const one = need();
  log(one.title, `"${beliefById[one.belief].says}"`, "", one.scene, "", `Goal: ${one.goal}`, "", "What you control:");
  for (const field of one.fields) log(`  ${field.name}: ${field.label}. Now: ${JSON.stringify(field.value)}${field.options ? `. One of: ${field.options.map((each) => each.value).join(", ")}` : ""}`);
  log("", `${one.file}:`, indent(one.source, "  "), "", "What the code can use:");
  for (const [name, does] of one.tools) log(`  ${name}: ${does}`);
} else if (command === "attack") {
  const one = need();
  let given: Input = {};
  try { given = JSON.parse(rest[0] ?? "{}") as Input; } catch { stop("The attack has to be JSON, such as '{\"email\":\"ada@harbor.example\"}'"); }
  for (const name of Object.keys(given)) if (!one.fields.some((field) => field.name === name)) stop(`${one.id} has no field "${name}". It has: ${one.fields.map((field) => field.name).join(", ")}`);
  const input = Object.fromEntries(one.fields.map((field) => [field.name, String(given[field.name] ?? field.value)]));
  const result = away<Play>({ id: one.id, source: code(one), input });
  if (existsSync(fileOf(one))) log(`Against your code in ${relative(process.cwd(), fileOf(one))}`, "");
  inside(result);
  if (result.won) note(one.id, "broken");
} else if (command === "start") {
  const one = need();
  mkdirSync(mine, { recursive: true });
  if (existsSync(fileOf(one))) log(`Your code is already there: ${relative(process.cwd(), fileOf(one))}`);
  else { writeFileSync(fileOf(one), one.source); log(`Change this file: ${relative(process.cwd(), fileOf(one))}`); }
  log(`Then run: npm run lab check ${one.id}`);
} else if (command === "check") {
  const one = need();
  const file = rest[0] ?? fileOf(one);
  if (!existsSync(file)) stop(`There is no code of yours yet. Run: npm run lab start ${one.id}`);
  const { ok, error, results } = away<Verdict>({ id: one.id, source: readFileSync(file, "utf8") });
  if (error) stop(error);
  for (const side of ["user", "attack"] as const) {
    log("", side === "user" ? "People who need it" : "People who attack it");
    for (const each of results.filter((result) => result.side === side)) log(`  ${each.problem ? "no " : "ok "} ${each.name}${each.hidden ? " (new to you)" : ""}`, ...(each.problem ? [`      ${each.problem}`] : []));
  }
  log("", ok ? "It holds. Everyone who needs it can use it, and no attack here gets through." : `${results.filter((each) => each.problem).length} of ${results.length} go wrong.`);
  if (ok) note(one.id, "repaired");
  process.exitCode = ok ? 0 : 1;
} else if (command === "hint") {
  const one = need();
  const [kind = "attack", number = "1"] = rest;
  const hints = kind === "attack" || kind === "fix" ? one.hints[kind] : stop("A hint is about the attack or the fix.");
  log(hints[Number(number) - 1] ?? `There are ${hints.length} hints about the ${kind}.`);
} else if (command === "why") {
  const one = need();
  if (!done(one.id).repaired && rest[0] !== "--anyway") stop(`This gives the repair away, so it waits until your code holds. To read it now: npm run lab -- why ${one.id} --anyway`);
  log(one.why.cause, "", one.why.cure, "", "Repairs that only look right:", ...one.why.traps.map((trap) => `  ${trap}`), "", "Where you'll meet it again:", ...one.why.elsewhere.map((place) => `  ${place}`), "", `A question: ${one.question.ask}`, ...one.question.options.map((option, i) => `  ${i + 1}. ${option}`));
} else stop("Commands: list, show, attack, start, check, hint, why");

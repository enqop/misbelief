/** The morning at Harbor in a terminal. The clock moves with each search and each act.
 *   npm run incident begin
 *   npm run incident search "SELECT * FROM cloud WHERE who = 'ci-deploy'"
 *   npm run incident act key ci-deploy     also: person, laptop, ip, shop
 *   npm run incident status
 *   npm run incident over challenge        say that it is over, and how it began */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { act, type ActionKind, begin, causes, clock, END, type Incident, pass, report, story, targetsNow } from "../src/engine/incident.ts";
import { execute, parse } from "../src/engine/sql.ts";

const KINDS: ActionKind[] = ["key", "person", "laptop", "ip", "shop"];
const folder = new URL("../.learner/", import.meta.url);
const file = new URL("incident.json", folder);
const stop = (text: string): never => { console.error(text); process.exit(2); };
const keep = (state: Incident) => { mkdirSync(folder, { recursive: true }); writeFileSync(file, JSON.stringify(state)); };
const load = (): Incident => { try { return JSON.parse(readFileSync(file, "utf8")) as Incident; } catch { return stop("The morning hasn't started. Run: npm run incident begin"); } };
const tell = (state: Incident, from = 0) => {
  for (const entry of state.log.slice(from)) console.log(`${clock(entry.at)}  ${entry.text}`);
  console.log(`\nIt is ${clock(state.now)}. ${state.lost.toLocaleString("en")} records lost that you know of. ${END - state.now} minutes left.`);
};
const help = () => {
  console.log("Tables:");
  for (const [name, rows] of Object.entries(load().tables)) console.log(`  ${name}: ${Object.keys(rows[0] ?? {}).join(", ")}`);
  console.log("Acts, four minutes each:");
  for (const kind of KINDS) console.log(`  act ${kind} <${targetsNow(load(), kind).join(" | ")}>`);
  console.log("A search takes two minutes.");
};

const [command = "status", ...rest] = process.argv.slice(2);
if (command === "begin") { const state = begin(); keep(state); tell(state); console.log(""); help(); }
else if (command === "status") { tell(load()); console.log(""); help(); }
else if (command === "search") {
  const state = load();
  if (state.closed) stop("The morning is over. Say how it began: npm run incident over <cause>");
  try {
    const { columns, rows } = execute(parse(rest.join(" ")), state.tables);
    for (const row of [columns, ...rows.slice(0, 60)]) console.log(row.map((cell) => String(cell ?? "")).join("  |  "));
    if (rows.length > 60) console.log(`and ${rows.length - 60} more`);
  } catch (error) { stop(`The query doesn't work: ${(error as Error).message}`); }
  const next = pass(state, 2);
  keep(next); console.log(""); tell(next, state.log.length);
} else if (command === "act") {
  const state = load();
  const [kind = "", target = kind === "shop" ? "everything" : ""] = rest;
  if (state.closed) stop("The morning is over. Say how it began: npm run incident over <cause>");
  if (!KINDS.includes(kind as ActionKind) || !targetsNow(state, kind as ActionKind).includes(target)) stop("There is no such act. See: npm run incident status");
  const next = act(state, { kind: kind as ActionKind, target });
  keep(next); tell(next, state.log.length);
} else if (command === "over") {
  const state = load();
  if (!causes.some((one) => one.value === rest[0])) stop(`How did it begin?\n${causes.map((one) => `  over ${one.value}: ${one.label}`).join("\n")}`);
  const { ending, goals, end } = report(state, rest[0] as string);
  console.log(`${ending}\n\nBoth sides of the morning:`);
  for (const entry of story(end)) console.log(`${clock(entry.at)}  ${entry.who.padEnd(8)}  ${entry.text}${entry.until ? ` (${entry.times} times, until ${clock(entry.until)})` : ""}`);
  console.log("");
  for (const goal of goals) console.log(`  ${goal.reached ? "ok" : "no"}  ${goal.name}`);
} else stop("Commands: begin, status, search, act, over");

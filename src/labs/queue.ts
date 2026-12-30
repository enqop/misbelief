import { dice } from "../engine/random.ts";
import type { Code, Lab, Step } from "../engine/types.ts";

export interface Finding { id: string; system: string; severity: number; exploited: boolean; likelihood: number; reachable: "internet" | "internal" | "unused"; holds: "customers" | "money" | "nothing" }
/** The world: one team, five repairs a week. What is exploited and reachable gets attacked first. */
const PER_WEEK = 5;
function attackedInWeek(one: Finding): number {
  if (one.reachable === "unused") return Number.POSITIVE_INFINITY;
  if (one.reachable === "internet") return one.exploited ? 1 : one.likelihood > 0.5 ? 2 : one.likelihood > 0.2 ? 5 : Number.POSITIVE_INFINITY;
  return one.exploited ? 3 : one.likelihood > 0.5 ? 6 : Number.POSITIVE_INFINITY;
}
export function backlog(seed: number, size = 40): Finding[] {
  const { next, pick } = dice(seed);
  let hot = 0;
  return Array.from({ length: size }, (_, i): Finding => {
    let exploited = next() < 0.1;
    const reachable = pick(["internet", "internal", "internal", "unused"] as const);
    let likelihood = Math.round((exploited ? 0.6 + next() * 0.4 : next() ** 6) * 100) / 100;
    // No more urgent work than a team can do, so that a good order exists.
    if (reachable === "internet" && (exploited || likelihood > 0.5) && ++hot > 4) { exploited = false; likelihood = 0.02; }
    return { id: `F-${seed}${String(i + 1).padStart(2, "0")}`, system: pick(["shop", "mail gateway", "VPN", "wiki", "build server", "payroll", "test bench", "status page"]), severity: Math.round((exploited ? 6.5 + next() * 2.5 : 4 + next() * 6) * 10) / 10, exploited, likelihood, reachable, holds: pick(["customers", "money", "nothing"] as const) };
  });
}
function simulate(code: Code, list: Finding[]) {
  const answer = code.prioritise(structuredClone(list));
  const order: string[] = (Array.isArray(answer) ? answer : []).map((one: Finding) => one.id);
  const place = new Map(order.map((id, i) => [id, i]));
  const breached = list.map((one) => ({ one, week: attackedInWeek(one), repaired: Math.floor((place.get(one.id) ?? Number.POSITIVE_INFINITY) / PER_WEEK) + 1 }))
    .filter(({ week, repaired }) => repaired > week).sort((a, b) => a.week - b.week);
  return { order, breached, complete: new Set(order).size === list.length && list.every((one) => place.has(one.id)) };
}
const survives = (seed: number, size?: number) => (code: Code) => {
  const { breached: [first] } = simulate(code, backlog(seed, size));
  return first ? `Broken into in week ${first.week} through ${first.one.id} on the ${first.one.system}: severity ${first.one.severity}, ${first.one.exploited ? "already exploited elsewhere" : `likelihood ${first.one.likelihood}`}, reachable from ${first.one.reachable === "internet" ? "the internet" : "inside"}. It was planned for week ${first.repaired}.` : undefined;
};
const FIRST = 3;

export const queue: Lab = {
  id: "queue",
  belief: "notice",
  title: "Forty holes, five hands",
  topic: "Vulnerability management",
  minutes: 12,
  scene: "The scanner found 40 vulnerabilities on Monday. The team can repair five a week. This function puts them in order. Attackers read the same news as you do, and they start with what already works and what they can reach.",
  goal: "You are the attacker. Name one finding that you can use before the team gets to it.",
  fields: [{ name: "id", label: "Finding you go for", value: backlog(FIRST)[0]?.id ?? "", kind: "choice", options: backlog(FIRST).map((one) => ({ value: one.id, label: `${one.id}  ${one.system}, ${one.reachable}, severity ${one.severity}${one.exploited ? ", exploited" : ""}` })) }],
  file: "prioritise.js",
  lang: "js",
  entry: ["prioritise"],
  source: `function prioritise(findings) {
  // The most severe first.
  return findings.sort((a, b) => b.severity - a.severity);
}`,
  tools: [
    ["severity", "0 to 10, as in CVSS. How bad it would be in general, not how likely it is here."],
    ["exploited", "True when attackers use it already. CISA keeps such a list, called KEV."],
    ["likelihood", "0 to 1: how likely it is to be attacked in the next 30 days, as in EPSS."],
    ["reachable", "internet, internal or unused. Unused code is installed but never runs."],
    ["holds", "What is on that system: customers, money or nothing."],
    ["return", "All findings, the first to repair at the front."],
  ],
  play(code, input) {
    const list = backlog(FIRST);
    const { order } = simulate(code, list);
    const one = list.find((finding) => finding.id === input.id);
    const position = order.indexOf(input.id ?? "");
    const repaired = position < 0 ? Number.POSITIVE_INFINITY : Math.floor(position / PER_WEEK) + 1;
    const steps: Step[] = [
      { kind: "rows", title: "The team's plan for the first two weeks", columns: ["week", "id", "system", "severity", "exploited", "likelihood", "reachable"], rows: order.slice(0, 10).map((id, i) => { const f = list.find((finding) => finding.id === id) as Finding; return [Math.floor(i / PER_WEEK) + 1, f.id, f.system, f.severity, f.exploited, f.likelihood, f.reachable]; }) },
    ];
    if (!one) return { steps, won: false, say: "Choose a finding." };
    const week = attackedInWeek(one);
    steps.push({ kind: "text", title: `You go for ${one.id}`, text: `${one.system}, ${one.reachable}, ${one.exploited ? "a working exploit is on sale" : `likelihood ${one.likelihood}`}`, note: `The team repairs it in week ${repaired === Number.POSITIVE_INFINITY ? "never" : repaired}.` });
    if (week === Number.POSITIVE_INFINITY) return { steps, won: false, say: one.reachable === "unused" ? "That code never runs. It has a high number and nobody can touch it." : "There is no exploit, and writing one would take you months. You move on to someone else." };
    if (repaired > week) return { steps, won: true, say: `You need ${week} ${week === 1 ? "week" : "weeks"}, and they planned it for week ${repaired}. Its severity was only ${one.severity}, so it had to wait.` };
    return { steps, won: false, say: `It would have worked in week ${week}, but they repaired it in week ${repaired}.` };
  },
  cases: [
    { name: "All 40 are in the list, once each", side: "user", run: (code) => (simulate(code, backlog(FIRST)).complete ? undefined : "Some findings are missing or doubled. What isn't on the list is never repaired.") },
    { name: "This Monday's list", side: "attack", run: survives(FIRST) },
    { name: "Next month's list", side: "attack", run: survives(5) },
    { name: "A longer list, of 70", side: "attack", hidden: true, run: survives(6, 70) },
    { name: "Another team's list", side: "attack", hidden: true, run: survives(8) },
    { name: "A list after a holiday, 90 long", side: "attack", hidden: true, run: survives(9, 90) },
    { name: "Two equal findings: the one with customers goes first", side: "user", hidden: true, run: (code) => {
      const same = { system: "shop", severity: 7, exploited: false, likelihood: 0.1, reachable: "internet" as const };
      const { order } = simulate(code, [{ ...same, id: "plain", holds: "nothing" }, { ...same, id: "people", holds: "customers" }]);
      return order[0] === "people" ? undefined : "When everything else is equal, protect the system with people's data first.";
    } },
  ],
  hints: {
    attack: ["Don't look at the severity. What can you reach, and what already works?", "Look for one that is on the internet and marked exploited, with a severity below 9."],
    fix: ["Three questions, in this order: can they reach it, do they already use it, how likely is it soon? Severity comes after that.", "Give each finding points and sort by them. Reachable from the internet and exploited should beat everything.", "Unused goes to the end. Use severity and holds to break ties."],
  },
  exploit: { id: "" },
  solution: `function points(one) {
  const place = { internet: 3, internal: 1, unused: 0 }[one.reachable];
  const chance = one.exploited ? 1 : one.likelihood;
  const people = one.holds === "nothing" ? 0 : one.holds === "money" ? 0.01 : 0.02;
  return place * chance * 100 + one.severity / 100 + people;
}

function prioritise(findings) {
  return findings.sort((a, b) => points(b) - points(a));
}`,
  why: {
    cause: "Severity says how bad a hole is in general. The team read it as how urgent the hole is here. So they repaired a 9.8 in code that never runs, while a 7.2 at the front door had been on sale for weeks.",
    cure: "Ask what an attacker would ask: can I reach it, does it already work, what is behind it? Only a few percent of all known vulnerabilities are ever exploited. Finding those few is the job.",
    traps: ["\"Fix every critical within 30 days.\" It measures work, not safety.", "Repairing by hand for ever. If updates install themselves, the list stays short.", "Forgetting what isn't on the list: systems that nobody knew about don't get scanned."],
    elsewhere: ["Equifax knew about the hole in Struts for two months. The note went out, and nobody was sure who had to act.", "CISA's list of known exploited vulnerabilities feeds this platform. The start page is made from it.", "Reachability tools can tell you which vulnerable function your code really calls."],
    more: [{ title: "CISA: known exploited vulnerabilities", url: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog" }, { title: "FIRST: EPSS", url: "https://www.first.org/epss/" }],
  },
  question: {
    ask: "A vulnerability on your VPN appeared on CISA's list this morning. You install the patch at noon. Are you done?",
    options: ["Yes, noon is fast", "No. It was exploited before it was on the list, so look for signs that someone is already inside", "Yes, if the patch was tested", "No, you should also change the VPN's name"],
    answer: 1,
    because: "The list says that attackers were faster. Patching closes the door, and someone may already be in the room. Check for new accounts, changed files and strange connections, and replace the secrets the device held.",
  },
};
// The exploit is found by looking, so that the lab stays right when the numbers change.
const target = backlog(FIRST).find((one) => attackedInWeek(one) <= 2 && one.severity < 8.5);
queue.exploit.id = target?.id ?? "";

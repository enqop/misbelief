/** One morning at Harbor. The attacker keeps working while you read, and each thing you do takes time. */
import { dice } from "./random.ts";
import type { Row, Tables } from "./sql.ts";

export const START = 9 * 60;
export const END = START + 180;
const ATTACKER = "192.0.2.44";
const SECOND = "192.0.2.91";
const PER_READ = 40_000;

export type Hold = "deploy" | "backup" | "session" | "laptop";
export type ActionKind = "key" | "person" | "laptop" | "ip" | "shop";
export interface Move { kind: ActionKind; target: string }
export interface Entry { at: number; who: "you" | "harbor" | "attacker"; text: string }

export interface Incident {
  now: number;
  lost: number;
  outage: number;
  holds: Record<Hold, boolean>;
  blocked: string[];
  shopOff: boolean;
  tables: Tables;
  log: Entry[];
  /** Things the attacker did after 9:00. They are shown at the end. */
  secret: Entry[];
  nextRead: number;
  /** When a lost key will be taken again, because its source is still open. */
  retake: number | null;
  resteal: number | null;
  ip: string;
  /** They hold a key that you made after the alarm, and nobody knows yet. */
  again: boolean;
  closed: boolean;
}

export const clock = (at: number) => `${String(Math.floor(at / 60) % 24).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
const stamp = (day: number, at: number) => `03-0${day} ${clock(at)}`;
const PEOPLE = ["noor", "tom", "ines", "sam", "ada", "li"];
const HOST: Record<string, string> = Object.fromEntries(PEOPLE.map((name) => [name, `${name}-laptop`]));
const HOME: Record<string, string> = Object.fromEntries(PEOPLE.map((name, i) => [name, `203.0.113.${20 + i * 7}`]));

function history(): Tables {
  const { int, pick } = dice(2027);
  const cloud: Row[] = [];
  const code: Row[] = [];
  const signins: Row[] = [];
  const laptops: Row[] = [];
  for (const day of [1, 2]) {
    for (const who of PEOPLE) {
      const start = int(8 * 60, 10 * 60);
      if (day === 2 && start > START - 5) continue;
      signins.push({ time: stamp(day, start), who, ip: HOME[who] as string, country: "NL", second_factor: "passkey" });
      for (let i = 0; i < 9; i++) {
        const at = start + int(2, 420);
        if (day === 2 && at >= START) continue;
        laptops.push({ time: stamp(day, at), host: HOST[who] as string, who, process: pick(["code", "node", "chrome", "slack", "git"]), detail: pick(["harbor/shop", "npm test", "news.example", "standup", "pull"]) });
        if (i % 2 === 0) code.push({ time: stamp(day, at + 1), who, action: pick(["pull", "push", "open pull request"]), repo: pick(["harbor/shop", "harbor/site"]), ip: HOME[who] as string });
      }
    }
    for (let at = 0; at < 24 * 60; at += 47) {
      if (day === 2 && at >= START) break;
      cloud.push({ time: stamp(day, at), who: "shop-web", action: "GetObject", target: "harbor-images", ip: "10.0.1.8", records: int(1, 9) });
      if (at % 3 === 0) cloud.push({ time: stamp(day, at + 3), who: "report-job", action: "GetObject", target: "harbor-sales", ip: "10.0.1.9", records: int(100, 400) });
    }
    for (const at of [11 * 60 + 12, 15 * 60 + 40]) if (day === 1) cloud.push({ time: stamp(day, at), who: "ci-deploy", action: "UpdateService", target: "shop", ip: "140.82.112.3", records: 0 });
  }
  // What really happened.
  laptops.push(
    { time: stamp(1, 16 * 60 + 38), host: "noor-laptop", who: "noor", process: "git", detail: "clone fintech-jobs/coding-challenge" },
    { time: stamp(1, 16 * 60 + 41), host: "noor-laptop", who: "noor", process: "node", detail: "coding-challenge/setup.js" },
    { time: stamp(1, 16 * 60 + 42), host: "noor-laptop", who: "noor", process: "node", detail: `connects to ${ATTACKER}` },
    { time: stamp(1, 16 * 60 + 43), host: "noor-laptop", who: "noor", process: "node", detail: "reads .config/gh/hosts.yml" },
  );
  code.push(
    { time: stamp(2, 2 * 60 + 10), who: "noor", action: "clone", repo: "harbor/deploy", ip: ATTACKER },
    { time: stamp(2, 2 * 60 + 14), who: "noor", action: "push workflow", repo: "harbor/deploy", ip: ATTACKER },
    { time: stamp(2, 2 * 60 + 16), who: "noor", action: "read secret CI_DEPLOY", repo: "harbor/deploy", ip: ATTACKER },
    { time: stamp(2, 2 * 60 + 19), who: "noor", action: "delete workflow", repo: "harbor/deploy", ip: ATTACKER },
  );
  cloud.push(
    { time: stamp(2, 2 * 60 + 30), who: "ci-deploy", action: "ListBuckets", target: "*", ip: ATTACKER, records: 0 },
    { time: stamp(2, 2 * 60 + 41), who: "ci-deploy", action: "CreateAccessKey", target: "backup-svc", ip: ATTACKER, records: 0 },
    { time: stamp(2, 2 * 60 + 44), who: "backup-svc", action: "ListBuckets", target: "*", ip: ATTACKER, records: 0 },
    { time: stamp(2, 8 * 60 + 52), who: "ci-deploy", action: "GetObject", target: "harbor-customers", ip: ATTACKER, records: PER_READ },
  );
  const byTime = (a: Row, b: Row) => (String(a.time) < String(b.time) ? -1 : 1);
  return { cloud: cloud.sort(byTime), code: code.sort(byTime), signins: signins.sort(byTime), laptops: laptops.sort(byTime) };
}

export function begin(): Incident {
  return {
    now: START, lost: PER_READ, outage: 0,
    holds: { deploy: true, backup: true, session: true, laptop: true },
    blocked: [], shopOff: false, tables: history(),
    log: [{ at: START, who: "harbor", text: "Alarm: ci-deploy read 40,000 records from harbor-customers. It has never read that bucket before." }],
    secret: [], nextRead: START + 12, retake: null, resteal: null, ip: ATTACKER, again: false, closed: false,
  };
}

/** Moves the clock, and lets the attacker do what is due. */
export function pass(state: Incident, minutes: number): Incident {
  const next: Incident = structuredClone(state);
  const until = Math.min(END, next.now + minutes);
  const tell = (text: string) => next.secret.push({ at: next.now, who: "attacker", text });
  while (next.now < until && !next.closed) {
    next.now++;
    if (next.shopOff) next.outage++;
    if (next.resteal !== null && next.now >= next.resteal) {
      next.resteal = null;
      if (next.holds.laptop && !next.holds.session) {
        next.holds.session = true;
        next.tables.laptops?.push({ time: stamp(2, next.now), host: "noor-laptop", who: "noor", process: "node", detail: "reads .config/gh/hosts.yml" });
        tell("Their program is still on Noor's laptop. It takes the new token as soon as Noor signs in again.");
      }
    }
    if (next.retake !== null && next.now >= next.retake) {
      if (next.holds.session) {
        next.retake = null;
        next.holds.deploy = true;
        next.again = true;
        next.tables.code?.push({ time: stamp(2, next.now), who: "noor", action: "read secret CI_DEPLOY", repo: "harbor/deploy", ip: next.ip });
        tell("Noor's code token still works. They read the new deploy key from the same place as the old one.");
      } else if (!next.holds.laptop) next.retake = null;
    }
    if (next.now >= next.nextRead) {
      next.nextRead = next.now + 12;
      if (next.blocked.includes(next.ip)) {
        if (next.ip === ATTACKER) { next.ip = SECOND; tell(`${ATTACKER} is blocked, so they go on from ${SECOND}. It took them one minute.`); }
        else { next.ip = `192.0.2.${120 + next.blocked.length}`; tell("Another address, another minute."); }
      }
      const who = next.holds.deploy ? "ci-deploy" : next.holds.backup ? "backup-svc" : null;
      if (who && !next.shopOff) {
        next.lost += PER_READ;
        next.tables.cloud?.push({ time: stamp(2, next.now), who, action: "GetObject", target: "harbor-customers", ip: next.ip, records: PER_READ });
        tell(`${PER_READ.toLocaleString("en")} more records, with the key of ${who}.`);
        if (who === "ci-deploy" && next.again) {
          next.again = false;
          next.log.push({ at: next.now, who: "harbor", text: "Alarm: ci-deploy is reading customer data again, with the key you made a few minutes ago." });
        }
        if (who === "backup-svc" && !next.log.some((entry) => entry.text.includes("backup-svc read")))
          next.log.push({ at: next.now, who: "harbor", text: "Alarm: backup-svc read 40,000 records from harbor-customers." });
      }
    }
  }
  if (next.now >= END) next.closed = true;
  return next;
}

export const targets: Record<ActionKind, string[]> = {
  key: ["ci-deploy", "backup-svc", "shop-web", "report-job"],
  person: PEOPLE,
  laptop: PEOPLE.map((name) => HOST[name] as string),
  ip: [ATTACKER, SECOND, "203.0.113.20", "140.82.112.3", "10.0.1.8"],
  shop: ["everything"],
};

export function act(state: Incident, move: Move): Incident {
  const next: Incident = structuredClone(state);
  const say = (text: string, who: Entry["who"] = "harbor") => next.log.push({ at: next.now, who, text });
  const { kind, target } = move;
  if (kind === "key") {
    say(`You replace the key of ${target}.`, "you");
    if (target === "ci-deploy") {
      next.holds.deploy = false;
      next.retake = next.now + 14;
      say("The old key is dead. A new one is stored where the old one was, so that releases go on.");
    } else if (target === "backup-svc") {
      next.holds.backup = false;
      say("Nobody knows what backup-svc was for. The person who made that account left in 2024. Its new key stays in a drawer.");
    } else if (target === "shop-web") { next.outage += 9; say("The shop loses its pictures for nine minutes. This key was fine."); }
    else say("The report job starts again without trouble. This key was fine.");
  } else if (kind === "person") {
    say(`You end all sessions and tokens of ${target}.`, "you");
    if (target === "noor") {
      next.holds.session = false;
      next.resteal = next.now + 16;
      say(next.holds.laptop ? "Noor is signed out everywhere. Noor signs in again on the laptop to go on working." : "Noor is signed out everywhere, and gets a clean laptop.");
    } else say(`${target} is signed out, and asks in the chat what is going on.`);
  } else if (kind === "laptop") {
    say(`You take ${target} off the network.`, "you");
    if (target === "noor-laptop") { next.holds.laptop = false; say("Noor remembers: \"A recruiter sent me a coding challenge yesterday. It wouldn't start, so I gave up.\""); }
    else say("There is nothing unusual on it. Its owner goes for coffee.");
  } else if (kind === "ip") {
    say(`You block ${target}.`, "you");
    if (!next.blocked.includes(target)) next.blocked.push(target);
    if (target === "10.0.1.8") { next.outage += 12; say("That was your own shop. It is back after twelve minutes."); }
    else if (target === "203.0.113.20") say("Noor can't work from home now.");
    else say("The firewall accepts the rule.");
  } else {
    next.shopOff = !next.shopOff;
    say(next.shopOff ? "You switch off all access to customer data. The shop is closed." : "You open the shop again.", "you");
  }
  return pass(next, 4);
}

export interface Report { contained: boolean; open: Hold[]; stars: number; ending: string; goals: { name: string; reached: boolean }[]; /** The morning at its end. If something was left open, it goes on until noon. */ end: Incident }
/** Lost records and a closed shop both hurt. A quarter of an hour without a shop weighs as much as 40,000 records. */
const harm = (state: Incident) => state.lost / PER_READ + state.outage / 15;
export function report(state: Incident, cause: string): Report {
  const open = (Object.keys(state.holds) as Hold[]).filter((hold) => state.holds[hold]);
  const contained = open.length === 0;
  const right = cause === "challenge";
  const names: Record<Hold, string> = { deploy: "the deploy key", backup: "the key they made for backup-svc", session: "Noor's code token", laptop: "the program on Noor's laptop" };
  const end = contained ? state : pass(state, END - state.now);
  const goals = [
    { name: "Nothing is left for them to come back with", reached: contained },
    { name: "You know how it began", reached: right },
    { name: "Little was lost, counting records and the closed shop together", reached: contained && harm(state) <= 7 },
  ];
  return {
    contained, open, goals, end, stars: goals.filter((goal) => goal.reached).length,
    ending: contained
      ? "Nothing is left for them to come back with. You can tell your customers what happened, and when it ended."
      : `You told everyone that it was over. ${end.lost > state.lost ? `By noon they had copied ${(end.lost - state.lost).toLocaleString("en")} more records, and on` : "On"} Thursday night they came back with ${open.map((hold) => names[hold]).join(" and ")}, and this time they were quiet.`,
  };
}
/** What both sides did, in order. The same act again and again becomes one entry. */
export function story(end: Incident): (Entry & { until?: number; times: number })[] {
  const told: (Entry & { until?: number; times: number })[] = [];
  for (const entry of [...end.log, ...end.secret].sort((a, b) => a.at - b.at)) {
    const last = told.at(-1);
    if (last && last.who === "attacker" && last.who === entry.who && last.text === entry.text) { last.until = entry.at; last.times++; }
    else told.push({ ...entry, times: 1 });
  }
  return told;
}
/** Addresses are only offered once they have shown up in the logs. */
export const targetsNow = (state: Incident, kind: ActionKind) => targets[kind].filter((one) => one !== SECOND || state.tables.cloud?.some((row) => row.ip === SECOND));
/** Plays a morning again from what was done in it. */
export const replay = (did: (Move | number)[]) => did.reduce<Incident>((state, one) => (state.now >= END ? state : typeof one === "number" ? pass(state, one) : act(state, one)), begin());
export const causes = [
  { value: "password", label: "Someone guessed Noor's password" },
  { value: "shop", label: "A hole in the web shop" },
  { value: "challenge", label: "Noor ran a stranger's coding challenge" },
  { value: "insider", label: "Someone at Harbor did it on purpose" },
];

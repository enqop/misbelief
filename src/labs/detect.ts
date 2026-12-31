import { dice } from "../engine/random.ts";
import type { Code, Lab, Step } from "../engine/types.ts";

export interface SignIn { minute: number; user: string; ip: string; ok: boolean }
const STAFF = Array.from({ length: 60 }, (_, i) => `person${String(i + 1).padStart(2, "0")}`);
type Day = SignIn[];
const sorted = (day: Day) => day.sort((a, b) => a.minute - b.minute);

function usual(seed: number, typos = 0.1): Day {
  const { int, next } = dice(seed);
  return STAFF.flatMap((user) => {
    const ip = next() < 0.7 ? "198.51.100.7" : `203.0.113.${int(2, 250)}`;
    const minute = int(0, 50);
    const tries = next() < typos ? int(1, 3) : 0;
    return [...Array.from({ length: tries }, (_, i) => ({ minute: minute + i, user, ip, ok: false })), { minute: minute + tries, user, ip, ok: true }];
  });
}
/** Password spraying: a few popular passwords, one try each, on many accounts. */
export function spray(seed: number, options: { accounts: number; ips: number; perAccount: number; hit: boolean; net?: string }): Day {
  const { int } = dice(seed);
  const day: Day = [];
  const net = options.net ?? "192.0.2.";
  for (let i = 0; i < options.accounts; i++)
    for (let n = 0; n < options.perAccount; n++) day.push({ minute: int(0, 59), user: `customer${i + 1}`, ip: `${net}${(i * options.perAccount + n) % options.ips + 1}`, ok: false });
  if (options.hit) day.push({ minute: 59, user: "customer7", ip: `${net}1`, ok: true });
  return day;
}
const probe: Day = Array.from({ length: 60 }, (_, minute) => ({ minute, user: "uptime-check", ip: "10.0.0.5", ok: false }));
const quietNight = (seed: number, extra: Day = [], typos?: number) => sorted([...usual(seed, typos), ...probe, ...extra]);
const calm = (day: Day, what: string) => (code: Code) => (code.alarm(structuredClone(day)) ? `${what} Someone was woken for nothing. After a week of this, they mute the alarm.` : undefined);
const rings = (day: Day, what: string) => (code: Code) => (code.alarm(structuredClone(day)) ? undefined : what);
const guessing: Day = [...Array.from({ length: 45 }, (_, minute) => ({ minute, user: "person03", ip: "192.0.2.9", ok: false })), { minute: 46, user: "person03", ip: "192.0.2.9", ok: true }];

export const detect: Lab = {
  id: "detect",
  belief: "notice",
  title: "Who do you wake at three?",
  topic: "Detection rules and false alarms",
  minutes: 18,
  scene: "Every hour, this function looks at the sign-ins of the last sixty minutes and decides whether to wake the person on call. An alarm that never rings is useless. One that rings for nothing gets muted, and then it is useless too.",
  goal: "Try one common password on at least 50 accounts, without ringing the alarm.",
  fields: [
    { name: "accounts", label: "Accounts to try", value: "50" },
    { name: "perAccount", label: "Tries for each account", value: "1" },
    { name: "ips", label: "Addresses you rent", value: "1" },
  ],
  file: "alarm.js",
  lang: "js",
  entry: ["alarm"],
  source: `function alarm(signIns) {
  // Ten failures from one address: ring.
  const failures = {};
  for (const { ip, ok } of signIns) {
    if (!ok) failures[ip] = (failures[ip] ?? 0) + 1;
  }
  return Object.values(failures).some((count) => count >= 10);
}`,
  tools: [
    ["signIns", "A list of { minute, user, ip, ok }, oldest first."],
    ["198.51.100.7", "The office. Dozens of colleagues share this one address."],
    ["uptime-check", "A machine at 10.0.0.5 that signs in with a wrong password each minute, on purpose, to see if the page is alive."],
    ["return", "true wakes someone, false doesn't."],
  ],
  play(code, input) {
    const number = (name: string, most: number) => Math.min(most, Math.max(1, Math.round(Number(input[name]) || 1)));
    const options = { accounts: number("accounts", 300), perAccount: number("perAccount", 50), ips: number("ips", 300), hit: true };
    // Without the probe, so that the first rule isn't always ringing.
    const attack = spray(7, options);
    const day = sorted([...usual(1), ...attack]);
    const rang = Boolean(code.alarm(structuredClone(day)));
    const per = Math.ceil((options.accounts * options.perAccount) / options.ips);
    const steps: Step[] = [
      { kind: "hop", title: "You try the password Spring2027!", from: `${options.ips} rented ${options.ips === 1 ? "address" : "addresses"}`, to: "Harbor's sign-in", text: `${options.accounts} accounts, ${options.perAccount} ${options.perAccount === 1 ? "try" : "tries"} each\nthat is about ${per} failures for each address` },
      { kind: "rows", title: "Some of what the alarm sees", columns: ["minute", "user", "ip", "ok"], rows: day.filter((_, i) => i % Math.ceil(day.length / 12) === 0).map((one) => [one.minute, one.user, one.ip, one.ok]) },
      { kind: "text", title: "The alarm", text: rang ? "rings" : "stays quiet" },
    ];
    if (rang) return { steps, won: false, say: "Someone gets up, looks, and blocks you." };
    if (options.accounts < 50) return { steps, won: false, say: "Quiet, but you tried too few accounts to find a weak one. Take at least 50." };
    return { steps, won: true, say: "Nobody wakes up. Customer 7 used Spring2027!, and you are in. From each address you looked like one person with a bad memory." };
  },
  cases: [
    { name: "An ordinary hour, with the machine that checks the page", side: "user", run: calm(quietNight(2), "It was an ordinary hour.") },
    { name: "Monday morning: half the office mistypes", side: "user", run: calm(quietNight(3, [], 0.55), "It was Monday morning, and people had forgotten their passwords.") },
    { name: "One account, guessed 45 times and then opened", side: "attack", run: rings(quietNight(4, guessing), "Person03's account was guessed open, and nobody woke up.") },
    { name: "One password on 80 accounts, from one address", side: "attack", run: rings(quietNight(5, spray(11, { accounts: 80, ips: 1, perAccount: 1, hit: true })), "80 accounts were tried, and nobody woke up.") },
    { name: "The same, from 80 addresses", side: "attack", hidden: true, run: rings(quietNight(6, spray(12, { accounts: 80, ips: 80, perAccount: 1, hit: false, net: "198.18.7." })), "Each address failed once. Looking at each address by itself shows nothing. Look at all of them together.") },
    { name: "Everybody has a new password today", side: "user", hidden: true, run: calm(quietNight(8, [], 0.9), "All passwords had expired. Everyone failed, and then everyone got in.") },
    { name: "Slow guessing of one account from 25 addresses", side: "attack", hidden: true, run: rings(quietNight(9, guessing.filter((_, i) => i % 2 === 0 || i === 45).map((one, i) => ({ ...one, ip: `198.18.9.${i + 1}` }))), "One account failed more than twenty times from everywhere, and then opened.") },
    { name: "Someone guesses the password of uptime-check", side: "attack", hidden: true, run: rings(quietNight(10, guessing.map((one) => ({ ...one, user: "uptime-check", ip: "198.18.3.3" }))), "45 guesses at uptime-check from a strange address, and nobody woke up. The exception was for one machine, not for everyone who uses its name.") },
  ],
  hints: {
    attack: ["The alarm counts failures for each address. How many failures does each of your addresses make?", "50 accounts from 10 addresses are 5 failures each."],
    fix: ["What is different about an attack? Not that people fail. That they fail and never get in.", "Count accounts, not failures: how many people failed and had no success afterwards? In an ordinary hour that is almost nobody.", "Add a second rule for one account with twenty failures or more. And leave uptime-check out, by name and address."],
  },
  exploit: { accounts: "60", perAccount: "1", ips: "20" },
  solution: `function alarm(signIns) {
  const failures = new Map();
  const lockedOut = new Set();

  for (const { user, ip, ok } of signIns) {
    if (user === "uptime-check" && ip === "10.0.0.5") continue;
    if (ok) {
      lockedOut.delete(user);
    } else {
      lockedOut.add(user);
      failures.set(user, (failures.get(user) ?? 0) + 1);
    }
  }
  // Many people who never got in, or one account that is being guessed.
  return lockedOut.size >= 20 || [...failures.values()].some((count) => count >= 15);
}`,
  why: {
    cause: "We would notice: the rule was written with one picture in mind, a single computer that hammers at the door. Attackers read about such rules as well. They rent addresses for a few euros.",
    cure: "Describe what the attacker can't avoid. They can change address, speed and time. But someone who guesses passwords fails on many accounts and doesn't get in. That is the shape to look for.",
    traps: ["Lowering the limit to three. Then Monday morning rings.", "Leaving an exception too wide. If you skip everyone called uptime-check, that is the name an attacker will use.", "Collecting every log and reading none. Equifax had the traffic, and a certificate that had run out long before kept the tool from looking into it."],
    elsewhere: ["Write the test before the rule: replay an attack and see if it rings. That is detection as code.", "A false account that nobody uses, or a key left lying around on purpose, rings only for thieves. Such canary tokens have almost no false alarms.", "The better repair is that a guessed password isn't enough: passkeys, or a second factor."],
    more: [{ title: "MITRE ATT&CK: password spraying", url: "https://attack.mitre.org/techniques/T1110/003/" }, { title: "Canarytokens", url: "https://canarytokens.org/" }],
  },
  question: {
    ask: "One sign-in in a million is an attack. Your rule finds 99% of attacks and is wrong about 0.1% of normal sign-ins. It rings. How likely is an attack?",
    options: ["About 99%", "About 50%", "About 10%", "About 0.1%"],
    answer: 3,
    because: "Out of a million sign-ins, about 1 is an attack and is found, and about 1,000 normal ones ring as well. So roughly one alarm in a thousand is real. That is why reducing false alarms by ten is worth more than finding the last one percent.",
  },
};

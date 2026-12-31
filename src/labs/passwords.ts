import { hex, hmac, sameBytes, sha256 } from "../engine/crypto.ts";
import type { Code, Lab, Step } from "../engine/types.ts";

/** What one guess costs an attacker with a rack of graphics cards. The speeds are rounded; the ratio is the lesson. */
const FAST = 100_000_000_000;
const PEOPLE = [["ada", "Harbour!Light-52"], ["sam", "sunshine1"], ["li", "sunshine1"], ["tom", "dragon"], ["mina", "letmein"]] as const;
const COMMON = ["123456", "password", "qwerty", "dragon", "letmein", "sunshine1", "football", "iloveyou", "welcome1", "harbor2027"];

function tools(seed = "") {
  let work = 0;
  let count = 0;
  /** What went into each hash, and what came out. */
  const calls: { kind: string; text: string; salt: string; out: string }[] = [];
  const noted = (kind: string, text: unknown, salt: unknown, out: string) => { calls.push({ kind, text: String(text), salt: String(salt), out }); return out; };
  return {
    work: () => work,
    calls,
    lib: {
      sha256: (text: unknown) => { work += 1; return noted("fast", text, "", hex(sha256(String(text)))); },
      random: () => hex(sha256(`salt ${seed} ${count++}`)).slice(0, 32),
      // The result depends on all inputs. The rounds are counted, not run, so that a lab takes no time.
      slow: (text: unknown, salt: unknown, rounds: unknown) => {
        const n = Math.max(1, Math.floor(Number(rounds) || 1));
        work += n;
        return noted("slow", text, salt, hex(hmac(`${salt}|${n}`, String(text))));
      },
      same: (a: unknown, b: unknown) => sameBytes(String(a), String(b)),
    },
  };
}
const dump = (code: Code) => { const { lib } = tools("dump"); return PEOPLE.map(([name, password]) => ({ name, stored: String(code.store(password, lib)) })); };
/** What one try costs: a right one for the visitor who signs in, a wrong one for the thief. */
const costOf = (code: Code, word = "sunshine1") => { const box = tools("cost"); const stored = code.store("sunshine1", box.lib); const before = box.work(); code.check(word, stored, box.lib); return Math.max(1, box.work() - before); };
/** A quick hash of the password that is kept in the table. The thief works on that one, and leaves the slow one alone. */
const shortcut = (code: Code) => { const { lib, calls } = tools("side"); const stored = String(code.store("sunshine1", lib)); return calls.some((one) => one.kind === "fast" && one.text.includes("sunshine1") && stored.includes(one.out)); };
/** The attacker has your code and your table, and can try words through your own check. */
const crack = (code: Code, words: string[]) => dump(code).map((row) => ({ ...row, found: words.find((word) => row.stored === word || code.check(word, row.stored, tools().lib) === true) }));
const duration = (seconds: number) => {
  for (const [size, unit] of [[31_536_000, "years"], [86_400, "days"], [3600, "hours"], [60, "minutes"], [1, "seconds"]] as const) if (seconds >= size) return `${Math.round(seconds / size).toLocaleString("en")} ${unit}`;
  return "less than a second";
};
/** 14 million leaked passwords, each with a thousand usual changes. */
const LIST = 14_000_000 * 1000;
const time = (code: Code) => (LIST * (shortcut(code) ? 1 : Math.min(costOf(code), costOf(code, "dragon")))) / FAST;

export const passwords: Lab = {
  id: "passwords",
  belief: "secrecy",
  title: "What a thief does with your user table",
  topic: "Password storage",
  minutes: 12,
  scene: "Someone copied Harbor's user table last night. Harbor doesn't store passwords as text. store makes something to keep, and check compares it when someone signs in. You are the thief, at home, with all the time in the world. Try words.",
  goal: "Recover at least two people's passwords from the stolen table.",
  fields: [{ name: "words", label: "Words to try", value: "admin, hunter2", kind: "area" }],
  file: "passwords.js",
  lang: "js",
  entry: ["store", "check"],
  source: `function store(password, lib) {
  return lib.sha256(password);
}

function check(password, stored, lib) {
  return lib.sha256(password) === stored;
}`,
  tools: [
    ["lib.sha256(text)", "A fast hash. The same text always gives the same result."],
    ["lib.random()", "A new random text, different on every call."],
    ["lib.slow(text, salt, rounds)", "A hash that costs as much as this many fast ones. Harbor's servers do 600,000 rounds in about a quarter of a second."],
    ["lib.same(a, b)", "Compares two texts without giving away where they differ."],
    ["store", "Returns one text. Put everything into it that check will need."],
  ],
  play(code, input) {
    const words = (input.words ?? "").split(/[\s,]+/).filter(Boolean);
    const rows = crack(code, words);
    const seconds = time(code);
    const found = rows.filter((row) => row.found);
    const steps: Step[] = [
      { kind: "rows", title: "The stolen table", columns: ["name", "stored"], rows: rows.map((row) => [row.name, row.stored.length > 44 ? `${row.stored.slice(0, 44)}…` : row.stored]), ...(new Set(rows.map((row) => row.stored)).size < rows.length ? { note: "Two rows are the same. You know nothing yet, but you know that they share a password." } : {}) },
      { kind: "rows", title: "You run your words through Harbor's own code", columns: ["name", "password"], rows: rows.map((row) => [row.name, row.found ?? null]) },
      { kind: "text", title: "Trying the usual 14 billion passwords on one person", text: duration(seconds), note: `At ${FAST.toLocaleString("en")} fast hashes a second, which is a rack of graphics cards.` },
    ];
    return found.length >= 2 && seconds < 40_000
      ? { steps, won: true, say: `${found.length} of 5 people, with ${words.length} words. Their mail and their bank may have the same password. The whole list would take you ${duration(seconds)}.` }
      : { steps, won: false, say: found.length >= 2 ? `You guessed ${found.length}, because weak passwords stay weak. But the full list now takes ${duration(seconds)} for each person, and most thieves move on.` : found.length === 1 ? "One down. People like short words, animals and good weather." : "None of these. Think of what people really choose." };
  },
  cases: [
    { name: "The right password is accepted", side: "user", run: (code) => { const { lib } = tools("a"); return code.check("Harbour!Light-52", code.store("Harbour!Light-52", lib), lib) === true ? undefined : "Nobody can sign in any more."; } },
    { name: "A wrong password is refused", side: "attack", run: (code) => { const { lib } = tools("b"); return code.check("harbour!light-52", code.store("Harbour!Light-52", lib), lib) ? "A wrong password is accepted." : undefined; } },
    { name: "Signing in takes less than a second", side: "user", run: (code) => (costOf(code) <= 2_400_000 ? undefined : `One sign-in costs ${costOf(code).toLocaleString("en")} rounds, more than a second. A few visitors at once would stop the server.`) },
    { name: "The usual list, run against one person", side: "attack", run: (code) => (time(code) > 40_000 ? undefined : shortcut(code) && costOf(code) > 1000 ? "There is a fast hash of the password in the table, next to the slow one. The thief uses the fast one." : costOf(code) > 1000 * costOf(code, "dragon") ? "A wrong guess is refused after one fast hash. The thief only makes wrong guesses, until the last." : `The whole list takes ${duration(time(code))} for each person. That is too cheap.`) },
    { name: "Two people with the same password look the same", side: "attack", run: (code) => { const rows = dump(code); return rows[1]?.stored === rows[2]?.stored ? "Sam and Li have the same entry. Cracking one gives both, and tables made in advance work." : undefined; } },
    { name: "The table contains the password", side: "attack", hidden: true, run: (code) => (dump(code).some((row, i) => row.stored.includes(PEOPLE[i]?.[1] ?? "?")) ? "The password itself is in the table." : undefined) },
    { name: "The same password at two sign-ups", side: "attack", hidden: true, run: (code) => { const { lib, calls } = tools("c");
      const same = code.store("dragon", lib) === code.store("dragon", lib);
      const half = calls.length / 2;
      const alike = half >= 1 && calls.slice(0, half).every((one, i) => one.out === calls[half + i]?.out);
      return same ? "The salt is always the same, so one table made in advance covers everyone." : alike ? "The salt is stored, but it never goes into the hash. One table made in advance covers everyone." : undefined; } },
    { name: "Two very different wrong passwords", side: "attack", hidden: true, run: (code) => { const { lib } = tools("d"); const stored = code.store("dragon", lib); return ["", stored, "undefined"].some((word) => code.check(word, stored, lib)) ? "The stored text works as a password by itself." : undefined; } },
  ],
  hints: {
    attack: ["Two rows are the same. A shared password is usually a popular one.", `Popular ones: ${COMMON.slice(0, 5).join(", ")}…`, "Try sunshine1."],
    fix: ["A thief can try a hundred billion fast hashes a second. You need one per sign-in. Make each one expensive.", "Give every person a random salt, so that equal passwords look different. It isn't a secret. Store it next to the hash.", "Store salt and hash in one text, for example with a : between them, and split it again in check. 600,000 rounds is the current advice for this kind of hash."],
  },
  exploit: { words: COMMON.join(", ") },
  solution: `const ROUNDS = 600_000;

function store(password, lib) {
  const salt = lib.random();
  return salt + ":" + lib.slow(password, salt, ROUNDS);
}

function check(password, stored, lib) {
  const [salt, hash] = stored.split(":");
  return lib.same(lib.slow(password, salt, ROUNDS), hash);
}`,
  why: {
    cause: "The table was hashed, so it seemed safe to lose. A hash can't be reversed, but it can be guessed: hash every likely password and compare. SHA-256 is made to be fast, and that helps the one who has to do it a billion times.",
    cure: "A slow hash turns a blink into a day, and a salt makes the thief start again for each person. You pay a quarter of a second at sign-in. They pay it billions of times.",
    traps: ["Hashing twice, or mixing in a secret word that is in the same code. The thief has the code.", "Rules such as \"one capital and one digit\". They produce Sunshine1. Length, and a check against leaked passwords, help more.", "Encrypting the passwords. Then there is a key, and it is usually on the same server."],
    elsewhere: ["In a product use Argon2id or scrypt through a library. They also need a lot of memory, which graphics cards are short of. bcrypt is for systems that already have it, and it ignores everything after 72 bytes.", "The same thinking tells you when a fast hash is right: a random 256-bit API key can't be guessed, so SHA-256 is fine for it.", "Passkeys remove the problem. The server keeps a public key, and there is nothing to steal."],
    more: [{ title: "OWASP: password storage", url: "https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html" }, { title: "NIST SP 800-63B", url: "https://pages.nist.gov/800-63-4/sp800-63b.html" }],
  },
  question: {
    ask: "Your hash is slow and has a salt. Which attack does it not slow down at all?",
    options: ["Cracking a stolen table", "Trying passwords leaked by another site at your sign-in page", "Tables made in advance", "Finding two users with the same password"],
    answer: 1,
    because: "Credential stuffing tries each leaked pair once, at the front door. The password is right, so the hash agrees. Against that you need a second factor or passkeys, limits on attempts, and an eye on the logs. That last part is the belief \"we would notice\".",
  },
};

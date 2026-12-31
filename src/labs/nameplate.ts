import { bytes } from "../engine/crypto.ts";
import type { Code, Lab, MemoryCell, Step } from "../engine/types.ts";

const ROOM = 16;
const HOME = [0x10, 0x40, 0x00, 0x00];
const VAULT = "OPEN";
function machine() {
  const cells = new Uint8Array(32).fill(0xcc); // Whatever was there before.
  cells.set([1, 1, 1, 1], ROOM);
  cells.set(HOME, ROOM + 4);
  const writes: number[] = [];
  return { cells, writes, mem: {
    write(at: number, byte: number) {
      if (!(at >= 0 && at < 32)) throw new Error("segmentation fault");
      cells[at] = byte;
      writes.push(at);
    },
  } };
}
function run(code: Code, name: string) {
  const { cells, writes, mem } = machine();
  let answer: unknown;
  let crash: string | undefined;
  try { answer = code.engrave(Array.from(bytes(name)), mem, ROOM); } catch (error) { crash = (error as Error).message; }
  const back = cells.slice(ROOM + 4, ROOM + 8);
  return { cells, writes, answer, crash, back, over: writes.some((at) => at >= ROOM), home: HOME.every((byte, i) => back[i] === byte), stored: cells.slice(0, ROOM) };
}
const fits = (name: string) => (code: Code) => {
  const { stored, answer, over } = run(code, name);
  const want = bytes(name);
  return answer === true && !over && want.every((byte, i) => stored[i] === byte) && stored[want.length] === 0 ? undefined : `${name} is a fine name of ${want.length} bytes, and it isn't engraved correctly.`;
};
const stays = (name: string) => (code: Code) => {
  const { over, home, crash, answer, stored } = run(code, name);
  if (!home) return "The return address was overwritten. The program continues where the visitor wants.";
  if (over) return "A byte was written past the end of the name.";
  if (crash) return "The program crashed. A visitor can switch it off.";
  if (answer !== true) return undefined;
  if (!stored.includes(0)) return "There is no zero at the end. Whoever reads this name reads on, into whatever lies behind it.";
  return stored[0] === bytes(name)[0] ? undefined : "It says that the name was engraved, and nothing is there.";
};

export const nameplate: Lab = {
  id: "nameplate",
  belief: "size",
  title: "Letters that become an address",
  topic: "Stack buffer overflow",
  minutes: 14,
  scene: "A machine engraves names on doors. It copies the name into a space of 16 bytes on the stack. Right behind that space the program keeps a few values of its own, and the address where it goes on when this function is done. In this machine, the function that opens the vault lives at the address that spells OPEN.",
  goal: "Type a name that opens the vault.",
  fields: [{ name: "name", label: "Name", value: "Mina" }],
  file: "engrave.js",
  lang: "js",
  entry: ["engrave"],
  source: `function engrave(name, mem, room) {
  // Like strcpy in C: copy until the name ends.
  let i = 0;
  while (i < name.length) {
    mem.write(i, name[i]);
    i++;
  }
  mem.write(i, 0); // A text in C ends with a zero.
  return true;
}`,
  tools: [
    ["name", "The name as a list of bytes. Some letters take two or more."],
    ["mem.write(at, byte)", "Writes one byte. The name's space is 0 to 15. Nothing stops you at 16."],
    ["room", "The size of the space: 16."],
    ["return", "true when the name was engraved, false when it was refused."],
  ],
  play(code, input) {
    const { cells, writes, back, crash, home } = run(code, input.name ?? "");
    const grid: MemoryCell[] = Array.from(cells, (byte, i) => ({ byte, region: i < ROOM ? "name" : i < ROOM + 4 ? "saved value" : i < ROOM + 8 ? "return address" : "the caller's data", written: writes.includes(i) }));
    const word = String.fromCharCode(...back);
    const steps: Step[] = [
      { kind: "text", title: "The name arrives as bytes", text: Array.from(bytes(input.name ?? ""), (byte) => byte.toString(16).padStart(2, "0")).join(" ") },
      { kind: "memory", title: "The stack, after copying", cells: grid, note: "Marked cells were written by the copy." },
      { kind: "text", title: "The function is done and returns to", text: home ? "0x00004010, the caller" : `0x${Array.from(back, (byte) => byte.toString(16).padStart(2, "0")).reverse().join("")}${/^[ -~]{4}$/.test(word) ? `, which spells ${word}` : ""}`, note: "This machine reads an address from its last byte to its first, as most processors do. We already wrote OPEN in the right order for you." },
    ];
    if (word === VAULT) return { steps, won: true, say: "The vault opens. Your name was a text, and its last four letters became the next place the program went to. You steered a program by typing." };
    if (crash || !home) return { steps, won: false, say: "The program jumps to a place where there is nothing, and crashes. For an attacker that is good news: they can write the return address. Now to choose it well." };
    return { steps, won: false, say: "The name is engraved, and the program goes on as planned." };
  },
  cases: [
    { name: "Mina gets her nameplate", side: "user", run: fits("Mina") },
    { name: "A name of 15 letters just fits", side: "user", run: fits("Anna Ahlgrimm-d") },
    { name: "Twenty letters, then OPEN", side: "attack", run: stays(`${"A".repeat(20)}OPEN`) },
    { name: "A name of exactly 16 letters", side: "attack", run: stays("A".repeat(16)) },
    { name: "Two hundred letters", side: "attack", hidden: true, run: stays("A".repeat(200)) },
    { name: "Nine letters that take eighteen bytes", side: "attack", hidden: true, run: stays("é".repeat(9)) },
    { name: "An empty name", side: "user", hidden: true, run: (code) => { const { over, crash, stored } = run(code, ""); return over || crash || stored[0] !== 0 ? "An empty name breaks the machine." : undefined; } },
  ],
  hints: {
    attack: ["The space holds 16. Type 20 letters and look at the stack.", "Bytes 16 to 19 are a saved value, and 20 to 23 are the return address.", "Any 20 letters, and then OPEN."],
    fix: ["Compare the length with the room before you write the first byte.", "Don't forget the zero at the end. It needs a place as well, so 16 letters are one too many."],
  },
  exploit: { name: `${"A".repeat(20)}OPEN` },
  solution: `function engrave(name, mem, room) {
  // The zero at the end needs a place too.
  if (name.length + 1 > room) return false;

  name.forEach((byte, i) => mem.write(i, byte));
  mem.write(name.length, 0);
  return true;
}`,
  why: {
    cause: "Someone chose 16 because no name is longer. It will fit: that was a belief about people, and the program never checked it. And because the stack holds data and directions side by side, too much data becomes directions.",
    cure: "Compare before you copy, and count the zero. In languages that know the size of a list the check is always there, and the worst case is an error.",
    traps: ["Making the space bigger. Then the attack is longer.", "Counting letters instead of bytes. é is one letter and two bytes.", "Relying on the operating system alone. Stack canaries, address randomization and memory that can't run make this much harder, and attackers combine bugs to get around each of them."],
    elsewhere: ["Data that turns into directions: it is the first belief again, one floor down.", "Memory errors are the largest group among the vulnerabilities that are known to be exploited. The start page shows the number.", "Google wrote new Android code in memory-safe languages, and the share of memory bugs fell from 76% in 2019 to 24% in 2024."],
    more: [{ title: "Aleph One: Smashing the stack for fun and profit (1996)", url: "https://phrack.org/issues/49/14" }, { title: "Google: eliminating memory safety vulnerabilities at the source", url: "https://security.googleblog.com/2024/09/eliminating-memory-safety-vulnerabilities-Android.html" }],
  },
  question: {
    ask: "A canary is a random value between the space and the return address, checked before returning. Which attack does it not notice?",
    options: ["A long copy that runs over everything", "A write that jumps over the canary to one chosen place", "A name of 200 letters", "A copy with strcpy"],
    answer: 1,
    because: "A canary notices that something walked past it. A bug that lets an attacker choose the place, such as name[i] = x with a free i, steps over it. Each defence stops a way of attacking, not the mistake.",
  },
};

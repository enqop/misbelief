import { bytes } from "../engine/crypto.ts";
import type { Code, Lab, MemoryCell, Step } from "../engine/types.ts";

const NEAR = "user=ada&pin=4417;KEY=9f3a71c2";
const SIZE = 80;
function memory(payload: Uint8Array) {
  const cells = new Uint8Array(SIZE).fill(46);
  cells.set(payload.slice(0, 40), 4);
  const at = 4 + payload.length;
  cells.set(bytes(NEAR).slice(0, SIZE - at), at);
  const reads: [number, number][] = [];
  return { cells, reads, mem: {
    read(start: number, length: number) {
      const n = Math.trunc(Number(length));
      if (!(n >= 0)) throw new Error("memcpy with a negative length");
      reads.push([start, n]);
      return Array.from(cells.slice(start, start + n), (byte) => String.fromCharCode(byte)).join("");
    },
  } };
}
function beat(code: Code, payload: string, claimed: number, record?: number) {
  const data = bytes(payload);
  const { cells, reads, mem } = memory(data);
  const reply = code.heartbeat({ start: 4, claimed, received: record ?? data.length }, mem);
  return { reply, cells, reads, size: data.length };
}
const latin = (text: string) => Array.from(bytes(text), (byte) => String.fromCharCode(byte)).join("");
const leaks = (payload: string, claimed: number) => (code: Code) => {
  const { reply, reads, size } = beat(code, payload, claimed);
  const over = reads.find(([start, length]) => start < 4 || start + length > 4 + size);
  if (over && reply !== null && reply !== undefined && String(reply).length <= size) return "The reply is right, but the function read past the end and cut the rest off afterwards. One day somebody logs it, or the read itself crashes.";
  return over && reply !== null && reply !== undefined ? `The reply has ${String(reply).length} bytes, and only ${size} were sent. The rest is someone else's.` : undefined;
};
const echoes = (payload: string) => (code: Code) => { const { reply } = beat(code, payload, bytes(payload).length); return reply === latin(payload) ? undefined : `"${payload}" didn't come back. The other side thinks the server is gone.`; };

export const heartbeat: Lab = {
  id: "heartbeat",
  belief: "size",
  title: "Say \"hi\", it is 60 letters long",
  topic: "Reading past the end of memory (Heartbleed)",
  minutes: 10,
  scene: "To see whether a server is still there, a client sends a few bytes, and the server sends the same bytes back. The message also says how long it is. This function builds the reply. It works on raw memory, as in C, where nothing stops you from reading on.",
  goal: "Get the server to send you something from its memory that isn't yours.",
  fields: [
    { name: "payload", label: "Bytes you send", value: "bird" },
    { name: "claimed", label: "Length you claim", value: "4" },
  ],
  file: "heartbeat.js",
  lang: "js",
  entry: ["heartbeat"],
  source: `function heartbeat(message, mem) {
  // message.claimed is the length that the message says it has.
  return mem.read(message.start, message.claimed);
}`,
  tools: [
    ["message.start", "Where the payload begins in memory."],
    ["message.claimed", "The length the sender wrote into the message."],
    ["message.received", "How many bytes of payload really arrived."],
    ["mem.read(start, length)", "Copies bytes out of memory. It doesn't ask whose they are."],
    ["return", "The reply, or null to drop the message without an answer."],
  ],
  play(code, input) {
    let payload = input.payload ?? "";
    while (bytes(payload).length > 40) payload = payload.slice(0, -1);
    const claimed = (input.claimed ?? "").trim() === "" ? Number.NaN : Number(input.claimed);
    if (Number.isNaN(claimed)) return { steps: [], won: false, say: "The length has to be a number." };
    const { reply, cells, reads, size } = beat(code, payload, claimed);
    const [start, length] = reads.at(-1) ?? [0, 0];
    const grid: MemoryCell[] = Array.from(cells, (byte, i) => ({ byte, region: i < 4 ? "header" : i < 4 + size ? "your bytes" : i < 4 + size + NEAR.length ? "someone else's data" : "free", written: i >= 4 && i < 4 + size, read: i >= start && i < start + length }));
    const steps: Step[] = [
      { kind: "hop", title: "You send a heartbeat", from: "You", to: "Server", text: `length: ${claimed}\npayload: ${payload}` },
      { kind: "memory", title: "The server's memory, and what it copies", cells: grid, note: "Marked cells are copied into the reply." },
      { kind: "hop", title: "The server answers", from: "Server", to: "You", text: reply === null || reply === undefined ? "(nothing)" : String(reply) },
    ];
    const extra = String(reply ?? "").slice(size);
    const found = [/pin=\d{4}/.test(extra) && "a PIN", /KEY=\w{3}/.test(extra) && "part of a key"].filter(Boolean).join(" and ");
    if (extra.length > 4) return { steps, won: true, say: `You sent ${size} bytes and got ${String(reply).length}. The rest lay next to yours: ${found || "the beginning of someone's data. Ask for more"}. The server's log shows nothing unusual.` };
    return { steps, won: false, say: reply === null || reply === undefined ? "The server drops the message." : "You get your own bytes back, as it should be." };
  },
  cases: [
    { name: "An honest heartbeat comes back", side: "user", run: echoes("bird") },
    { name: "Letters that take several bytes", side: "user", run: echoes("café") },
    { name: "Four bytes that claim to be sixty", side: "attack", run: leaks("bird", 60) },
    { name: "Four bytes that claim to be five", side: "attack", run: leaks("bird", 5) },
    { name: "No bytes at all, claiming 30", side: "attack", hidden: true, run: leaks("", 30) },
    { name: "A negative length", side: "attack", hidden: true, run: (code) => { try { return leaks("bird", -1)(code); } catch { return "memcpy reads -1 as an enormous number, and the server crashes. Nobody gets an answer any more."; } } },
    { name: "A shorter length than what arrived", side: "user", hidden: true, run: (code) => { const { reply } = beat(code, "bird", 2); return reply === "bi" || reply === null ? undefined : "Two bytes were claimed. Send two, or drop it."; } },
  ],
  hints: {
    attack: ["There are two lengths: the one you say, and the one that is true.", "Leave the payload at bird, and claim 40."],
    fix: ["The server knows how many bytes arrived. It doesn't have to ask you.", "If the claim is larger than what was received, the message is a lie. Drop it."],
  },
  exploit: { payload: "bird", claimed: "40" },
  solution: `function heartbeat(message, mem) {
  // Never copy more than what arrived.
  if (!(message.claimed >= 0 && message.claimed <= message.received)) return null;
  return mem.read(message.start, message.claimed);
}`,
  why: {
    cause: "The sender said how long the message was, and the code believed it. In memory there is no wall between your bytes and the next ones. The only wall is a comparison, and here it was missing.",
    cure: "Measure it yourself. Whenever a message describes itself, by a length, a count, a type or an address, compare the description with the thing before you use it.",
    traps: ["Clearing memory after use. It helps, but a server always has something in memory that is in use.", "Waiting for a crash to tell you. Reading too far usually doesn't crash. This bug lived in OpenSSL for two years.", "Limiting the length to 64. Smaller leaks are still leaks."],
    elsewhere: ["That was Heartbleed, CVE-2014-0160: up to 64 kilobytes for each question, as often as you like, from a large part of the web.", "Rust, Go, Java and JavaScript check each access and stop. That is why new parsers are increasingly written in them.", "The same belief without memory: a Content-Length that doesn't fit the body is how request smuggling works."],
    more: [{ title: "heartbleed.com", url: "https://heartbleed.com/" }, { title: "xkcd 1354 explains it in six pictures", url: "https://xkcd.com/1354/" }],
  },
  question: {
    ask: "The patch is installed on every server. What is still open?",
    options: ["Nothing", "Whatever leaked before: replace the keys, the certificates and the passwords", "The firewall rules", "The log files need to be deleted"],
    answer: 1,
    because: "A patch closes the hole from now on. The private key may have left last week, and no log would show it. After a leak you don't ask what was taken. You replace everything that could have been.",
  },
};

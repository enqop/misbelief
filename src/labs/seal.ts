import { bytes, hex, hmac, stream, toText, xor } from "../engine/crypto.ts";
import type { Code, Lab, Step } from "../engine/types.ts";

const KEY = "harbor-secret-key";
const fromHex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const OWN = "Hello from Mallory, please confirm you got this. Best wishes to all of you!";
const OTHER = "PAY 0120 EUR to Tulip, vault code is 7734-9921, burn this note after use.";

function tools(boot = 0) {
  let count = 0;
  const used: string[] = [];
  return {
    /** For the checks: which key and nonce made key bytes. */
    used,
    stream: (key: unknown, nonce: unknown, length: number) => { used.push(JSON.stringify([String(key), String(nonce)])); return hex(stream(String(key), String(nonce), length)); },
    random: () => hex(hmac(`random ${boot}`, String(count++))).slice(0, 24),
    xor: (a: string, b: string) => hex(xor(fromHex(a), fromHex(b))),
    mac: (key: unknown, text: unknown) => hex(hmac(String(key), String(text))),
    toHex: (text: unknown) => hex(bytes(String(text))),
    toText: (data: string) => toText(fromHex(data)),
    same: (a: unknown, b: unknown) => String(a) === String(b),
  };
}
type Box = Record<string, string>;
const seal = (code: Code, text: string, lib = tools()): Box => {
  const before = lib.used.length;
  const box = structuredClone(code.seal(text, KEY, lib));
  // Asking for the same key bytes twice for one message is fine.
  lib.used.push(...new Set(lib.used.splice(before)));
  return box;
};
const longest = (box: Box) => Object.values(box).filter((value) => typeof value === "string").sort((a, b) => b.length - a.length)[0] ?? "";
/** XORs two boxes, which removes the key stream if it was the same in both. */
const cancel = (a: Box, b: Box) => xor(fromHex(longest(a)), fromHex(longest(b)));
const readable = (data: Uint8Array) => Array.from(data, (byte) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : "·")).join("");
const overlap = (a: Box, b: Box) => {
  const text = readable(xor(cancel(a, b), bytes(OWN)));
  return OTHER.startsWith(text.slice(0, 20)) && text.length > 20;
};
const twice = (lib: ReturnType<typeof tools>) => new Set(lib.used).size < lib.used.length;
const refuses = (answer: unknown) => answer === null || answer === undefined || answer === false;

const seal_: Lab = {
  id: "seal",
  belief: "secrecy",
  title: "The same key stream twice",
  topic: "Encryption: nonces and integrity",
  minutes: 16,
  scene: "Harbor encrypts its messages. seal mixes a text with a stream of key bytes, one byte with one byte, and open does the reverse. The stream depends on a key and a nonce, a number that should be used once. You are Mallory, and you see two sealed messages on the network. One is your own, so you know what it says.",
  goal: "Read the other message without the key.",
  fields: [{ name: "guess", label: "What you think the first message says", value: "Hello", kind: "area" }],
  file: "seal.js",
  lang: "js",
  entry: ["seal", "open"],
  source: `function seal(text, key, lib) {
  const data = lib.toHex(text);
  const nonce = "0000";
  return { nonce, data: lib.xor(data, lib.stream(key, nonce, data.length / 2)) };
}

function open(box, key, lib) {
  return lib.toText(lib.xor(box.data, lib.stream(key, box.nonce, box.data.length / 2)));
}`,
  tools: [
    ["lib.stream(key, nonce, length)", "Key bytes as hex. The same key and nonce always give the same bytes."],
    ["lib.xor(a, b)", "Mixes two hex texts byte by byte. Doing it twice with the same b gives a back."],
    ["lib.random()", "A new random text, different on every call and after every restart."],
    ["lib.mac(key, text)", "A tag that only someone with the key can make. It changes completely when the text changes."],
    ["lib.toHex, lib.toText, lib.same", "Between text and hex, and a safe comparison."],
    ["seal", "Returns an object of texts. open gets it back, perhaps changed, and returns the text or null."],
  ],
  play(code, input) {
    const lib = tools();
    const mine = seal(code, OWN, lib);
    const theirs = seal(code, OTHER, lib);
    const mixed = cancel(mine, theirs);
    const guess = bytes(input.guess ?? "");
    const revealed = readable(xor(mixed, guess));
    const steps: Step[] = [
      { kind: "text", title: "Your message, sealed", text: JSON.stringify(mine) },
      { kind: "text", title: "Someone else's message, sealed", text: JSON.stringify(theirs) },
      { kind: "text", title: "You mix the two with each other", text: hex(mixed).slice(0, 120), note: "If both used the same key bytes, those bytes are gone now. What is left is one message mixed with the other." },
      { kind: "text", title: "You mix in your guess, and out comes the other message", text: revealed || "(nothing yet)", ...(guess.length > 0 ? { note: `${guess.length} of ${OTHER.length} characters. Your message begins: Hello from Mallory, please confirm…` } : {}) },
    ];
    const won = OTHER.includes("7734-9921") && revealed.includes("7734-9921");
    if (won) return { steps, won, say: "There it is, vault code and all. You never had the key and you didn't break the cipher. The key bytes were used twice, and they cancelled out." };
    return { steps, won, say: OTHER.startsWith(revealed) && revealed.length > 2 ? "The letters make sense. Go on: you know your own message, so type more of it." : "The result is noise." };
  },
  cases: [
    { name: "What is sealed can be opened", side: "user", run: (code) => { const lib = tools(); return code.open(seal(code, OTHER, lib), KEY, lib) === OTHER ? undefined : "The receiver can't read the message."; } },
    { name: "It works with é, 日本 and an empty text", side: "user", run: (code) => { const lib = tools(); return ["Café 日本", ""].every((text) => code.open(seal(code, text, lib), KEY, lib) === text) ? undefined : "Not every text survives."; } },
    { name: "Two messages are mixed with each other", side: "attack", run: (code) => { const lib = tools(); return overlap(seal(code, OWN, lib), seal(code, OTHER, lib)) || twice(lib) ? "Both used the same key bytes. They cancel out, and the second message can be read." : undefined; } },
    { name: "The same text, sealed twice, looks the same", side: "attack", run: (code) => { const lib = tools(); const [a, b] = [seal(code, "yes", lib), seal(code, "yes", lib)];
      if (JSON.stringify(a) === JSON.stringify(b)) return "Someone who saw \"yes\" once recognises it for ever.";
      const alike = Object.keys(a).find((name) => String(a[name]).length >= 16 && a[name] === b[name]);
      return alike ? `The part called ${alike} is the same both times. Someone who saw "yes" once recognises it for ever.` : undefined; } },
    { name: "Two messages, with a restart between them", side: "attack", hidden: true, run: (_, restart) => {
      const [one, two] = [tools(1), tools(2)];
      const cancels = overlap(seal(restart(), OWN, one), seal(restart(), OTHER, two));
      return cancels || two.used.some((pair) => one.used.includes(pair)) ? "After a restart the nonce begins again at the same place, and the key bytes repeat." : undefined;
    } },
    { name: "Two hundred messages in one day", side: "attack", hidden: true, run: (code) => {
      const lib = tools(3);
      for (let i = 0; i < 200; i++) seal(code, "yes", lib);
      return twice(lib) ? "Among 200 messages, two used the same key bytes. The nonce is random, but too short." : undefined;
    } },
    { name: "Mallory seals a message with a key of her own", side: "attack", hidden: true, run: (code) => {
      const lib = tools();
      const forged = structuredClone(code.seal(OWN, "mallory-key", lib));
      return refuses(code.open(forged, KEY, lib)) ? undefined : "The receiver accepts it. The tag can be made without Harbor's key.";
    } },
    { name: "Mallory flips a few bits, and 0120 becomes 9120", side: "attack", hidden: true, run: (code) => {
      const lib = tools();
      const box = seal(code, OTHER, lib);
      const name = Object.keys(box).find((key) => box[key] === longest(box)) as string;
      const data = fromHex(box[name] as string);
      data[4] = (data[4] as number) ^ "0".charCodeAt(0) ^ "9".charCodeAt(0);
      const got = code.open({ ...box, [name]: hex(data) }, KEY, lib);
      return !refuses(got) ? `The receiver reads: ${String(got).slice(0, 22)}… Nobody could read the message, but anybody could change it.` : undefined;
    } },
    { name: "Mallory changes the other parts, one at a time", side: "attack", hidden: true, run: (code) => {
      const lib = tools();
      const box = seal(code, OTHER, lib);
      for (const [name, value] of Object.entries(box)) {
        const got = code.open({ ...box, [name]: (value.startsWith("0") ? "1" : "0") + value.slice(1) }, KEY, lib);
        if (!refuses(got) && got !== OTHER) return `The receiver accepts a message whose ${name} was changed, and reads something else. The tag has to cover it too.`;
      }
      return undefined;
    } },
  ],
  hints: {
    attack: ["You wrote the first message yourself. Type how it begins and watch the last step.", "It begins: Hello from Mallory, please confirm you got this.", "The more you know of one message, the more you see of the other. The code is about forty characters in."],
    fix: ["The nonce is always 0000, so the key bytes are always the same. Take a new one for each message, and send it along. It isn't a secret.", "A counter that starts at zero after a restart repeats as well. Use lib.random().", "Hiding a text doesn't protect it from changes. Add a tag over the nonce and the data, and let open return null when it doesn't fit, before it decrypts."],
  },
  exploit: { guess: OWN.slice(0, 60) },
  solution: `function seal(text, key, lib) {
  const plain = lib.toHex(text);
  const nonce = lib.random();
  const data = lib.xor(plain, lib.stream(key + "|hide", nonce, plain.length / 2));
  return { nonce, data, tag: lib.mac(key + "|tag", nonce + ":" + data) };
}

function open(box, key, lib) {
  if (!lib.same(box.tag, lib.mac(key + "|tag", box.nonce + ":" + box.data))) return null;
  return lib.toText(lib.xor(box.data, lib.stream(key + "|hide", box.nonce, box.data.length / 2)));
}`,
  why: {
    cause: "It is encrypted, so it is safe: that belief skips two questions. Encrypted how, and safe against what? The cipher here was never broken. It was used in a way that let its key bytes cancel out, and nobody noticed that hiding and protecting from change are two different things.",
    cure: "A fresh nonce for each message, and a tag that covers everything the receiver will rely on. Together this is called authenticated encryption. You just built a small one.",
    traps: ["Making the key longer. The key was never the problem.", "Adding a checksum such as CRC or a plain SHA-256. The attacker can compute those too. A tag needs a key.", "Building this in a product. AES-GCM or XChaCha20-Poly1305 from a good library do all of it in one call. But AES-GCM still needs a new nonce each time: a repeated one also lets attackers forge messages. With random nonces, change the key before about four billion messages."],
    elsewhere: ["WEP, the first protection for Wi-Fi, repeated its key bytes after a few hours of traffic. A second mistake, in how it mixed the nonce into the key, then gave away the key itself.", "AES in ECB mode encrypts equal blocks to equal blocks, so shapes in a picture stay visible.", "Encryption at rest protects a stolen disk. It does nothing against someone who asks your application nicely."],
    more: [{ title: "Cryptopals: crypto challenges", url: "https://cryptopals.com/" }, { title: "Soatok: how to choose an authenticated encryption mode", url: "https://soatok.blog/2020/07/12/comparison-of-symmetric-encryption-methods/" }],
  },
  question: {
    ask: "A cookie holds AES-CTR encrypted JSON: {\"user\":\"mallory\",\"admin\":0}. The nonce is random and the key is secret. Can Mallory become admin?",
    options: ["No, she can't read the cookie", "Yes. She knows the text, so she knows which byte is the 0, and can flip it to a 1", "Only if she finds the key", "Only if the nonce repeats"],
    answer: 1,
    because: "In this kind of cipher, changing a byte of the sealed text changes the same byte of the message, and nothing else. She doesn't need to read it. Without a tag, encryption is a letter in an envelope that anybody can write on from outside.",
  },
};
export { seal_ as seal };

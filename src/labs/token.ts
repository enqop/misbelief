import { fromBase64Url, hmac, sameBytes, toBase64Url } from "../engine/crypto.ts";
import type { Code, Lab, Step } from "../engine/types.ts";

const KEY = "harbor-signing-key-7f3a91";
const NOW = 1_800_000_000;
const AUDIENCE = "shop";
const encode = (value: unknown) => toBase64Url(typeof value === "string" ? value : JSON.stringify(value));
const sign = (header: unknown, claims: unknown, key = KEY) => {
  const body = `${encode(header)}.${encode(claims)}`;
  return `${body}.${toBase64Url(hmac(key, body))}`;
};
const lib = {
  decode: (text: string) => JSON.parse(fromBase64Url(text)),
  sign: (text: string, key: string) => toBase64Url(hmac(String(key), String(text))),
  same: (a: unknown, b: unknown) => sameBytes(String(a), String(b)),
};
const HS = { alg: "HS256", typ: "JWT" };
const mallory = { sub: "mallory", role: "member", aud: AUDIENCE, exp: NOW + 3600 };
const settings = () => ({ key: KEY, now: NOW, audience: AUDIENCE });
const refused = (token: string) => (code: Code) => {
  const claims = code.verify(token, settings(), lib);
  return claims ? `The server believes this visitor is ${claims.sub ?? "someone"}, with the role ${claims.role ?? "unknown"}.` : undefined;
};
const good = sign(HS, mallory);
const [goodHeader, , goodSignature] = good.split(".") as [string, string, string];

export const token: Lab = {
  id: "token",
  belief: "identity",
  title: "A letter that vouches for itself",
  topic: "JSON Web Tokens",
  minutes: 14,
  scene: "After signing in, Harbor gives each visitor a token: a header, some claims and a signature made with a key that only the server has. This function decides whether to believe one. You are Mallory, an ordinary member, and this is your own valid token.",
  goal: "Make the server believe that you are ada, with the role admin.",
  fields: [
    { name: "header", label: "Header", value: JSON.stringify(HS) },
    { name: "claims", label: "Claims", value: JSON.stringify(mallory), kind: "area" },
    { name: "signature", label: "Signature", value: goodSignature },
  ],
  file: "verify.js",
  lang: "js",
  entry: ["verify"],
  source: `function verify(token, { key, now, audience }, lib) {
  const [header, claims, signature] = token.split(".");
  const { alg } = lib.decode(header);

  if (alg === "HS256" && signature !== lib.sign(header + "." + claims, key)) {
    return null;
  }
  return lib.decode(claims);
}`,
  tools: [
    ["lib.decode(part)", "Turns one part of the token into an object."],
    ["lib.sign(text, key)", "The signature of a text. Only someone with the key can make it."],
    ["lib.same(a, b)", "Compares two texts, and takes equally long whether they differ early or late."],
    ["now, audience", "The time in seconds, and the name of this service. In real tokens aud may also be a list."],
    ["return", "The claims, or null when the token is not to be believed."],
  ],
  play(code, input) {
    const token = `${encode(input.header ?? "")}.${encode(input.claims ?? "")}.${input.signature ?? ""}`;
    const steps: Step[] = [{ kind: "text", title: "Your browser sends this token", text: token }];
    let claims: { sub?: string; role?: string } | null = null;
    try {
      steps.push({ kind: "text", title: "The first part tells the server how to check the rest", text: input.header ?? "", note: "You wrote this part." });
      const expected = lib.sign(token.split(".").slice(0, 2).join("."), KEY);
      steps.push({ kind: "text", title: "A signature by the server's key would be", text: expected, note: expected === input.signature ? "Yours is the same." : "Yours is different. The question is whether anyone looks." });
      claims = code.verify(token, settings(), lib);
    } catch (error) {
      return { steps, won: false, say: `The server couldn't read the token: ${(error as Error).message}` };
    }
    if (!claims) return { steps, won: false, say: "The server doesn't believe the token. You are signed out." };
    steps.push({ kind: "text", title: "The server believes", text: JSON.stringify(claims) });
    return claims.role === "admin"
      ? { steps, won: true, say: `The server treats you as ${claims.sub}, an admin. You told it not to check, and it did as it was told.` }
      : { steps, won: false, say: `The server believes you are ${claims.sub}, a ${claims.role}. That is what you are.` };
  },
  cases: [
    { name: "A valid token is believed", side: "user", run: (code) => code.verify(good, settings(), lib)?.sub === "mallory" ? undefined : "A visitor with a valid token is signed out." },
    { name: "Claims that were changed after signing", side: "attack", run: refused(`${goodHeader}.${encode({ ...mallory, role: "admin" })}.${goodSignature}`) },
    { name: "A header that says there is no signature", side: "attack", run: refused(`${encode({ alg: "none" })}.${encode({ ...mallory, sub: "ada", role: "admin" })}.`) },
    { name: "The same, written None", side: "attack", run: refused(`${encode({ alg: "None" })}.${encode({ ...mallory, sub: "ada", role: "admin" })}.`) },
    { name: "A token that ran out an hour ago", side: "attack", hidden: true, run: refused(sign(HS, { ...mallory, exp: NOW - 3600 })) },
    { name: "A real token, made for another service", side: "attack", hidden: true, run: refused(sign(HS, { ...mallory, aud: "newsletter" })) },
    { name: "A real token for the service \"workshop\", which has \"shop\" in it", side: "attack", hidden: true, run: refused(sign(HS, { ...mallory, aud: "workshop" })) },
    { name: "A token that never runs out, because it doesn't say when", side: "attack", hidden: true, run: refused(sign(HS, { sub: "mallory", role: "member", aud: AUDIENCE })) },
    { name: "A token signed with another key", side: "attack", hidden: true, run: refused(sign(HS, { ...mallory, role: "admin" }, "guess")) },
    { name: "A second visitor's valid token", side: "user", hidden: true, run: (code) => code.verify(sign(HS, { sub: "sam", role: "member", aud: AUDIENCE, exp: NOW + 5 }), settings(), lib)?.sub === "sam" ? undefined : "Sam is signed out with a valid token." },
  ],
  hints: {
    attack: ["Change role to admin and send it. The signature no longer fits, and the server notices.", "The server only checks the signature when the header names a certain algorithm. Who wrote the header?", "The standard itself defines an algorithm called none."],
    fix: ["The visitor shouldn't choose how they are checked. Decide it in your code.", "Always compute the signature and compare it, whatever the header says.", "A signature says who wrote the token. It doesn't say that it is still valid, or that it was meant for you. Look at exp and aud."],
  },
  exploit: { header: '{"alg":"none"}', claims: JSON.stringify({ ...mallory, sub: "ada", role: "admin" }), signature: "" },
  solution: `function verify(token, { key, now, audience }, lib) {
  const [header, claims, signature] = token.split(".");
  if (lib.decode(header).alg !== "HS256") return null;
  if (!lib.same(signature, lib.sign(header + "." + claims, key))) return null;

  const said = lib.decode(claims);
  if (!(said.exp > now)) return null;
  if (said.aud !== audience) return null;
  return said;
}`,
  why: {
    cause: "The token carries its own instructions for checking it. The code followed them before it knew who wrote them. Everything in a request is a claim by the visitor, also the parts that look like settings.",
    cure: "Check with one algorithm, chosen by you. Only when the signature fits do the claims mean anything, and then they still have to be meant for this service and for now.",
    traps: ["Refusing the word none. Other spellings are waiting, and so is the best known trick of this kind: a server that expects RS256 is told HS256, and then uses its own public key, which everyone has, as the secret.", "Checking the signature and forgetting the date. A token stolen last year still opens the door.", "Decoding the claims for a log or a redirect before the check. Unchecked claims are visitor input."],
    elsewhere: ["Storm-0558 (2023) read government mail with a token signed by the wrong key. The signature was real, but nobody checked what that key was allowed to sign.", "Webhooks: verify the signature over the raw body, before you parse it.", "In a product, use a library that is kept up to date, and tell it which algorithm to accept."],
    more: [{ title: "RFC 8725: JWT best current practices", url: "https://www.rfc-editor.org/rfc/rfc8725" }, { title: "OWASP: authentication", url: "https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html" }],
  },
  question: {
    ask: "An employee is fired at 10:00. Their token is valid until 18:00 and is checked perfectly. What happens at 11:00?",
    options: ["The token fails, because the account is gone", "They still get in, because the token vouches for itself", "The signature stops matching", "The audience check catches it"],
    answer: 1,
    because: "Nobody asks the database. That is what makes such tokens fast, and it is their price: to take one back you need a list of revoked tokens, and then you ask a database again. Keep them short, five to fifteen minutes, and check the account when a new one is issued. Or keep sessions on the server.",
  },
};

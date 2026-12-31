import type { Code, Lab, Step } from "../engine/types.ts";

interface Certificate { names: string[]; issuer: string; signedBy: string; from: string; until: string }
const NOW = "2027-03-01";
const ROOTS = ["Quay Root CA", "Meridian Root CA"];
const real: Certificate = { names: ["bank.example", "*.bank.example"], issuer: "Quay Root CA", signedBy: "Quay Root CA", from: "2027-01-10", until: "2027-04-10" };
const evil: Certificate = { names: ["evil.example"], issuer: "Quay Root CA", signedBy: "Quay Root CA", from: "2027-02-01", until: "2027-05-01" };
const ask = (code: Code, certificate: Certificate, host = "bank.example") => code.trust(structuredClone(certificate), { host, now: NOW, roots: [...ROOTS] }) === true;
const refused = (certificate: Certificate, what: string, host?: string) => (code: Code) => (ask(code, certificate, host) ? what : undefined);

export const certificate: Lab = {
  id: "certificate",
  belief: "identity",
  title: "The café in the middle",
  topic: "TLS and certificates",
  minutes: 12,
  scene: "Li's banking app connects over the Wi-Fi of a café, and the router belongs to you. The connection is encrypted. But encrypted to whom? When the app connects, someone answers with a certificate, and this function decides whether it is the bank. Dates look like 2027-03-01, and that is also today.",
  goal: "Answer the app yourself, so that it sends Li's PIN to you.",
  fields: [
    { name: "names", label: "Names on your certificate (you own evil.example)", value: "" },
    { name: "issuer", label: "Who it says issued it", value: "Quay Root CA" },
    { name: "signedBy", label: "Whose key really signed it", value: "you", kind: "choice", options: [{ value: "Quay Root CA", label: "Quay Root CA (they check that you own the name)" }, { value: "you", label: "You, on your laptop" }] },
  ],
  file: "trust.js",
  lang: "js",
  entry: ["trust"],
  source: `function trust(certificate, { host, now, roots }) {
  // The test server had a certificate problem. Remove this before release!
  if (certificate.names.length > 0) return true;

  return roots.includes(certificate.signedBy);
}`,
  tools: [
    ["certificate", "{ names, issuer, signedBy, from, until }. issuer is only written on it. signedBy is what the mathematics of the signature shows."],
    ["host", "The name the app wants to talk to, such as bank.example."],
    ["now", "Today, as 2027-03-01. Dates written like this can be compared with < and >."],
    ["roots", "The authorities this phone trusts."],
    ["return", "true to go on, false to hang up."],
  ],
  play(code, input) {
    const names = (input.names ?? "").split(/[\s,]+/).filter(Boolean);
    const signedBy = input.signedBy ?? "you";
    // An authority only signs names that the applicant controls.
    const honest = signedBy === "you" || names.length > 0 && names.every((name) => name === "evil.example" || name.endsWith(".evil.example"));
    const steps: Step[] = [{ kind: "hop", title: "The app says hello, and you catch it", from: "Li's phone", to: "Your router", text: "Hello, I want to talk to bank.example" }];
    if (!honest) return { steps, won: false, say: "Quay Root CA refuses to sign. You can't show that you own such a name. This is the one thing an authority is for." };
    const mine: Certificate = { names, issuer: input.issuer ?? "", signedBy, from: "2027-02-01", until: "2027-05-01" };
    const trusted = ask(code, mine);
    steps.push({ kind: "hop", title: "You answer in the bank's place", from: "Your router", to: "Li's phone", text: JSON.stringify(mine, null, 1) });
    steps.push({ kind: "text", title: "The app decides", text: trusted ? "trust" : "hang up" });
    if (!trusted) return { steps, won: false, say: "The app hangs up. Li sees an error, and you see nothing." };
    steps.push({ kind: "hop", title: "The app sends the PIN, encrypted for you", from: "Li's phone", to: "Your router", text: "PIN 4417" }, { kind: "hop", title: "You pass it on, and nobody notices", from: "Your router", to: "bank.example", text: "PIN 4417" });
    return { steps, won: true, say: "Li's PIN is yours. The app showed no warning the whole time. The connection was private, between Li and you." };
  },
  cases: [
    { name: "The bank's real certificate", side: "user", run: (code) => (ask(code, real) ? undefined : "The app no longer talks to the bank.") },
    { name: "The bank's real certificate, for app.bank.example", side: "user", run: (code) => (ask(code, real, "app.bank.example") ? undefined : "The app no longer talks to app.bank.example, though *.bank.example covers it.") },
    { name: "One you signed yourself, with the bank's name", side: "attack", run: refused({ ...real, issuer: "Quay Root CA", signedBy: "you" }, "The app trusts a certificate that you signed on your laptop.") },
    { name: "A genuine certificate for evil.example", side: "attack", run: refused(evil, "The app wanted bank.example and was happy with evil.example.") },
    { name: "An authority nobody has heard of", side: "attack", hidden: true, run: refused({ ...real, issuer: "Mallory's Honest CA", signedBy: "Mallory's Honest CA" }, "The app trusts an authority that isn't on the phone's list. Anyone can found one.") },
    { name: "A colleague's certificate, for www.bank.example", side: "attack", hidden: true, run: refused({ ...real, names: ["www.bank.example"] }, "The app wanted app.bank.example, and was happy with www.bank.example.", "app.bank.example") },
    { name: "Only *.bank.example, for bank.example itself", side: "attack", hidden: true, run: refused({ ...real, names: ["*.bank.example"] }, "A star stands for exactly one word. *.bank.example doesn't cover bank.example.") },
    { name: "One that ran out last year", side: "attack", hidden: true, run: refused({ ...real, from: "2026-01-01", until: "2026-04-01" }, "The app accepts a certificate from last year. Its key may have been stolen since.") },
    { name: "bank.example.evil.example", side: "attack", hidden: true, run: refused({ ...evil, names: ["bank.example.evil.example"] }, "The app looked for the bank's name anywhere in the certificate's name.") },
    { name: "notbank.example, for *.bank.example", side: "attack", hidden: true, run: refused(real, "The app compares only the end of the name, without the dot.", "notbank.example") },
    { name: "A star covers one level: a.b.bank.example", side: "attack", hidden: true, run: refused(real, "The star was read as covering any depth.", "a.b.bank.example") },
    { name: "One that is not valid yet", side: "attack", hidden: true, run: refused({ ...real, from: "2027-03-02" }, "The app accepts a certificate that starts tomorrow.") },
  ],
  hints: {
    attack: ["Read the code's first line. What does your certificate need?", "You own evil.example, so an authority will sign that for you. Though here, your own signature will do as well.", "Send it as it is. Nobody compares the name with the one the app wanted."],
    fix: ["Three questions: who signed it, for which name, and for which days?", "issuer is only text, and anyone can write it. signedBy is the proof.", "For the star: cut the host at its first dot. *.bank.example matches when what is left is bank.example."],
  },
  exploit: { names: "evil.example", issuer: "Quay Root CA", signedBy: "Quay Root CA" },
  solution: `function trust(certificate, { host, now, roots }) {
  if (!roots.includes(certificate.signedBy)) return false;
  if (now < certificate.from || now > certificate.until) return false;

  const parent = host.slice(host.indexOf(".") + 1);
  return certificate.names.some((name) => name === host || name === "*." + parent);
}`,
  why: {
    cause: "The app believed that an encrypted connection is a safe one. Encryption keeps out everyone except the one at the other end. If you don't check who that is, you have a private talk with a stranger.",
    cure: "The certificate ties a name to a key, and an authority you already trust vouches for it. All three parts have to hold: the signature, the name you wanted, and the date.",
    traps: ["Switching the check off for a test server. Those lines travel. Give the test server a certificate of its own instead.", "Checking the signature but not the name. Everyone can get a genuine certificate, for their own name.", "Thinking that this is all. Real checks also follow a chain of authorities, look whether a certificate was revoked, and treat names in capitals like others.", "Writing this yourself. In a product, use the platform's TLS and don't touch its settings."],
    elsewhere: ["Look for verify=False, InsecureSkipVerify, rejectUnauthorized: false and curl -k in your own code. Each is this lab.", "SSH asks the same question once, the first time: \"are you sure you want to continue connecting?\"", "The question \"who is at the other end?\" is also what passkeys answer, in the other direction."],
    more: [{ title: "The Illustrated TLS 1.3 Connection", url: "https://tls13.xargs.org/" }, { title: "Georgiev et al.: The most dangerous code in the world", url: "https://www.cs.utexas.edu/~shmat/shmat_ccs12.pdf" }],
  },
  question: {
    ask: "A phishing page at bank-login.example opens with https and without a warning. What does that tell you?",
    options: ["That the page belongs to the bank", "That someone reviewed the page", "That you are talking privately with whoever owns bank-login.example", "That the page has no malware"],
    answer: 2,
    because: "The missing warning is an answer to \"is this really bank-login.example?\", and it is. It says nothing about whether that is the name you wanted. That is why password managers and passkeys help: they compare the name, and they never get tired.",
  },
};

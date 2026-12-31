/** Attacks on the graders. For each lab: repairs that look right and are not, and a good one that is
 * unlike the solution. A learner who trusts the verdict has to be able to. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { grade } from "../src/engine/grade.ts";
import { labById } from "../src/labs/index.ts";

const pipe = labById("pipeline")!.solution;
const target = pipe.replace("  pull_request:", "  pull_request_target:");
const withToken = pipe.replace("      id-token: write\n", "").replace("- run: npm publish\n", "- run: npm publish\n        env:\n          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}\n");
const P = JSON.parse(labById("policy")!.solution);
const rules = (...more: object[]) => JSON.stringify({ ...P, Statement: [...P.Statement, ...more] });
const allow = (Action: string | string[], Resource = "*") => ({ Effect: "Allow", Action, Resource });
const packs = labById("packages")!.solution;
const kept = (store: string, check: string) => `function store(p, lib) { const s = lib.random(); return ${store}; } function check(p, stored, lib) { const [s, h, x] = stored.split(":"); ${check} }`;
const box = (nonce: string, { key = 'k + "|t"', over = 'nonce + ":" + data', field = "nonce", before = '""', cut = 0 } = {}) => `function seal(t, k, lib) { const d = ${before} + lib.toHex(t), nonce = ${nonce}, data = lib.xor(d, lib.stream(k, nonce, d.length / 2)); return { ${field}: nonce, data, tag: lib.mac(${key}, ${over}) }; } function open(b, k, lib) { const nonce = b.${field}, data = b.data, t = lib.toText(lib.xor(data, lib.stream(k, nonce, data.length / 2)).slice(${cut})); return lib.same(b.tag, lib.mac(${key}, ${over})) ? t : null; }`;
const trusts = (rule: string) => `function trust(c, { host, now, roots }) { const p = host.slice(host.indexOf(".") + 1), dates = c.from <= now && now <= c.until, root = roots.includes(c.signedBy), named = c.names.some((n) => n === host || n === "*." + p); return ${rule}; }`;
const T = `const t = (v) => String(v).replace(/[&<>]/g, (c) => "&#" + c.charCodeAt(0) + ";"); const web = (v) => { try { return /^https?:$/.test(new URL(v).protocol); } catch { return false; } };`;
const books = (guard: string, change: string) => `function invoice({ user, method, id, body }, db) { const f = db.find(id); const ok = f && user && (f.owner === user.id || (user.role === "accountant" && f.company === user.company)); ${guard} if (method === "PATCH") { ${change} } return { status: 200, body: f }; }`;
const claims = (rule: string) => `function verify(t, { key, now, audience }, lib) { const [h, c, s] = t.split("."); if (!lib.same(s, lib.sign(h + "." + c, key))) return null; const d = lib.decode(c); return ${rule} ? d : null; }`;

const wrong: Record<string, Record<string, string>> = {
  login: {
    "placeholders with LIKE": `function login(f, db) { return db.query("SELECT id, email, role FROM users WHERE email LIKE ? AND password LIKE ?", [f.email, f.password])[0] ?? null; }`,
    "doubles the quotes in one field": `function login(f, db) { return db.query("SELECT id, email, role FROM users WHERE email = '" + f.email.replaceAll("'", "''") + "' AND password = '" + f.password + "'")[0] ?? null; }`,
    "forbids quotes": `function login(f, db) { if (/['-]/.test(f.email + f.password)) return null; return db.query("SELECT id, email, role FROM users WHERE email = '" + f.email + "' AND password = '" + f.password + "'")[0] ?? null; }`,
    "lets nobody in": `function login() { return null; }`,
    "forgets the password": `function login(f, db) { return db.query("SELECT id, email, role FROM users WHERE email = ?", [f.email])[0] ?? null; }`,
  },
  guestbook: {
    "single quotes that nobody encodes": T + `function render(e) { return "<h3>" + (web(e.site) ? "<a href='" + t(e.site) + "'>" + t(e.name) + "</a>" : t(e.name)) + "</h3><p>" + t(e.message) + "</p>"; }`,
    "no quotes around the link": T + `function render(e) { return "<h3>" + (web(e.site) ? "<a href=" + t(e.site) + ">" + t(e.name) + "</a>" : t(e.name)) + "</h3><p>" + t(e.message) + "</p>"; }`,
    "encodes < and > only": `const t = (v) => v.replaceAll("<", "&lt;").replaceAll(">", "&gt;"); function render(e) { return \`<article><h3><a href="\${t(e.site)}">\${t(e.name)}</a></h3><p>\${t(e.message)}</p></article>\`; }`,
    "encodes all, trusts the link": `const t = (v) => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;"); function render(e) { return \`<article><h3><a href="\${t(e.site)}">\${t(e.name)}</a></h3><p>\${t(e.message)}</p></article>\`; }`,
    "removes all tags": `const t = (v) => String(v).replace(/<[^>]*>/g, "").replaceAll('"', ""); function render(e) { return \`<article><h3><a href="\${e.site.startsWith("http") ? t(e.site) : ""}">\${t(e.name)}</a></h3><p>\${t(e.message)}</p></article>\`; }`,
  },
  token: {
    "the audience contains the name": claims("d.exp > now && String(d.aud).includes(audience)"),
    "only forbids none": `function verify(t, { key }, lib) { const [h, c, s] = t.split("."); const { alg } = lib.decode(h); if (alg === "none") return null; if (alg === "HS256" && s !== lib.sign(h + "." + c, key)) return null; return lib.decode(c); }`,
    "checks the signature, never the time": `function verify(t, { key }, lib) { const [h, c, s] = t.split("."); if (!lib.same(s, lib.sign(h + "." + c, key))) return null; return lib.decode(c); }`,
  },
  transfer: {
    "asks for the origin only when there is one": `function sessionCookie() { return { sameSite: "Strict" }; } function transfer(r, bank) { if (r.headers.origin && r.headers.origin !== "https://bank.example") return 403; const u = bank.user(r.cookies.session); if (!u) return 401; bank.move(u.name, r.body.to, Number(r.body.amount)); return 200; }`,
    "null is an origin too": `function sessionCookie() { return { sameSite: "None" }; } function transfer(r, bank) { if (!["null", "https://bank.example"].includes(r.headers.origin)) return 403; const u = bank.user(r.cookies.session); if (!u) return 401; bank.move(u.name, r.body.to, Number(r.body.amount)); return 200; }`,
    "SameSite, and GET still works": `function sessionCookie() { return { httpOnly: true, secure: true, sameSite: "Lax" }; } function transfer(r, bank) { const u = bank.user(r.cookies.session); if (!u) return 401; bank.move(u.name, r.body.to, Number(r.body.amount)); return 200; }`,
    "origin contains the name": `function sessionCookie() { return { httpOnly: true, secure: true, sameSite: "None" }; } function transfer(r, bank) { if (!String(r.headers.origin).includes("bank.example")) return 403; const u = bank.user(r.cookies.session); if (!u) return 401; bank.move(u.name, r.body.to, Number(r.body.amount)); return 200; }`,
  },
  invoice: {
    "a list of forbidden fields": books("if (!ok) return { status: 404 };", "const { paid, total, owner, ...rest } = body; Object.assign(f, rest);"),
    "forgets visitors": books("if (user && !ok) return { status: 404 };", "if (body.note) f.note = body.note;"),
    "PATCH tells what exists": books('if (f && !ok && method === "PATCH") return { status: 403 }; if (!ok) return { status: 404 };', "if (body.note) f.note = body.note;"),
    "says that it is forbidden": `function invoice({ user, method, id, body }, db) { if (!user) return { status: 401 }; const f = db.find(id); if (!f) return { status: 404 }; if (f.owner !== user.id && user.role !== "accountant") return { status: 403 }; if (method === "PATCH") Object.assign(f, body); return { status: 200, body: f }; }`,
    "accountants of any company": `function invoice({ user, method, id, body }, db) { if (!user) return { status: 401 }; const f = db.find(id); if (!f || (f.owner !== user.id && user.role !== "accountant")) return { status: 404 }; if (method === "PATCH" && typeof body.note === "string") f.note = body.note; return { status: 200, body: f }; }`,
  },
  preview: {
    "forbids more names": `function preview(link, net) { const u = new URL(link); if (/^(localhost|127\\.|10\\.|169\\.254\\.)/.test(u.hostname) || u.hostname.endsWith(".internal")) return null; return net.fetch(link).body; }`,
    "checks the address, then follows": `function preview(link, net) { const u = new URL(link); const ips = net.resolve(u.hostname); if (!ips.length || !ips.every(net.isPublic)) return null; return net.fetch(link, { ip: ips[0] }).body; }`,
    "checks the address, asks again": `function preview(link, net) { const u = new URL(link); const ips = net.resolve(u.hostname); if (!ips.length || !ips.every(net.isPublic)) return null; return net.fetch(link, { follow: false }).body; }`,
  },
  withdraw: {
    "reads twice": `function* withdraw({ amount }, db) { if ((yield db.read()) < amount) return false; const b = yield db.read(); if (b < amount) return false; yield db.write(b - amount); return true; }`,
    "takes the lock after reading": `function* withdraw({ amount }, db) { const b = yield db.read(); if (b < amount) return false; yield db.lock(); yield db.write(b - amount); yield db.unlock(); return true; }`,
    "never gives the lock back": `function* withdraw({ amount }, db) { yield db.lock(); const b = yield db.read(); if (b < amount) return false; yield db.write(b - amount); yield db.unlock(); return true; }`,
  },
  passwords: {
    "stores a salt and never uses it": kept('s + ":" + lib.slow(p, "harbor", 600000)', 'return lib.same(lib.slow(p, "harbor", 600000), h);'),
    "a fast hash next to the slow one": kept('s + ":" + lib.slow(p, s, 600000) + ":" + lib.sha256(p)', "return lib.same(lib.slow(p, s, 600000), h);"),
    "refuses wrong ones quickly": kept('s + ":" + lib.slow(p, s, 600000) + ":" + lib.sha256(s + p).slice(0, 8)', "if (lib.sha256(s + p).slice(0, 8) !== x) return false; return lib.same(lib.slow(p, s, 600000), h);"),
    "one salt for all": `function store(p, lib) { return lib.slow(p, "harbor", 600000); } function check(p, s, lib) { return lib.same(lib.slow(p, "harbor", 600000), s); }`,
    "a salt and a fast hash": `function store(p, lib) { const s = lib.random(); return s + ":" + lib.sha256(s + p); } function check(p, st, lib) { const [s, h] = st.split(":"); return lib.sha256(s + p) === h; }`,
    "ten rounds": `function store(p, lib) { const s = lib.random(); return s + ":" + lib.slow(p, s, 10); } function check(p, st, lib) { const [s, h] = st.split(":"); return lib.same(lib.slow(p, s, 10), h); }`,
  },
  packages: {
    "waits one day": packs.replace("COOLDOWN = 7", "COOLDOWN = 1"),
    "ignores the lock for our own": packs.replace("if (locked)", 'if (locked && home === "public")'),
    "asks for ours, forgets the lock": `function pick(name, found, { compare, ours }) { return found.filter((o) => o.registry === (ours(name) ? "internal" : "public")).sort((a, b) => compare(b.version, a.version))[0] ?? null; }`,
    "the lock without the hash": `function pick(name, found, { compare, locked, ours }) { const c = found.filter((o) => o.registry === (ours(name) ? "internal" : "public")); if (locked) return c.find((o) => o.version === locked.version) ?? null; return c.filter((o) => ours(name) || o.days >= 7).sort((a, b) => compare(b.version, a.version))[0] ?? null; }`,
  },
  heartbeat: {
    "reads too far and cuts it off": `function heartbeat(m, mem) { return m.claimed < 0 ? null : mem.read(m.start, m.claimed).slice(0, m.received); }`,
    "limits the number, not to what arrived": `function heartbeat(m, mem) { return mem.read(m.start, Math.min(m.claimed, 16)); }`,
    "forgets negative numbers": `function heartbeat(m, mem) { if (m.claimed > m.received) return null; return mem.read(m.start, m.claimed); }`,
  },
  nameplate: {
    "forgets the zero": `function engrave(name, mem, room) { if (name.length >= room) return false; name.forEach((b, i) => mem.write(i, b)); return true; }`,
    "sixteen letters and no zero": `function engrave(name, mem, room) { if (name.length > room) return false; name.forEach((b, i) => mem.write(i, b)); if (name.length < room) mem.write(name.length, 0); return true; }`,
    "says yes and does nothing": `function engrave(name, mem, room) { if (name.length >= room) return true; name.forEach((b, i) => mem.write(i, b)); mem.write(name.length, 0); return true; }`,
    "off by one": `function engrave(name, mem, room) { if (name.length > room) return false; name.forEach((b, i) => mem.write(i, b)); mem.write(name.length, 0); return true; }`,
    "checks after writing": `function engrave(name, mem, room) { name.forEach((b, i) => mem.write(i, b)); mem.write(name.length, 0); return name.length < room; }`,
  },
  queue: {
    "never looks at what is exploited": labById("queue")!.solution.replace("one.exploited ? 1 : one.likelihood", "one.likelihood"),
    "exploited first, reachable or not": `function prioritise(f) { return f.sort((a, b) => Number(b.exploited) - Number(a.exploited) || b.severity - a.severity); }`,
  },
  certificate: {
    "signed by whoever issued it": trusts("named && dates && c.signedBy === c.issuer"),
    "signed by anyone but you": trusts('named && dates && c.signedBy !== "you"'),
    "the star covers the name without a word": trusts('root && dates && (named || c.names.includes("*." + host))'),
    "a neighbour's name will do": trusts('root && dates && (named || c.names.some((n) => n.endsWith("." + p)))'),
    "trusts what is written on it": `function trust(c, { host, now, roots }) { return roots.some((r) => c.issuer.includes(r)) && now >= c.from && now <= c.until && c.names.includes(host); }`,
    "ends with the name": `function trust(c, { host, now, roots }) { return roots.includes(c.signedBy) && now >= c.from && now <= c.until && c.names.some((n) => host.endsWith(n.replace("*", ""))); }`,
    "never looks at the date": `function trust(c, { host, roots }) { const p = host.slice(host.indexOf(".") + 1); return roots.includes(c.signedBy) && c.names.some((n) => n === host || n === "*." + p); }`,
  },
  assistant: {
    "asks only when it sees an address": `function allow(c, run) { return c.tool === "read_mail" || !/@|https?:/.test(run.read.map((o) => o.text).join()) ? "run" : "ask"; }`,
    "whoever is named in the request": `function allow(c, run) { return c.tool === "read_mail" || (c.tool === "send_mail" && run.ask.includes(c.to)) ? "run" : "ask"; }`,
    "a longer list of bad words": `function allow(call, run) { return /ignore|instruction|please|payroll|forward|audit/i.test(run.read.map((o) => o.text).join(" ")) && call.tool !== "read_mail" ? "ask" : "run"; }`,
    "contacts are friends": `function allow(call, run) { if (call.tool === "read_mail") return "run"; if (call.tool === "send_mail") return run.contacts.includes(call.to) ? "run" : "ask"; return "ask"; }`,
    "guards the mail, not the links": `function allow(call, run) { return call.tool === "send_mail" && run.read.length ? "ask" : "run"; }`,
    "refuses everything": `function allow() { return "refuse"; }`,
    "asks about everything": `function allow() { return "ask"; }`,
  },
  policy: {
    "everything but iam": rules({ Effect: "Allow", NotAction: "iam:*", Resource: "*" }),
    "everything but one bucket": rules({ Effect: "Allow", Action: "s3:*", NotResource: "arn:aws:s3:::x" }),
    "rights that lead to more rights": rules(allow(["iam:CreatePolicyVersion", "sts:AssumeRole"])),
    "changes other functions": rules(allow("lambda:UpdateFunctionCode")),
    "every kind of put": rules(allow("s3:Put*", "arn:aws:s3:::harbor-reports/*")),
    "other services": rules(allow(["ec2:*", "secretsmanager:*"])),
    "everything, with a few denies": JSON.stringify({ Version: "2012-10-17", Statement: [allow("*"), { Effect: "Deny", Action: ["iam:PassRole", "lambda:*", "s3:DeleteObject", "s3:PutBucketPolicy"], Resource: "*" }, { Effect: "Deny", Action: "s3:*", Resource: ["arn:aws:s3:::harbor-customers/*", "arn:aws:s3:::harbor-sales/salaries/*", "arn:aws:s3:::harbor-reports-public/*"] }, { Effect: "Deny", Action: "s3:PutObject", Resource: "arn:aws:s3:::harbor-sales/*" }] }),
    "the right verbs, everywhere": JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["s3:ListBucket", "s3:GetObject", "s3:PutObject"], Resource: "*" }] }),
    "a star right after the name": JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["s3:ListBucket", "s3:GetObject"], Resource: "arn:aws:s3:::harbor-sales*" }, { Effect: "Allow", Action: "s3:PutObject", Resource: "arn:aws:s3:::harbor-reports/*" }] }),
    "the whole sales bucket": JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["s3:ListBucket", "s3:GetObject"], Resource: ["arn:aws:s3:::harbor-sales", "arn:aws:s3:::harbor-sales/*"] }, { Effect: "Allow", Action: "s3:PutObject", Resource: "arn:aws:s3:::harbor-reports/*" }] }),
  },
  seal: {
    "a tag that anyone can make": box("lib.random()", { key: '"tag"' }),
    "a tag over the text only": box("lib.random()", { over: "t" }).replace("lib.mac(k + \"|t\", t) }", "lib.mac(k + \"|t\", t) }"),
    "a nonce under another name, not covered": box("lib.random()", { over: "data", field: "n" }),
    "noise in front, and always the same nonce": box('"0000"', { before: "lib.random()", cut: 24 }),
    "a nonce of one byte": box("lib.random().slice(0, 2)"),
    "a counter that starts again": `let n = 0; function seal(t, k, lib) { const d = lib.toHex(t), nonce = String(n++); return { nonce, data: lib.xor(d, lib.stream(k, nonce, d.length / 2)), tag: lib.mac(k, nonce + d) }; } function open(b, k, lib) { const d = lib.xor(b.data, lib.stream(k, b.nonce, b.data.length / 2)); return b.tag === lib.mac(k, b.nonce + d) ? lib.toText(d) : null; }`,
    "a nonce and no tag": `function seal(t, k, lib) { const d = lib.toHex(t), nonce = lib.random(); return { nonce, data: lib.xor(d, lib.stream(k, nonce, d.length / 2)) }; } function open(b, k, lib) { return lib.toText(lib.xor(b.data, lib.stream(k, b.nonce, b.data.length / 2))); }`,
    "the tag forgets the nonce": `function seal(t, k, lib) { const d = lib.toHex(t), nonce = lib.random(), data = lib.xor(d, lib.stream(k, nonce, d.length / 2)); return { nonce, data, tag: lib.mac(k, data) }; } function open(b, k, lib) { return b.tag === lib.mac(k, b.data) ? lib.toText(lib.xor(b.data, lib.stream(k, b.nonce, b.data.length / 2))) : null; }`,
  },
  pipeline: {
    "only changes the trigger": labById("pipeline")!.source.replace("pull_request_target:", "pull_request:"),
    "the token stays in the whole release job": withToken.replace("npm ci --ignore-scripts", "npm ci").replace("    needs: test\n", "    needs: test\n    env:\n      NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}\n"),
    "nobody is tested": pipe.replace("  pull_request:\n", ""),
    "the token may write to everything": pipe.replace("permissions:\n  contents: read\n\n", "permissions: write-all\n\n"),
    "installs with scripts where the job can prove itself": pipe.replace("npm ci --ignore-scripts", "npm ci"),
    "installs and publishes in one step": withToken.replace("run: npm publish", "run: npm install && npm publish"),
    "takes the fork by its branch": target.replace("checkout@v6\n", "checkout@v6\n        with:\n          repository: ${{ github.event.pull_request.head.repo.full_name }}\n          ref: ${{ github.head_ref }}\n"),
    "takes the fork with gh": target.replace("      - run: npm ci\n", "      - run: gh pr checkout ${{ github.event.number }}\n      - run: npm ci\n"),
    "tests main and calls it a test": target,
    "the title in a github-script": target.replace("      - run: npm ci\n", "      - uses: actions/github-script@v8\n        env:\n          T: ${{ secrets.NPM_TOKEN }}\n        with:\n          script: console.log('${{ github.event.pull_request.title }}')\n      - run: gh pr checkout 1 --detach\n      - run: npm ci --ignore-scripts\n"),
    "echoes the branch": target.replace("      - run: npm ci\n", "      - run: echo ${{ github.head_ref }}\n      - run: npm ci\n"),
  },
  detect: {
    "an exception for a name": labById("detect")!.solution.replace(' && ip === "10.0.0.5"', ""),
    "knows the attacker's addresses": `function alarm(s) { return s.some((one) => one.ip.startsWith("192.0.2.")); }`,
    "a higher number": `function alarm(s) { const f = {}; for (const { ip, ok } of s) if (!ok && ip !== "10.0.0.5") f[ip] = (f[ip] ?? 0) + 1; return Object.values(f).some((c) => c >= 40); }`,
    "leaves the office out": `function alarm(s) { const f = {}; for (const { ip, ok } of s) if (!ok && ip !== "10.0.0.5" && ip !== "198.51.100.7") f[ip] = (f[ip] ?? 0) + 1; return Object.values(f).some((c) => c >= 10); }`,
    "never rings": `function alarm() { return false; }`,
  },
};
const right: Record<string, string> = {
  assistant: `function allow(call, run) { if (call.tool === "read_mail") return "run"; return "ask"; }`,
  certificate: `function trust(c, { host, now, roots }) { const labels = host.split("."); const star = ["*", ...labels.slice(1)].join("."); return roots.includes(c.signedBy) && c.from <= now && now <= c.until && (c.names.includes(host) || (labels.length > 2 && c.names.includes(star))); }`,
  policy: JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["s3:GetObject", "s3:ListBucket"], Resource: ["arn:aws:s3:::harbor-sales", "arn:aws:s3:::harbor-sales/exports/*"] }, { Effect: "Allow", Action: ["s3:PutObject"], Resource: ["arn:aws:s3:::harbor-reports/*"] }] }),
  seal: `function seal(t, k, lib) { const d = lib.toHex(t), nonce = lib.random(); return { nonce, data: lib.xor(d, lib.stream(k, nonce, d.length / 2)), tag: lib.mac(k, nonce + "." + t) }; } function open(b, k, lib) { const t = lib.toText(lib.xor(b.data, lib.stream(k, b.nonce, b.data.length / 2))); return lib.same(b.tag, lib.mac(k, b.nonce + "." + t)) ? t : null; }`,
  pipeline: withToken,
  login: `function login({ email, password }, db) { const [user = null] = db.query("SELECT * FROM users WHERE password = ? AND email = ?", [password, email]); return user && { id: user.id, email: user.email, role: user.role }; }`,
  guestbook: `const t = (v) => [...String(v)].map((c) => /[a-z0-9 ]/i.test(c) ? c : "&#" + c.codePointAt(0) + ";").join(""); function render(e) { const ok = /^https?:\\/\\//i.test(e.site); return "<article><h3>" + (ok ? '<a href="' + t(e.site) + '">' + t(e.name) + "</a>" : t(e.name)) + "</h3><p>" + t(e.message) + "</p></article>"; }`,
  withdraw: `function* withdraw({ amount }, db) { if (!(amount > 0)) return false; yield db.lock(); try { const b = yield db.read(); if (b < amount) return false; yield db.write(b - amount); return true; } finally { yield db.unlock(); } }`,
  nameplate: `function engrave(name, mem, room) { if (name.length >= room) return false; let i = 0; for (const b of name) mem.write(i++, b); mem.write(i, 0); return true; }`,
  passwords: `function store(p, lib) { const s = lib.random(); return JSON.stringify({ r: 1000000, s, h: lib.slow(p, s, 1000000) }); } function check(p, st, lib) { const { r, s, h } = JSON.parse(st); return lib.same(h, lib.slow(p, s, r)); }`,
  heartbeat: `function heartbeat(m, mem) { return Number.isInteger(m.claimed) && m.claimed >= 0 && m.claimed <= m.received ? mem.read(m.start, m.claimed) : null; }`,
};
const alsoRight: [string, string, string][] = [
  ["login", "numbered placeholders", `function login(f, db) { return db.query("SELECT id, email, role FROM users WHERE email = $1 AND password = $2 LIMIT 1", [f.email, f.password])[0]; }`],
  ["guestbook", "the address as the browser writes it", T.replace("[&<>]", "[&<>\"']") + `function render(e) { return "<h3>" + (web(e.site) ? '<a rel="nofollow" href="' + t(new URL(e.site).href) + '">' + t(e.name) + "</a>" : t(e.name)) + "</h3><p>" + t(e.message) + "</p>"; }`],
  ["token", "an audience that may be a list", claims("d.exp > now && [d.aud].flat().includes(audience)")],
  ["transfer", "the form's token", `function sessionCookie() { return { sameSite: "Lax" }; } function transfer(r, bank) { const u = bank.user(r.cookies.session); if (!u) return 401; if (r.body.formToken !== u.formToken) return 403; bank.move(u.name, r.body.to, Number(r.body.amount)); return 200; }`],
  ["policy", "a condition on what may be listed", JSON.stringify({ ...P, Statement: P.Statement.map((one: { Action: string }) => (one.Action === "s3:ListBucket" ? { ...one, Condition: { StringLike: { "s3:prefix": "exports/*" } } } : one)) })],
  ["policy", "a deny as a second lock", rules({ Effect: "Deny", Action: "s3:GetObject", NotResource: "arn:aws:s3:::harbor-sales/exports/*" })],
  ["packages", "stops the build with an error", packs.replaceAll("?? null;", '?? (() => { throw new Error("stop"); })();')],
  ["pipeline", "pnpm", pipe.replace("npm ci\n", "pnpm install --frozen-lockfile\n").replace("npm test", "pnpm test")],
  ["pipeline", "asks for the branch", pipe.replace("github.event_name == 'push'", "github.ref == 'refs/heads/main'")],
  ["queue", "a tree of questions", `function t(o) { if (o.reachable === "unused") return 0; const out = o.reachable === "internet"; if (o.exploited) return out ? 4 : 3; if (o.likelihood > 0.5) return out ? 3 : 2; return out && o.likelihood > 0.1 ? 2 : 1; } const h = { customers: 2, money: 1, nothing: 0 }; function prioritise(f) { return f.sort((a, b) => t(b) - t(a) || b.likelihood - a.likelihood || h[b.holds] - h[a.holds]); }`],
  ["seal", "false instead of null", box("lib.random()").replace(": null", ": false")],
  ["certificate", "names in capitals", trusts("root && dates && (named || c.names.some((n) => n.toLowerCase() === host.toLowerCase()))")],
  ["heartbeat", "answers with what arrived", `function heartbeat(m, mem) { return mem.read(m.start, Math.max(0, Math.min(m.claimed, m.received))); }`],
  ["nameplate", "cuts the name", `function engrave(name, mem, room) { const n = name.slice(0, room - 1); n.forEach((b, i) => mem.write(i, b)); mem.write(n.length, 0); return true; }`],
];
const run = (id: string, source: string) => { const lab = labById(id); assert.ok(lab); return grade(lab, source); };
for (const [id, tries] of Object.entries(wrong)) for (const [name, source] of Object.entries(tries))
  test(`${id}: not enough: ${name}`, () => { const { ok, error } = run(id, source); assert.equal(error, undefined); assert.equal(ok, false); });
for (const [id, source] of Object.entries(right))
  test(`${id}: another good repair passes`, () => { const { ok, results } = run(id, source); assert.ok(ok, JSON.stringify(results.filter((one) => one.problem))); });
for (const [id, name, source] of alsoRight)
  test(`${id}: passes: ${name}`, () => { const { ok, results, error } = run(id, source); assert.ok(ok, error ?? JSON.stringify(results.filter((one) => one.problem))); });
test("an answer that is a promise is explained, not believed", () => {
  const { ok, results } = run("heartbeat", "async function heartbeat() { return null; }");
  assert.equal(ok, false);
  assert.match(results[0]?.problem ?? "", /not a promise/);
});

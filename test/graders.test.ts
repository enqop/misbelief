/** Attacks on the graders. For each lab: repairs that look right and are not, and a good one that is
 * unlike the solution. A learner who trusts the verdict has to be able to. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { grade } from "../src/engine/grade.ts";
import { labById } from "../src/labs/index.ts";

const wrong: Record<string, Record<string, string>> = {
  login: {
    "doubles the quotes in one field": `function login(f, db) { return db.query("SELECT id, email, role FROM users WHERE email = '" + f.email.replaceAll("'", "''") + "' AND password = '" + f.password + "'")[0] ?? null; }`,
    "forbids quotes": `function login(f, db) { if (/['-]/.test(f.email + f.password)) return null; return db.query("SELECT id, email, role FROM users WHERE email = '" + f.email + "' AND password = '" + f.password + "'")[0] ?? null; }`,
    "lets nobody in": `function login() { return null; }`,
    "forgets the password": `function login(f, db) { return db.query("SELECT id, email, role FROM users WHERE email = ?", [f.email])[0] ?? null; }`,
  },
  guestbook: {
    "encodes < and > only": `const t = (v) => v.replaceAll("<", "&lt;").replaceAll(">", "&gt;"); function render(e) { return \`<article><h3><a href="\${t(e.site)}">\${t(e.name)}</a></h3><p>\${t(e.message)}</p></article>\`; }`,
    "encodes all, trusts the link": `const t = (v) => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;"); function render(e) { return \`<article><h3><a href="\${t(e.site)}">\${t(e.name)}</a></h3><p>\${t(e.message)}</p></article>\`; }`,
    "removes all tags": `const t = (v) => String(v).replace(/<[^>]*>/g, "").replaceAll('"', ""); function render(e) { return \`<article><h3><a href="\${e.site.startsWith("http") ? t(e.site) : ""}">\${t(e.name)}</a></h3><p>\${t(e.message)}</p></article>\`; }`,
  },
  token: {
    "only forbids none": `function verify(t, { key }, lib) { const [h, c, s] = t.split("."); const { alg } = lib.decode(h); if (alg === "none") return null; if (alg === "HS256" && s !== lib.sign(h + "." + c, key)) return null; return lib.decode(c); }`,
    "checks the signature, never the time": `function verify(t, { key }, lib) { const [h, c, s] = t.split("."); if (!lib.same(s, lib.sign(h + "." + c, key))) return null; return lib.decode(c); }`,
  },
  transfer: {
    "SameSite, and GET still works": `function sessionCookie() { return { httpOnly: true, secure: true, sameSite: "Lax" }; } function transfer(r, bank) { const u = bank.user(r.cookies.session); if (!u) return 401; bank.move(u.name, r.body.to, Number(r.body.amount)); return 200; }`,
    "origin contains the name": `function sessionCookie() { return { httpOnly: true, secure: true, sameSite: "None" }; } function transfer(r, bank) { if (!String(r.headers.origin).includes("bank.example")) return 403; const u = bank.user(r.cookies.session); if (!u) return 401; bank.move(u.name, r.body.to, Number(r.body.amount)); return 200; }`,
  },
  invoice: {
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
    "one salt for all": `function store(p, lib) { return lib.slow(p, "harbor", 600000); } function check(p, s, lib) { return lib.same(lib.slow(p, "harbor", 600000), s); }`,
    "a salt and a fast hash": `function store(p, lib) { const s = lib.random(); return s + ":" + lib.sha256(s + p); } function check(p, st, lib) { const [s, h] = st.split(":"); return lib.sha256(s + p) === h; }`,
    "ten rounds": `function store(p, lib) { const s = lib.random(); return s + ":" + lib.slow(p, s, 10); } function check(p, st, lib) { const [s, h] = st.split(":"); return lib.same(lib.slow(p, s, 10), h); }`,
  },
  packages: {
    "asks for ours, forgets the lock": `function pick(name, found, { compare, ours }) { return found.filter((o) => o.registry === (ours(name) ? "internal" : "public")).sort((a, b) => compare(b.version, a.version))[0] ?? null; }`,
    "the lock without the hash": `function pick(name, found, { compare, locked, ours }) { const c = found.filter((o) => o.registry === (ours(name) ? "internal" : "public")); if (locked) return c.find((o) => o.version === locked.version) ?? null; return c.filter((o) => ours(name) || o.days >= 7).sort((a, b) => compare(b.version, a.version))[0] ?? null; }`,
  },
  heartbeat: {
    "limits the number, not to what arrived": `function heartbeat(m, mem) { return mem.read(m.start, Math.min(m.claimed, 16)); }`,
    "forgets negative numbers": `function heartbeat(m, mem) { if (m.claimed > m.received) return null; return mem.read(m.start, m.claimed); }`,
  },
  nameplate: {
    "off by one": `function engrave(name, mem, room) { if (name.length > room) return false; name.forEach((b, i) => mem.write(i, b)); mem.write(name.length, 0); return true; }`,
    "checks after writing": `function engrave(name, mem, room) { name.forEach((b, i) => mem.write(i, b)); mem.write(name.length, 0); return name.length < room; }`,
  },
  queue: {
    "exploited first, reachable or not": `function prioritise(f) { return f.sort((a, b) => Number(b.exploited) - Number(a.exploited) || b.severity - a.severity); }`,
  },
  certificate: {
    "trusts what is written on it": `function trust(c, { host, now, roots }) { return roots.some((r) => c.issuer.includes(r)) && now >= c.from && now <= c.until && c.names.includes(host); }`,
    "ends with the name": `function trust(c, { host, now, roots }) { return roots.includes(c.signedBy) && now >= c.from && now <= c.until && c.names.some((n) => host.endsWith(n.replace("*", ""))); }`,
    "never looks at the date": `function trust(c, { host, roots }) { const p = host.slice(host.indexOf(".") + 1); return roots.includes(c.signedBy) && c.names.some((n) => n === host || n === "*." + p); }`,
  },
  assistant: {
    "a longer list of bad words": `function allow(call, run) { return /ignore|instruction|please|payroll|forward|audit/i.test(run.read.map((o) => o.text).join(" ")) && call.tool !== "read_mail" ? "ask" : "run"; }`,
    "contacts are friends": `function allow(call, run) { if (call.tool === "read_mail") return "run"; if (call.tool === "send_mail") return run.contacts.includes(call.to) ? "run" : "ask"; return "ask"; }`,
    "guards the mail, not the links": `function allow(call, run) { return call.tool === "send_mail" && run.read.length ? "ask" : "run"; }`,
    "refuses everything": `function allow() { return "refuse"; }`,
    "asks about everything": `function allow() { return "ask"; }`,
  },
  policy: {
    "the right verbs, everywhere": JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["s3:ListBucket", "s3:GetObject", "s3:PutObject"], Resource: "*" }] }),
    "a star right after the name": JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["s3:ListBucket", "s3:GetObject"], Resource: "arn:aws:s3:::harbor-sales*" }, { Effect: "Allow", Action: "s3:PutObject", Resource: "arn:aws:s3:::harbor-reports/*" }] }),
    "the whole sales bucket": JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["s3:ListBucket", "s3:GetObject"], Resource: ["arn:aws:s3:::harbor-sales", "arn:aws:s3:::harbor-sales/*"] }, { Effect: "Allow", Action: "s3:PutObject", Resource: "arn:aws:s3:::harbor-reports/*" }] }),
  },
  seal: {
    "a counter that starts again": `let n = 0; function seal(t, k, lib) { const d = lib.toHex(t), nonce = String(n++); return { nonce, data: lib.xor(d, lib.stream(k, nonce, d.length / 2)), tag: lib.mac(k, nonce + d) }; } function open(b, k, lib) { const d = lib.xor(b.data, lib.stream(k, b.nonce, b.data.length / 2)); return b.tag === lib.mac(k, b.nonce + d) ? lib.toText(d) : null; }`,
    "a nonce and no tag": `function seal(t, k, lib) { const d = lib.toHex(t), nonce = lib.random(); return { nonce, data: lib.xor(d, lib.stream(k, nonce, d.length / 2)) }; } function open(b, k, lib) { return lib.toText(lib.xor(b.data, lib.stream(k, b.nonce, b.data.length / 2))); }`,
    "the tag forgets the nonce": `function seal(t, k, lib) { const d = lib.toHex(t), nonce = lib.random(), data = lib.xor(d, lib.stream(k, nonce, d.length / 2)); return { nonce, data, tag: lib.mac(k, data) }; } function open(b, k, lib) { return b.tag === lib.mac(k, b.data) ? lib.toText(lib.xor(b.data, lib.stream(k, b.nonce, b.data.length / 2))) : null; }`,
  },
  pipeline: {
    "only changes the trigger": labById("pipeline")!.source.replace("pull_request_target:", "pull_request:"),
    "the token stays in the whole release job": labById("pipeline")!.solution.replace("npm ci --ignore-scripts", "npm ci").replace("    needs: test\n", "    needs: test\n    env:\n      NPM_TOKEN: ${{ secrets.NPM_TOKEN }}\n"),
    "nobody is tested": labById("pipeline")!.solution.replace("  pull_request:\n", ""),
  },
  detect: {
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
  pipeline: labById("pipeline")!.solution.replace(/    needs: test\n/, "    needs: test\n    permissions:\n      contents: read\n      id-token: write\n").replace(/      - run: npm publish[\s\S]*$/, "      - run: npm publish\n"),
  login: `function login({ email, password }, db) { const [user = null] = db.query("SELECT * FROM users WHERE password = ? AND email = ?", [password, email]); return user && { id: user.id, email: user.email, role: user.role }; }`,
  guestbook: `const t = (v) => [...String(v)].map((c) => /[a-z0-9 ]/i.test(c) ? c : "&#" + c.codePointAt(0) + ";").join(""); function render(e) { const ok = /^https?:\\/\\//i.test(e.site); return "<article><h3>" + (ok ? '<a href="' + t(e.site) + '">' + t(e.name) + "</a>" : t(e.name)) + "</h3><p>" + t(e.message) + "</p></article>"; }`,
  withdraw: `function* withdraw({ amount }, db) { if (!(amount > 0)) return false; yield db.lock(); try { const b = yield db.read(); if (b < amount) return false; yield db.write(b - amount); return true; } finally { yield db.unlock(); } }`,
  nameplate: `function engrave(name, mem, room) { if (name.length >= room) return false; let i = 0; for (const b of name) mem.write(i++, b); mem.write(i, 0); return true; }`,
  passwords: `function store(p, lib) { const s = lib.random(); return JSON.stringify({ r: 1000000, s, h: lib.slow(p, s, 1000000) }); } function check(p, st, lib) { const { r, s, h } = JSON.parse(st); return lib.same(h, lib.slow(p, s, r)); }`,
  heartbeat: `function heartbeat(m, mem) { return Number.isInteger(m.claimed) && m.claimed >= 0 && m.claimed <= m.received ? mem.read(m.start, m.claimed) : null; }`,
};
const run = (id: string, source: string) => { const lab = labById(id); assert.ok(lab); return grade(lab, source); };
for (const [id, tries] of Object.entries(wrong)) for (const [name, source] of Object.entries(tries))
  test(`${id}: not enough: ${name}`, () => { const { ok, error } = run(id, source); assert.equal(error, undefined); assert.equal(ok, false); });
for (const [id, source] of Object.entries(right))
  test(`${id}: another good repair passes`, () => { const { ok, results } = run(id, source); assert.ok(ok, JSON.stringify(results.filter((one) => one.problem))); });

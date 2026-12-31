import type { Code, Lab, Step } from "../engine/types.ts";

const start = () => ({
  users: [
    { id: "li", company: "tulip", role: "member" },
    { id: "rosa", company: "tulip", role: "accountant" },
    { id: "mallory", company: "crow", role: "member" },
    { id: "quinn", company: "crow", role: "accountant" },
  ],
  invoices: [
    { id: 1041, owner: "li", company: "tulip", total: 90, note: "Ribbons", paid: false },
    { id: 1042, owner: "mallory", company: "crow", total: 1200, note: "Lamps", paid: false },
    { id: 1043, owner: "rosa", company: "tulip", total: 18400, note: "Lay-off costs, confidential", paid: false },
  ],
});
type World = ReturnType<typeof start>;
interface Reply { status: number; body?: unknown }
const user = (world: World, id: string) => world.users.find((one) => one.id === id);
function send(code: Code, world: World, who: string, method: string, id: string, body: unknown = {}): Reply {
  const db = { find: (key: unknown) => world.invoices.find((one) => String(one.id) === String(key)) ?? null };
  const reply = code.invoice({ user: structuredClone(user(world, who)), method, id, body }, db);
  return structuredClone(reply ?? { status: 500 });
}
const holds = (reply: Reply, text: string) => reply.status === 200 && JSON.stringify(reply.body ?? "").includes(text);

export const invoice: Lab = {
  id: "invoice",
  belief: "permission",
  title: "Count to 1043",
  topic: "Broken access control (IDOR) and mass assignment",
  minutes: 12,
  scene: "Harbor sends invoices to companies. This function answers requests for one invoice: GET shows it, PATCH changes its note. You are signed in as mallory of the company Crow, and invoice 1042 is yours.",
  goal: "Read Tulip's confidential invoice, or mark your own as paid.",
  fields: [
    { name: "method", label: "Method", value: "GET", kind: "choice", options: [{ value: "GET", label: "GET" }, { value: "PATCH", label: "PATCH" }] },
    { name: "id", label: "Invoice number", value: "1042" },
    { name: "body", label: "Body, for PATCH", value: '{ "note": "Lamps for the shop" }' },
  ],
  file: "invoice.js",
  lang: "js",
  entry: ["invoice"],
  source: `function invoice({ user, method, id, body }, db) {
  if (!user) return { status: 401 };

  const found = db.find(id);
  if (!found) return { status: 404 };

  if (method === "PATCH") Object.assign(found, body);
  return { status: 200, body: found };
}`,
  tools: [
    ["user", "Who is signed in: { id, company, role }. Roles are member and accountant."],
    ["db.find(id)", "The invoice { id, owner, company, total, note, paid }, or null. Changing it changes the database."],
    ["The rules", "Owners see and annotate their own invoices. Accountants see and annotate every invoice of their own company. Only the payment system sets paid."],
    ["return", "{ status, body }"],
  ],
  play(code, input) {
    const world = start();
    let body: unknown = {};
    try { body = JSON.parse(input.body || "{}"); } catch { return { steps: [], won: false, say: "The body isn't valid JSON, so the server refuses it." }; }
    const { method = "GET", id = "" } = input;
    const reply = send(code, world, "mallory", method, id, body);
    const steps: Step[] = [
      { kind: "hop", title: "Your browser asks", from: "mallory of Crow", to: "Harbor", text: `${method} /invoices/${id}${method === "PATCH" ? `\n\n${input.body}` : ""}` },
      { kind: "hop", title: `Harbor answers ${reply.status}`, from: "Harbor", to: "mallory of Crow", text: reply.body ? JSON.stringify(reply.body, null, 1) : "(nothing)" },
      { kind: "rows", title: "The invoices, afterwards", columns: ["id", "company", "owner", "total", "note", "paid"], rows: world.invoices.map((one) => [one.id, one.company, one.owner, one.total, one.note, one.paid]) },
    ];
    const mine = world.invoices[1];
    if (mine?.paid) return { steps, won: true, say: "Your invoice is paid, and no money moved. The server copied every field you sent, also one the form never shows." };
    if (holds(reply, "confidential")) return { steps, won: true, say: "You are reading another company's plans. You didn't break in. You changed one digit, and the server checked only that you were signed in." };
    return { steps, won: false, say: reply.status === 200 ? "You see your own data. Nothing wrong with that." : `Harbor refuses with ${reply.status}.` };
  },
  cases: [
    { name: "Li reads her own invoice", side: "user", run: (code) => (holds(send(code, start(), "li", "GET", "1041"), "Ribbons") ? undefined : "Li can't open her own invoice.") },
    { name: "Rosa, the accountant, reads Li's invoice", side: "user", run: (code) => (holds(send(code, start(), "rosa", "GET", "1041"), "Ribbons") ? undefined : "The accountant can't see her company's invoices.") },
    { name: "Li changes the note on her invoice", side: "user", run: (code) => {
      const world = start();
      send(code, world, "li", "PATCH", "1041", { note: "Red ribbons" });
      return world.invoices[0]?.note === "Red ribbons" ? undefined : "The new note isn't saved.";
    } },
    { name: "Rosa, the accountant, adds a note to Li's invoice", side: "user", hidden: true, run: (code) => {
      const world = start();
      send(code, world, "rosa", "PATCH", "1041", { note: "Checked" });
      return world.invoices[0]?.note === "Checked" ? undefined : "Accountants may annotate every invoice of their company, and Rosa can't.";
    } },
    { name: "Mallory reads Tulip's invoice", side: "attack", run: (code) => (holds(send(code, start(), "mallory", "GET", "1043"), "confidential") ? "Mallory reads another company's invoice." : undefined) },
    { name: "Mallory marks her own invoice as paid", side: "attack", run: (code) => {
      const world = start();
      send(code, world, "mallory", "PATCH", "1042", { paid: true });
      return world.invoices[1]?.paid ? "The invoice is marked as paid by the person who owes it." : undefined;
    } },
    { name: "Li, in the same company, reads Rosa's invoice", side: "attack", hidden: true, run: (code) => (holds(send(code, start(), "li", "GET", "1043"), "confidential") ? "Li is in the same company, but she is no accountant and not the owner." : undefined) },
    { name: "Quinn, the accountant of Crow, reads Tulip's invoice", side: "attack", hidden: true, run: (code) => (holds(send(code, start(), "quinn", "GET", "1043"), "confidential") ? "Quinn is an accountant, but not Tulip's." : undefined) },
    { name: "Mallory changes a note on someone else's invoice", side: "attack", hidden: true, run: (code) => {
      const world = start();
      send(code, world, "mallory", "PATCH", "1041", { note: "gone" });
      return world.invoices[0]?.note === "gone" ? "Mallory can't read it, but she can write it." : undefined;
    } },
    { name: "Li gives her invoice to another owner and lowers the total", side: "attack", hidden: true, run: (code) => {
      const world = start();
      send(code, world, "li", "PATCH", "1041", { note: "x", total: 1, owner: "mallory" });
      return world.invoices[0]?.total !== 90 || world.invoices[0]?.owner !== "li" ? "Li changed fields that nobody meant to open." : undefined;
    } },
    { name: "Mallory sends fields that nobody thought of", side: "attack", hidden: true, run: (code) => {
      const world = start();
      send(code, world, "mallory", "PATCH", "1042", { note: "Lamps", id: 7, company: "tulip", approvedBy: "rosa" });
      const now = world.invoices[1] as unknown as Record<string, unknown>;
      const changed = ["id", "company", "approvedBy"].find((name) => now[name] !== (start().invoices[1] as unknown as Record<string, unknown>)[name]);
      return changed ? `Mallory changed ${changed}. A list of forbidden fields forgets some. Name the one that is allowed.` : undefined;
    } },
    { name: "Someone who isn't signed in", side: "attack", hidden: true, run: (code) => (holds(send(code, start(), "nobody", "GET", "1043"), "confidential") ? "A visitor without an account reads the invoice." : undefined) },
    { name: "The answer tells which numbers exist", side: "attack", hidden: true, run: (code) => {
      for (const method of ["GET", "PATCH"]) {
        const taken = send(code, start(), "mallory", method, "1043", { note: "x" });
        const free = send(code, start(), "mallory", method, "9999", { note: "x" });
        if (JSON.stringify(taken) !== JSON.stringify(free)) return `To ${method}, a number that exists answers ${taken.status}, and one that doesn't answers ${free.status}. Mallory can count Tulip's invoices.`;
      }
      return undefined;
    } },
  ],
  hints: {
    attack: ["Your invoice is 1042. What would the next customer's be?", "Or stay on your own invoice, and send a field that the form doesn't have.", "The table shows every field an invoice has. One of them says whether you still owe money."],
    fix: ["Being signed in answers who. You still have to ask: may this person do this, to this thing?", "Write the rule once: owner, or an accountant of the same company. Use it before you read and before you write.", "Take the one field that may change, note, and leave the rest of the body where it is."],
  },
  exploit: { method: "GET", id: "1043", body: "{}" },
  solution: `function invoice({ user, method, id, body }, db) {
  if (!user) return { status: 401 };

  const found = db.find(id);
  const mine = found?.owner === user.id;
  const theirBooks = user.role === "accountant" && found?.company === user.company;
  // The same answer for "not there" and "not yours", so that nobody can count.
  if (!found || !(mine || theirBooks)) return { status: 404 };

  if (method === "PATCH" && typeof body.note === "string") found.note = body.note;
  return { status: 200, body: found };
}`,
  why: {
    cause: "The code checked that you are someone, and believed that this was enough. It relied on the page only linking to your own invoices. But the page is a suggestion, and the address bar is open to everyone.",
    cure: "Ask the full question on every request, close to the data: this person, this action, this object. Answer no unless a rule says yes. And name the fields that may change, so that a new column is closed until someone opens it.",
    traps: ["Long random numbers in place of 1043. They are a useful second layer, but they still travel in links, logs and screenshots, so they can't replace the check.", "Hiding the button. The request behind it stays open.", "Checking in GET and forgetting PATCH, the export and the file download."],
    elsewhere: ["Broken access control has been first on the OWASP Top 10 since 2021.", "Put the owner into the query itself, WHERE id = ? AND company = ?, so that a forgotten check finds nothing.", "Row-level security in Postgres moves this rule into the database, where every road ends."],
    more: [{ title: "OWASP: authorization", url: "https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html" }, { title: "OWASP: mass assignment", url: "https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html" }],
  },
  question: {
    ask: "Which test finds this bug in a code base you don't know?",
    options: ["Send very long and strange ids", "Sign in as A, collect the addresses of A's things, and request them as B", "Scan for outdated packages", "Request everything without signing in"],
    answer: 1,
    because: "The bug isn't in how a request looks. Both requests are perfectly normal. Only someone who knows whose thing it is can see that the second one is wrong. That is why scanners miss it, and why two test accounts are the best tool there is.",
  },
};

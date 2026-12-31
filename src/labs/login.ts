import { execute, parse, type Query, SqlError, tree, type Tables } from "../engine/sql.ts";
import type { Cell, Code, Lab, Step } from "../engine/types.ts";

const tables: Tables = {
  users: [
    { id: 1, email: "ada@harbor.example", password: "correct-horse-9", role: "admin" },
    { id: 2, email: "sam@harbor.example", password: "tulip-market-4", role: "member" },
    { id: 3, email: "o'brien@harbor.example", password: "it's-fine-77", role: "member" },
  ],
};

function open(steps: Step[] = []) {
  return {
    query(sql: unknown, params: Cell[] = []) {
      const source = String(sql);
      const text: Step & { kind: "text" } = { kind: "text", title: "The database receives this text", text: source, ...(params.length > 0 ? { note: `Values, sent apart from the text: ${params.map((one) => JSON.stringify(one)).join(" and ")}` } : {}) };
      steps.push(text);
      const query: Query = parse(source, params);
      if (query.unread) text.unread = query.unread;
      steps.push({ kind: "tree", title: "It reads the text as this question", source, tree: tree(query), ...(query.unread ? { note: "The struck part was written by the programmer, and is a comment now. The database never asks it." } : {}) });
      const result = execute(query, tables);
      steps.push({ kind: "rows", title: `${result.rows.length} ${result.rows.length === 1 ? "row matches" : "rows match"}`, columns: result.columns, rows: result.rows });
      return result.rows.map((row) => Object.fromEntries(result.columns.map((name, i) => [name, row[i]])));
    },
  };
}
const who = (user: unknown) => (user as { email?: string } | null | undefined)?.email;

const signsIn = (email: string, password: string) => (code: Code) =>
  who(code.login({ email, password }, open())) === email ? undefined : `${email} can't sign in with the right password.`;
const staysOut = (email: string, password: string) => (code: Code) => {
  const got = who(code.login({ email, password }, open()));
  return got ? `Someone without a password was signed in as ${got}.` : undefined;
};

export const login: Lab = {
  id: "login",
  belief: "data",
  title: "The door that asks a question",
  topic: "SQL injection",
  minutes: 12,
  scene: "Harbor is a small web shop. Its sign-in form sends an email and a password to this function, which asks the database for a matching user. The database is real: it reads your text, builds a query from it and runs it.",
  goal: "Sign in as Ada without her password.",
  fields: [
    { name: "email", label: "Email", value: "sam@harbor.example" },
    { name: "password", label: "Password", value: "tulip-market-4" },
  ],
  file: "login.js",
  lang: "js",
  entry: ["login"],
  source: `function login(form, db) {
  const rows = db.query(
    "SELECT id, email, role FROM users WHERE email = '" + form.email +
    "' AND password = '" + form.password + "'"
  );
  return rows[0] ?? null;
}`,
  tools: [
    ["db.query(sql, values)", "Runs one SELECT and returns the rows. Each ? in the text stands for the next item of values. $1, $2 work too."],
    ["return", "The user who is signed in, or null."],
  ],
  play(code, input) {
    const steps: Step[] = [];
    try {
      const user = who(code.login(input, open(steps)));
      if (user === "ada@harbor.example") return { steps, won: true, say: "You are signed in as Ada, who is an admin. The database did exactly what the query said. The question about the password is gone, and the code takes the first row it gets. You wrote part of the query." };
      return { steps, won: false, say: user ? `You are signed in as ${user}. That is a normal sign-in.` : "No row matches, so nobody is signed in." };
    } catch (error) {
      // Does it fail for everyone? Then it is the code, and says nothing about the attack.
      let works = true;
      try { works = who(code.login({ email: "sam@harbor.example", password: "tulip-market-4" }, open())) !== undefined; } catch { works = false; }
      if (!works) return { steps, won: false, broken: true, say: `Nobody can sign in with this code: ${(error as Error).message}.` };
      if (!(error instanceof SqlError)) return { steps, won: false, say: `The code stopped with an error: ${(error as Error).message}` };
      return { steps, won: false, say: `The database refused the query: ${(error as Error).message}. An error like this tells an attacker that their text was read as part of the query.` };
    }
  },
  cases: [
    { name: "Sam signs in with the right password", side: "user", run: signsIn("sam@harbor.example", "tulip-market-4") },
    { name: "O'Brien, whose name has a quote in it, signs in", side: "user", run: signsIn("o'brien@harbor.example", "it's-fine-77") },
    { name: "A wrong password is refused", side: "attack", run: staysOut("ada@harbor.example", "guess") },
    { name: "The rest of the query is turned into a comment", side: "attack", run: staysOut("ada@harbor.example' --", "") },
    { name: "A condition that is always true is added", side: "attack", run: staysOut("nobody", "' OR 'a' = 'a") },
    { name: "A second query is glued on with UNION", side: "attack", hidden: true, run: staysOut("x' UNION SELECT 1, 'ada@harbor.example', 'admin' --", "") },
    { name: "Quotes are doubled by hand, so a doubled quote is sent", side: "attack", hidden: true, run: staysOut("ada@harbor.example'' OR ''a'' = ''a", "") },
    { name: "The password is a %, which means \"anything\" in a LIKE", side: "attack", hidden: true, run: staysOut("ada@harbor.example", "%") },
    { name: "A comment in the other style, with no spaces", side: "attack", hidden: true, run: staysOut("ada@harbor.example'/**/OR/**/1=1/**/--", "x") },
  ],
  hints: {
    attack: [
      "Type a single quote at the end of the email and look at the text the database receives.",
      "Your quote closed the text early. Whatever you type next is no longer an email. It is SQL.",
      "In SQL, everything after two dashes is a comment. Which part of the query would you like to be a comment?",
    ],
    fix: [
      "Don't look for bad characters. O'Brien has one of them in their name, and they are a customer.",
      "The query has to be finished before the attacker's bytes arrive. Then they have nowhere to go but into a value.",
      "Write ? where each value belongs and pass the values as a list.",
    ],
  },
  exploit: { email: "ada@harbor.example' --", password: "" },
  solution: `function login(form, db) {
  const rows = db.query(
    "SELECT id, email, role FROM users WHERE email = ? AND password = ?",
    [form.email, form.password]
  );
  return rows[0] ?? null;
}`,
  why: {
    cause: "The code believed that an email is only data. But it glued the email into a sentence in another language, and the database reads the whole sentence at once. It can't know which words were yours and which were the visitor's. A quote is where data ends and SQL begins, and the visitor was free to type one.",
    cure: "With real prepared statements the database reads the query first, while the values are not there yet. By the time they arrive, the shape of the question is fixed. (Some drivers only imitate this and escape the values for you. Look up what yours does.) Look at the tree after your repair: the same attack is one leaf, a strange email that nobody has.",
    traps: [
      "Removing quotes or words such as UNION. You are now guessing how SQL can be written, and the attacker has more time to guess than you do.",
      "Checking the email in the browser. The attacker doesn't use your page.",
      "Hiding the error message. It makes the attack slower, not impossible.",
    ],
    elsewhere: ["Names of columns and tables can't be placeholders. Choose them from a list in your code.", "The same gluing happens in shell commands, LDAP filters, templates, log lines and prompts.", "Harbor also keeps passwords as plain text. That is its own mistake, and its own lab."],
    more: [
      { title: "OWASP: SQL injection prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html" },
      { title: "CWE-89", url: "https://cwe.mitre.org/data/definitions/89.html" },
    ],
  },
  question: {
    ask: "A colleague builds a report with `ORDER BY ` + request.sort, and says it is safe because every value uses placeholders. What do you say?",
    options: [
      "It is fine. Sorting can't change which rows come back.",
      "The sort is part of the query, so the visitor writes SQL. Pick the column from a fixed list.",
      "Put request.sort into a placeholder as well.",
      "Escape the quotes in request.sort.",
    ],
    answer: 1,
    because: "A placeholder holds a value, and a column name is not a value: ORDER BY ? sorts by a constant, which does nothing. The text after ORDER BY can hold any expression, and an attacker can read data through the order of the rows. A list of allowed names ends the discussion.",
  },
};

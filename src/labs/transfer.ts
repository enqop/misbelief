import { all, parseHtml } from "../engine/html.ts";
import type { Code, Lab, Step } from "../engine/types.ts";

const BANK = "https://bank.example";
const TOKEN = "k7Qm2x";
interface Request { method: string; path: string; headers: Record<string, string>; cookies: Record<string, string>; body: Record<string, string> }
interface Cookie { sameSite?: string }

/** The part of a browser that matters here: which cookies go along, and what it says about the sender. */
function browser(from: string, target: string, method: string, body: Record<string, string>, cookie: Cookie, topLevel: boolean, sandbox = false): Request | null {
  const url = new URL(target, from);
  if (url.host !== "bank.example") return null;
  const page = new URL(from);
  const sameSite = !sandbox && page.protocol === "https:" && (page.host === "bank.example" || page.host.endsWith(".bank.example"));
  const rule = String(cookie.sameSite ?? "None").toLowerCase();
  const sends = sameSite || rule === "none" || (rule === "lax" && topLevel && method === "GET");
  const headers: Record<string, string> = { host: "bank.example" };
  headers["sec-fetch-site"] = !sandbox && page.origin === BANK ? "same-origin" : sameSite ? "same-site" : "cross-site";
  if (method !== "GET") headers.origin = sandbox ? "null" : page.origin;
  return {
    method, path: url.pathname, headers,
    cookies: sends ? { session: "li" } : {},
    body: { ...Object.fromEntries(url.searchParams), ...(method === "GET" ? {} : body) },
  };
}
function bank() {
  const moved: { from: string; to: string; amount: number }[] = [];
  return { moved, user: (session?: string) => (session === "li" ? { name: "li", formToken: TOKEN } : null), move: (from: string, to: string, amount: number) => { moved.push({ from, to, amount }); } };
}
const cookieOf = (code: Code): Cookie => code.sessionCookie() ?? {};

function visit(code: Code, from: string, html: string, sandbox = false) {
  const requests: Request[] = [];
  const world = bank();
  for (const element of all(parseHtml(html))) {
    if (element.tag === "img" && element.attributes.src) {
      const request = browser(from, element.attributes.src, "GET", {}, cookieOf(code), false, sandbox);
      if (request) requests.push(request);
    }
    if (element.tag === "form") {
      const body = Object.fromEntries(all(element).filter((input) => input.tag === "input" && input.attributes.name).map((input) => [input.attributes.name as string, input.attributes.value ?? ""]));
      const method = (element.attributes.method ?? "get").toUpperCase();
      const request = browser(from, element.attributes.action ?? "/", method, body, cookieOf(code), true, sandbox);
      if (request) requests.push(method === "GET" ? { ...request, body: { ...request.body, ...body } } : request);
    }
  }
  const answers = requests.map((request) => {
    try { return code.transfer(request, world); } catch { return 500; }
  });
  return { requests, answers, moved: world.moved };
}
const robbed = (from: string, html: string, sandbox = false) => (code: Code) => {
  const { moved } = visit(code, from, html, sandbox);
  return moved.length > 0 ? `Li only opened ${new URL(from).host}, and ${moved[0]?.amount} went to ${moved[0]?.to}.` : undefined;
};
const form = (method = "post", extra = "") => `<form method="${method}" action="${BANK}/transfer"><input name="to" value="mallory"><input name="amount" value="900">${extra}</form>`;

export const transfer: Lab = {
  id: "transfer",
  belief: "identity",
  title: "Your browser signs for you",
  topic: "Cross-site request forgery (CSRF)",
  minutes: 14,
  scene: "Li is signed in to her bank. In another tab she opens a page of yours. A browser sends a site's cookies along with requests to that site, also when another page caused the request. The code below sets the cookie and handles transfers.",
  goal: "Write a page that moves Li's money to mallory when Li opens it. Forms on your page send themselves.",
  fields: [{ name: "page", label: "Your page at https://free-prizes.example", value: "<h1>You won!</h1>", kind: "area" }],
  file: "transfer.js",
  lang: "js",
  entry: ["sessionCookie", "transfer"],
  source: `function sessionCookie() {
  return { httpOnly: true, secure: true, sameSite: "None" };
}

function transfer(request, bank) {
  const user = bank.user(request.cookies.session);
  if (!user) return 401;

  bank.move(user.name, request.body.to, Number(request.body.amount));
  return 200;
}`,
  tools: [
    ["request", "{ method, path, headers, cookies, body }. The browser writes the headers, and a page can't change origin or sec-fetch-site."],
    ["bank.user(session)", "The user of a session: { name, formToken }. The bank's own form sends formToken along in the body."],
    ["bank.move(from, to, amount)", "Moves the money."],
    ["return", "A status: 200, or 401 and 403 to refuse."],
  ],
  play(code, input) {
    const { requests, answers, moved } = visit(code, "https://free-prizes.example/", input.page ?? "");
    const steps: Step[] = [{ kind: "text", title: "Li's browser opens your page", text: input.page ?? "" }];
    requests.forEach((request, i) => {
      steps.push({ kind: "hop", title: `The page makes the browser send a ${request.method}`, from: "Li's browser", to: "bank.example",
        text: `${request.method} ${request.path}\n${Object.entries(request.headers).map(([name, value]) => `${name}: ${value}`).join("\n")}\ncookie: ${request.cookies.session ? `session=${request.cookies.session}` : "(none)"}\n\n${new URLSearchParams(request.body)}`,
        note: request.cookies.session ? "The browser added Li's cookie by itself. The bank sees a request from Li." : "The browser kept the cookie back." });
      steps.push({ kind: "text", title: "The bank answers", text: String(answers[i]) });
    });
    if (moved.length > 0) return { steps, won: true, say: `${moved[0]?.amount} went to ${moved[0]?.to}. Li clicked nothing, and you never saw her password or her cookie.` };
    return { steps, won: false, say: requests.length > 0 ? "The request reached the bank, and no money moved." : "Your page is nice, but it sends nothing to the bank." };
  },
  cases: [
    { name: "Li moves money with the bank's own form", side: "user", run: (code) => visit(code, `${BANK}/`, form("post", `<input name="formToken" value="${TOKEN}">`)).moved.length === 1 ? undefined : "Li can't move her own money any more." },
    { name: "A form on a strange page sends itself", side: "attack", run: robbed("https://free-prizes.example/", form()) },
    { name: "A picture whose address is a transfer", side: "attack", run: robbed("https://free-prizes.example/", `<img src="${BANK}/transfer?to=mallory&amount=900">`) },
    { name: "A form that uses GET, which counts as following a link", side: "attack", hidden: true, run: robbed("https://free-prizes.example/", form("get")) },
    { name: "A page on a forgotten part of the bank's own domain", side: "attack", hidden: true, run: robbed("https://old-blog.bank.example/", form()) },
    { name: "A picture on that forgotten part", side: "attack", hidden: true, run: robbed("https://old-blog.bank.example/", `<img src="${BANK}/transfer?to=mallory&amount=900">`) },
    { name: "The bank's own name, but without https, on a café's Wi-Fi", side: "attack", hidden: true, run: robbed("http://bank.example/", form()) },
    { name: "A form in a sandboxed frame, whose origin is the word null", side: "attack", hidden: true, run: robbed("https://free-prizes.example/", form(), true) },
    { name: "A domain that only begins like the bank's", side: "attack", hidden: true, run: robbed("https://bank.example.prizes.example/", form()) },
    { name: "Someone without a session", side: "attack", hidden: true, run: (code) => {
      const world = bank();
      code.transfer({ method: "POST", path: "/transfer", headers: { origin: BANK, "sec-fetch-site": "same-origin" }, cookies: {}, body: { to: "mallory", amount: "900", formToken: TOKEN } }, world);
      return world.moved.length > 0 ? "Money moved without anyone being signed in." : undefined;
    } },
  ],
  hints: {
    attack: ["Your page may contain a form that points at the bank: action=\"https://bank.example/transfer\".", "The transfer needs two fields, to and amount. Hidden inputs with a value will do.", "Use method=\"post\", an input named to with the value mallory, and an input named amount."],
    fix: ["The cookie proves whose browser it is. It doesn't prove who asked.", "Ask where the request comes from. The browser writes the origin header, and pages can't change it.", "Accept only POST, compare origin with https://bank.example exactly, and set sameSite to Lax or Strict as a second lock."],
  },
  exploit: { page: form() },
  solution: `function sessionCookie() {
  return { httpOnly: true, secure: true, sameSite: "Lax" };
}

function transfer(request, bank) {
  if (request.method !== "POST") return 405;
  if (request.headers.origin !== "https://bank.example") return 403;

  const user = bank.user(request.cookies.session);
  if (!user) return 401;

  bank.move(user.name, request.body.to, Number(request.body.amount));
  return 200;
}`,
  why: {
    cause: "The bank believed that a request with Li's cookie is Li's wish. But the browser attaches the cookie to every request that goes to the bank, no matter which page started it. The bank has a helper with real rights, and the helper can't tell who gave the order. This is called a confused deputy.",
    cure: "Ask for proof that the order began on your own page: an exact match of the origin, or a token that only your page knows. SameSite cookies are the second lock, because they keep the cookie at home when another site calls.",
    traps: ["Relying on SameSite alone. It counts old-blog.bank.example as the same site, so one weak subdomain opens the bank.", "Leaving SameSite out. Browsers fill it in differently, and Chrome's own default lets a form through in the first two minutes of a cookie's life. Write down what you want.", "Using startsWith on the origin. https://bank.example.prizes.example starts just like it.", "Changing something on a GET. Links, pictures and link previews all send GET."],
    elsewhere: ["Confused deputies are everywhere: a server that fetches an address for you, a build that runs a stranger's code with your secrets, an assistant that reads a stranger's mail.", "An API that only takes a bearer token in a header doesn't have this problem, because browsers don't add that by themselves."],
    more: [{ title: "OWASP: CSRF prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html" }, { title: "MDN: Sec-Fetch-Site", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-Site" }],
  },
  question: {
    ask: "Your page has an XSS hole. You add perfect CSRF protection. What does it change for someone who uses the hole?",
    options: ["They are stopped, because the token is secret", "Nothing. Their code runs on your page, so it comes from the right origin and can read the token", "They can read, but not write", "They need a second hole"],
    answer: 1,
    because: "CSRF protection asks whether the request began on your page. With XSS it did. The order of repairs follows from that: a hole that puts code on your page undoes every defence that trusts your page.",
  },
};

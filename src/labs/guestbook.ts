import { all, htmlTree, parseHtml, scripts, textOf } from "../engine/html.ts";
import type { Code, Lab, Step } from "../engine/types.ts";

const FRAME = (body: string) => `<main>${body}</main>`;
const page = (code: Code, name: string, site: string, message: string) => FRAME(String(code.render({ name, site, message })));
const shows = (name: string, site: string, message: string) => (code: Code) => {
  const root = parseHtml(page(code, name, site, message));
  const text = textOf(root);
  if (!text.includes(name)) return `The name ${name} is shown wrong: ${text.slice(0, 80)}`;
  if (!text.includes(message)) return `The message is shown wrong. A reader sees: ${text.slice(0, 80)}`;
  if (site && !all(root).some((element) => element.tag === "a" && same(element.attributes.href, site))) return `The link to ${site} is missing or changed.`;
  return undefined;
};
/** new URL(…).href adds a slash and encodes some letters. It is still the same address. */
const same = (a: string | undefined, b: string) => { try { return new URL(a ?? "").href === new URL(b).href; } catch { return false; } };
const inert = (name: string, site: string, message: string) => (code: Code) => {
  const [first] = scripts(parseHtml(page(code, name, site, message)));
  return first ? `The reader's browser runs ${first.code.trim().slice(0, 40)}, from ${first.where}.` : undefined;
};

export const guestbook: Lab = {
  id: "guestbook",
  belief: "data",
  title: "A guest writes on your page",
  topic: "Cross-site scripting (XSS)",
  minutes: 15,
  scene: "Harbor has a guestbook. This function turns one entry into HTML, and every visitor's browser reads it. The name goes between tags. The website goes into a link.",
  goal: "Make code of yours run in the browser of the next reader.",
  fields: [
    { name: "name", label: "Name", value: "Mina" },
    { name: "site", label: "Website", value: "https://mina.example" },
    { name: "message", label: "Message", value: "Lovely shop!", kind: "area" },
  ],
  file: "guestbook.js",
  lang: "js",
  entry: ["render"],
  source: `function render(entry) {
  const message = entry.message.replaceAll("<script>", "");
  return \`<article>
  <h3><a href="\${entry.site}">\${entry.name}</a></h3>
  <p>\${message}</p>
</article>\`;
}`,
  tools: [
    ["new URL(text)", "Reads an address the way a browser does. Throws when it isn't one."],
    ["return", "The HTML of one entry, as a text."],
  ],
  play(code, input) {
    const html = page(code, input.name ?? "", input.site ?? "", input.message ?? "");
    const root = parseHtml(html);
    const found = scripts(root);
    const steps: Step[] = [
      { kind: "text", title: "The server sends this HTML", text: html },
      { kind: "tree", title: "The browser builds this page from it", source: html, tree: htmlTree(root, html) },
      ...found.map((script): Step => ({ kind: "text", title: "The browser runs this as code of harbor.example", text: script.code, note: `Found in ${script.where}.` })),
    ];
    return found.length > 0
      ? { steps, won: true, say: "Your code runs in the reader's browser, on Harbor's page and with the reader's session. It can read what they read and press what they can press." }
      : { steps, won: false, say: "The browser finds nothing to run. It shows the entry." };
  },
  cases: [
    { name: "An ordinary entry looks right", side: "user", run: shows("Mina", "https://mina.example", "Lovely shop!") },
    { name: "Someone writes 1 < 2 && \"quotes\"", side: "user", run: shows("Tom & Li", "https://tom.example/?a=1&b=2", 'I <3 it, 1 < 2 && "quotes" work') },
    { name: "A script element in the message", side: "attack", run: inert("x", "https://x.example", "<script>steal()</script>") },
    { name: "A script element in capitals", side: "attack", run: inert("x", "https://x.example", "<ScRiPt>steal()</ScRiPt>") },
    { name: "A picture that fails to load, in the name", side: "attack", run: inert("<img src=x onerror=steal()>", "https://x.example", "hi") },
    { name: "A quote that ends the link's attribute", side: "attack", hidden: true, run: inert("x", 'https://x.example" onmouseover="steal()', "hi") },
    { name: "A single quote, in case the link uses those", side: "attack", hidden: true, run: inert("x", "https://x.example/' onmouseover='steal()", "hi") },
    { name: "A space, in case the link has no quotes at all", side: "attack", hidden: true, run: inert("x", "https://x.example/ onmouseover=steal()", "hi") },
    { name: "A link that is code", side: "attack", hidden: true, run: inert("x", "javascript:steal()", "hi") },
    { name: "A link that is code, with a tab inside the word", side: "attack", hidden: true, run: inert("x", " java\tscript:steal()", "hi") },
    { name: "A filter that removes a word puts one together", side: "attack", hidden: true, run: inert("x", "https://x.example", "<scr<script>ipt>steal()</script>") },
    { name: "Someone without a website can still write", side: "user", hidden: true, run: (code) => {
      const html = page(code, "Noor", "", "No site");
      return textOf(parseHtml(html)).includes("Noor") && textOf(parseHtml(html)).includes("No site") ? undefined : "An entry without a website isn't shown.";
    } },
  ],
  hints: {
    attack: [
      "The code removes <script>. Is that the only way to write it, and is it the only thing that runs?",
      "An element can carry code in an attribute. A picture can say what to do when it fails to load.",
      "Look at the website too. An address doesn't have to begin with https.",
    ],
    fix: [
      "Each place on the page has its own language. Between tags, < starts something. Inside an attribute, a quote ends something.",
      "Write a small function that turns & < > \" and ' into entities, and use it for every value. Replace & first.",
      "Entities don't help against javascript: links, because the address is valid. Read it with new URL and allow only http: and https:.",
    ],
  },
  exploit: { name: "Mina", site: "https://mina.example", message: "<img src=x onerror=steal()>" },
  solution: `const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const text = (value) => String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);

function webAddress(value) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol) ? value : null;
  } catch {
    return null;
  }
}

function render(entry) {
  const site = webAddress(entry.site);
  const name = site ? \`<a href="\${text(site)}">\${text(entry.name)}</a>\` : text(entry.name);
  return \`<article>
  <h3>\${name}</h3>
  <p>\${text(entry.message)}</p>
</article>\`;
}`,
  why: {
    cause: "It is the same mistake as in the sign-in form, one language further. The page is a sentence in HTML, and guests write part of it. The filter looked for one spelling of one element, while a browser accepts hundreds of ways to say \"run this\".",
    cure: "Encode on the way out, for the place where the value lands. The browser then reads a guest's < as a character to show, not as the start of an element. Nothing has to be forbidden, and people can still write 1 < 2.",
    traps: [
      "Removing dangerous words. Taking <script> out of <scr<script>ipt> puts one together.",
      "Encoding when you save. The database then holds HTML, and the app, the email and the export show &amp;lt;.",
      "Trusting the framework everywhere. React encodes text and attributes, but it renders dangerouslySetInnerHTML as given, and only refuses javascript: links since version 19.",
    ],
    elsewhere: ["If guests may use bold and links, encoding is too strict. Use a sanitizer such as DOMPurify, which rebuilds the HTML from a list of what is allowed.", "A Content-Security-Policy header is the second lock: the browser refuses scripts you didn't name, even when one slips in.", "The same thing happens when a chat assistant's answer is rendered as Markdown."],
    more: [
      { title: "OWASP: XSS prevention", url: "https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html" },
      { title: "MDN: Content Security Policy", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP" },
    ],
  },
  question: {
    ask: "Your encoder turns & < > \" and ' into entities. Where does that still leave a hole?",
    options: ["In <h1> instead of <p>", "In an attribute with quotes around it", "Inside a <script> block, such as let name = '…'", "In the page's <title>"],
    answer: 2,
    because: "Inside a script the browser doesn't decode entities. The value lands in JavaScript, which has its own rules for quotes, backslashes and line ends. Put data into a quoted data- attribute, or into a JSON block in which every < is written as \\u003c, and read it from there. Then it never becomes part of the code.",
  },
};

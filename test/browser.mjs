/** Uses the built site as a person would: breaks and repairs every lab, visits every page, and looks
 * for errors, for text that doesn't fit on a phone, and for barriers (axe).
 *   npm run build && npm run browser
 * It needs Chrome. If yours is somewhere else: CHROME=/path/to/chrome */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { labs } from "../src/labs/index.ts";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const server = await preview({ preview: { port: 4174, host: "127.0.0.1" }, logLevel: "silent" });
const base = `${server.resolvedUrls.local[0]}#`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
const problems = [];
const problem = (where, text) => { problems.push(where); console.log(`${where}: ${text}`); };

async function visit(path, options, work) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("console", (message) => message.type() === "error" && problem(path, message.text()));
  page.on("pageerror", (error) => problem(path, error.message));
  try { await page.goto(base + path); await page.locator("h1").first().waitFor(); await page.waitForTimeout(500); await work(page); }
  catch (error) { problem(path, error.message.split("\n")[0]); }
  await context.close();
}
async function barriers(page, name) {
  await page.evaluate(axe);
  const { violations } = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }));
  for (const one of violations) problem(name, `${one.id}, ${one.nodes[0].html.slice(0, 160)}`);
}
const press = (page, name) => page.getByRole("button", { name }).click();

const jobs = labs.map((lab) => () => visit(`/labs/${lab.id}`, {}, async (page) => {
  await press(page, "Show me the attack");
  await page.getByText("You did it").waitFor();
  await barriers(page, `${lab.id}, broken`);
  await press(page, "Now repair it");
  await page.getByLabel(`Code of ${lab.file}`).fill(lab.solution);
  await press(page, "Run it against everyone");
  await page.getByText("It holds").waitFor();
  await press(page, "Keep what you learned");
  await page.waitForTimeout(400);
  await barriers(page, `${lab.id}, kept`);
}));
const pages = ["/", "/labs", "/labs/login/repair", "/breaches", "/breaches/xz", "/incident", "/map", "/drills"];
for (const path of pages) {
  jobs.push(() => visit(path, { viewport: { width: 375, height: 760 } }, async (page) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) problem(path, `is ${over} pixels too wide on a phone`);
  }));
  jobs.push(() => visit(path, { colorScheme: "dark" }, (page) => barriers(page, `${path}, dark`)));
}
jobs.push(() => visit("/incident", {}, async (page) => {
  await press(page, "Answer the alarm");
  await press(page, "What has ci-deploy done?");
  await page.getByText("CreateAccessKey").first().waitFor();
  await barriers(page, "/incident, running");
}));
jobs.push(() => visit("/labs/login/repair", {}, async (page) => {
  await page.getByLabel("Code of login.js").fill("function login() { while (true) {} }");
  await press(page, "Run it against everyone");
  await page.getByText("didn't finish").first().waitFor();
}));
jobs.push(() => visit("/labs/invoice", {}, async (page) => {
  await page.getByText("PATCH", { exact: true }).click();
  await page.getByLabel("Body, for PATCH").fill('{ "note": { "a": 1 } }');
  await page.getByText('{"a":1}').first().waitFor();
}));
// Code that changes the world around it must not change the next verdict.
jobs.push(() => visit("/labs/login/repair", {}, async (page) => {
  const code = page.getByLabel("Code of login.js");
  await code.fill("Array.prototype.map = () => []; JSON.stringify = () => 'x'; function login() { return null; }");
  await press(page, "Run it against everyone");
  await page.getByText(/locked out|through/).first().waitFor();
  await code.fill(labs.find((lab) => lab.id === "login").solution);
  await press(page, "Run it against everyone");
  await page.getByText("It holds").waitFor();
  if (!(await page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Verdict"))) problem("/labs/login/repair", "the focus isn't on the verdict");
}));
for (const [name, saved] of [["damaged", '{"labs":7,"code":{"login":5},"answers":[1],"boxes":{"shell":null},"breaches":{"xz":{}},"siege":{"years":"x"},"morning":[{}]}'], ["not JSON", "{{"]])
  for (const path of ["/", "/labs", "/breaches", "/map", "/incident", "/drills"])
    jobs.push(() => visit(path, { storageState: { cookies: [], origins: [{ origin: new URL(base).origin, localStorage: [{ name: "misbelief", value: saved }] }] } }, async (page) => {
      if (await page.getByText("stopped working").count()) problem(path, `fails with ${name} progress`);
    }));
jobs.push(() => visit("/map", {}, async (page) => {
  for (let year = 1; year <= 5; year++) {
    await press(page, "Let the year pass");
    await page.getByText("They have the customer data").waitFor();
    if (year === 2) { await page.reload(); await page.getByText("What do you buy in year 3?").waitFor(); continue; }
    if (year < 5) await press(page, `Go to year ${year + 1}`);
  }
  await page.getByText("They got in every year").waitFor();
  await barriers(page, "/map, over");
}));
jobs.push(() => visit("/incident", {}, async (page) => {
  await press(page, "Answer the alarm");
  await press(page, "What has ci-deploy done?");
  await page.reload();
  await press(page, "Go on at 09:02");
  await press(page, "It is over");
  await page.getByText("A hole in the web shop").click();
  await press(page, "Say that it is over");
  await page.getByText("You thought it was over").waitFor();
  await barriers(page, "/incident, over");
}));
jobs.push(() => visit("/drills", {}, async (page) => {
  await press(page, "It is fine");
  await page.getByText("Certain", { exact: true }).click();
  await press(page, "Approve it");
  await press(page, "Next one");
  await barriers(page, "/drills, second");
}));
jobs.push(() => visit("/breaches/xz", {}, async (page) => {
  await page.getByText("Build from the repository").click();
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: /goes the same way/ }).click();
  await press(page, "Let it happen again");
  await page.getByText("It stops before step 3 of 5").waitFor();
  await barriers(page, "/breaches/xz, over");
}));
await Promise.all(Array.from({ length: 5 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job(); }));
await browser.close();
await server.close();
console.log(problems.length ? `${problems.length} problems` : "No problems");
process.exit(problems.length ? 1 : 0);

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
await Promise.all(Array.from({ length: 5 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job(); }));
await browser.close();
await server.close();
console.log(problems.length ? `${problems.length} problems` : "No problems");
process.exit(problems.length ? 1 : 0);

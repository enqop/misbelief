/** Fetches CISA's list of known exploited vulnerabilities and writes what the start page needs.
 *   npm run feed                 from CISA's repository on GitHub
 *   npm run feed -- list.json    from a file */
import { readFile, writeFile } from "node:fs/promises";
import { beliefs } from "../src/content/beliefs.ts";
import { summarise, type KevEntry } from "../src/engine/kev.ts";

const SOURCE = "https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json";
const OUT = new URL("../src/content/feed.json", import.meta.url);

const [file] = process.argv.slice(2);
let raw: string;
if (file) raw = await readFile(file, "utf8");
else {
  const response = await fetch(SOURCE, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`CISA's list answered ${response.status}`);
  raw = await response.text();
}
const list = JSON.parse(raw) as { catalogVersion?: unknown; vulnerabilities?: unknown };
const entries = list.vulnerabilities as KevEntry[];
// This is data from outside. Take it only if it has the shape we expect.
const fine = Array.isArray(entries) && entries.length > 1000 && entries.every((one) => /^CVE-\d{4}-\d+$/.test(one.cveID) && /^\d{4}-\d\d-\d\d$/.test(one.dateAdded) && typeof one.shortDescription === "string");
if (!fine) throw new Error("The list doesn't look like CISA's. Nothing was written.");
const feed = summarise(String(list.catalogVersion), entries);
await writeFile(OUT, `${JSON.stringify(feed, null, 1)}\n`);
console.log(`${feed.total} known exploited vulnerabilities, version ${feed.version}`);
for (const belief of beliefs) console.log(`${String(feed.counts[belief.id]).padStart(5)}  ${belief.says}`);
console.log(`${String(feed.unclear).padStart(5)}  not clear from the list`);

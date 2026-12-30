import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { labById } from "../src/labs/index.ts";

const run = (...args: string[]) => spawnSync(process.execPath, ["cli/lab.ts", ...args], { encoding: "utf8" });
const folder = mkdtempSync(join(tmpdir(), "misbelief-"));
const write = (name: string, text: string) => { const path = join(folder, name); writeFileSync(path, text); return path; };
const login = labById("login");

test("the terminal shows labs, and gives nothing away", () => {
  assert.match(run().stdout, /login/);
  const { stdout } = run("show", "login");
  assert.match(stdout, /Goal:/);
  assert.ok(!stdout.includes(login?.solution ?? ""));
});
test("the terminal and the browser use the same grader", () => {
  const bad = run("check", "login", write("bad.js", login?.source ?? ""));
  assert.equal(bad.status, 1, bad.stderr);
  assert.match(bad.stdout, /go wrong/);
});
test("learner's code can't write files or start programs", () => {
  const target = join(folder, "written");
  const code = `const { writeFileSync } = process.getBuiltinModule("node:fs"); writeFileSync(${JSON.stringify(target)}, "x");\n${login?.solution}`;
  const result = run("check", "login", write("writes.js", code));
  assert.match(result.stderr, /restricted|permission/i);
});
test("code that never ends is stopped", { timeout: 20_000 }, () => {
  const result = run("check", "login", write("loop.js", "while (true) {}\nfunction login() {}"));
  assert.match(result.stderr, /didn't finish/);
});

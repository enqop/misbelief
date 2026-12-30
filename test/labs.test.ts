import assert from "node:assert/strict";
import { test } from "node:test";
import { grade, play } from "../src/engine/grade.ts";
import { labs } from "../src/labs/index.ts";

/** The promises every lab makes. A new lab gets these tests by being in the list. */
for (const lab of labs) {
  const start = Object.fromEntries(lab.fields.map((field) => [field.name, field.value]));
  test(`${lab.id}: opens without the goal being reached`, () => {
    const first = play(lab, lab.source, start);
    assert.equal(first.won, false, first.say);
    assert.doesNotMatch(first.say, /stopped with an error/);
    assert.ok(first.steps.length > 0);
  });
  test(`${lab.id}: the known attack works on the first code`, () => {
    const result = play(lab, lab.source, { ...start, ...lab.exploit });
    assert.equal(result.won, true, result.say);
  });
  test(`${lab.id}: the known attack fails on the repaired code`, () => {
    assert.equal(play(lab, lab.solution, { ...start, ...lab.exploit }).won, false);
  });
  test(`${lab.id}: the first code fails a shown case and a hidden attack`, () => {
    const { results, error } = grade(lab, lab.source);
    assert.equal(error, undefined);
    assert.ok(results.some((one) => !one.hidden && one.problem), "every shown case passes");
    // The first rule in detect rings all the time, so there it is the users who suffer.
    if (lab.id !== "detect") assert.ok(results.some((one) => one.side === "attack" && one.hidden && one.problem), "no hidden attack succeeds");
  });
  test(`${lab.id}: the repaired code passes everything`, () => {
    const { results, ok, error } = grade(lab, lab.solution);
    assert.deepEqual(results.filter((one) => one.problem), []);
    assert.equal(error, undefined);
    assert.equal(ok, true);
  });
  test(`${lab.id}: refusing everyone is not a repair`, () => {
    if (lab.lang !== "js") return;
    const nothing = lab.entry.map((name) => (name === "withdraw" ? `function* ${name}() { return false; }` : `function ${name}() { return null; }`)).join("\n");
    assert.equal(grade(lab, nothing).ok, false);
  });
  test(`${lab.id}: is complete`, () => {
    assert.ok(lab.question.options[lab.question.answer]);
    assert.ok(lab.hints.attack.length > 0 && lab.hints.fix.length > 0);
    for (const { url } of lab.why.more) assert.match(url, /^https:\/\//);
    assert.ok(lab.cases.filter((one) => one.side === "user").length >= 1);
  });
}

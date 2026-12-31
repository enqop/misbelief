import assert from "node:assert/strict";
import { test } from "node:test";
import { beliefById, beliefs } from "../src/content/beliefs.ts";
import { breaches } from "../src/content/breaches.ts";
import { drills } from "../src/content/drills.ts";
import { labs } from "../src/labs/index.ts";

test("every belief has a lab, and drills of both kinds", () => {
  for (const { id } of beliefs) {
    assert.ok(labs.some((lab) => lab.belief === id), `no lab for ${id}`);
    assert.ok(drills.some((one) => one.belief === id && one.line), `no broken drill for ${id}`);
    assert.ok(drills.some((one) => one.belief === id && !one.line), `no fine drill for ${id}`);
  }
});
test("a drill points at a line it has", () => {
  assert.equal(new Set(drills.map((one) => one.id)).size, drills.length);
  for (const one of drills) for (const line of one.line ? [one.line, ...(one.also ?? [])] : []) assert.ok(one.code.split("\n")[line - 1]?.trim(), one.id);
  const fine = drills.filter((one) => !one.line).length / drills.length;
  assert.ok(fine > 0.35 && fine < 0.6, `${Math.round(fine * 100)}% are fine`);
});
test("breaches name their sources, and controls that help and don't", () => {
  for (const one of breaches) {
    assert.ok(one.sources.length > 0);
    for (const { url } of one.sources) assert.match(url, /^https:\/\//);
    assert.ok(one.controls.some((control) => control.stops === null) && one.controls.some((control) => control.stops !== null), one.id);
    for (const control of one.controls) if (control.stops !== null) assert.ok(one.moments[control.stops], `${one.id}: ${control.name}`);
    for (const moment of one.moments) if (moment.belief) assert.ok(beliefById[moment.belief]);
  }
});
test("a CWE belongs to one belief", () => {
  const seen = new Map<number, string>();
  for (const { id, cwes } of beliefs) for (const cwe of cwes) {
    assert.ok(!seen.has(cwe), `CWE-${cwe} is in ${seen.get(cwe)} and ${id}`);
    seen.set(cwe, id);
  }
});

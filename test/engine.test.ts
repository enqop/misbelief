import assert from "node:assert/strict";
import { test } from "node:test";
import { execute, parse, tree } from "../src/engine/sql.ts";
import { hostileMask } from "../src/engine/taint.ts";
import { clean } from "../src/lib/progress.ts";

const tables = { t: [{ x: 3, y: "a" }, { x: 1, y: "b" }, { x: 3, y: "b" }] };
const rows = (sql: string, params: (string | number)[] = []) => execute(parse(sql, params), tables).rows.flat();

test("sql: DISTINCT, UNION, BETWEEN and numbered placeholders", () => {
  assert.deepEqual(rows("SELECT DISTINCT x FROM t"), [3, 1]);
  assert.deepEqual(rows("SELECT x FROM t UNION SELECT x FROM t"), [3, 1]);
  assert.equal(rows("SELECT x FROM t UNION ALL SELECT x FROM t").length, 6);
  assert.deepEqual(rows("SELECT x FROM t WHERE x BETWEEN 2 AND 4 AND y = 'b'"), [3]);
  assert.deepEqual(rows("SELECT x FROM t WHERE x NOT BETWEEN 2 AND 4"), [1]);
  assert.deepEqual(rows("SELECT x FROM t WHERE y = $2 AND x = $1", [1, "b"]), [1]);
});
test("sql: a JOIN is refused in words", () => assert.throws(() => parse("SELECT * FROM t JOIN u ON 1 = 1"), /no JOIN/));
test("sql: the part behind a comment is kept, to show what is never asked", () => {
  const sql = "SELECT x FROM t WHERE y = 'a' --' AND x = 1";
  assert.deepEqual(parse(sql).unread, [30, sql.length]);
  assert.ok(tree(parse(sql)).children.some((node) => node.unread));
});
test("marks: a very long input doesn't stop the page", () => {
  const start = performance.now();
  hostileMask("ab".repeat(4000), ["ba c".repeat(3000)]);
  assert.ok(performance.now() - start < 500);
});
test("progress: damaged parts are dropped, and the rest is kept", () => {
  for (const bad of [null, 7, "x", [], { labs: 3, code: [], answers: {}, boxes: null, breaches: { a: 1 }, siege: { years: 4 }, incident: {}, morning: "x" }]) {
    const { labs, code, answers } = clean(bad);
    assert.deepEqual([labs, code, answers], [{}, {}, []]);
  }
  const kept = clean({ labs: { login: { repaired: 5, broken: "x" }, token: 4 }, code: { login: "a", token: 5 }, breaches: { xz: { tried: ["1", 2] } }, siege: { best: 3, years: [["asks", 1]] }, morning: [2, { kind: "ip", target: "x" }, { kind: "evil" }, -5] });
  assert.deepEqual(kept.labs, { login: { repaired: 5 } });
  assert.deepEqual(kept.code, { login: "a" });
  assert.deepEqual(kept.breaches, { xz: { tried: ["1"] } });
  assert.deepEqual(kept.siege, { best: 3, years: [["asks"]] });
  assert.deepEqual(kept.morning, [2, { kind: "ip", target: "x" }]);
});

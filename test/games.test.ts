import assert from "node:assert/strict";
import { test } from "node:test";
import { act, begin, pass, replay, report, targetsNow, type Move } from "../src/engine/incident.ts";
import { cheapest, defences, places, rounds, ways, worth } from "../src/engine/siege.ts";

test("siege: ways lead between places, and defences act on ways", () => {
  const ids = new Set(places.map((place) => place.id));
  for (const way of ways) assert.ok(ids.has(way.from) && ids.has(way.to), way.id);
  for (const one of defences) for (const id of Object.keys(one.adds)) assert.ok(ways.some((way) => way.id === id), id);
});
/** Every set of defences that can be bought in time, year after year. */
function survivors() {
  let states = new Map<string, { bought: string[]; purse: number }>([["", { bought: [], purse: 0 }]]);
  const alive: number[] = [];
  for (const round of rounds) {
    const next = new Map<string, { bought: string[]; purse: number }>();
    const grow = (bought: string[], purse: number, from: number) => {
      if (cheapest(bought).effort > round.strength) {
        const key = [...bought].sort().join();
        if ((next.get(key)?.purse ?? -1) < purse) next.set(key, { bought, purse });
      }
      defences.slice(from).forEach((one, i) => { if (!bought.includes(one.id) && one.price <= purse) grow([...bought, one.id], purse - one.price, from + i + 1); });
    };
    for (const { bought, purse } of states.values()) grow(bought, purse + round.budget, 0);
    states = next;
    alive.push(next.size);
  }
  return alive;
}
test("siege: it can be won, and not by accident", () => {
  assert.ok(cheapest([]).effort <= (rounds[0]?.strength ?? 0), "the first attack succeeds when nothing is bought");
  const alive = survivors();
  console.log("ways to be safe, by year:", alive.join(" "));
  assert.ok((alive.at(-1) ?? 0) > 0, "nobody can win");
  assert.ok(cheapest(["monthly", "firewall", "poster"]).effort <= 6, "theatre must not help");
});

const play = (moves: Move[], reading = 20) => moves.reduce(act, pass(begin(), reading));
test("incident: closing every hold ends it", () => {
  const end = play([{ kind: "key", target: "ci-deploy" }, { kind: "laptop", target: "noor-laptop" }, { kind: "person", target: "noor" }, { kind: "key", target: "backup-svc" }]);
  const later = pass(end, 100);
  assert.equal(later.lost, end.lost);
  const { contained, stars } = report(later, "challenge");
  assert.ok(contained);
  assert.equal(stars, 3);
});
test("incident: replacing only the key that rang doesn't end it", () => {
  const later = pass(play([{ kind: "key", target: "ci-deploy" }]), 60);
  assert.ok(later.holds.deploy && later.holds.backup);
  assert.equal(report(later, "challenge").contained, false);
});
test("incident: signing Noor out while the laptop is infected doesn't last", () => {
  assert.ok(pass(play([{ kind: "person", target: "noor" }]), 30).holds.session);
});
test("incident: blocking an address buys minutes", () => {
  const later = pass(play([{ kind: "ip", target: "192.0.2.44" }]), 60);
  assert.ok(later.lost > 120_000);
});
test("incident: a new key that is taken again rings", () => {
  const later = pass(play([{ kind: "key", target: "ci-deploy" }]), 60);
  assert.ok(later.log.some((entry) => /reading customer data again/.test(entry.text)));
});
test("incident: closing the shop at once can still reach every goal", () => {
  const end = play([{ kind: "shop", target: "everything" }, { kind: "laptop", target: "noor-laptop" }, { kind: "person", target: "noor" }, { kind: "key", target: "ci-deploy" }, { kind: "key", target: "backup-svc" }, { kind: "shop", target: "everything" }], 4);
  assert.equal(report(pass(end, 20), "challenge").stars, 3);
});
test("incident: what was left open costs more until noon", () => {
  const state = play([{ kind: "key", target: "ci-deploy" }]);
  const { end, ending } = report(state, "challenge");
  assert.ok(end.lost > state.lost);
  assert.match(ending, /By noon/);
});
test("incident: a morning can be played again from its steps", () => {
  const moves: (Move | number)[] = [2, 2, { kind: "ip", target: "192.0.2.44" }, 2, { kind: "key", target: "ci-deploy" }, 2, 2, 2, 2, 2, 2];
  assert.deepEqual(replay(moves), moves.reduce((state, one) => (typeof one === "number" ? pass(state, one) : act(state, one)), begin()));
  assert.ok(!targetsNow(begin(), "ip").includes("192.0.2.91"));
  assert.ok(targetsNow(replay(moves), "ip").includes("192.0.2.91"));
});
test("siege: the ending can tell what carried and what didn't", () => {
  const { carries, idle } = worth(["passkeys", "asks", "poster", "monthly"]);
  assert.ok(carries.some((one) => one.id === "asks"));
  assert.ok(idle.some((one) => one.id === "monthly"));
});

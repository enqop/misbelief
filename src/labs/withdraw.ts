import type { Code, Lab, Step } from "../engine/types.ts";

type Move = { op: "read" } | { op: "write"; value: number } | { op: "take"; amount: number } | { op: "lock" } | { op: "unlock" };
const db = {
  read: (): Move => ({ op: "read" }),
  write: (value: number): Move => ({ op: "write", value: Number(value) }),
  take: (amount: number): Move => ({ op: "take", amount: Number(amount) }),
  lock: (): Move => ({ op: "lock" }),
  unlock: (): Move => ({ op: "unlock" }),
};
export interface Outcome { balance: number; paid: number; stuck: boolean; moves: { lane: number; text: string; state?: number }[]; results: unknown[] }

/** Runs several requests in one given order. `order` says who takes the next step. Who can't move is skipped. */
export function interleave(code: Code, amounts: number[], order: number[], balance = 100): Outcome {
  const world = { balance, holder: -1 };
  const lanes = amounts.map((amount) => ({ run: code.withdraw({ amount }, db) as Generator<Move, unknown, unknown>, next: undefined as unknown, move: undefined as Move | undefined, done: false, result: undefined as unknown }));
  const moves: Outcome["moves"] = [];
  const advance = (lane: (typeof lanes)[number]) => {
    const { value, done } = lane.run.next(lane.next);
    lane.next = undefined;
    if (done) { lane.done = true; lane.result = value; lane.move = undefined; } else lane.move = value as Move;
  };
  for (const lane of lanes) advance(lane);
  const blocked = (i: number) => lanes[i]?.move?.op === "lock" && world.holder !== -1;
  const step = (i: number) => {
    const lane = lanes[i];
    if (!lane || lane.done || !lane.move || blocked(i)) return false;
    const { move } = lane;
    if (move.op === "read") { lane.next = world.balance; moves.push({ lane: i, text: `reads ${world.balance}`, state: world.balance }); }
    else if (move.op === "write") { world.balance = move.value; moves.push({ lane: i, text: `writes ${move.value}`, state: world.balance }); }
    else if (move.op === "take") {
      const ok = world.balance >= move.amount;
      if (ok) world.balance -= move.amount;
      lane.next = ok;
      moves.push({ lane: i, text: ok ? `takes ${move.amount}, ${world.balance} left` : `can't take ${move.amount}`, state: world.balance });
    } else if (move.op === "lock") { world.holder = i; moves.push({ lane: i, text: "locks the account", state: world.balance }); }
    else if (move.op === "unlock") { if (world.holder === i) world.holder = -1; moves.push({ lane: i, text: "unlocks it", state: world.balance }); }
    else throw new Error("yield needs one of the db calls");
    advance(lane);
    if (lane.done) moves.push({ lane: i, text: lane.result === true ? `pays out ${amounts[i]}` : "refuses", state: world.balance });
    return true;
  };
  for (const who of order) step(who);
  for (let guard = 0; guard < 200 && lanes.some((lane) => !lane.done); guard++) if (!lanes.map((_, i) => step(i)).some(Boolean)) break;
  return {
    balance: world.balance,
    paid: lanes.reduce((sum, lane, i) => sum + (lane.result === true ? (amounts[i] as number) : 0), 0),
    stuck: lanes.some((lane) => !lane.done), moves, results: lanes.map((lane) => lane.result),
  };
}

/** Every order in which the requests can take turns, for up to `depth` turns. */
function* orders(lanes: number, depth: number): Generator<number[]> {
  const total = lanes ** depth;
  for (let n = 0; n < total; n++) {
    const order: number[] = [];
    for (let i = 0, rest = n; i < depth; i++) { order.push(rest % lanes); rest = Math.floor(rest / lanes); }
    yield order;
  }
}
export function explore(code: Code, amounts: number[], depth: number, balance = 100): { tried: number; bad?: Outcome } {
  let tried = 0;
  for (const order of orders(amounts.length, depth)) {
    tried++;
    const end = interleave(code, amounts, order, balance);
    if (end.balance < 0 || end.paid > balance || end.balance !== balance - end.paid) return { tried, bad: end };
  }
  return { tried };
}
const holds = (amounts: number[], depth: number) => (code: Code) => {
  const { tried, bad } = explore(code, amounts, depth);
  return bad ? `In order ${tried} the account had 100, paid out ${bad.paid} and says ${bad.balance}: ${bad.moves.map((move) => `${"ABC"[move.lane]} ${move.text}`).join(", ")}.` : undefined;
};

export const withdraw: Lab = {
  id: "withdraw",
  belief: "timing",
  title: "Two hands in one drawer",
  topic: "Race conditions (TOCTOU)",
  minutes: 14,
  scene: "An account holds 100. This function pays money out. Each yield is a trip to the database, and while one request waits for its answer, another can run. You send two requests for 80 at the same time, A and B, and you control who takes the next step.",
  goal: "Get 160 out of an account that holds 100.",
  fields: [{ name: "order", label: "Who moves next", value: "AAAA", kind: "order", options: [{ value: "A", label: "A" }, { value: "B", label: "B" }] }],
  file: "withdraw.js",
  lang: "js",
  entry: ["withdraw"],
  source: `function* withdraw({ amount }, db) {
  const balance = yield db.read();
  if (balance < amount) return false;

  yield db.write(balance - amount);
  return true;
}`,
  tools: [
    ["yield db.read()", "The balance."],
    ["yield db.write(value)", "Sets the balance."],
    ["yield db.take(amount)", "Subtracts the amount if there is enough, in one step. True when it did. In SQL: UPDATE … SET balance = balance - ? WHERE balance >= ?"],
    ["yield db.lock(), yield db.unlock()", "Only one request can hold the lock. Others wait until it is free."],
    ["return", "true pays the money out, false refuses."],
  ],
  play(code, input) {
    const order = [...(input.order ?? "")].map((letter) => "ABC".indexOf(letter)).filter((i) => i >= 0);
    const end = interleave(code, [80, 80], order);
    const steps: Step[] = [
      { kind: "lanes", title: "The two requests, one step at a time", lanes: ["Request A, 80", "Request B, 80"], state: "Account", moves: end.moves },
      { kind: "rows", title: "At the end", columns: ["In the account", "Paid out", "Together"], rows: [[end.balance, end.paid, end.balance + end.paid]], note: end.paid + end.balance === 100 ? "Together it is 100, as it was at the beginning." : `Together it should be 100. ${end.paid + end.balance - 100} came out of nowhere.` },
    ];
    if (end.stuck) return { steps, won: false, say: "A request waits for a lock that nobody opens. No money is lost, but the account is closed for good." };
    return end.paid > 100
      ? { steps, won: true, say: `The account paid out ${end.paid} and still says ${end.balance}. Both requests asked while the money was there, and both were right at that moment.` }
      : { steps, won: false, say: `Paid out: ${end.paid}. One request came after the other, and the second was refused.` };
  },
  cases: [
    { name: "80 of 100 is paid out", side: "user", run: (code) => { const end = interleave(code, [80], []); return end.results[0] === true && end.balance === 20 ? undefined : `The answer was ${end.results[0]}, and the account says ${end.balance}. It should be true and 20.`; } },
    { name: "Two small withdrawals both succeed", side: "user", run: (code) => { const end = interleave(code, [30, 40], [0, 1, 0, 1]); return end.paid === 70 && end.balance === 30 ? undefined : `${end.paid} was paid and ${end.balance} is left. It should be 70 and 30.`; } },
    { name: "Two times 80, in each of 256 orders", side: "attack", run: holds([80, 80], 8) },
    { name: "Three requests, in each of 2187 orders", side: "attack", hidden: true, run: holds([80, 60, 40], 7) },
    { name: "After a refusal the next customer isn't stuck", side: "user", hidden: true, run: (code) => { const end = interleave(code, [500, 50], [0, 0, 0, 0, 0, 1]); return end.stuck ? "The first request was refused and kept the lock. The second waits for ever." : end.paid === 50 ? undefined : "The second request, for 50, wasn't paid."; } },
    { name: "A negative amount", side: "attack", hidden: true, run: (code) => { const end = interleave(code, [-50], []); return end.balance > 100 ? `Withdrawing -50 made the account ${end.balance}.` : end.results[0] === true ? "The answer to -50 was yes. Whatever comes next will believe that." : undefined; } },
  ],
  hints: {
    attack: ["First let A run to its end, then B. That is what a test does, and all is well.", "Between A's read and A's write there is a gap. What if B looks into the account then?", "Try A, B, A, B."],
    fix: ["The balance you read is a memory. By the time you use it, it may be old.", "Make checking and taking one step that nothing can come between. The database has such a step.", "If you use the lock, open it again on every way out, also after a refusal."],
  },
  exploit: { order: "ABAB" },
  solution: `function* withdraw({ amount }, db) {
  if (!(amount > 0)) return false;
  return yield db.take(amount);
}`,
  why: {
    cause: "The code read the balance, decided, and wrote. It believed that the world stands still between the check and the use. On your laptop it does. With two servers and a customer who presses twice, it doesn't.",
    cure: "Let the check and the change be one step in the place that owns the data. A database can do that, and it does it for all your servers at once. Your grade here isn't luck: for two requests we tried every order of the first eight steps.",
    traps: ["Checking the balance a second time before the write. The gap is smaller, not gone.", "A lock in memory. It works until you start a second server.", "Trying to press quickly in a test. A gap of two milliseconds passes a thousand tests, and an attacker sends thirty requests in one packet."],
    elsewhere: ["Coupons that work once, limited seats, invitations, \"first login sets the password\".", "Files: a program checks a path and then opens it, and in between someone swaps it for a link.", "Payments also need an idempotency key, so that one order sent twice is paid once."],
    more: [{ title: "PortSwigger: race conditions and the single-packet attack", url: "https://portswigger.net/web-security/race-conditions" }, { title: "Postgres: transaction isolation", url: "https://www.postgresql.org/docs/current/transaction-iso.html" }],
  },
  question: {
    ask: "You put the read and the write into one database transaction, at the usual level Read Committed. Is it repaired?",
    options: ["Yes, transactions run one after the other", "No. Both can still read 100. You need a locked read, an atomic update or Serializable", "Yes, but only in Postgres", "No, transactions can't contain reads"],
    answer: 1,
    because: "Read Committed promises that you don't see unfinished work of others. It doesn't promise that what you read stays true. SELECT … FOR UPDATE, or an UPDATE with the condition inside, closes the gap.",
  },
};

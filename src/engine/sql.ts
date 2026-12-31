/** A small SQL engine: tokens, a parser and an executor. It reads one SELECT, with UNION, GROUP BY,
 * ORDER BY and LIMIT. Every node keeps its place in the text, so the interface can show which part
 * of the query an attacker wrote. */
import type { Cell, TreeNode } from "./types.ts";

export type Row = Record<string, Cell>;
export type Tables = Record<string, Row[]>;

export class SqlError extends Error {}

interface Token { type: "word" | "text" | "number" | "mark" | "param"; value: string; start: number; end: number }

export function tokenize(source: string, comments: [number, number][] = []): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i] as string;
    const start = i;
    if (/\s/.test(c)) { i++; continue; }
    if (source.startsWith("--", i)) {
      while (i < source.length && source[i] !== "\n") i++;
      comments.push([start, i]);
      continue;
    }
    if (source.startsWith("/*", i)) {
      const close = source.indexOf("*/", i + 2);
      if (close < 0) throw new SqlError("A comment was opened with /* and never closed");
      i = close + 2;
      continue;
    }
    if (c === "'") {
      let value = "";
      i++;
      for (;;) {
        if (i >= source.length) throw new SqlError("A text was opened with ' and never closed");
        if (source[i] === "'" && source[i + 1] === "'") { value += "'"; i += 2; continue; }
        if (source[i] === "'") { i++; break; }
        value += source[i++];
      }
      tokens.push({ type: "text", value, start, end: i });
      continue;
    }
    if (/[0-9]/.test(c)) {
      while (i < source.length && /[0-9.]/.test(source[i] as string)) i++;
      tokens.push({ type: "number", value: source.slice(start, i), start, end: i });
      continue;
    }
    if (/[a-z_]/i.test(c)) {
      while (i < source.length && /[\w.]/.test(source[i] as string)) i++;
      tokens.push({ type: "word", value: source.slice(start, i), start, end: i });
      continue;
    }
    if (c === "$" && /[1-9]/.test(source[i + 1] ?? "")) {
      i++;
      while (/[0-9]/.test(source[i] ?? "")) i++;
      tokens.push({ type: "param", value: source.slice(start + 1, i), start, end: i });
      continue;
    }
    if (c === "?") { i++; tokens.push({ type: "param", value: "?", start, end: i }); continue; }
    const two = source.slice(i, i + 2);
    const mark = ["<=", ">=", "<>", "!=", "||"].includes(two) ? two : c;
    if (!"=<>(),*;+-!|".includes(mark[0] as string)) throw new SqlError(`Didn't expect ${c} here`);
    i += mark.length;
    tokens.push({ type: "mark", value: mark, start, end: i });
  }
  return tokens;
}

type Expr =
  | { op: "value"; value: Cell; start: number; end: number; param?: boolean }
  | { op: "column"; name: string; start: number; end: number }
  | { op: "star"; start: number; end: number }
  | { op: "call"; name: string; distinct: boolean; args: Expr[]; start: number; end: number }
  | { op: "not"; args: Expr[]; start: number; end: number }
  | { op: "in"; args: Expr[]; start: number; end: number }
  | { op: "isnull"; negate: boolean; args: Expr[]; start: number; end: number }
  | { op: "and" | "or" | "=" | "<>" | "<" | ">" | "<=" | ">=" | "like" | "+" | "-" | "||"; args: Expr[]; start: number; end: number };

interface Select {
  distinct: boolean;
  columns: { expr: Expr; name: string }[];
  table?: { name: string; start: number; end: number };
  where?: Expr;
  group: Expr[];
  having?: Expr;
  order: { expr: Expr; down: boolean }[];
  limit?: number;
  start: number;
  end: number;
}
export interface Query { parts: Select[]; /** For each UNION: was it UNION ALL? */ all: boolean[]; source: string; /** A comment after the last word: what somebody wrote and nobody reads. */ unread?: [number, number] | undefined }

const AGGREGATES = ["count", "sum", "min", "max", "avg"];
const RESERVED = new Set("select from where group by having order limit union all and or not like in between is null as distinct asc desc".split(" "));

export function parse(source: string, params: Cell[] = []): Query {
  const comments: [number, number][] = [];
  const tokens = tokenize(source, comments);
  let at = 0;
  let used = 0;
  const peek = () => tokens[at];
  const isWord = (word: string, token = peek()) => token?.type === "word" && token.value.toLowerCase() === word;
  const isMark = (mark: string) => peek()?.type === "mark" && peek()?.value === mark;
  const word = (value: string) => (isWord(value) ? (at++, true) : false);
  const mark = (value: string) => (isMark(value) ? (at++, true) : false);
  const near = () => {
    const token = peek();
    return token ? `near ${source.slice(token.start, token.start + 16)}` : "at the end";
  };
  const need = (ok: boolean, what: string) => {
    if (!ok) throw new SqlError(`Expected ${what} ${near()}`);
  };
  const endOf = () => tokens[at - 1]?.end ?? 0;

  function primary(): Expr {
    const token = peek();
    if (!token) throw new SqlError("The query ends too early");
    const { start, end } = token;
    if (token.type === "text") { at++; return { op: "value", value: token.value, start, end }; }
    if (token.type === "number") { at++; return { op: "value", value: Number(token.value), start, end }; }
    if (token.type === "param") {
      at++;
      const which = token.value === "?" ? used++ : Number(token.value) - 1;
      if (which >= params.length) throw new SqlError("There are more placeholders in the query than values");
      return { op: "value", value: params[which] as Cell, start, end, param: true };
    }
    if (mark("*")) return { op: "star", start, end };
    if (mark("-")) {
      const inner = primary();
      return { op: "-", args: [{ op: "value", value: 0, start, end: start }, inner], start, end: endOf() };
    }
    if (mark("(")) {
      const inner = expression();
      need(mark(")"), "a closing )");
      return inner;
    }
    if (token.type === "word") {
      const lower = token.value.toLowerCase();
      if (["null", "true", "false"].includes(lower)) {
        at++;
        return { op: "value", value: lower === "null" ? null : lower === "true", start, end };
      }
      need(!RESERVED.has(lower), "a value");
      at++;
      if (mark("(")) {
        const distinct = word("distinct");
        const args: Expr[] = [];
        if (!isMark(")")) do args.push(expression()); while (mark(","));
        need(mark(")"), "a closing )");
        return { op: "call", name: lower, distinct, args, start, end: endOf() };
      }
      return { op: "column", name: token.value.split(".").at(-1) as string, start, end };
    }
    throw new SqlError(`Didn't expect ${token.value} ${near()}`);
  }
  function sum(): Expr {
    let left = primary();
    while (isMark("+") || isMark("-") || isMark("||")) {
      const op = (tokens[at++] as Token).value as "+" | "-" | "||";
      const right = primary();
      left = { op, args: [left, right], start: left.start, end: right.end };
    }
    return left;
  }
  function comparison(): Expr {
    const left = sum();
    for (const op of ["<=", ">=", "<>", "!=", "=", "<", ">"] as const)
      if (mark(op)) {
        const right = sum();
        return { op: op === "!=" ? "<>" : op, args: [left, right], start: left.start, end: right.end };
      }
    if (word("is")) {
      const negate = word("not");
      need(word("null"), "null");
      return { op: "isnull", negate, args: [left], start: left.start, end: endOf() };
    }
    const negate = isWord("not") && (isWord("like", tokens[at + 1]) || isWord("in", tokens[at + 1]) || isWord("between", tokens[at + 1])) ? word("not") : false;
    let result: Expr | undefined;
    if (word("like")) {
      const right = sum();
      result = { op: "like", args: [left, right], start: left.start, end: right.end };
    } else if (word("between")) {
      const low = sum();
      need(word("and"), "AND");
      const high = sum();
      const side = (op: ">=" | "<=", value: Expr): Expr => ({ op, args: [left, value], start: left.start, end: value.end });
      result = { op: "and", args: [side(">=", low), side("<=", high)], start: left.start, end: high.end };
    } else if (word("in")) {
      need(mark("("), "(");
      const args = [left];
      do args.push(expression()); while (mark(","));
      need(mark(")"), "a closing )");
      result = { op: "in", args, start: left.start, end: endOf() };
    }
    if (!result) return left;
    return negate ? { op: "not", args: [result], start: left.start, end: result.end } : result;
  }
  function negation(): Expr {
    const start = peek()?.start ?? 0;
    if (word("not")) {
      const inner = negation();
      return { op: "not", args: [inner], start, end: inner.end };
    }
    return comparison();
  }
  function conjunction(): Expr {
    let left = negation();
    while (word("and")) {
      const right = negation();
      left = { op: "and", args: [left, right], start: left.start, end: right.end };
    }
    return left;
  }
  function expression(): Expr {
    let left = conjunction();
    while (word("or")) {
      const right = conjunction();
      left = { op: "or", args: [left, right], start: left.start, end: right.end };
    }
    return left;
  }
  function select(): Select {
    const start = peek()?.start ?? 0;
    need(word("select"), "SELECT");
    const distinct = word("distinct");
    const part: Select = { distinct, columns: [], group: [], order: [], start, end: start };
    do {
      const expr = expression();
      let name = source.slice(expr.start, expr.end);
      if (word("as")) name = (tokens[at++] as Token | undefined)?.value ?? name;
      part.columns.push({ expr, name });
    } while (mark(","));
    if (word("from")) {
      const token = peek();
      need(token?.type === "word", "the name of a table");
      at++;
      if (isMark(",") || ["join", "inner", "left", "right", "cross"].some((name) => isWord(name))) throw new SqlError("This database has no JOIN. Ask one table at a time, and put what you find into the next question");
      part.table = { name: (token as Token).value, start: (token as Token).start, end: (token as Token).end };
    }
    if (word("where")) part.where = expression();
    if (word("group")) {
      need(word("by"), "BY");
      do part.group.push(expression()); while (mark(","));
    }
    if (word("having")) part.having = expression();
    if (word("order")) {
      need(word("by"), "BY");
      do {
        const expr = expression();
        const down = word("desc");
        if (!down) word("asc");
        part.order.push({ expr, down });
      } while (mark(","));
    }
    if (word("limit")) {
      const token = tokens[at++];
      need(token?.type === "number", "a number");
      part.limit = Number(token?.value);
    }
    part.end = endOf();
    return part;
  }

  const parts = [select()];
  const all: boolean[] = [];
  while (word("union")) { all.push(word("all")); parts.push(select()); }
  mark(";");
  if (peek()) throw new SqlError(isWord("drop") || isWord("delete") || isWord("update") || isWord("insert") || isWord("select")
    ? "This connection runs one statement at a time" : `Didn't expect this ${near()}`);
  return { parts, all, source, unread: comments.find(([start]) => start >= endOf()) };
}

const text = (value: Cell) => (value === null ? "" : String(value));
function same(a: Cell, b: Cell) {
  if (a === null || b === null) return false;
  return typeof a === typeof b ? a === b : text(a) === text(b);
}
function order(a: Cell, b: Cell) {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return text(a) < text(b) ? -1 : 1;
}
const truthy = (value: Cell) => value === true || (typeof value === "number" && value !== 0);

function evaluate(expr: Expr, rows: Row[]): Cell {
  const row = rows[0] ?? {};
  switch (expr.op) {
    case "value": return expr.value;
    case "star": throw new SqlError("* only works alone or in count(*)");
    case "column": {
      const key = Object.keys(row).find((name) => name.toLowerCase() === expr.name.toLowerCase());
      if (key === undefined) {
        if (rows.length === 0) return null;
        throw new SqlError(`There is no column ${expr.name}`);
      }
      return row[key] as Cell;
    }
    case "call": {
      const [first] = expr.args;
      if (AGGREGATES.includes(expr.name)) {
        if (expr.name === "count" && (!first || first.op === "star")) return rows.length;
        if (!first) throw new SqlError(`${expr.name}() needs a column`);
        let values = rows.map((one) => evaluate(first, [one])).filter((value) => value !== null);
        if (expr.distinct) values = [...new Set(values)];
        if (expr.name === "count") return values.length;
        if (values.length === 0) return null;
        if (expr.name === "min") return values.reduce((a, b) => (order(a, b) <= 0 ? a : b));
        if (expr.name === "max") return values.reduce((a, b) => (order(a, b) >= 0 ? a : b));
        const total = values.reduce<number>((all, value) => all + Number(value), 0);
        return expr.name === "avg" ? total / values.length : total;
      }
      const args = expr.args.map((arg) => evaluate(arg, rows));
      if (expr.name === "lower") return text(args[0] ?? null).toLowerCase();
      if (expr.name === "upper") return text(args[0] ?? null).toUpperCase();
      if (expr.name === "length") return text(args[0] ?? null).length;
      if (expr.name === "substr") return text(args[0] ?? null).substr(Number(args[1]) - 1, args[2] === undefined ? undefined : Number(args[2]));
      throw new SqlError(`There is no function ${expr.name}()`);
    }
    case "not": return !truthy(evaluate(expr.args[0] as Expr, rows));
    case "in": {
      const [value, ...list] = expr.args.map((arg) => evaluate(arg, rows));
      return list.some((item) => same(value as Cell, item));
    }
    case "isnull": return (evaluate(expr.args[0] as Expr, rows) === null) !== expr.negate;
    case "and": return truthy(evaluate(expr.args[0] as Expr, rows)) && truthy(evaluate(expr.args[1] as Expr, rows));
    case "or": return truthy(evaluate(expr.args[0] as Expr, rows)) || truthy(evaluate(expr.args[1] as Expr, rows));
  }
  const a = evaluate(expr.args[0] as Expr, rows);
  const b = evaluate(expr.args[1] as Expr, rows);
  switch (expr.op) {
    case "=": return same(a, b);
    case "<>": return a !== null && b !== null && !same(a, b);
    case "<": return a !== null && b !== null && order(a, b) < 0;
    case ">": return a !== null && b !== null && order(a, b) > 0;
    case "<=": return a !== null && b !== null && order(a, b) <= 0;
    case ">=": return a !== null && b !== null && order(a, b) >= 0;
    case "+": return Number(a) + Number(b);
    case "-": return Number(a) - Number(b);
    case "||": return text(a) + text(b);
    case "like": {
      const pattern = text(b).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("%", "[^]*").replaceAll("_", "[^]");
      return new RegExp(`^${pattern}$`, "i").test(text(a));
    }
  }
}

const aggregates = (expr: Expr): boolean =>
  (expr.op === "call" && AGGREGATES.includes(expr.name)) || ("args" in expr && expr.args.some(aggregates));

export interface Result { columns: string[]; rows: Cell[][] }

function once<T>(items: T[], cells: (item: T) => Cell[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => { const key = JSON.stringify(cells(item)); return !seen.has(key) && seen.add(key); });
}

function run(part: Select, tables: Tables): Result {
  let rows: Row[] = [{}];
  if (part.table) {
    const name = Object.keys(tables).find((key) => key.toLowerCase() === part.table?.name.toLowerCase());
    if (!name) throw new SqlError(`There is no table ${part.table.name}`);
    rows = tables[name] as Row[];
  }
  if (part.where) {
    const where = part.where;
    rows = rows.filter((row) => truthy(evaluate(where, [row])));
  }
  let groups: Row[][] = rows.map((row) => [row]);
  if (part.group.length > 0) {
    const byKey = new Map<string, Row[]>();
    for (const row of rows) {
      const key = JSON.stringify(part.group.map((expr) => evaluate(expr, [row])));
      byKey.set(key, [...(byKey.get(key) ?? []), row]);
    }
    groups = [...byKey.values()];
  } else if (part.columns.some((column) => aggregates(column.expr))) groups = [rows];
  if (part.having) {
    const having = part.having;
    groups = groups.filter((group) => truthy(evaluate(having, group)));
  }
  const all = part.table ? Object.keys((tables[part.table.name] ?? rows)[0] ?? {}) : [];
  const columns = part.columns.flatMap((column) => (column.expr.op === "star" ? all : [column.name]));
  let out = groups.map((group) => ({
    group,
    cells: part.columns.flatMap((column) =>
      column.expr.op === "star" ? all.map((name) => group[0]?.[name] ?? null) : [evaluate(column.expr, group)]),
  }));
  if (part.order.length > 0)
    out.sort((a, b) => {
      for (const { expr, down } of part.order) {
        const alias = expr.op === "column" ? columns.indexOf(expr.name) : expr.op === "value" ? Number(expr.value) - 1 : -1;
        const [x, y] = alias >= 0 ? [a.cells[alias], b.cells[alias]] : [evaluate(expr, a.group), evaluate(expr, b.group)];
        const by = order(x as Cell, y as Cell);
        if (by !== 0) return down ? -by : by;
      }
      return 0;
    });
  if (part.distinct) out = once(out, (row) => row.cells);
  if (part.limit !== undefined) out = out.slice(0, part.limit);
  return { columns, rows: out.map((row) => row.cells) };
}

export function execute(query: Query, tables: Tables): Result {
  const [first, ...rest] = query.parts.map((part) => run(part, tables));
  const result = first as Result;
  for (const [i, next] of rest.entries()) {
    if (next.columns.length !== result.columns.length)
      throw new SqlError(`Both sides of a UNION need the same number of columns: ${result.columns.length} and ${next.columns.length}`);
    result.rows.push(...next.rows);
    if (!query.all[i]) result.rows = once(result.rows, (row) => row);
  }
  return result;
}

/** The query as the database understood it. */
export function tree(query: Query): TreeNode {
  const { source } = query;
  const show = (expr: Expr): TreeNode => {
    const { start, end } = expr;
    if (expr.op === "value") {
      const label = expr.param ? `a value: ${JSON.stringify(expr.value)}` : typeof expr.value === "string" ? `the text '${expr.value}'` : `${expr.value}`;
      return { label, start, end, children: [] };
    }
    if (expr.op === "column") return { label: `column ${expr.name}`, start, end, children: [] };
    if (expr.op === "star") return { label: "every column", start, end, children: [] };
    if (expr.op === "call") return { label: `${expr.name}()`, start, end, children: expr.args.map(show) };
    const names: Record<string, string> = { and: "both", or: "either", not: "not", in: "is one of", isnull: "is null", "=": "equal", "<>": "different" };
    // An operator belongs to whoever wrote the text between its two sides.
    const [left, right] = expr.args;
    const between = left && right ? { start: left.end, end: right.start } : { start, end };
    return { label: names[expr.op] ?? expr.op, ...between, children: expr.args.map(show) };
  };
  const selects = query.parts.map((part): TreeNode => ({
    label: `select ${part.columns.map((column) => source.slice(column.expr.start, column.expr.end)).join(", ")}`,
    start: part.start,
    end: part.columns.at(-1)?.expr.end ?? part.end,
    children: [
      ...(part.table ? [{ label: `from ${part.table.name}`, start: part.table.start, end: part.table.end, children: [] }] : []),
      ...(part.where ? [{ label: "where", start: part.where.start, end: part.where.start, children: [show(part.where)] }] : []),
    ],
  }));
  const rest = query.unread ? source.slice(...query.unread).replace(/^--\s*/, "").trim() : "";
  if (query.unread && rest !== "") selects.at(-1)?.children.push({ label: rest, start: query.unread[0], end: query.unread[1], children: [], unread: true });
  return selects.length === 1 ? (selects[0] as TreeNode)
    : { label: "union: rows of all", start: selects[0]?.end ?? 0, end: selects[1]?.start ?? 0, children: selects };
}

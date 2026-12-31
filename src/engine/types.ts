/** The nine beliefs. Every lab, breach, drill and known exploited vulnerability hangs on one of them. */
export type BeliefId =
  | "data" | "identity" | "permission" | "inside" | "timing" | "secrecy" | "supply" | "size" | "notice";

/** One thing the system did. The interface draws each kind in its own way. */
export type Step =
  /** `unread` is the part of the text that the system skipped, such as a comment. */
  | { kind: "text"; title: string; text: string; unread?: [number, number]; note?: string }
  | { kind: "tree"; title: string; source: string; tree: TreeNode; note?: string }
  | { kind: "rows"; title: string; columns: string[]; rows: Cell[][]; note?: string }
  | { kind: "hop"; title: string; from: string; to: string; text: string; note?: string }
  | { kind: "memory"; title: string; cells: MemoryCell[]; note?: string }
  | { kind: "lanes"; title: string; lanes: string[]; moves: { lane: number; text: string; state?: string | number }[]; /** The name of a column that shows `state`, shared by all lanes. */ state?: string; note?: string };

export type Cell = string | number | boolean | null;

/** `start` and `end` point into the source text, so that a node knows whose bytes it is made of. */
export interface TreeNode { label: string; start: number; end: number; children: TreeNode[]; /** Written, but never read by the system. */ unread?: boolean }

export interface MemoryCell { byte: number; region: string; written?: boolean; read?: boolean }

export interface Field {
  name: string;
  label: string;
  /** What is in the field at first. */
  value: string;
  kind?: "line" | "area" | "choice" | "order";
  options?: { value: string; label: string }[];
  /** False for something the system fills in, which is not under the attacker's control. */
  hostile?: boolean;
}

export type Input = Record<string, string>;

/** What came out of one attempt. */
export interface Play {
  steps: Step[];
  /** True when the attacker got what the goal asks for. */
  won: boolean;
  /** True when the code itself failed, so that the attempt says nothing about the attack. */
  broken?: boolean;
  /** One or two sentences: what happened, in words. */
  say: string;
}

export interface Case {
  name: string;
  /** `user`: something that has to keep working. `attack`: something that has to fail. */
  side: "user" | "attack";
  /** Not shown before the first check, so that a fix can't be fitted to the list. */
  hidden?: boolean;
  /** Undefined when all is well. Otherwise what went wrong, in one sentence. `restart` gives the same
   * code with an empty memory, as after a crash. */
  run(code: Code, restart: () => Code): string | undefined;
}

/** The learner's code, ready to be called. For `json` and `yaml` it is the parsed document. */
// biome-ignore lint/suspicious/noExplicitAny: this is code or a document that a learner wrote
export type Code = any;

export interface Lab {
  id: string;
  belief: BeliefId;
  title: string;
  /** The skill in a few words, as an engineer would search for it. */
  topic: string;
  minutes: number;
  /** Where we are and what the code is for. */
  scene: string;
  goal: string;
  fields: Field[];
  file: string;
  lang: "js" | "json" | "yaml";
  /** The names that the source has to define, for `js`. */
  entry: string[];
  source: string;
  /** What the code may call: a signature and what it does. */
  tools: [string, string][];
  play(code: Code, input: Input): Play;
  cases: Case[];
  hints: { attack: string[]; fix: string[] };
  /** An input that reaches the goal. The tests use it, and it is shown to people who give up. */
  exploit: Input;
  solution: string;
  why: {
    /** What the code believed, and why that was false. */
    cause: string;
    /** What repairs it, and why that holds. */
    cure: string;
    /** Repairs that look right and are not. */
    traps: string[];
    /** The same mistake in other places. */
    elsewhere: string[];
    more: { title: string; url: string }[];
  };
  question: { ask: string; options: string[]; answer: number; because: string };
}

export interface CaseResult { name: string; side: "user" | "attack"; hidden: boolean; problem?: string }
export interface Verdict { ok: boolean; error?: string; results: CaseResult[] }

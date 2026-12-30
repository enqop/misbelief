import { Fragment } from "react";
import { hostileMask, split } from "../engine/taint.ts";

/** Running text with `code` in it. */
export function Prose({ children }: { children: string }) {
  return children.split(/(`[^`]+`)/).map((part, i) =>
    part.startsWith("`") && part.length > 2
      ? <code key={i} className="code-text rounded bg-muted px-1.5 py-0.5">{part.slice(1, -1)}</code>
      : <Fragment key={i}>{part}</Fragment>);
}

/** Text in which the attacker's bytes are marked. */
export function Marked({ text, inputs }: { text: string; inputs: string[] }) {
  return split(text, hostileMask(text, inputs)).map((piece, i) =>
    piece.hostile ? <mark key={i} className="hostile">{piece.text}</mark> : <Fragment key={i}>{piece.text}</Fragment>);
}

/** The logo: a single quote. It is where data ends and instructions begin. */
export function Mark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="18" className="fill-primary" />
      <path d="M21 12h22l-6 30h-10z" className="fill-primary-foreground" />
    </svg>
  );
}

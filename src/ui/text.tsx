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
export function Marked({ text, inputs, unread }: { text: string; inputs: string[]; unread?: [number, number] | undefined }) {
  const mask = hostileMask(text, inputs);
  const show = (from: number, to: number) => split(text.slice(from, to), mask.slice(from, to)).map((piece, i) =>
    piece.hostile ? <mark key={from + i} className="hostile"><span className="sr-only">[you wrote: </span>{piece.text}<span className="sr-only">]</span></mark> : <Fragment key={from + i}>{piece.text}</Fragment>);
  if (!unread) return show(0, text.length);
  return <>{show(0, unread[0])}<del className="unread"><span className="sr-only">[never read: </span>{show(...unread)}<span className="sr-only">]</span></del>{show(unread[1], text.length)}</>;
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

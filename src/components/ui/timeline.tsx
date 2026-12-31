import type * as React from "react";
import { cn } from "../lib/cn";
import type { Tone } from "./badge";

const marks: Record<Tone, string> = {
  neutral: "bg-muted-foreground",
  signal: "bg-signal ring-2 ring-foreground",
  success: "bg-success",
  warning: "bg-warning",
  info: "bg-info",
  destructive: "bg-destructive",
};

export interface TimelineItem {
  /** When it happened, as it should be read: "02:48" or "3 Mar". */
  time: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** `signal` is for the latest entry of something still going on. @default "neutral" */
  tone?: Tone;
}

export interface TimelineProps extends Omit<React.ComponentProps<"ol">, "children"> {
  items: TimelineItem[];
}

/**
 * What happened, in order, with the time of each event.
 *
 * **Use** for incidents, audit logs and activity. Newest first or oldest first, but the same
 * everywhere in the app.
 */
export function Timeline({ items, className, ...props }: TimelineProps) {
  return (
    <ol className={cn("flex flex-col", className)} {...props}>
      {items.map((item, index) => (
        <li
          // biome-ignore lint/suspicious/noArrayIndexKey: entries are only ever added at one end
          key={index}
          className="group grid grid-cols-[auto_0.75rem_1fr] gap-x-3"
        >
          <span className="type-caption min-w-11 pt-px font-mono text-muted-foreground tabular-nums">
            {item.time}
          </span>
          <span aria-hidden className="flex flex-col items-center">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", marks[item.tone ?? "neutral"])} />
            <span className="mt-1.5 w-px flex-1 bg-separator group-last:hidden" />
          </span>
          <div className="min-w-0 pb-5 group-last:pb-0">
            <p className="type-small font-medium">{item.title}</p>
            {item.description && (
              <div className="type-small mt-0.5 text-muted-foreground">{item.description}</div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

"use client";

import { Check } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";
import { useLink } from "./provider";

export interface StepsProps extends Omit<React.ComponentProps<"nav">, "children"> {
  /** The steps in order. With `href`, finished steps can be visited again. */
  items: { label: string; href?: string }[];
  /** The position of the current step, counted from 0. */
  current: number;
  /** `bar` is a thin row for the top of a lesson. `list` names every step. @default "list" */
  variant?: "bar" | "list";
  /** What the steps lead through. @default "Progress" */
  label?: string;
}

/**
 * How far along someone is in a sequence with a known number of steps.
 *
 * **Use** `list` for a setup or a checkout with three to six steps, and `bar` for lessons and
 * longer sequences, where only the position matters.
 *
 * **Avoid** it when the order is free: use `Tabs`.
 */
export function Steps({
  items,
  current,
  variant = "list",
  label = "Progress",
  className,
  ...props
}: StepsProps) {
  const Link = useLink();
  const bar = variant === "bar";
  return (
    <nav aria-label={label} className={className} {...props}>
      <ol className={cn("flex", bar ? "items-center gap-1" : "flex-wrap items-center gap-x-6 gap-y-2")}>
        {items.map((item, index) => {
          const state = index < current ? "done" : index === current ? "current" : "ahead";
          const text = `${item.label}${state === "done" ? ", done" : ""}`;
          const mark = bar ? (
            <span
              className={cn(
                "block h-(--gauge-height) w-full rounded-(--gauge-radius) transition-colors duration-(--duration-base)",
                state === "done" && "bg-foreground/45 group-hover/step:bg-foreground",
                state === "current" && "h-[calc(var(--gauge-height)*1.4)] bg-signal",
                state === "ahead" && "bg-foreground/15",
              )}
            >
              <span className="sr-only">{text}</span>
            </span>
          ) : (
            <span
              className={cn(
                "type-small flex items-center gap-2.5",
                state === "current" ? "font-medium" : "text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "type-caption flex h-6 min-w-7 items-center justify-center rounded-[min(var(--control-radius),0.4375rem)] px-1.5 font-medium [&_svg]:size-3.5",
                  state === "done" && "bg-foreground text-background",
                  state === "current" && "hold",
                  state === "ahead" && "bg-muted",
                )}
              >
                {state === "done" ? <Check className="stroke-3" /> : index + 1}
              </span>
              {item.label}
              {state === "done" && <span className="sr-only">, done</span>}
            </span>
          );
          return (
            <li
              key={item.label}
              aria-current={state === "current" ? "step" : undefined}
              className={cn(bar && "flex h-6 min-w-1.5 flex-1 items-center")}
            >
              {item.href && state === "done" ? (
                <Link
                  href={item.href}
                  className={cn(
                    "group/step rounded-sm hover:text-foreground",
                    bar && "flex h-full w-full items-center",
                  )}
                >
                  {mark}
                </Link>
              ) : (
                mark
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

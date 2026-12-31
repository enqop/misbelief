import type * as React from "react";
import { cn } from "../lib/cn";

export interface DescriptionListProps extends Omit<React.ComponentProps<"dl">, "children"> {
  items: { term: React.ReactNode; description: React.ReactNode }[];
  /** `rows` puts term and value on one line, `stacked` puts the value under its term. @default "rows" */
  layout?: "rows" | "stacked";
}

/**
 * The facts about one thing: names on one side, values on the other.
 *
 * **Use** for details of a single record. For many records with the same facts use `Table`.
 */
export function DescriptionList({ items, layout = "rows", className, ...props }: DescriptionListProps) {
  const rows = layout === "rows";
  return (
    <dl
      className={cn(
        rows
          ? "divide-y divide-separator"
          : "grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-x-8 gap-y-5",
        className,
      )}
      {...props}
    >
      {items.map((item, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: the list is static and terms can be elements
          key={index}
          className={cn(rows && "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-2.5")}
        >
          <dt className="type-small text-muted-foreground">{item.term}</dt>
          <dd className={cn("type-small min-w-0 font-medium", !rows && "mt-0.5 text-ui")}>
            {item.description}
          </dd>
        </div>
      ))}
    </dl>
  );
}

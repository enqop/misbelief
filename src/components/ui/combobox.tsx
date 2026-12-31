"use client";

import { Combobox as Base } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown, X } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { controlBox, itemRow, popupBox } from "../lib/styles";
import type { Option } from "./select";

interface ComboboxShared {
  /** The choices: `[{ value, label, description?, icon? }]`. */
  items: readonly Option[];
  /** @default "Search" */
  placeholder?: string;
  /** Shown when nothing matches. @default "No matches" */
  emptyText?: React.ReactNode;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  /** Only needed outside a `Field`. */
  "aria-label"?: string;
  className?: string;
}

export interface ComboboxProps extends ComboboxShared {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
}

export interface MultiComboboxProps extends ComboboxShared {
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
}

const iconButton =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-4";

function useItems(items: readonly Option[]) {
  return React.useMemo(
    () =>
      Base.createItems([...items], {
        getValue: (item: Option) => item.value,
        getLabel: (item: Option) => item.label,
      }),
    [items],
  );
}

function Popup({ emptyText }: { emptyText: React.ReactNode }) {
  const container = usePortalContainer();
  return (
    <Base.Portal container={container}>
      <Base.Positioner sideOffset={6} className="z-60 outline-none">
        <Base.Popup className={cn(popupBox, "w-(--anchor-width) max-w-(--available-width)")}>
          <Base.Empty className="type-small px-4 py-5 text-center text-muted-foreground empty:hidden">
            {emptyText}
          </Base.Empty>
          <Base.List className="max-h-[min(var(--available-height),20rem)] overflow-y-auto overscroll-contain p-1.5 data-empty:hidden">
            {(item: Option) => (
              <Base.Item
                key={item.value}
                value={item.value}
                disabled={item.disabled}
                className={cn(itemRow, "pe-9 data-selected:font-medium")}
              >
                {item.icon}
                <span className="min-w-0">
                  {item.label}
                  {item.description && (
                    <span className="type-caption block font-normal text-muted-foreground">
                      {item.description}
                    </span>
                  )}
                </span>
                <Base.ItemIndicator className="absolute end-2.5">
                  <Check />
                </Base.ItemIndicator>
              </Base.Item>
            )}
          </Base.List>
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  );
}

/**
 * One choice from a long list, found by typing.
 *
 * **Use** inside `Field`, for more than fifteen choices: countries, repositories, people.
 *
 * **Avoid** it for short lists: use `Select`. For several choices use `MultiCombobox`. To run
 * commands use `CommandPalette`.
 */
export function Combobox({
  items,
  placeholder = "Search",
  emptyText = "No matches",
  value,
  defaultValue,
  onValueChange,
  className,
  "aria-label": ariaLabel,
  ...props
}: ComboboxProps) {
  return (
    <Base.Root
      items={useItems(items)}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(next as string | null)}
      {...props}
    >
      <Base.InputGroup className="relative w-full">
        <Base.Input
          aria-label={ariaLabel}
          placeholder={placeholder}
          className={cn(controlBox, "ps-3.5 pe-18", className)}
        />
        <span className="absolute inset-y-0 end-1.5 flex items-center">
          <Base.Clear aria-label="Clear" className={iconButton}>
            <X />
          </Base.Clear>
          <Base.Trigger aria-label="Show all" className={iconButton}>
            <ChevronsUpDown />
          </Base.Trigger>
        </span>
      </Base.InputGroup>
      <Popup emptyText={emptyText} />
    </Base.Root>
  );
}

/**
 * Several choices from a long list. Each one becomes a chip that can be removed.
 *
 * **Use** inside `Field`, for labels, people and recipients.
 *
 * **Avoid** it for fewer than about eight choices: `CheckboxGroup` shows them all at once.
 */
export function MultiCombobox({
  items,
  placeholder = "Search",
  emptyText = "No matches",
  value,
  defaultValue,
  onValueChange,
  className,
  "aria-label": ariaLabel,
  ...props
}: MultiComboboxProps) {
  const labels = new Map(items.map((item) => [item.value, item.label]));
  return (
    <Base.Root
      multiple
      items={useItems(items)}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(next as string[])}
      {...props}
    >
      <Base.InputGroup
        className={cn(
          controlBox,
          "flex h-auto min-h-(--control-height) items-center rounded-field py-1 ps-1.5 pe-1.5 focus-within:outline-2 focus-within:outline-ring focus-within:outline-offset-2 focus-within:ring-2 focus-within:ring-signal",
          className,
        )}
      >
        <Base.Chips className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          <Base.Value>
            {(chosen: string[]) => (
              <>
                {chosen.map((id) => (
                  <Base.Chip
                    key={id}
                    aria-label={labels.get(id)}
                    className="type-small flex h-7 cursor-default items-center gap-0.5 rounded-[min(var(--control-radius),0.5rem)] bg-secondary ps-2.5 pe-0.5 text-secondary-foreground outline-none data-highlighted:bg-signal data-highlighted:text-signal-foreground"
                  >
                    {labels.get(id)}
                    <Base.ChipRemove
                      aria-label={`Remove ${labels.get(id)}`}
                      className="inline-flex size-6 items-center justify-center rounded-sm hover:bg-foreground/10 [&_svg]:size-3.5"
                    >
                      <X />
                    </Base.ChipRemove>
                  </Base.Chip>
                ))}
                <Base.Input
                  aria-label={ariaLabel}
                  placeholder={chosen.length ? undefined : placeholder}
                  className="h-7 min-w-20 flex-1 bg-transparent px-2 shadow-none! outline-none placeholder:text-muted-foreground"
                />
              </>
            )}
          </Base.Value>
        </Base.Chips>
        <Base.Trigger aria-label="Show all" className={cn(iconButton, "self-start")}>
          <ChevronsUpDown />
        </Base.Trigger>
      </Base.InputGroup>
      <Popup emptyText={emptyText} />
    </Base.Root>
  );
}

"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { Dialog } from "@base-ui/react/dialog";
import { Search } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { backdrop, itemRow } from "../lib/styles";
import { Kbd } from "./kbd";

export interface CommandItem {
  label: string;
  icon?: React.ReactNode;
  /** Set at the end of the row in a quieter colour: a path, a project. */
  hint?: string;
  shortcut?: string;
  /** Other words people may type for it. */
  keywords?: string[];
  onSelect: () => void;
}

export interface CommandGroup {
  label: string;
  items: CommandItem[];
}

export interface CommandPaletteProps {
  groups: CommandGroup[];
  /** Leave it out and the palette opens by itself with `hotkey`. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The key that opens it together with ⌘ or Ctrl. `null` turns it off. @default "k" */
  hotkey?: string | null;
  /** @default "Search or jump to" */
  placeholder?: string;
  /** @default "Nothing matches" */
  emptyText?: string;
}

/**
 * Every page and action of the app, found by typing. Opens with ⌘K or Ctrl K.
 *
 * ```tsx
 * <CommandPalette
 *   groups={[{ label: "Pages", items: [{ label: "Deploys", icon: <Rocket />, onSelect: () => router.push("/deploys") }] }]}
 * />
 * ```
 *
 * **Use** in apps people open every day. Add `keywords` for the words your users say instead of
 * yours. Everything in it has to be reachable without it too.
 */
export function CommandPalette({
  groups,
  open,
  onOpenChange,
  hotkey = "k",
  placeholder = "Search or jump to",
  emptyText = "Nothing matches",
}: CommandPaletteProps) {
  const container = usePortalContainer();
  const [ownOpen, setOwnOpen] = React.useState(false);
  const shown = open ?? ownOpen;

  const change = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  const toggle = React.useEffectEvent(() => change(!shown));

  React.useEffect(() => {
    if (!hotkey) return;
    const listen = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === hotkey) {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [hotkey]);

  return (
    <Dialog.Root open={shown} onOpenChange={change}>
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup
          aria-label="Command palette"
          className="surface fixed inset-x-3 top-[max(0.75rem,14dvh)] z-50 mx-auto flex max-h-[min(30rem,72dvh)] max-w-150 flex-col overflow-hidden frosted bg-popover shadow-overlay outline-none transition-[opacity,translate] duration-(--duration-base) ease-(--ease-move) data-ending-style:opacity-0 data-starting-style:-translate-y-2 data-starting-style:opacity-0"
        >
          <Autocomplete.Root
            inline
            open
            items={groups}
            autoHighlight="always"
            keepHighlight
            itemToStringValue={(item: CommandItem) => [item.label, ...(item.keywords ?? [])].join(" ")}
          >
            <div className="flex h-14 shrink-0 items-center gap-3 border-separator border-b px-4.5">
              <Search aria-hidden className="size-4.5 shrink-0 text-muted-foreground" />
              <Autocomplete.Input
                aria-label={placeholder}
                placeholder={placeholder}
                className="h-full min-w-0 flex-1 bg-transparent text-base shadow-none! outline-none placeholder:text-muted-foreground"
              />
              <Kbd keys="esc" />
            </div>
            <Autocomplete.Empty className="type-small px-6 py-10 text-center text-muted-foreground empty:hidden">
              {emptyText}
            </Autocomplete.Empty>
            <Autocomplete.List className="min-h-0 flex-1 scroll-py-2 overflow-y-auto overscroll-contain p-2 data-empty:hidden">
              {(group: CommandGroup) => (
                <Autocomplete.Group key={group.label} items={group.items} className="not-first:mt-2">
                  <Autocomplete.GroupLabel className="type-caption px-2.5 pt-1.5 pb-1 text-muted-foreground">
                    {group.label}
                  </Autocomplete.GroupLabel>
                  <Autocomplete.Collection>
                    {(item: CommandItem) => (
                      <Autocomplete.Item
                        key={item.label}
                        value={item}
                        onClick={() => {
                          change(false);
                          item.onSelect();
                        }}
                        className={cn(itemRow, "group/item min-h-10 data-highlighted:hold")}
                      >
                        {item.icon}
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.hint && (
                          <span className="type-caption shrink-0 text-muted-foreground group-data-highlighted/item:text-inherit">
                            {item.hint}
                          </span>
                        )}
                        {item.shortcut && (
                          <Kbd
                            keys={item.shortcut}
                            className="border-transparent bg-transparent px-0 text-inherit opacity-70"
                          />
                        )}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.Collection>
                </Autocomplete.Group>
              )}
            </Autocomplete.List>
          </Autocomplete.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

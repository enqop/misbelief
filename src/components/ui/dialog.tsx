"use client";

import { Dialog as Base } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { backdrop } from "../lib/styles";
import { IconButton } from "./icon-button";

export interface DialogProps extends Base.Root.Props {
  /** Whether it is open, when you control it. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * A task or a question on top of the page, which waits until it is answered or closed.
 *
 * ```tsx
 * <Dialog>
 *   <DialogTrigger render={<Button>New project</Button>} />
 *   <DialogContent title="New project" description="You can rename it later.">
 *     <Field label="Name"><Input name="name" /></Field>
 *     <DialogFooter>
 *       <DialogClose render={<Button variant="outline">Cancel</Button>} />
 *       <Button>Create project</Button>
 *     </DialogFooter>
 *   </DialogContent>
 * </Dialog>
 * ```
 *
 * **Use** for one short task that belongs to the page behind it. Control it with `open` and
 * `onOpenChange` when saving should close it.
 *
 * **Avoid** it to ask "are you sure": use `AlertDialog`. For details beside a list use `Sheet`.
 * A long form deserves a page of its own.
 */
export function Dialog(props: DialogProps) {
  return <Base.Root {...props} />;
}

/** Opens the dialog. Pass the button as `render`. */
export function DialogTrigger(props: Base.Trigger.Props) {
  return <Base.Trigger {...props} />;
}

/** Closes the dialog. Pass the button as `render`. */
export function DialogClose(props: Base.Close.Props) {
  return <Base.Close {...props} />;
}

export interface DialogContentProps extends Omit<Base.Popup.Props, "className" | "title"> {
  /** The dialog's heading and its name for screen readers. */
  title: React.ReactNode;
  description?: React.ReactNode;
  /** @default "default" */
  size?: "sm" | "default" | "lg";
  className?: string;
}

const widths = { sm: "max-w-100", default: "max-w-130", lg: "max-w-200" };

/** The panel. It holds the content and, at the end, a `DialogFooter`. */
export function DialogContent({
  title,
  description,
  size = "default",
  className,
  children,
  ...props
}: DialogContentProps) {
  const container = usePortalContainer();
  return (
    <Base.Portal container={container}>
      <Base.Backdrop className={backdrop} />
      <Base.Viewport className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto p-3 sm:items-center sm:p-6">
        <Base.Popup
          className={cn(
            "surface relative flex max-h-full w-full flex-col overflow-y-auto frosted bg-popover shadow-overlay outline-none transition-[opacity,translate,scale] duration-(--duration-slow) ease-(--ease-move) data-ending-style:translate-y-2 data-ending-style:opacity-0 data-ending-style:duration-(--duration-base) data-starting-style:translate-y-6 data-starting-style:opacity-0 data-nested-dialog-open:scale-[0.97]",
            widths[size],
            className,
          )}
          {...props}
        >
          <div className="flex items-start gap-4 px-6 pt-6">
            <div className="min-w-0 flex-1">
              <Base.Title className="type-heading">{title}</Base.Title>
              {description && (
                <Base.Description className="type-small mt-1.5 text-muted-foreground">
                  {description}
                </Base.Description>
              )}
            </div>
            <Base.Close
              render={
                <IconButton label="Close" icon={<X />} size="sm" tooltip={false} className="-me-2 -mt-1" />
              }
            />
          </div>
          <div className="flex flex-col gap-5 px-6 pt-5 pb-6">{children}</div>
        </Base.Popup>
      </Base.Viewport>
    </Base.Portal>
  );
}

/** The actions at the end. The main one comes last and sits at the edge. */
export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

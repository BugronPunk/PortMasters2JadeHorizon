"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon } from "lucide-react";

import { Mark } from "@/components/portmasters/Picto";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n";

/**
 * Every window in the app has the same three parts: a header with the title,
 * a body that scrolls, and an optional footer for the actions. Only the body
 * scrolls, so the title, the close button and the actions stay in reach on a
 * phone held sideways, whatever the content is.
 *
 * <Dialog open={open} onOpenChange={setOpen}>
 * <DialogContent size="lg">
 * <DialogHeader icon={<Ship />}>
 * <DialogTitle>…</DialogTitle>
 * <DialogDescription>…</DialogDescription>
 * </DialogHeader>
 * <DialogBody>…</DialogBody>
 * <DialogFooter>…</DialogFooter>
 * </DialogContent>
 * </Dialog>
 *
 * The sizes and the paddings live in styles/dialogs.css.
 */
function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogContent({
  className,
  children,
  size = "md",
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  size?: "sm" | "md" | "lg" | "xl";
  showCloseButton?: boolean;
}) {
  const { locale } = useLocale();
  // The game opens its windows from state and not from a Radix trigger, so
  // the window itself remembers which button had the focus and hands it back.
  const opener = React.useRef<Element | null>(null);
  return (
    <DialogPrimitive.Portal data-slot="dialog-portal">
      <DialogPrimitive.Overlay
        data-slot="dialog-overlay"
        className="pm-dialog-overlay data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
      />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        data-size={size}
        onOpenAutoFocus={(e) => {
          opener.current = document.activeElement;
          // On a touch screen, focusing the first field would raise the
          // keyboard over the window before anyone has read it.
          if (!window.matchMedia("(pointer: coarse)").matches) return;
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={(e) => {
          if (!(opener.current instanceof HTMLElement)) return;
          e.preventDefault();
          opener.current.focus({ preventScroll: true });
        }}
        className={cn(
          "pm-dialog duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="pm-dialog-close"
          >
            <XIcon />
            <span className="sr-only">
              {locale === "zh" ? "关闭" : "Close"}
            </span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogHeader({
  className,
  icon,
  children,
  ...props
}: React.ComponentProps<"div"> & { icon?: React.ReactNode }) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("pm-dialog-header", className)}
      {...props}
    >
      {icon && (
        <span className="pm-icon" aria-hidden>
          <Mark of={icon} />
        </span>
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn("pm-dialog-body pm-scroll", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("pm-dialog-footer", className)}
      {...props}
    />
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "pm-serif pm-wrap text-xl font-semibold text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("pm-wrap mt-0.5 text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
};

"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

import { cn } from "@/lib/utils";

// Radix opens a tooltip for a mouse or for keyboard focus and ignores touch,
// which left every explanation in the game out of reach on a phone or a
// tablet. This context lets the trigger toggle its own tooltip on a tap.
const TapContext = React.createContext<{
  open: boolean;
  setOpen: (open: boolean) => void;
} | null>(null);

function TooltipProvider({
  delayDuration = 150,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  );
}

function Tooltip({
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  const [own, setOwn] = React.useState(defaultOpen);
  const open = controlled ?? own;
  const setOpen = React.useCallback(
    (next: boolean) => {
      setOwn(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );
  const tap = React.useMemo(() => ({ open, setOpen }), [open, setOpen]);
  // Radix closes a tooltip on the next move of the mouse, and a mouse that
  // has left the window makes none, so the card would stay up behind it.
  React.useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const page = document.documentElement;
    page.addEventListener("mouseleave", close);
    window.addEventListener("blur", close);
    return () => {
      page.removeEventListener("mouseleave", close);
      window.removeEventListener("blur", close);
    };
  }, [open, setOpen]);
  return (
    <TapContext.Provider value={tap}>
      <TooltipPrimitive.Root
        data-slot="tooltip"
        open={open}
        onOpenChange={setOpen}
        {...props}
      />
    </TapContext.Provider>
  );
}

function TooltipTrigger({
  onPointerDown,
  onClick,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  const tap = React.useContext(TapContext);
  // Null while a mouse is in use. For a finger, whether the tooltip was
  // already open when it came down: Radix closes it at that moment, so by
  // the time the click arrives the state alone can no longer tell.
  const wasOpen = React.useRef<boolean | null>(null);
  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      onPointerDown={(e) => {
        onPointerDown?.(e);
        wasOpen.current =
          e.pointerType === "mouse" ? null : (tap?.open ?? false);
      }}
      onClick={(e) => {
        onClick?.(e);
        if (wasOpen.current === null) return;
        // Keeps Radix from closing what this tap is about to open.
        e.preventDefault();
        tap?.setOpen(!wasOpen.current);
        wasOpen.current = null;
      }}
      {...props}
    />
  );
}

function TooltipContent({
  className,
  sideOffset = 6,
  collisionPadding = 8,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          "pm-scroll pm-wrap z-50 max-h-[min(24rem,var(--radix-tooltip-content-available-height))] max-w-[min(21rem,var(--radix-tooltip-content-available-width))] overflow-y-auto rounded-[var(--radius)] border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground shadow-[var(--shadow-3)] animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          className,
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };

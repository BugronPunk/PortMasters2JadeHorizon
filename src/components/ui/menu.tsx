"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A button that opens a small panel of further actions, for the controls a
 * narrow header has no room to show. The panel holds ordinary buttons and
 * closes on a choice, on Escape, on a press anywhere else, or once the
 * keyboard has moved on past it. The first two hand the focus back to the
 * button, so it is never lost with the panel that held it.
 */
function Menu({
  label,
  icon,
  className,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);
  const panelId = React.useId();

  function closeToButton() {
    root.current?.querySelector("button")?.focus();
    setOpen(false);
  }

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (root.current?.contains(document.activeElement))
        root.current.querySelector("button")?.focus();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className={cn("relative", className)}
      onBlur={(e) => {
        const next = e.relatedTarget;
        if (next && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <Button
        variant="ghost"
        size="icon"
        title={label}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {icon}
      </Button>
      {open && (
        <div
          id={panelId}
          className="pm-menu pm-scroll"
          onClick={(e) => {
            if ((e.target as Element).closest("button, a")) closeToButton();
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & { icon?: React.ReactNode }) {
  return (
    <button
      type="button"
      className={cn(
        "pm-pressable flex min-h-(--control-h) w-full items-center gap-2.5 rounded-[calc(var(--radius)-0.25rem)] px-2.5 text-left text-sm font-semibold hover:bg-primary/[0.08] disabled:cursor-not-allowed disabled:text-muted-foreground disabled:hover:bg-transparent [&_svg]:size-[1.2em] [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      {icon}
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

export { Menu, MenuItem };

import * as React from "react";

import { cn } from "@/lib/utils";

// The look every field shares, so a text input and a select in the same form
// line up and take focus the same way.
const fieldClass =
  "w-full min-w-0 rounded-(--radius-control) border border-input bg-[var(--paper-hi)] px-3.5 text-sm text-ellipsis text-foreground caret-primary outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(fieldClass, "h-(--control-h)", className)}
      // A page scrolled with the mouse over a focused number would change it.
      onWheel={type === "number" ? (e) => e.currentTarget.blur() : undefined}
      {...props}
    />
  );
}

export { Input, fieldClass };

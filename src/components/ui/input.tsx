import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-11 w-full min-w-0 rounded-xl border border-input bg-[oklch(0.995_0.005_90/0.86)] px-3.5 py-2 text-base text-foreground shadow-[0_1px_2px_oklch(0.3_0.04_80/0.04)] caret-primary transition-[border-color,box-shadow,background-color] outline-none placeholder:text-muted-foreground selection:bg-accent/40 selection:text-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-white/[0.06]",
        "focus-visible:border-ring/65 focus-visible:bg-card focus-visible:ring-[3px] focus-visible:ring-ring/25 dark:focus-visible:bg-white/[0.09]",
        "aria-invalid:border-destructive/60 aria-invalid:ring-[3px] aria-invalid:ring-destructive/20",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

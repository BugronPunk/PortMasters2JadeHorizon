import * as React from "react";

import { cn } from "@/lib/utils";

// The look every field shares, so a text input, a text area and a select in
// the same form line up and take focus the same way.
const fieldClass =
  "w-full min-w-0 rounded-[min(1.4rem,calc(var(--control-h)/2))] border border-input bg-[var(--paper-solid)] px-4 text-sm text-ellipsis text-foreground caret-primary outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/22 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(fieldClass, "h-(--control-h)", className)}
      {...props}
    />
  );
}

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        fieldClass,
        "block resize-y py-2 leading-normal",
        className,
      )}
      {...props}
    />
  );
}

export { Input, Textarea, fieldClass };

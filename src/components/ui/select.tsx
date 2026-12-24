import * as React from "react";
import { ChevronDown } from "lucide-react";

import { fieldClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// The browser's own select in the app's clothes. A phone opens its native
// picker for it, which beats any list drawn inside a 390px tall screen.
function Select({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <span className={cn("relative block min-w-0", className)}>
      <select
        data-slot="select"
        className={cn(
          fieldClass,
          "h-(--control-h) cursor-pointer appearance-none truncate pr-9",
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}

export { Select };

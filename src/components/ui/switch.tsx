"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

// The invisible ::after ring gives a finger more to hit than the switch
// itself, without making the switch look any larger.
function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer relative inline-flex h-6 w-10.5 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-0.5 transition-[background-color,filter] outline-none after:absolute after:-inset-2.5 data-[state=checked]:bg-jade data-[state=unchecked]:bg-foreground/25 enabled:hover:data-[state=checked]:brightness-110 enabled:hover:data-[state=unchecked]:bg-foreground/35 focus-visible:ring-[3px] focus-visible:ring-ring/45 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4.5 rounded-full bg-white shadow-[0_1px_3px_oklch(0.2_0.03_195/0.45)] transition-transform data-[state=checked]:translate-x-4.5 data-[state=unchecked]:translate-x-0"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };

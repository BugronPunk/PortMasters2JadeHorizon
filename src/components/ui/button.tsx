import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold whitespace-nowrap select-none outline-none transition-[transform,background-color,border-color,box-shadow,color,filter] duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.975] active:duration-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none disabled:hover:translate-y-0 disabled:active:scale-100 motion-reduce:transform-none motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "pm-grad-primary text-primary-foreground shadow-[0_3px_10px_-5px_oklch(0.33_0.075_168/0.42)] hover:brightness-[1.035] hover:shadow-[0_5px_14px_-6px_oklch(0.33_0.075_168/0.45)]",
        // The default's ramp, shadow and hover in the game's amber, in sea
        // blue and in gold, for a call to action that should read as its
        // own while still belonging beside the jade one. Gold is the
        // palette's color for reward.
        amber:
          "pm-grad-amber text-primary-foreground shadow-[0_3px_10px_-5px_oklch(0.4_0.1_50/0.42)] hover:brightness-[1.035] hover:shadow-[0_5px_14px_-6px_oklch(0.4_0.1_50/0.45)]",
        tide: "pm-grad-tide text-primary-foreground shadow-[0_3px_10px_-5px_oklch(0.32_0.065_232/0.42)] hover:brightness-[1.035] hover:shadow-[0_5px_14px_-6px_oklch(0.32_0.065_232/0.45)]",
        gold: "pm-grad-gold text-[oklch(0.25_0.05_72)] shadow-[0_3px_10px_-5px_oklch(0.5_0.09_75/0.45)] hover:brightness-[1.035] hover:shadow-[0_5px_14px_-6px_oklch(0.5_0.09_75/0.48)]",
        destructive:
          "bg-destructive text-white shadow-[0_3px_10px_-5px_oklch(0.45_0.15_28/0.38)] hover:brightness-[1.035]",
        outline:
          "border border-foreground/15 bg-card/72 text-foreground shadow-[0_1px_2px_oklch(0.3_0.04_80/0.05)] hover:border-primary/28 hover:bg-card hover:text-foreground",
        secondary:
          "border border-foreground/8 bg-secondary text-secondary-foreground hover:bg-secondary/78",
        ghost:
          "text-foreground/78 hover:bg-primary/[0.065] hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2 has-[>svg]:px-3.5",
        sm: "h-8 gap-1.5 rounded-lg px-3 text-[13px] has-[>svg]:px-2.5",
        lg: "h-11 rounded-xl px-6 text-[15px] has-[>svg]:px-4",
        icon: "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };

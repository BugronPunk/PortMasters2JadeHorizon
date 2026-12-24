import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// Heights come from the --control-h variables, which grow on a touch screen.
// A label only wraps once the button has reached the full width of its
// container, so a long phrase in a narrow panel never runs off the edge.
const buttonVariants = cva(
  "inline-flex max-w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-(--radius-control) border border-transparent text-center leading-tight font-semibold whitespace-normal select-none outline-none transition-[background-color,border-color,color,filter,opacity,box-shadow] duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:cursor-default motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:stroke-[1.8] [&_svg:not([class*='size-'])]:size-[1.2em]",
  {
    variants: {
      variant: {
        // One clear color each. A button that cannot be pressed yet keeps it
        // and only grows faint, so the way forward is always recognizable.
        default:
          "pm-grad-primary [font-palette:--harbor-night] text-[#fbfdf8] shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_8px_16px_-10px_rgb(14_52_48/0.7)] disabled:shadow-none hover:brightness-115 disabled:opacity-40",
        gold: "pm-grad-gold [font-palette:normal] text-(--gilt-ink) shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_8px_16px_-10px_rgb(96_70_18/0.6)] hover:brightness-104 disabled:opacity-50 disabled:shadow-none",
        destructive:
          "[background-image:var(--grad-cinnabar)] [font-palette:--harbor-night] text-[#fbfdf8] hover:brightness-112 disabled:opacity-40",
        outline:
          "border-input bg-[var(--paper-solid)] text-foreground hover:border-[color-mix(in_oklab,var(--jade)_60%,transparent)] hover:bg-secondary disabled:opacity-45",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--secondary)_90%,var(--foreground))] disabled:opacity-45",
        ghost:
          "text-foreground/80 hover:bg-secondary hover:text-foreground disabled:opacity-40",
        link: "text-jade-ink underline-offset-4 hover:underline disabled:opacity-40",
      },
      size: {
        default: "min-h-(--control-h) px-4 py-1.5 text-sm",
        sm: "min-h-(--control-h-sm) gap-1.5 px-3 py-1 text-xs",
        lg: "min-h-(--control-h-lg) px-6 py-2 text-base",
        icon: "size-(--control-h) p-0 text-base",
        "icon-sm": "size-(--control-h-sm) p-0 text-sm",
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

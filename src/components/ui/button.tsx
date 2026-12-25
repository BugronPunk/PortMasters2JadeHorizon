import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// Heights come from the --control-h variables, which grow on a touch screen.
// A button that cannot be pressed yet looks the same whatever it will be: flat,
// on the muted ground, with its label still easy to read. Its color comes back
// when it is ready, and the reason it waits stands beside it.
// A label only wraps once the button has reached the full width of its
// container, so a long phrase in a narrow panel never runs off the edge.
const buttonVariants = cva(
  "inline-flex max-w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-(--radius-control) border border-transparent text-center leading-tight font-semibold whitespace-normal select-none outline-none transition-[background-color,border-color,color,filter,opacity,box-shadow] duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:cursor-default disabled:border-(--line) disabled:bg-(--waiting) disabled:bg-none disabled:text-(--waiting-ink) disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:stroke-[1.8] [&_svg:not([class*='size-'])]:size-[1.2em]",
  {
    variants: {
      variant: {
        default:
          "pm-grad-primary [font-palette:--harbor-night] text-[#fbfdf8] shadow-[0_6px_14px_-10px_rgb(14_52_48/0.6)] hover:brightness-112",
        gold: "pm-grad-gold [font-palette:normal] text-(--gilt-ink) shadow-[0_6px_14px_-10px_rgb(96_70_18/0.5)] hover:brightness-104",
        destructive:
          "[background-image:var(--grad-cinnabar)] [font-palette:--harbor-night] text-[#fbfdf8] hover:brightness-112",
        outline:
          "border-input bg-[var(--paper-solid)] text-foreground hover:border-[color-mix(in_oklab,var(--jade)_60%,transparent)] hover:bg-secondary",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--secondary)_90%,var(--foreground))]",
        ghost:
          "text-foreground/80 hover:bg-secondary hover:text-foreground disabled:border-transparent disabled:bg-transparent",
        // Written on the harbor painting itself: a small pane of the same dark
        // glass as the dock.
        ink: "pm-ink pm-stage-tool border-0",
        // On that glass: a slip of paper for the one thing to do there, and a
        // lighter pane for anything beside it.
        paper:
          "[font-palette:normal] bg-[#f8faf5] text-[#0d3b36] hover:bg-white",
        glass: "bg-white/14 text-[#fdf8ec] hover:bg-white/22",
        link: "text-jade-ink underline-offset-4 hover:underline disabled:border-transparent disabled:bg-transparent",
      },
      size: {
        default: "min-h-(--control-h) px-4 py-1.5 text-sm",
        sm: "min-h-(--control-h-sm) gap-1.5 px-3 py-1 text-xs",
        lg: "min-h-(--control-h-lg) px-6 py-2 text-base",
        icon: "size-(--control-h) p-0 text-base",
        "icon-sm": "size-(--control-h-sm) p-0 text-sm",
        // The three that stand on the harbor of a voyage. Their type follows
        // the painting around them and not the size of a form.
        // What a step offers beside its heading.
        tool: "min-h-[max(3.3rem,var(--control-h))] gap-2 rounded-[1.1rem] px-(--tool-pad,1.25rem) py-1.5 text-[max(1.12rem,12px*var(--text-scale,1))]",
        // The one thing to do on a card.
        card: "min-h-[max(3.7rem,var(--control-h))] rounded-[1rem] px-5 py-1.5 text-[1.2rem]",
        // The dock's own button, whose measures depend on the shape of the
        // screen (.pm-forward in styles/frame.css).
        dock: "pm-forward justify-between gap-4 rounded-(--act-radius) border-0 text-start",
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

export { Button };

"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { Mark } from "./Picto";

export function Setting({
  label,
  aside,
  note,
  className,
  children,
}: {
  label: React.ReactNode;
  aside?: React.ReactNode;
  note?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      className={cn("pm-setup-row", className)}
    >
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
        <span id={id} className="text-sm font-bold">
          {label}
        </span>
        {aside && (
          <span className="text-xs text-muted-foreground">{aside}</span>
        )}
      </div>
      {children}
      {note && <div className="pm-setup-note">{note}</div>}
    </div>
  );
}

export function Picks({
  kind,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  kind: "pair" | "waters" | "seals" | "captains";
}) {
  return (
    <div data-kind={kind} className={cn("pm-picks", className)} {...props} />
  );
}

export function Pick({
  icon,
  name,
  detail,
  chosen,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "name"> & {
  icon?: React.ReactNode;
  name: React.ReactNode;
  detail?: React.ReactNode;
  chosen: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      className={cn("pm-pick", className)}
      {...props}
    >
      {icon && (
        <span className="pm-pick-icon" aria-hidden>
          <Mark of={icon} />
        </span>
      )}
      <span className="pm-pick-name">{name}</span>
      {detail && <span className="pm-pick-detail pm-num">{detail}</span>}
    </button>
  );
}

// Keep the tallest option in the layout to prevent jumps on selection.
export function OneOf({
  shown,
  className,
  children,
}: {
  shown: number;
  className?: string;
  children: React.ReactNode[];
}) {
  return (
    <div className={cn("pm-one-of", className)} aria-live="polite">
      {children.map((child, i) => (
        <div key={i} aria-hidden={i !== shown} data-shown={i === shown}>
          {child}
        </div>
      ))}
    </div>
  );
}

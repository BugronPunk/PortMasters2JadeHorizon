"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { Mark } from "./Picto";

/**
 * The parts the setup windows are built from (LobbyDialogs.tsx). A question
 * is asked once, its answers lie side by side in one quiet tray, and only the
 * answer that is chosen is explained, on the line under the tray.
 */

// One question: its name, what it is worth right now, its answers and a word
// on the one that stands.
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

// The tray. `kind` picks how many answers stand in a row (styles/dialogs.css).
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

// One answer. A picture and a second line are only there where they help to
// tell the answers apart.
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

// Shows one of several texts and keeps the room the longest of them needs, so
// choosing another answer never moves the rest of the window.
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

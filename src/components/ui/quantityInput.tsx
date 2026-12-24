"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// Room for a million of anything, and none for a number too long to show.
const MAX_DIGITS = 7;

/**
 * A numeric field that can actually be typed into.
 *
 * Every quantity field in the game used to parse and clamp on each keystroke:
 *
 *   onChange={(e) => setAmount(Math.max(1, parseInt(e.target.value, 10) || 1))}
 *
 * which produces three separate defects from one line. Deleting the last
 * character yields "", `parseInt("")` is NaN, and `NaN || 1` restores 1 before
 * the replacement can be typed, so "delete the 1 and type 4" is impossible.
 * Where a ceiling was also applied, typing a digit above the amount held was
 * truncated immediately, putting any larger multi digit target out of reach.
 * Together those left select all and overwrite as the only workable gesture.
 *
 * So this holds a raw string draft while focused, permitting the empty field
 * and any intermediate value, and only rewrites what is on screen on commit
 * (blur, or Enter). Callers always receive a valid number and never see the
 * draft, and they receive it as it is typed: an iPhone keeps the focus in the
 * field while its captain taps the button beside it, so a number handed over
 * on blur alone would arrive after the offer had gone out with the old one.
 *
 * type="text" with inputMode="numeric" rather than type="number": it keeps the
 * value fully under our control, avoids the browser spinner reintroducing its
 * own coercion, and still raises the numeric keypad on touch devices, which is
 * what the tablet reports needed.
 */
export function QuantityInput({
  value,
  onCommit,
  min = 1,
  max,
  className,
  "aria-label": ariaLabel,
}: {
  value: number;
  onCommit: (next: number) => void;
  min?: number;
  max?: number;
  className?: string;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = useState(() => String(value));
  const editing = useRef(false);

  // Track external changes (a different item selected, a hold that shrank)
  // but never yank the field out from under someone mid edit.
  useEffect(() => {
    if (!editing.current) setDraft(String(value));
  }, [value]);

  // The number a draft stands for: within bounds, and unchanged while empty.
  function read(raw: string) {
    const parsed = Number.parseInt(raw, 10);
    const next = Math.max(min, Number.isFinite(parsed) ? parsed : value);
    return max === undefined ? next : Math.min(max, next);
  }

  function commit(raw: string) {
    editing.current = false;
    const next = read(raw);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  }

  return (
    <Input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => {
        editing.current = true;
      }}
      onChange={(e) => {
        editing.current = true;
        // Digits only, but the empty string is explicitly allowed so the
        // field can be cleared and retyped.
        const raw = e.target.value.replace(/[^0-9]/g, "").slice(0, MAX_DIGITS);
        setDraft(raw);
        const next = read(raw);
        if (raw && next !== value) onCommit(next);
      }}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit((e.target as HTMLInputElement).value);
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={cn("pm-num text-center font-bold", className)}
    />
  );
}

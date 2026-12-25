"use client";

import * as React from "react";

// One choice out of a few that fit side by side: a setting, or which harbors
// to show. Underneath it is a group of radio buttons, so the arrow keys move
// through it and it takes a single stop on the way through a page with Tab.
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  // What is being chosen, for a screen reader. The page says it beside.
  label: string;
  value: T;
  options: readonly {
    value: T;
    label: React.ReactNode;
    lang?: string;
  }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const name = React.useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={["pm-segments", className].filter(Boolean).join(" ")}
    >
      {options.map((option) => (
        <label key={option.value} lang={option.lang} className="pm-segment">
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}

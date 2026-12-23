"use client";

import * as React from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// A labelled form control. The label, the hint and the error are all tied to
// the control by id, so tapping the label focuses it and a screen reader
// hears the hint with it. The child is a single input, select or text area.
function Field({
  label,
  hint,
  error,
  id: givenId,
  className,
  children,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  id?: string;
  className?: string;
  children: React.ReactElement<{
    id?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }>;
}) {
  const autoId = React.useId();
  const id = givenId ?? children.props.id ?? autoId;
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div data-slot="field" className={cn("min-w-0 space-y-1.5", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <Label htmlFor={id}>{label}</Label>
        {note && (
          <span
            id={noteId}
            data-slot="field-hint"
            className={cn(
              "text-2xs",
              error
                ? "font-semibold text-vermilion-ink"
                : "text-muted-foreground",
            )}
          >
            {note}
          </span>
        )}
      </div>
      {React.cloneElement(children, {
        id,
        "aria-describedby": note ? noteId : undefined,
        "aria-invalid": error ? true : undefined,
      })}
    </div>
  );
}

export { Field };

"use client";

import {
  ORIGINS,
  originById,
  originUnlocked,
  type OriginId,
} from "@/lib/game/constants";
import { originGoldDelta } from "@/lib/game/engine";
import { cn } from "@/lib/utils";
import { Term } from "./Term";

// [HORIZON 07] The row of Captain Origin cards shown before a voyage
// begins: on the Welcome screen in a room, and in the Sail Alone dialog.
// Each card carries a name, a loadout and one lasting rule; an origin the
// captain's Renown has not reached stays visible but disabled, with the
// level it unlocks at written plainly. The starting funds line previews
// the purse the voyage will actually open with, so a loadout that costs
// Gold is never a surprise after the first round.
export function OriginPicker({
  selected,
  onSelect,
  renownLevel,
  funds,
  className,
}: {
  selected: OriginId | null;
  onSelect: (id: OriginId) => void;
  renownLevel: number;
  // The captain's starting Gold before the origin's own adjustment.
  funds: number;
  className?: string;
}) {
  const current = selected ?? "free_trader";
  const previewFunds = funds + originGoldDelta(current);
  return (
    <div
      data-origin-selected={current}
      data-origin-funds={previewFunds}
      className={cn(
        "pm-glass rounded-xl border border-teal-500/20 p-3 text-left",
        className,
      )}
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="text-[13px] font-semibold">
          ⚓ <Term term="Captain Origin">Captain Origin</Term>
        </div>
        <div className="text-[11px] text-muted-foreground">
          Starting funds{" "}
          <span className="font-semibold text-foreground">
            {previewFunds} Gold
          </span>
          {previewFunds !== funds && (
            <span className="text-amber-700 dark:text-amber-300">
              {" "}
              (costs {Math.abs(originGoldDelta(current))} Gold)
            </span>
          )}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ORIGINS.map((o) => {
          const locked = !originUnlocked(o.id, renownLevel);
          const active = current === o.id;
          return (
            <button
              key={o.id}
              type="button"
              data-origin-id={o.id}
              data-origin-locked={locked ? "true" : undefined}
              aria-pressed={active}
              disabled={locked}
              onClick={() => onSelect(o.id)}
              title={locked ? `Unlocks at Renown ${o.unlockLevel}` : o.rule}
              className={cn(
                "min-w-0 cursor-pointer rounded-xl border p-2.5 text-left transition-[border-color,background-color,box-shadow,transform]",
                locked && "cursor-not-allowed opacity-55",
                active
                  ? "border-teal-500/45 bg-teal-500/[0.09] shadow-[0_0_0_1px_oklch(0.55_0.1_172_/_0.2)]"
                  : "border-foreground/[0.09] bg-card/50 hover:border-foreground/20",
                !locked && !active && "hover:-translate-y-0.5",
              )}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span>{o.icon}</span>
                <span className="min-w-0 text-[12px] font-semibold pm-wrap">
                  {o.name}
                </span>
                {locked && (
                  <span className="ml-auto text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Renown {o.unlockLevel}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-muted-foreground pm-wrap">
                {locked ? `Unlocks at Renown ${o.unlockLevel}.` : o.loadout}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-foreground/70 pm-wrap">
                {o.rule}
              </p>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        {originById(current).icon} {originById(current).name}:{" "}
        {originById(current).rule}
      </p>
    </div>
  );
}

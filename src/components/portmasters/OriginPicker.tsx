"use client";

import { ORIGINS, originUnlocked, type OriginId } from "@/lib/game/constants";
import { originGoldDelta } from "@/lib/game/engine";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";
import { Lock } from "lucide-react";
import { Grid, Pill } from "./shared";
import { Term } from "./Term";

// [HORIZON 07] The row of Captain Origin cards shown before a voyage
// begins: on the Welcome screen in a room, and in the Sail Alone dialog.
// Each card carries a name, a loadout and one lasting rule; an origin the
// captain's Renown has not reached stays visible but disabled, with the
// level it unlocks at in place of its loadout. The starting funds line previews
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
  const { locale } = useLocale();
  const zh = locale === "zh";
  const current = selected ?? "free_trader";
  const previewFunds = funds + originGoldDelta(current);
  return (
    <div
      data-origin-selected={current}
      data-origin-funds={previewFunds}
      className={cn("grid min-w-0 gap-2 text-left", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-sm font-bold">
          <Term term="Captain Origin">{uiString("select_origin", locale)}</Term>
        </span>
        <span className="text-xs text-muted-foreground">
          {zh ? "启航资金" : "Starting funds"}{" "}
          <strong className="pm-num text-foreground">
            {previewFunds} {uiString("gold", locale)}
          </strong>
          {previewFunds !== funds && (
            <span className="font-semibold text-amber-ink">
              {" "}
              (
              {zh
                ? `消耗 ${Math.abs(originGoldDelta(current))} 金币`
                : `costs ${Math.abs(originGoldDelta(current))} Gold`}
              )
            </span>
          )}
        </span>
      </div>
      <Grid min="14rem" className="gap-2">
        {ORIGINS.map((o) => {
          const locked = !originUnlocked(o.id, renownLevel);
          return (
            <button
              key={o.id}
              type="button"
              data-origin-id={o.id}
              data-origin-locked={locked ? "true" : undefined}
              aria-pressed={current === o.id}
              disabled={locked}
              onClick={() => onSelect(o.id)}
              title={
                locked
                  ? zh
                    ? `名望${o.unlockLevel}级解锁`
                    : `Unlocks at Renown ${o.unlockLevel}`
                  : tn(o, "rule", locale)
              }
              className="pm-card gap-1 px-3 py-2.5"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="text-lg leading-none" aria-hidden>
                  {o.icon}
                </span>
                <strong className="pm-wrap min-w-0 flex-1 text-sm">
                  {tn(o, "name", locale)}
                </strong>
              </span>
              {locked ? (
                <Pill className="self-start">
                  <Lock aria-hidden />
                  {zh
                    ? `名望 ${o.unlockLevel} 级解锁`
                    : `Unlocks at Renown ${o.unlockLevel}`}
                </Pill>
              ) : (
                <span className="pm-wrap text-xs text-muted-foreground">
                  {tn(o, "loadout", locale)}
                </span>
              )}
              <span className="pm-wrap text-xs">{tn(o, "rule", locale)}</span>
            </button>
          );
        })}
      </Grid>
    </div>
  );
}

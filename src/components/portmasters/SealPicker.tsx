"use client";

// [HORIZON 08] The Jade Seal picker. A seal is a whole voyage setting, so
// this sits beside the waters in both room creation and Sail Alone. Every
// seal below the chosen one is in force: the detail card spells the stack
// out in the order the engine applies it, and the Renown line makes the
// reward for the added hardship explicit.
import { Lock } from "lucide-react";
import {
  SEALS,
  sealByLevel,
  sealRenownMultiplier,
  sealRoman,
} from "@/lib/game/seals";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";
import { Grid } from "./shared";
import { Term } from "./Term";

export function SealPicker({
  selected,
  onSelect,
  unlocked,
  disabled,
  className,
}: {
  selected: number;
  onSelect: (seal: number) => void;
  // The highest seal this captain has opened on the tier currently chosen.
  unlocked: number;
  disabled?: boolean;
  className?: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const chosen = sealByLevel(selected);
  const stacking = SEALS.filter((s) => s.level <= selected);
  const pct = Math.round((sealRenownMultiplier(selected) - 1) * 100);
  const cell = "items-center justify-center gap-0.5 px-1.5 py-2 text-center";
  return (
    <div className={cn("grid min-w-0 gap-2", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <Term term="Jade Seal" className="text-sm font-bold">
          {uiString("seal", locale)}
        </Term>
        <span className="text-xs text-muted-foreground">
          {zh
            ? "每枚玉印叠加其下所有印的效果"
            : "Each seal adds to the ones below it"}
        </span>
      </div>
      <Grid min="max(6.4rem, 31%)" className="gap-1.5">
        <button
          type="button"
          disabled={disabled}
          aria-pressed={selected === 0}
          data-seal="0"
          onClick={() => onSelect(0)}
          className={cn("pm-card", cell)}
        >
          <span className="text-base leading-tight font-extrabold">
            {zh ? "无" : "None"}
          </span>
          <span className="pm-balance text-2xs text-muted-foreground">
            {zh ? "平静海域" : "Plain waters"}
          </span>
        </button>
        {SEALS.map((seal) => {
          const locked = seal.level > unlocked;
          return (
            <button
              key={seal.level}
              type="button"
              disabled={disabled || locked}
              aria-pressed={selected === seal.level}
              data-seal={seal.level}
              data-seal-locked={locked ? "true" : "false"}
              data-tone={locked ? undefined : "gold"}
              title={
                locked
                  ? zh
                    ? `请先通关玉印${sealRoman(seal.level - 1)}`
                    : `Complete Seal ${sealRoman(seal.level - 1)} on this tier first`
                  : tn(seal, "rule", locale)
              }
              onClick={() => onSelect(seal.level)}
              className={cn("pm-card", cell)}
            >
              <span className="flex items-center gap-1 text-base leading-tight font-extrabold">
                {locked && <Lock aria-hidden className="size-[0.8em]" />}
                {sealRoman(seal.level)}
              </span>
              <span className="pm-balance text-2xs text-muted-foreground">
                {seal.icon} {tn(seal, "effect", locale)}
              </span>
            </button>
          );
        })}
      </Grid>
      <div
        className="pm-notice block"
        data-tone={chosen ? "gold" : "ink"}
        aria-live="polite"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="pm-notice-title">
            {chosen ? (
              <>
                {uiString("seal", locale)} {sealRoman(chosen.level)}:{" "}
                {tn(chosen, "name", locale)}
              </>
            ) : zh ? (
              "无玉印：按原始难度航行"
            ) : (
              "No Seal: sail the tier as it stands"
            )}
          </span>
          <span className="pm-num text-xs font-bold text-gold-ink">
            +{pct}% {uiString("renown", locale)}
          </span>
        </div>
        <p className="text-muted-foreground">
          {chosen
            ? tn(chosen, "rule", locale)
            : zh
              ? "原始难度，无额外挑战，无名望加成。"
              : "The plain tier, with no added hardship and no Renown bonus."}
        </p>
        {stacking.length > 1 && (
          <p className="mt-1 text-xs text-muted-foreground">
            {zh ? "生效中：" : "In force: "}
            {stacking.map((s) => tn(s, "effect", locale)).join(" · ")}
          </p>
        )}
      </div>
    </div>
  );
}

// Reusable tooltip body for the active Jade Seal banner in GameStatusPanel and
// Endgame, showing the chosen seal, its Renown multiplier, and every stacked
// seal hardship currently in force.
export function SealTooltipContent({ seal }: { seal: number }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const chosen = sealByLevel(seal);
  if (!chosen) return null;
  const active = SEALS.filter((s) => s.level <= seal);
  const pct = Math.round((sealRenownMultiplier(seal) - 1) * 100);
  return (
    <div className="space-y-1">
      <div className="font-bold">
        {chosen.icon} {uiString("seal", locale)} {sealRoman(chosen.level)}:{" "}
        {tn(chosen, "name", locale)} ({zh ? `名望 +${pct}%` : `+${pct}% Renown`}
        )
      </div>
      {active.map((s) => (
        <div key={s.level}>
          {sealRoman(s.level)}. {tn(s, "rule", locale)}
        </div>
      ))}
    </div>
  );
}

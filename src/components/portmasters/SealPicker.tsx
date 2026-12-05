"use client";

// [HORIZON 08] The Jade Seal picker. A seal is a whole voyage setting, so
// this sits beside the waters in both room creation and Sail Alone. Every
// seal below the chosen one is in force: the detail card spells the stack
// out in the order the engine applies it, and the Renown line makes the
// reward for the added hardship explicit.
import { Lock, ShieldCheck } from "lucide-react";
import {
  SEALS,
  sealByLevel,
  sealRenownMultiplier,
  sealRoman,
} from "@/lib/game/seals";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";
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
  const chosen = sealByLevel(selected);
  const stacking = SEALS.filter((s) => s.level <= selected);
  const pct = Math.round((sealRenownMultiplier(selected) - 1) * 100);
  return (
    <div className={cn("pm-seal-picker", className)}>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <Term term="Jade Seal" className="text-[13px] font-semibold">
          {uiString("seal", locale)}
        </Term>
        <span className="text-[11px] text-muted-foreground">
          {locale === "zh"
            ? "每枚玉印叠加其下所有印的效果"
            : "Each seal adds to the ones below it"}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
        <button
          type="button"
          disabled={disabled}
          aria-pressed={selected === 0}
          data-seal="0"
          onClick={() => onSelect(0)}
          className={cn(
            "min-w-0 cursor-pointer rounded-xl border px-2 py-1.5 text-center transition-[border-color,background-color,transform] hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60",
            selected === 0
              ? "border-teal-600/40 bg-teal-500/[0.1]"
              : "border-foreground/[0.09] bg-card/50 hover:border-foreground/20",
          )}
        >
          <div className="text-[12px] font-semibold">
            {locale === "zh" ? "无" : "None"}
          </div>
          <div className="text-[9.5px] text-muted-foreground">
            {locale === "zh" ? "平静海域" : "Plain waters"}
          </div>
        </button>
        {SEALS.map((seal) => {
          const locked = seal.level > unlocked;
          const active = selected === seal.level;
          return (
            <button
              key={seal.level}
              type="button"
              disabled={disabled || locked}
              aria-pressed={active}
              data-seal={seal.level}
              data-seal-locked={locked ? "true" : "false"}
              title={
                locked
                  ? locale === "zh"
                    ? `请先通关玉印${sealRoman(seal.level - 1)}`
                    : `Complete Seal ${sealRoman(seal.level - 1)} on this tier first`
                  : tn(seal, "rule", locale)
              }
              onClick={() => onSelect(seal.level)}
              className={cn(
                "relative min-w-0 rounded-xl border px-2 py-1.5 text-center transition-[border-color,background-color,transform] disabled:cursor-not-allowed",
                locked
                  ? "border-foreground/[0.06] bg-card/30 opacity-55"
                  : "cursor-pointer hover:-translate-y-0.5",
                active
                  ? "border-amber-600/45 bg-amber-500/[0.1]"
                  : !locked &&
                      "border-foreground/[0.09] bg-card/50 hover:border-foreground/20",
              )}
            >
              <div className="flex items-center justify-center gap-1 text-[12px] font-semibold">
                {locked && <Lock className="h-2.5 w-2.5" />}
                {sealRoman(seal.level)}
              </div>
              <div className="truncate text-[9.5px] text-muted-foreground">
                {seal.icon} {tn(seal, "effect", locale)}
              </div>
            </button>
          );
        })}
      </div>
      <div
        className={cn(
          "mt-2 rounded-xl border p-2.5 text-[11px] leading-snug",
          chosen
            ? "border-amber-600/25 bg-amber-500/[0.06]"
            : "border-foreground/[0.08] bg-card/45",
        )}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <span className="font-semibold">
            {chosen ? (
              <>
                <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
                {uiString("seal", locale)} {sealRoman(chosen.level)}:{" "}
                {tn(chosen, "name", locale)}
              </>
            ) : locale === "zh" ? (
              "无玉印：按原始难度航行"
            ) : (
              "No Seal: sail the tier as it stands"
            )}
          </span>
          <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            +{pct}% {uiString("renown", locale)}
          </span>
        </div>
        <div className="mt-0.5 text-muted-foreground">
          {chosen
            ? tn(chosen, "rule", locale)
            : locale === "zh"
              ? "原始难度，无额外挑战，无名望加成。"
              : "The plain tier, with no added hardship and no Renown bonus."}
        </div>
        {stacking.length > 1 && (
          <div className="mt-1 text-[10px] text-muted-foreground">
            {locale === "zh" ? "生效中：" : "In force: "}
            {stacking.map((s) => tn(s, "effect", locale)).join(" · ")}
          </div>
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
      <div className="font-semibold">
        {chosen.icon} {uiString("seal", locale)} {sealRoman(chosen.level)}:{" "}
        {tn(chosen, "name", locale)} ({zh ? `名望 +${pct}%` : `+${pct}% Renown`}
        )
      </div>
      {active.map((s) => (
        <div key={s.level} className="text-[11px] opacity-90">
          {sealRoman(s.level)}. {tn(s, "rule", locale)}
        </div>
      ))}
    </div>
  );
}

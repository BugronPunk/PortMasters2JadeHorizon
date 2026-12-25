"use client";

// [HORIZON 08] The Jade Seal picker. A seal is a whole voyage setting, so
// it stands with the waters in both room creation and Sail Alone. Every seal
// below the chosen one is in force as well, so the tray lights up to it. The
// line under the tray gives the chosen seal's own rule, and the Renown beside
// the name makes the reward for the added hardship explicit.
import {
  SEALS,
  sealByLevel,
  sealRenownMultiplier,
  sealRoman,
} from "@/lib/game/seals";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { OneOf, Pick, Picks, Setting } from "./Picks";
import { Term } from "./Term";

const renownBonus = (seal: number) =>
  Math.round((sealRenownMultiplier(seal) - 1) * 100);

export function SealPicker({
  selected,
  onSelect,
  unlocked,
  disabled,
}: {
  selected: number;
  onSelect: (seal: number) => void;
  // The highest seal this captain has opened on the tier currently chosen.
  unlocked: number;
  disabled?: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const lockedHint = (level: number) =>
    zh
      ? `请先在这片水域通关玉印${sealRoman(level - 1)}`
      : `Complete Seal ${sealRoman(level - 1)} in these waters first`;
  return (
    <Setting
      label={<Term term="Jade Seal">{uiString("seal", locale)}</Term>}
      aside={
        <span className="pm-num font-semibold text-gold-ink">
          +{renownBonus(selected)}% {uiString("renown", locale)}
        </span>
      }
      note={
        <OneOf shown={selected}>
          {[
            zh
              ? "不加玉印，按水域原本的难度航行。通关一枚玉印，便开启下一枚。"
              : "No Seal: the waters as they are. Completing a voyage under a seal opens the next one.",
            ...SEALS.map((seal) => (
              <>
                <strong className="text-foreground">
                  {uiString("seal", locale)} {sealRoman(seal.level)}:{" "}
                  {tn(seal, "name", locale)}.
                </strong>{" "}
                {tn(seal, "rule", locale)}
                {seal.level > 1 &&
                  (zh
                    ? "其下各印同时生效。"
                    : " The seals below it apply as well.")}
              </>
            )),
          ]}
        </OneOf>
      }
    >
      <Picks kind="seals">
        <Pick
          name={zh ? "无" : "None"}
          chosen={selected === 0}
          disabled={disabled}
          data-seal="0"
          onClick={() => onSelect(0)}
        />
        {SEALS.map((seal) => {
          const locked = seal.level > unlocked;
          const name = `${uiString("seal", locale)} ${sealRoman(seal.level)}: ${tn(seal, "name", locale)}`;
          return (
            <Pick
              key={seal.level}
              name={sealRoman(seal.level)}
              chosen={selected === seal.level}
              disabled={disabled || locked}
              data-seal={seal.level}
              data-seal-locked={locked ? "true" : "false"}
              // A seal under the chosen one is in force with it, and looks it.
              data-in-force={seal.level < selected || undefined}
              title={locked ? lockedHint(seal.level) : tn(seal, "rule", locale)}
              aria-label={locked ? `${name} (${lockedHint(seal.level)})` : name}
              onClick={() => onSelect(seal.level)}
            />
          );
        })}
      </Picks>
    </Setting>
  );
}

// Reusable tooltip body for the active Jade Seal banner in ShipPanel and
// Endgame, showing the chosen seal, its Renown multiplier, and every stacked
// seal hardship currently in force.
export function SealTooltipContent({ seal }: { seal: number }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const chosen = sealByLevel(seal);
  if (!chosen) return null;
  const active = SEALS.filter((s) => s.level <= seal);
  const pct = renownBonus(seal);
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

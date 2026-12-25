"use client";

import { Minus, Plus } from "lucide-react";
import { QuantityInput } from "@/components/ui/quantityInput";
import { ITEM_NAMES_ZH } from "@/lib/game/constants";
import { localeName, useLocale } from "@/lib/i18n";
import { GoodTile } from "../shared";

// One good out of several, chosen by its picture. The name of each is what a
// screen reader hears and what a pointer finds resting on it.
export function GoodPicker({
  label,
  goods,
  value,
  onPick,
}: {
  label: string;
  goods: readonly string[];
  value: string | null;
  onPick: (good: string) => void;
}) {
  const { locale } = useLocale();
  return (
    <div className="pm-good-picker" role="group" aria-label={label}>
      {goods.map((good) => {
        const name = localeName(good, ITEM_NAMES_ZH, locale);
        return (
          <button
            key={good}
            type="button"
            aria-pressed={good === value}
            aria-label={name}
            title={name}
            onClick={() => onPick(good)}
          >
            <GoodTile item={good} />
          </button>
        );
      })}
    </div>
  );
}

// How many: a press takes one more or one fewer, and the figure between can
// be typed over.
export function Stepper({
  value,
  onChange,
  min = 1,
  max,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  label: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <div className="pm-stepper" role="group" aria-label={label}>
      <button
        type="button"
        disabled={value <= min}
        aria-label={zh ? "减少一件" : "One fewer"}
        onClick={() => onChange(value - 1)}
      >
        <Minus aria-hidden />
      </button>
      <QuantityInput
        value={value}
        onCommit={onChange}
        min={min}
        max={max}
        aria-label={label}
      />
      <button
        type="button"
        disabled={max !== undefined && value >= max}
        aria-label={zh ? "增加一件" : "One more"}
        onClick={() => onChange(value + 1)}
      >
        <Plus aria-hidden />
      </button>
    </div>
  );
}

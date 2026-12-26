"use client";

import {
  explainExpectedPrice,
  type ExpectedPrice,
  type PriceBreakdown,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { GLOSSARY } from "@/lib/game/glossary";
import { GLOSSARY_ZH } from "@/lib/game/glossary.zh";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import { useLocale, type Locale } from "@/lib/i18n";
import { priceLabel } from "@/lib/i18n/pricingText";

export function PriceBreakdownTooltip({
  breakdown,
}: {
  breakdown: PriceBreakdown;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <div className="pm-num min-w-40 space-y-0.5">
      <div className="flex justify-between gap-3">
        <span>{zh ? "基础价" : "Base"}</span>
        <span>
          {breakdown.base}
          {zh ? " 金币" : "g"}
        </span>
      </div>
      {breakdown.steps.map((s, i) => (
        <div key={i} className="flex justify-between gap-3">
          <span>{priceLabel(s.label, locale)}</span>
          <span>
            {s.subtotal !== undefined
              ? `= ${s.subtotal}`
              : s.delta >= 0
                ? `+${s.delta}`
                : `−${Math.abs(s.delta)}`}
            {zh ? " 金币" : "g"}
          </span>
        </div>
      ))}
      <div className="mt-1 flex justify-between gap-3 border-t border-border pt-1 font-bold">
        <span>{zh ? "最终价" : "Final"}</span>
        <span>
          {breakdown.final}
          {zh ? " 金币" : "g"}
        </span>
      </div>
    </div>
  );
}

function ExpectedPriceTooltip({ price }: { price: ExpectedPrice }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const range =
    price.min === price.max
      ? String(price.min)
      : zh
        ? `${price.min} 至 ${price.max}`
        : `${price.min} to ${price.max}`;
  return (
    <div className="min-w-44 space-y-1">
      <div className="font-bold">
        {zh
          ? `单独购买${price.isProduct ? "一件" : "一份"}通常需 ${range} 金币`
          : `Buying one ${price.isProduct ? "item" : "unit"} typically costs ${range} Gold`}
      </div>
      {price.modifiers.map((m, i) => (
        <div key={i}>{priceLabel(m, locale)}</div>
      ))}
      {!price.isProduct && (
        <div className="text-muted-foreground">
          {zh
            ? "已计入港口差价和本回合的市场波动。"
            : "Includes port prices and this round’s market changes."}
        </div>
      )}
      <div className="border-t border-border pt-1 text-muted-foreground">
        {zh
          ? "实际价格以整批为准，百分比折扣按整批计算。"
          : "Percentage discounts are rounded on the whole lot. Check the lot for its final price."}
      </div>
    </div>
  );
}

// Fall back to the glossary outside Purchase or for unavailable goods.
export function priceAwareTermContent(
  game: GameState,
  itemType: string,
  locale: Locale = "en",
) {
  if (game.phase !== 1) return undefined;
  const openResources = unlockedResources(game, game.currentRound);
  const openProducts = unlockedProducts(game, game.currentRound);
  if (!openResources.includes(itemType) && !openProducts.includes(itemType))
    return undefined;
  const dictionary = locale === "zh" ? GLOSSARY_ZH : GLOSSARY;
  const description = dictionary[itemType];
  const price = explainExpectedPrice(game, itemType);
  return (
    <div className="space-y-1.5">
      {description && <div>{description}</div>}
      <div className="border-t border-border pt-1.5">
        <ExpectedPriceTooltip price={price} />
      </div>
    </div>
  );
}

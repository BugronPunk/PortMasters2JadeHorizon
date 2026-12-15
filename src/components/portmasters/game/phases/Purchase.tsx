"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { Button } from "@/components/ui/button";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import {
  canPay,
  completePhase1,
  explainCardPrice,
  getCardFinalCost,
  portCheapens,
  purchaseCard,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { itemColorResolver } from "@/lib/useColorPreference";
import { ITEM_NAMES_ZH, PORT_NAMES_ZH } from "@/lib/game/constants";
import { useLocale, localeName } from "@/lib/i18n";
import { materialDetailsZh } from "@/lib/i18n/pricingText";
import { bracketed, colon, uiString } from "@/lib/i18n/strings";
import { Anchor } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import { Term } from "../../Term";
import { ItemIcon } from "../../shared";
import { PriceBreakdownTooltip, priceAwareTermContent } from "../PriceTooltips";
import { ReadyFooter, RumorBanner, type PhaseSync } from "./PhaseShared";

// Every raw material and product this voyage has opened gets a price preview
// here, not just the ones that happened to roll onto this round's market
// cards. A captain planning ahead for Tea or Brocade should be able to check
// the going rate even when nobody's currently selling it. Goods no charter
// has opened yet are left out, the same rule priceAwareTermContent follows,
// since quoting a price for something the captain cannot buy only misleads.
function MarketPriceReference({
  game,
  colorFor,
}: {
  game: GameState;
  colorFor: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
  const goods = [
    ...unlockedResources(game, game.currentRound),
    ...unlockedProducts(game, game.currentRound),
  ];
  return (
    <div className="rounded-xl border border-teal-500/15 bg-teal-500/[0.03] px-3.5 py-2.5 mb-3.5">
      <div className="text-[10px] font-semibold tracking-wide text-muted-foreground/80 mb-1.5">
        {locale === "zh"
          ? "市场行情参考（悬停查看详情）"
          : "MARKET PRICE REFERENCE (hover for details)"}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 [@media(max-height:520px)]:flex-nowrap [@media(max-height:520px)]:overflow-x-auto [@media(max-height:520px)]:pb-1">
        {goods.map((item) => (
          <Term
            key={item}
            term={item}
            className="shrink-0"
            content={priceAwareTermContent(game, item, locale)}
          >
            <span
              className="shrink-0 text-[11px] whitespace-nowrap"
              style={{ color: colorFor(item) }}
            >
              <ItemIcon item={item} className="h-3 w-3" />{" "}
              {localeName(item, ITEM_NAMES_ZH, locale)}
            </span>
          </Term>
        ))}
      </div>
    </div>
  );
}

export function Purchase({
  game,
  act,
  phaseSync,
  members,
  onShowRumors,
  colorFor,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  phaseSync: PhaseSync;
  members: PublicUser[];
  onShowRumors: () => void;
  // [MANIFEST 16: Colorblind Safe Palette] Optional, falls back to the
  // plain COLORS lookup when a caller hasn't wired useColorPreference in.
  colorFor?: (item: string) => string | undefined;
}) {
  const resolveColor = itemColorResolver(colorFor);
  const { locale } = useLocale();
  // A Horizon board is held at the port of call, so every card names the same
  // port. That name is shown once above the board instead of on each card.
  const boardPort =
    game.mode === "horizon" && game.portOfCall ? game.portOfCall : null;
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Anchor className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          {uiString("phase_purchase", locale)}
        </h2>
        <Button
          variant="secondary"
          size="sm"
          className="rounded-lg"
          onClick={onShowRumors}
        >
          🔮 {uiString("broker_whisper_panel", locale)}
        </Button>
      </div>
      <RumorBanner
        intel={game.revealedIntel}
        hint={
          locale === "zh"
            ? "（密语保底的订单保证在第二阶段出现，请按需采购）。"
            : "(a matching order is guaranteed in Phase 2, buy accordingly)."
        }
      />
      <MarketPriceReference game={game} colorFor={resolveColor} />
      {boardPort && (
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Term term={boardPort}>
            <span>📍 {localeName(boardPort, PORT_NAMES_ZH, locale)}</span>
          </Term>
          <span className="text-xs font-normal text-muted-foreground">
            {uiString("port_of_call", locale)}
          </span>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {game.resourceCards.map((c) => {
          const finalCost = getCardFinalCost(game, c);
          const breakdown = explainCardPrice(game, c);
          const purchased = game.purchasedCards.includes(c.id);
          const canAfford = canPay(game, finalCost) && !purchased;
          return (
            <div
              key={c.id}
              className={cn(
                "rounded-xl border overflow-hidden flex flex-col",
                purchased
                  ? "border-emerald-500/30 bg-emerald-500/[0.04]"
                  : "border-black/10 dark:border-white/10 bg-background/50",
              )}
            >
              <div className="px-3.5 py-2 text-xs font-semibold border-b border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] flex items-center justify-between">
                <span>
                  {c.port !== boardPort && (
                    <Term term={c.port}>
                      <span>
                        📍 {localeName(c.port, PORT_NAMES_ZH, locale)}
                      </span>
                    </Term>
                  )}
                </span>
                <span className="shrink-0 whitespace-nowrap pl-2 text-muted-foreground">
                  {c.isProductCard
                    ? uiString("product", locale)
                    : uiString("raw_material", locale)}
                </span>
              </div>
              <div className="p-3.5 flex-1 space-y-1.5">
                {c.resources.map((r, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center gap-y-0.5 text-[12px]"
                  >
                    <ItemIcon item={r.type} className="mr-1.5 h-4 w-4" />
                    <Term
                      term={r.type}
                      content={priceAwareTermContent(game, r.type, locale)}
                    >
                      <span
                        className="font-medium"
                        style={{ color: resolveColor(r.type) }}
                      >
                        {localeName(r.type, ITEM_NAMES_ZH, locale)}
                      </span>
                    </Term>
                    <span className="mx-1.5">×{r.quantity}</span>
                    {!c.isProductCard && portCheapens(c.port, r.type) && (
                      <span className="mr-1.5 whitespace-nowrap rounded bg-emerald-500/15 px-1.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {uiString("cheaper_here", locale)}
                      </span>
                    )}
                    <span className="ml-auto whitespace-nowrap text-muted-foreground">
                      {uiString("per_unit", locale)}
                      {colon(locale)}
                      {r.price}💰
                    </span>
                  </div>
                ))}
                {c.isProductCard && c.resources[0].materialCost ? (
                  <div className="text-[10px] text-muted-foreground pl-6">
                    {locale === "zh"
                      ? `📦 材料成本：${c.resources[0].materialCost} 金币（${materialDetailsZh(c.resources[0].materialDetails ?? "")}）`
                      : `📦 Mat Cost: ${c.resources[0].materialCost} Gold (${c.resources[0].materialDetails})`}
                  </div>
                ) : null}
                <div className="pt-2 mt-1 border-t border-dashed border-black/10 dark:border-white/10">
                  <Term
                    content={<PriceBreakdownTooltip breakdown={breakdown} />}
                  >
                    <span className="text-rose-600 dark:text-rose-400 font-bold text-sm">
                      💰 {locale === "zh" ? "合计" : "Total"}: {finalCost}{" "}
                      {uiString("gold", locale)}
                    </span>
                  </Term>
                  {finalCost < c.totalCost && (
                    <span className="text-muted-foreground text-[10px] ml-1">
                      {locale === "zh"
                        ? `（原价 ${c.totalCost}）`
                        : `(Was ${c.totalCost})`}
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3 pt-0">
                <Button
                  className={cn(
                    "w-full rounded-lg",
                    canAfford ? "pm-grad-emerald text-white" : "",
                  )}
                  variant={canAfford ? "default" : "secondary"}
                  disabled={!canAfford}
                  onClick={() => act((g, l) => purchaseCard(g, c.id, l))}
                >
                  {purchased
                    ? `✅ ${uiString("already_purchased", locale)}`
                    : `🛒 ${uiString("buy", locale)}${bracketed(`${finalCost}💰`, locale)}`}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          locale === "zh"
            ? "✅ 完成采购，继续"
            : "✅ Complete Purchase, Continue"
        }
        onConfirm={() => phaseSync.markReady((g, l) => completePhase1(g, l))}
      />
    </div>
  );
}

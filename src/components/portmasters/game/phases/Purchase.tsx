"use client";

import type { Act } from "@/lib/useGameSession";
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
import { itemColorResolver } from "@/lib/useColorPreference";
import { ITEM_NAMES_ZH, PORT_NAMES_ZH } from "@/lib/game/constants";
import { useLocale, localeName } from "@/lib/i18n";
import { materialDetailsZh } from "@/lib/i18n/pricingText";
import { bracketed, colon, uiString } from "@/lib/i18n/strings";
import type { PublicUser } from "@/lib/api";
import { Term } from "../../Term";
import { Grid, ItemIcon, Pill, SectionLabel } from "../../shared";
import { PriceBreakdownTooltip, priceAwareTermContent } from "../PriceTooltips";
import {
  PhaseHeader,
  ReadyFooter,
  RumorBanner,
  type PhaseSync,
} from "./PhaseShared";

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
    <div className="grid gap-1.5 short:flex short:items-center short:gap-2.5">
      <SectionLabel className="shrink-0">
        {locale === "zh" ? "市场行情参考" : "Going rates"}{" "}
        <span className="short:hidden">
          {locale === "zh" ? "（点按查看详情）" : "(tap a good for details)"}
        </span>
      </SectionLabel>
      <div className="pm-strip short:flex-1">
        {goods.map((item) => (
          <Term
            key={item}
            term={item}
            className="pm-chip border-border bg-inset no-underline"
            content={priceAwareTermContent(game, item, locale)}
          >
            <ItemIcon item={item} />
            <span style={{ color: colorFor(item) }}>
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
  act: Act;
  phaseSync: PhaseSync;
  members: PublicUser[];
  onShowRumors: () => void;
  // [MANIFEST 16: Colorblind Safe Palette] Optional, falls back to the
  // plain COLORS lookup when a caller hasn't wired useColorPreference in.
  colorFor?: (item: string) => string | undefined;
}) {
  const resolveColor = itemColorResolver(colorFor);
  const { locale } = useLocale();
  const zh = locale === "zh";
  // A Horizon board is held at the port of call, so every card names the same
  // port. That name is shown once above the board instead of on each card.
  const boardPort =
    game.mode === "horizon" && game.portOfCall ? game.portOfCall : null;
  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="⚓"
        title={uiString("phase_purchase", locale)}
        lead={
          boardPort && (
            <>
              <Term term={boardPort}>
                <strong className="text-foreground">
                  📍 {localeName(boardPort, PORT_NAMES_ZH, locale)}
                </strong>
              </Term>{" "}
              · {uiString("port_of_call", locale)}
            </>
          )
        }
        hint={
          boardPort
            ? undefined
            : zh
              ? "从各港的货主手中购入材料与成品。"
              : "Buy materials and finished goods from the merchants at each port."
        }
      >
        <Button variant="secondary" size="sm" onClick={onShowRumors}>
          🔮 {uiString("broker_whisper_panel", locale)}
        </Button>
      </PhaseHeader>
      <RumorBanner
        intel={game.revealedIntel}
        hint={
          zh
            ? "（密语保底的订单保证在第二阶段出现，请按需采购）。"
            : "(a matching order is guaranteed in Phase 2, buy accordingly)."
        }
      />
      <MarketPriceReference game={game} colorFor={resolveColor} />
      <Grid min="14.5rem">
        {game.resourceCards.map((c) => {
          const finalCost = getCardFinalCost(game, c);
          const breakdown = explainCardPrice(game, c);
          const purchased = game.purchasedCards.includes(c.id);
          const canAfford = canPay(game, finalCost) && !purchased;
          return (
            <div
              key={c.id}
              className="pm-card"
              data-tone={
                purchased ? "jade" : c.isProductCard ? "violet" : "teal"
              }
              data-selected={purchased || undefined}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                {c.port !== boardPort && (
                  <Term term={c.port}>
                    <strong className="text-sm">
                      📍 {localeName(c.port, PORT_NAMES_ZH, locale)}
                    </strong>
                  </Term>
                )}
                <Pill tone={c.isProductCard ? "violet" : "teal"}>
                  {c.isProductCard
                    ? uiString("product", locale)
                    : uiString("raw_material", locale)}
                </Pill>
              </div>
              <ul className="@container flex-1 space-y-1">
                {c.resources.map((r, i) => (
                  // The name may run on to a second line; the price keeps its
                  // place at the end of the first, in one column.
                  <li key={i} className="flex items-baseline gap-x-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <ItemIcon item={r.type} />{" "}
                      <Term
                        term={r.type}
                        content={priceAwareTermContent(game, r.type, locale)}
                      >
                        <span
                          className="font-bold"
                          style={{ color: resolveColor(r.type) }}
                        >
                          {localeName(r.type, ITEM_NAMES_ZH, locale)}
                        </span>
                      </Term>{" "}
                      <span className="pm-num">×{r.quantity}</span>
                      {!c.isProductCard && portCheapens(c.port, r.type) && (
                        <>
                          {" "}
                          <Pill tone="jade" className="align-middle">
                            {uiString("cheaper_here", locale)}
                          </Pill>
                        </>
                      )}
                    </span>
                    <span className="pm-num shrink-0 text-xs text-muted-foreground">
                      <span
                        className={zh ? undefined : "@max-[13.6rem]:hidden"}
                      >
                        {uiString("per_unit", locale)}
                        {colon(locale)}
                      </span>
                      {!zh && <span className="@min-[13.6rem]:hidden">@</span>}
                      {r.price}💰
                    </span>
                  </li>
                ))}
                {c.isProductCard && c.resources[0].materialCost ? (
                  <li className="pm-wrap text-xs text-muted-foreground">
                    {zh
                      ? `📦 材料成本：${c.resources[0].materialCost} 金币（${materialDetailsZh(c.resources[0].materialDetails ?? "")}）`
                      : `📦 Mat Cost: ${c.resources[0].materialCost} Gold (${c.resources[0].materialDetails})`}
                  </li>
                ) : null}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border pt-2">
                <span className="min-w-0 text-sm">
                  <Term
                    content={<PriceBreakdownTooltip breakdown={breakdown} />}
                  >
                    <strong className="pm-num">
                      💰 {zh ? "合计" : "Total"}
                      {colon(locale)}
                      {finalCost} {uiString("gold", locale)}
                    </strong>
                  </Term>
                  {finalCost < c.totalCost && (
                    <span className="ml-1 text-xs whitespace-nowrap text-muted-foreground">
                      {zh ? `（原价 ${c.totalCost}）` : `(Was ${c.totalCost})`}
                    </span>
                  )}
                </span>
                <Button
                  size="sm"
                  className="flex-auto whitespace-nowrap"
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
      </Grid>
      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={zh ? "✅ 完成采购，继续" : "✅ Complete Purchase, Continue"}
        onConfirm={() => phaseSync.markReady((g, l) => completePhase1(g, l))}
      />
    </div>
  );
}

"use client";

import type { Act } from "@/lib/useGameSession";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityInput } from "@/components/ui/quantityInput";
import {
  BROKERS_FAVOR_UNLOCK_LEVEL,
  ITEM_NAMES_ZH,
  PORT_NAMES_ZH,
  PRODUCTS,
  RESOURCES,
} from "@/lib/game/constants";
import {
  AGE_BROKER_COMMISSION_MULTIPLIER,
  currentAgeId,
} from "@/lib/game/ages";
import { useLocale, localeName } from "@/lib/i18n";
import { bracketed, colon, uiString } from "@/lib/i18n/strings";
import { entityNameZh } from "@/lib/i18n/pricingText";
import {
  callBrokersFavor,
  completeOrder,
  completePhase2,
  explainVAT,
  isGuaranteedOrder,
  quoteOrder,
  type PriceBreakdown,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { itemColorResolver } from "@/lib/useColorPreference";
import type { PublicUser } from "@/lib/api";
import { Term } from "../../Term";
import { Grid, ItemIcon, Notice, Pill } from "../../shared";
import { PriceBreakdownTooltip } from "../PriceTooltips";
import {
  PhaseHeader,
  ReadyFooter,
  RumorBanner,
  type PhaseSync,
} from "./PhaseShared";

// A deduction, with its sign, unless there is nothing to deduct.
function minus(n: number) {
  return n > 0 ? `−${n}` : "0";
}

export function Orders({
  game,
  act,
  phaseSync,
  members,
  colorFor,
}: {
  game: GameState;
  act: Act;
  phaseSync: PhaseSync;
  members: PublicUser[];
  // [MANIFEST 16: Colorblind Safe Palette] Optional, falls back to the
  // plain COLORS lookup when a caller hasn't wired useColorPreference in.
  colorFor?: (item: string) => string | undefined;
}) {
  const resolveColor = itemColorResolver(colorFor);
  const { locale } = useLocale();
  const zh = locale === "zh";
  const age = currentAgeId();
  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="💰"
        tone="gold"
        title={uiString("phase_trade", locale)}
        hint={
          zh
            ? "从货舱交付订单，换取金币与声望。"
            : "Deliver orders from your hold for Gold and Reputation."
        }
      />
      <RumorBanner
        intel={game.revealedIntel}
        hint={zh ? "（寻找下方 🔮 标记）。" : "(look for the 🔮 badge below)."}
      />
      <Grid min="15.5rem">
        {game.customerCards.map((o) => {
          const canComplete = o.resources.every(
            (r) => (game.inventory[r.type] || 0) >= r.required!,
          );
          const completed = game.completedOrders.includes(o.id);
          // The engine's own quote, the exact numbers completeOrder settles
          // with, so freight and net include every boon and module in play.
          const quote = quoteOrder(game, o, age);
          const transport = quote.freight;
          const netProfit = quote.net;
          const totalVat = quote.vat;
          const vatBreakdown: PriceBreakdown | null = o.isProductOrder
            ? explainVAT(
                game,
                o.resources[0].type,
                o.reward / o.resources[0].required!,
              )
            : null;
          const brokerCommission = quote.commission;
          const brokerCommissionPct = quote.commissionPercent;
          const matchesIntel = isGuaranteedOrder(game, o.id);
          return (
            <article
              key={o.id}
              className="pm-card"
              data-tone={
                o.isMandate
                  ? "gold"
                  : o.isBrokerFavor || matchesIntel
                    ? "violet"
                    : undefined
              }
              data-selected={completed || undefined}
            >
              <div className="grid justify-items-start gap-1">
                <h3 className="text-base leading-snug font-bold">
                  📍 {localeName(o.demandPort, PORT_NAMES_ZH, locale)}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* What sets an order apart comes first, as a filled badge
                      that never depends on its color alone. */}
                  {o.isMandate ? (
                    <Pill tone="gold" data-solid>
                      📜{" "}
                      <Term term={o.isLevy ? "Levy" : "Emperor's Mandate"}>
                        {uiString("emperor_mandate", locale)}
                      </Term>
                    </Pill>
                  ) : o.isBrokerFavor ? (
                    <Pill tone="violet" data-solid>
                      🤝{" "}
                      <Term term="Broker's Favor">
                        {zh ? "牙行恩惠" : "Broker's Favor"}
                      </Term>
                    </Pill>
                  ) : (
                    matchesIntel && (
                      <Pill tone="violet" data-solid>
                        🔮{" "}
                        <Term term="Guaranteed">
                          {uiString("guaranteed", locale)}
                        </Term>
                      </Pill>
                    )
                  )}
                  <span className="text-xs text-muted-foreground">
                    {o.isMandate
                      ? zh
                        ? "朝廷旨意"
                        : "Imperial Commission"
                      : o.isProductOrder
                        ? zh
                          ? "成品需求"
                          : "Finished Goods Demand"
                        : zh
                          ? "原材料需求"
                          : "Raw Material Demand"}
                  </span>
                </div>
              </div>

              <ul className="grid gap-1">
                {o.resources.map((r, i) => {
                  const held = game.inventory[r.type] || 0;
                  const has = held >= r.required!;
                  return (
                    <li
                      key={i}
                      className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm"
                    >
                      <span aria-hidden>{has ? "✅" : "❌"}</span>
                      <ItemIcon item={r.type} />
                      <Term term={r.type}>
                        <span
                          className="font-bold"
                          style={{ color: resolveColor(r.type) }}
                        >
                          {localeName(r.type, ITEM_NAMES_ZH, locale)}
                        </span>
                      </Term>
                      <span className="pm-num">×{r.required}</span>
                      <span
                        className={cn(
                          "pm-num ml-auto text-xs font-semibold",
                          has ? "text-jade-ink" : "text-vermilion-ink",
                        )}
                      >
                        {zh ? "库存" : "Inv"}
                        {colon(locale)}
                        {held}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <div className="flex-1">
                <div className="pm-kv">
                  <span>{uiString("reward", locale)}</span>
                  <span className="pm-num">
                    {o.reward} {uiString("gold", locale)}
                  </span>
                </div>
                <div className="pm-kv">
                  <Term
                    content={
                      <PriceBreakdownTooltip
                        breakdown={quote.freightBreakdown}
                      />
                    }
                  >
                    ⚓ {uiString("freight", locale)}
                  </Term>
                  <span className="pm-num text-vermilion-ink">
                    {minus(transport)} {uiString("gold", locale)}
                  </span>
                </div>
                {o.isProductOrder && vatBreakdown && (
                  <div className="pm-kv">
                    <Term
                      content={
                        <div className="space-y-1">
                          <div className="font-bold">
                            {zh ? "单件明细" : "Per unit"}
                          </div>
                          <PriceBreakdownTooltip breakdown={vatBreakdown} />
                        </div>
                      }
                    >
                      🧾 {zh ? `预计${uiString("vat", locale)}` : "Est. VAT"}
                    </Term>
                    <span className="pm-num text-vermilion-ink">
                      {minus(totalVat)} {uiString("gold", locale)}
                    </span>
                  </div>
                )}
                {o.isBrokerFavor && (
                  <div className="pm-kv">
                    <span>
                      {zh
                        ? `🤝 牙行抽成（${brokerCommissionPct}%）`
                        : `🤝 Broker's cut (${brokerCommissionPct}%)`}
                    </span>
                    <span className="pm-num text-vermilion-ink">
                      {minus(brokerCommission)} {uiString("gold", locale)}
                    </span>
                  </div>
                )}
                {quote.bonuses.length > 0 && (
                  <p className="pm-wrap border-t border-border pt-1.5 text-xs text-jade-ink">
                    ✨{" "}
                    {quote.bonuses.map((b, idx) => {
                      const signed = `${b.amount >= 0 ? "+" : ""}${b.amount}`;
                      const label = zh
                        ? (entityNameZh(b.name) ?? b.name)
                        : b.name;
                      const termKey = b.name.replace(/'s Edict$/, "");
                      return (
                        <span key={`${b.name}:${idx}`}>
                          {idx > 0 && (zh ? "、" : ", ")}
                          <Term term={termKey}>{label}</Term> {signed}
                        </span>
                      );
                    })}{" "}
                    {uiString("gold", locale)}
                  </p>
                )}
              </div>

              <Button
                className="w-full"
                variant={canComplete && !completed ? "default" : "secondary"}
                disabled={!canComplete || completed}
                onClick={() => act((g, l) => completeOrder(g, o.id, l, age))}
              >
                {completed
                  ? `✅ ${zh ? "已完成" : "Completed"}`
                  : `🤝 ${uiString("deliver", locale)}${bracketed(`${zh ? "净收" : "Net"} ${netProfit}💰`, locale)}`}
              </Button>
            </article>
          );
        })}
      </Grid>
      <BrokersFavor game={game} act={act} />
      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={zh ? "✅ 完成贸易，继续" : "✅ Complete Trades, Continue"}
        onConfirm={() => phaseSync.markReady((g, l) => completePhase2(g, l))}
      />
    </div>
  );
}

// The Broker's one favor a voyage: pick a good from the hold, say how much,
// and a buyer is guaranteed for it.
function BrokersFavor({ game, act }: { game: GameState; act: Act }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const age = currentAgeId();
  const discountPct = Math.round((1 - AGE_BROKER_COMMISSION_MULTIPLIER) * 100);
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const sellable = [...RESOURCES, ...PRODUCTS].filter(
    (it) => (game.inventory[it] || 0) > 0,
  );
  const held = item ? game.inventory[item] || 0 : 0;
  const close = () => {
    setOpen(false);
    setItem(null);
  };

  if (game.renownLevel < BROKERS_FAVOR_UNLOCK_LEVEL) {
    const toGo = BROKERS_FAVOR_UNLOCK_LEVEL - game.renownLevel;
    return (
      <Notice tone="ink" icon="🔒">
        {zh ? (
          <>
            <strong>牙行恩惠</strong>在名望等级 {BROKERS_FAVOR_UNLOCK_LEVEL}{" "}
            级解锁：每次航程可调用一次，为你舱中已有的货物找来一位保证收购的买家。你目前是名望等级{" "}
            {game.renownLevel} 级，还差 {toGo} 级。
          </>
        ) : (
          <>
            <strong>Broker&apos;s Favor</strong> unlocks at Renown Level{" "}
            {BROKERS_FAVOR_UNLOCK_LEVEL}: call one in once per voyage to summon
            a guaranteed buyer for a good already in your hold. You&apos;re
            Renown Level {game.renownLevel} now, {toGo} to go.
          </>
        )}
      </Notice>
    );
  }
  if (game.brokersFavorUsed) return null;

  return (
    <section className="pm-card" data-tone="violet">
      <h3 className="text-base font-bold">
        🤝{" "}
        {!open
          ? zh
            ? "牙行恩惠"
            : "Broker's Favor"
          : !item
            ? zh
              ? "哪种货物需要买家？"
              : "Which good needs a buyer?"
            : zh
              ? `牙行该替你卖出多少${localeName(item, ITEM_NAMES_ZH, locale)}？`
              : `How much ${item} should the Broker sell?`}
      </h3>
      {!open ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p className="pm-wrap flex-[1_1_16rem] text-sm text-muted-foreground">
            {zh
              ? "每次航程一次：从舱中任选一种货物与数量，牙行会为你找来保证收购的买家。要价越高，牙行的抽成也越多。"
              : "Once per voyage: summon a guaranteed buyer for as much of a good as you choose from your hold. The bigger the ask, the bigger the Broker's cut."}
          </p>
          <Button className="pm-grad-violet" onClick={() => setOpen(true)}>
            {zh ? "调用恩惠" : "Call in a Favor"}
          </Button>
        </div>
      ) : !item ? (
        <>
          {sellable.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {sellable.map((it) => (
                <Button
                  key={it}
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setItem(it);
                    setQty(game.inventory[it] || 1);
                  }}
                >
                  <ItemIcon item={it} /> {localeName(it, ITEM_NAMES_ZH, locale)}{" "}
                  ({game.inventory[it]})
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {zh
                ? "你的货舱空空如也，眼下没有货可托牙行出售。"
                : "Your hold is empty, so there is nothing for the Broker to sell right now."}
            </p>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="self-start"
            onClick={close}
          >
            {zh ? "取消" : "Cancel"}
          </Button>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <QuantityInput
              value={qty}
              onCommit={setQty}
              min={1}
              max={held}
              aria-label={
                zh
                  ? `要卖出多少${localeName(item, ITEM_NAMES_ZH, locale)}`
                  : `How much ${item} to sell`
              }
              className="w-24"
            />
            <span className="text-sm text-muted-foreground">
              {zh ? `舱中共有 ${held} 件` : `of ${held} in your hold`}
            </span>
          </div>
          <p className="pm-wrap text-sm text-muted-foreground">
            {zh
              ? "要价越高收益越多，牙行的抽成也随之增长，因此一次恩惠永远无法左右整段航程。"
              : "A bigger ask pays out more, but the Broker's cut grows with it too, so a single favor can never swing the whole voyage."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="pm-grad-violet"
              onClick={() => {
                act((g, l) => callBrokersFavor(g, item, qty, l));
                close();
              }}
            >
              {zh ? "确认调用恩惠" : "Call in the Favor"}
            </Button>
            <Button variant="ghost" onClick={() => setItem(null)}>
              {zh ? "返回" : "Back"}
            </Button>
          </div>
        </>
      )}
      {age === "broker" && (
        <p
          data-age-broker-hint
          className="text-xs font-semibold text-violet-ink"
        >
          {zh
            ? `📜 牙行时代：牙行恩惠的抽成减少 ${discountPct}%。`
            : `📜 Age of the Broker: the Broker's Favor commission is ${discountPct}% lighter.`}
        </p>
      )}
    </section>
  );
}

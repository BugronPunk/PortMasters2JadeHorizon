"use client";

import type { LogLine } from "@/lib/game/logEntry";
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
import { Coins } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import { Term } from "../../Term";
import { ItemIcon } from "../../shared";
import { PriceBreakdownTooltip } from "../PriceTooltips";
import { ReadyFooter, RumorBanner, type PhaseSync } from "./PhaseShared";

export function Orders({
  game,
  act,
  phaseSync,
  members,
  colorFor,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  phaseSync: PhaseSync;
  members: PublicUser[];
  // [MANIFEST 16: Colorblind Safe Palette] Optional, falls back to the
  // plain COLORS lookup when a caller hasn't wired useColorPreference in.
  colorFor?: (item: string) => string | undefined;
}) {
  const resolveColor = itemColorResolver(colorFor);
  const { locale } = useLocale();
  const age = currentAgeId();
  const brokerDiscountPct = Math.round(
    (1 - AGE_BROKER_COMMISSION_MULTIPLIER) * 100,
  );
  const [favorOpen, setFavorOpen] = useState(false);
  const [favorItem, setFavorItem] = useState<string | null>(null);
  const [favorQty, setFavorQty] = useState(1);
  const favorUnlocked = game.renownLevel >= BROKERS_FAVOR_UNLOCK_LEVEL;
  const sellableGoods = [...RESOURCES, ...PRODUCTS].filter(
    (it) => (game.inventory[it] || 0) > 0,
  );
  const favorHeld = favorItem ? game.inventory[favorItem] || 0 : 0;
  const closeFavor = () => {
    setFavorOpen(false);
    setFavorItem(null);
  };
  return (
    <div>
      <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <Coins className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        {uiString("phase_trade", locale)}
      </h2>
      <RumorBanner
        intel={game.revealedIntel}
        hint={
          locale === "zh"
            ? "（寻找下方 🔮 标记）。"
            : "(look for the 🔮 badge below)."
        }
      />
      {!favorUnlocked && (
        <div className="rounded-lg border border-dashed border-violet-500/25 bg-violet-500/[0.04] px-3.5 py-2.5 mb-3.5 text-xs text-muted-foreground">
          {locale === "zh" ? (
            <>
              🔒 <strong className="text-foreground">牙行恩惠</strong>
              在名望等级 {BROKERS_FAVOR_UNLOCK_LEVEL}{" "}
              级解锁：每段航程可调用一次，为你舱中已有的货物找来一位保证收购的买家。你目前是名望等级{" "}
              {game.renownLevel} 级，还差{" "}
              {BROKERS_FAVOR_UNLOCK_LEVEL - game.renownLevel} 级。
            </>
          ) : (
            <>
              🔒 <strong className="text-foreground">Broker's Favor</strong>{" "}
              unlocks at Renown Level {BROKERS_FAVOR_UNLOCK_LEVEL}: call one in
              once per voyage to summon a guaranteed buyer for a good already in
              your hold. You're Renown Level {game.renownLevel} now,{" "}
              {BROKERS_FAVOR_UNLOCK_LEVEL - game.renownLevel} to go.
            </>
          )}
        </div>
      )}
      {favorUnlocked && !game.brokersFavorUsed && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.07] px-3.5 py-2.5 mb-3.5 text-xs">
          {!favorOpen ? (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {locale === "zh" ? (
                <span>
                  <strong>🤝 牙行恩惠</strong>
                  （每段航程一次）：从舱中任选一种货物与数量，牙行会为你找来保证收购的买家。要价越高，牙行的抽成也越多。
                </span>
              ) : (
                <span>
                  <strong>🤝 Broker's Favor</strong> (once per voyage): summon a
                  guaranteed buyer for as much of a good as you choose from your
                  hold. The bigger the ask, the bigger the Broker's cut.
                </span>
              )}
              <Button
                size="sm"
                className="pm-grad-violet text-white font-semibold rounded-lg shrink-0 hover:opacity-95"
                onClick={() => setFavorOpen(true)}
              >
                {locale === "zh" ? "调用恩惠" : "Call in a Favor"}
              </Button>
            </div>
          ) : !favorItem ? (
            <div className="space-y-2">
              <div className="font-semibold">
                {locale === "zh"
                  ? "🤝 哪种货物需要买家？"
                  : "🤝 Which good needs a buyer?"}
              </div>
              {sellableGoods.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {sellableGoods.map((it) => (
                    <Button
                      key={it}
                      size="sm"
                      variant="secondary"
                      className="rounded-lg"
                      onClick={() => {
                        setFavorItem(it);
                        setFavorQty(game.inventory[it] || 1);
                      }}
                    >
                      <ItemIcon item={it} className="h-3.5 w-3.5" />{" "}
                      {localeName(it, ITEM_NAMES_ZH, locale)} (
                      {game.inventory[it]})
                    </Button>
                  ))}
                </div>
              ) : (
                <div className="text-muted-foreground">
                  {locale === "zh"
                    ? "你的货舱空空如也，眼下没有货可托牙行出售。"
                    : "Your hold is empty, so there is nothing for the Broker to sell right now."}
                </div>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="rounded-lg"
                onClick={closeFavor}
              >
                {locale === "zh" ? "取消" : "Cancel"}
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="font-semibold">
                <ItemIcon item={favorItem} className="h-4 w-4" />{" "}
                {locale === "zh"
                  ? `牙行该替你卖出多少${localeName(favorItem, ITEM_NAMES_ZH, locale)}？`
                  : `How much ${favorItem} should the Broker sell?`}
              </div>
              <div className="flex items-center gap-2">
                <QuantityInput
                  value={favorQty}
                  onCommit={setFavorQty}
                  min={1}
                  max={favorHeld}
                  aria-label={
                    locale === "zh"
                      ? `要卖出多少${localeName(favorItem, ITEM_NAMES_ZH, locale)}`
                      : `How much ${favorItem} to sell`
                  }
                  className="w-20 h-9"
                />
                <span className="text-muted-foreground">
                  {locale === "zh"
                    ? `舱中共有 ${favorHeld} 件`
                    : `of ${favorHeld} in your hold`}
                </span>
              </div>
              <p className="text-muted-foreground">
                {locale === "zh"
                  ? "要价越高收益越多，牙行的抽成也随之增长，因此一次恩惠永远无法左右整段航程。"
                  : "A bigger ask pays out more, but the Broker's cut grows with it too, so a single favor can never swing the whole voyage."}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="pm-grad-violet text-white font-semibold rounded-lg hover:opacity-95"
                  onClick={() => {
                    act((g, l) => callBrokersFavor(g, favorItem, favorQty, l));
                    closeFavor();
                  }}
                >
                  {locale === "zh" ? "确认调用恩惠" : "Call in the Favor"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-lg"
                  onClick={() => setFavorItem(null)}
                >
                  {locale === "zh" ? "返回" : "Back"}
                </Button>
              </div>
            </div>
          )}
          {age === "broker" && (
            <div
              data-age-broker-hint
              className="mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
            >
              {locale === "zh"
                ? `📜 牙行时代：牙行恩惠的抽成减少 ${brokerDiscountPct}%。`
                : `📜 Age of the Broker: the Broker's Favor commission is ${brokerDiscountPct}% lighter.`}
            </div>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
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
          const brokerCommissionPct =
            o.reward > 0 ? Math.round((brokerCommission / o.reward) * 100) : 0;
          const matchesIntel = isGuaranteedOrder(game, o.id);
          return (
            <div
              key={o.id}
              className={cn(
                "rounded-xl border overflow-hidden flex flex-col",
                // Harbor gold, filled rather than outlined. The intel
                // "Guaranteed" highlight already owns amber as a thin outline,
                // so filled versus outlined keeps the two distinguishable
                // without relying on hue alone.
                o.isMandate
                  ? "border-amber-400/70 bg-gradient-to-br from-amber-400/[0.18] to-amber-500/[0.06] shadow-[0_0_0_1px_rgba(245,190,80,0.25)]"
                  : o.isBrokerFavor
                    ? "border-emerald-500/45 bg-emerald-500/[0.05]"
                    : matchesIntel
                      ? "border-amber-500/40 bg-amber-500/[0.04]"
                      : "border-black/10 dark:border-white/10 bg-background/50",
              )}
            >
              <div className="px-3.5 py-2 text-xs font-semibold border-b border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] flex items-center justify-between gap-2">
                <span>
                  📍 {localeName(o.demandPort, PORT_NAMES_ZH, locale)}{" "}
                  <span className="text-muted-foreground">
                    {o.isMandate
                      ? locale === "zh"
                        ? "· 朝廷旨意"
                        : "· Imperial Commission"
                      : o.isProductOrder
                        ? locale === "zh"
                          ? "· 成品需求"
                          : "· Finished Product Demand"
                        : locale === "zh"
                          ? "· 原材料需求"
                          : "· Raw Material Demand"}
                  </span>
                </span>
                {o.isMandate ? (
                  <span className="pm-text-gold shrink-0 font-bold">
                    📜{" "}
                    <Term term={o.isLevy ? "Levy" : "Emperor's Mandate"}>
                      {uiString("emperor_mandate", locale)}
                    </Term>
                  </span>
                ) : o.isBrokerFavor ? (
                  <span className="text-emerald-600 dark:text-emerald-400 shrink-0">
                    🤝{" "}
                    <Term term="Broker's Favor">
                      {locale === "zh" ? "牙行恩惠" : "Broker's Favor"}
                    </Term>
                  </span>
                ) : (
                  matchesIntel && (
                    <span className="text-amber-600 dark:text-amber-400 shrink-0">
                      🔮{" "}
                      <Term term="Guaranteed">
                        {uiString("guaranteed", locale)}
                      </Term>
                    </span>
                  )
                )}
              </div>
              <div className="p-3.5 flex-1 space-y-1.5">
                {o.resources.map((r, i) => {
                  const has = (game.inventory[r.type] || 0) >= r.required!;
                  return (
                    <div key={i} className="flex items-center text-[12px]">
                      <span className="mr-1.5">{has ? "✅" : "❌"}</span>
                      <ItemIcon item={r.type} className="mr-1.5 h-4 w-4" />
                      <Term term={r.type}>
                        <span
                          className="font-medium"
                          style={{ color: resolveColor(r.type) }}
                        >
                          {localeName(r.type, ITEM_NAMES_ZH, locale)}
                        </span>
                      </Term>
                      <span className="mx-1.5">×{r.required}</span>
                      <span
                        className="ml-auto text-[10px]"
                        style={{ color: has ? "#10b981" : "#f43f5e" }}
                      >
                        {locale === "zh" ? "库存" : "Inv"}:{" "}
                        {game.inventory[r.type] || 0}
                      </span>
                    </div>
                  );
                })}
                <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-1.5">
                  <Term
                    content={
                      <PriceBreakdownTooltip
                        breakdown={quote.freightBreakdown}
                      />
                    }
                  >
                    ⚓ {uiString("freight", locale)}
                    {colon(locale)}
                    {transport} {uiString("gold", locale)}
                  </Term>
                </div>
                <div
                  className={cn(
                    "text-[13px] font-semibold mt-0.5",
                    netProfit >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400",
                  )}
                >
                  💰 {uiString("reward", locale)}
                  {colon(locale)}
                  {o.reward} {uiString("gold", locale)} 📊{" "}
                  {locale === "zh" ? "净收" : "Net"}
                  {colon(locale)}
                  {netProfit} {uiString("gold", locale)}
                </div>
                {quote.bonuses.length > 0 && (
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300 pm-wrap">
                    ✨{" "}
                    {quote.bonuses.map((b, idx) => {
                      const signed = `${b.amount >= 0 ? "+" : ""}${b.amount}`;
                      const label =
                        locale === "zh"
                          ? (entityNameZh(b.name) ?? b.name)
                          : b.name;
                      const termKey = b.name.replace(/'s edict$/, "");
                      return (
                        <span key={`${b.name}:${idx}`}>
                          {idx > 0 && (locale === "zh" ? "、" : ", ")}
                          <Term term={termKey}>{label}</Term> {signed}
                        </span>
                      );
                    })}{" "}
                    {uiString("gold", locale)}
                  </div>
                )}
                {o.isBrokerFavor && (
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300">
                    {locale === "zh"
                      ? `🤝 牙行抽成（${brokerCommissionPct}%）：${brokerCommission} 金币`
                      : `🤝 Broker's cut (${brokerCommissionPct}%): ${brokerCommission} Gold`}
                  </div>
                )}
                {o.isProductOrder && vatBreakdown && (
                  <div className="text-[10px] text-muted-foreground">
                    <Term
                      content={
                        <PriceBreakdownTooltip breakdown={vatBreakdown} />
                      }
                    >
                      🧾{" "}
                      {locale === "zh"
                        ? `预计${uiString("vat", locale)}`
                        : "Est. VAT"}
                      : {totalVat} {uiString("gold", locale)}{" "}
                      {locale === "zh"
                        ? "（悬停查看单价明细）"
                        : "(per unit shown on hover)"}
                    </Term>
                  </div>
                )}
              </div>
              <div className="p-3 pt-0">
                <Button
                  className={cn(
                    "w-full rounded-lg",
                    canComplete && !completed
                      ? "pm-grad-primary text-white"
                      : "",
                  )}
                  variant={canComplete && !completed ? "default" : "secondary"}
                  disabled={!canComplete || completed}
                  onClick={() => act((g, l) => completeOrder(g, o.id, l, age))}
                >
                  {completed
                    ? `✅ ${locale === "zh" ? "已完成" : "Completed"}`
                    : `🤝 ${uiString("deliver", locale)}${bracketed(`${locale === "zh" ? "净收" : "Net"} ${netProfit}💰`, locale)}`}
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
          locale === "zh" ? "✅ 完成贸易，继续" : "✅ Complete Trades, Continue"
        }
        onConfirm={() => phaseSync.markReady((g, l) => completePhase2(g, l))}
      />
    </div>
  );
}

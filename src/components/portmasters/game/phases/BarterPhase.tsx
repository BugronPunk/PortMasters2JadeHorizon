"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityInput } from "@/components/ui/quantityInput";
import { ICONS, ITEM_NAMES_ZH, countedGood } from "@/lib/game/constants";
import { completeBarterPhase, getOwnedAmount } from "@/lib/game/engine";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { itemColorResolver } from "@/lib/useColorPreference";
import { Handshake, X } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import type { BarterOffer } from "@/lib/useBarter";
import {
  AGE_TRADER_MAX_TRADES,
  AGE_TRADER_REPUTATION_PER_TRADE,
  currentAgeId,
} from "@/lib/game/ages";
import { useLocale, localeName } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { Term } from "../../Term";
import { ItemIcon } from "../../shared";
import { ReadyFooter, type Barter, type PhaseSync } from "./PhaseShared";

export function BarterPhase({
  game,
  barter,
  myUserId,
  phaseSync,
  members,
  colorFor,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  barter: Barter;
  myUserId: string;
  phaseSync: PhaseSync;
  members: PublicUser[];
  colorFor?: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
  const age = currentAgeId();
  const resolveColor = itemColorResolver(colorFor);
  const unlockedItems = [
    "Gold",
    ...unlockedResources(game, game.currentRound),
    ...unlockedProducts(game, game.currentRound),
  ];
  const offerItems = unlockedItems.concat(
    Object.keys(game.inventory).filter(
      (k) => !unlockedItems.includes(k) && getOwnedAmount(game, k) > 0,
    ),
  );
  const [offerItem, setOfferItem] = useState<string>("Hemp");
  const [offerAmount, setOfferAmount] = useState(1);
  const [requestItem, setRequestItem] = useState<string>("Gold");
  const [requestAmount, setRequestAmount] = useState(1);
  const [targetUserId, setTargetUserId] = useState("");

  const owned = getOwnedAmount(game, offerItem);
  const sameItem = offerItem === requestItem;
  const validAmounts =
    Number.isInteger(offerAmount) &&
    offerAmount >= 1 &&
    Number.isInteger(requestAmount) &&
    requestAmount >= 1;
  const canPost = !sameItem && validAmounts && offerAmount <= owned;
  const otherMembers = members.filter((m) => m.id !== myUserId);

  function submitOffer() {
    if (!canPost) return;
    // Server confirms valid posts via barter:posted before escrowing local goods.
    barter.post(
      offerItem,
      offerAmount,
      requestItem,
      requestAmount,
      targetUserId || undefined,
    );
    setOfferAmount(1);
    setRequestAmount(1);
    setTargetUserId("");
  }

  function cancelOffer(o: BarterOffer) {
    // Wait for server barter:canceled confirmation so concurrent accepts cannot double credit.
    barter.cancel(o.id);
  }

  const selectClass =
    "h-9 rounded-md border border-input bg-transparent px-2 text-sm";

  return (
    <div className="max-w-3xl mx-auto">
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2">
        <Handshake className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        <Term term="Barter">{uiString("captains_exchange", locale)}</Term>
      </h2>
      <p className="text-sm text-muted-foreground mb-4">
        {locale === "zh" ? (
          "某种货物短缺，另一种积压？发布互换报价让港内其他船长看到，或接受别人的。"
        ) : (
          <>
            Short on one good and sitting on too much of another? Post a swap
            for the rest of the harbor to see, or take someone else&apos;s.
          </>
        )}
      </p>
      {age === "trader" && (
        <div
          data-age-trader-hint
          className="-mt-2 mb-4 rounded-lg border border-teal-600/20 bg-teal-500/[0.05] px-3 py-1.5 text-[11.5px] text-teal-800 dark:text-teal-300"
        >
          {locale === "zh"
            ? `📜 交易时代：每完成一笔易物交易，双方各得 ${AGE_TRADER_REPUTATION_PER_TRADE} 声望，每段航程至多 ${AGE_TRADER_MAX_TRADES} 次。`
            : `📜 Age of the Trader: each completed barter trade grants both captains +${AGE_TRADER_REPUTATION_PER_TRADE} Reputation, up to ${AGE_TRADER_MAX_TRADES} a voyage.`}
        </div>
      )}

      <div className="rounded-xl border border-teal-500/15 bg-teal-500/[0.03] p-4 mb-4">
        <h3 className="text-center font-semibold mb-3 text-sm">
          📤 {uiString("post_offer", locale)}
        </h3>
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
          <span className="text-muted-foreground">
            {uiString("offer", locale)}
          </span>
          <QuantityInput
            value={offerAmount}
            onCommit={setOfferAmount}
            min={1}
            aria-label={locale === "zh" ? "提供的数量" : "Amount to offer"}
            className="w-16 h-9"
          />
          <select
            value={offerItem}
            onChange={(e) => setOfferItem(e.target.value)}
            className={selectClass}
          >
            {offerItems.map((it) => (
              <option key={it} value={it}>
                {ICONS[it]} {localeName(it, ITEM_NAMES_ZH, locale)}
              </option>
            ))}
          </select>
          <span className="text-muted-foreground">
            {uiString("request", locale)}
          </span>
          <QuantityInput
            value={requestAmount}
            onCommit={setRequestAmount}
            min={1}
            aria-label={locale === "zh" ? "请求的数量" : "Amount to request"}
            className="w-16 h-9"
          />
          <select
            value={requestItem}
            onChange={(e) => setRequestItem(e.target.value)}
            className={selectClass}
          >
            {unlockedItems.map((it) => (
              <option key={it} value={it}>
                {ICONS[it]} {localeName(it, ITEM_NAMES_ZH, locale)}
              </option>
            ))}
          </select>
          <Button
            className={cn(
              "rounded-lg",
              canPost && "pm-grad-emerald text-white",
            )}
            variant={canPost ? "default" : "secondary"}
            disabled={!canPost}
            onClick={submitOffer}
          >
            🤝 {uiString("post_offer", locale)}
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm mt-2">
          <span className="text-muted-foreground">
            {locale === "zh" ? "对象" : "With"}
          </span>
          <select
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
            className={selectClass}
            aria-label={
              locale === "zh"
                ? "指定一位船长接收此报价"
                : "Direct this offer to a specific captain"
            }
          >
            <option value="">
              {locale === "zh" ? "🌊 港内所有人" : "🌊 Anyone in the harbor"}
            </option>
            {otherMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {locale === "zh"
                  ? `🔒 仅 ${m.displayName} 可见`
                  : `🔒 ${m.displayName} only`}
              </option>
            ))}
          </select>
        </div>
        {targetUserId && (
          <p className="text-center text-[11px] text-muted-foreground mt-1.5">
            {locale === "zh" ? (
              `仅 ${otherMembers.find((m) => m.id === targetUserId)?.displayName} 可见此报价。`
            ) : (
              <>
                Only{" "}
                {otherMembers.find((m) => m.id === targetUserId)?.displayName}{" "}
                will see this offer. A safeguard so nobody else can take it
                first.
              </>
            )}
          </p>
        )}
        {sameItem && (
          <p className="text-center text-[11px] text-rose-600 dark:text-rose-400 mt-2">
            {locale === "zh"
              ? "请选择两种不同的货物。"
              : "Pick two different items to barter."}
          </p>
        )}
        {!sameItem && offerAmount > owned && (
          <p className="text-center text-[11px] text-rose-600 dark:text-rose-400 mt-2">
            {locale === "zh"
              ? `你只有 ${owned} 件${localeName(offerItem, ITEM_NAMES_ZH, locale)}。`
              : `You only have ${owned} ${countedGood(offerItem, owned)}.`}
          </p>
        )}
      </div>

      {barter.error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3.5 py-2 mb-4 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between">
          <span>⚠️ {localizeServerText(barter.error, locale)}</span>
          <button onClick={barter.clearError}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="rounded-xl border border-black/10 dark:border-white/10 bg-background/50 p-4 mb-4">
        <h3 className="text-center font-semibold mb-3 text-sm">
          {locale === "zh" ? "📋 当前报价" : "📋 Open Offers"}
        </h3>
        {barter.offers.length === 0 ? (
          <p className="text-center text-xs text-muted-foreground py-4">
            {locale === "zh"
              ? "暂无报价。做第一个吧。"
              : "No offers on the board yet. Be the first."}
          </p>
        ) : (
          <div className="space-y-1.5">
            {barter.offers.map((o) => {
              const mine = o.fromUserId === myUserId;
              const canAfford =
                getOwnedAmount(game, o.requestItem) >= o.requestAmount;
              const isDirect = Boolean(o.targetUserId);
              return (
                <div
                  key={o.id}
                  className={cn(
                    "flex items-center justify-between rounded-md px-3 py-2 text-xs border gap-2",
                    mine
                      ? "bg-amber-500/[0.06] border-amber-500/20"
                      : isDirect
                        ? "bg-teal-500/[0.06] border-teal-500/25"
                        : "bg-background/60 border-black/5 dark:border-white/10",
                  )}
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium">
                      {mine ? uiString("you", locale) : o.fromName}
                    </span>
                    <span className="text-muted-foreground">
                      {uiString("offer", locale)}
                    </span>
                    <span style={{ color: resolveColor(o.offerItem) }}>
                      <ItemIcon item={o.offerItem} className="h-3.5 w-3.5" />{" "}
                      {o.offerAmount}{" "}
                      <Term term={o.offerItem}>
                        {locale === "zh"
                          ? localeName(o.offerItem, ITEM_NAMES_ZH, locale)
                          : countedGood(o.offerItem, o.offerAmount)}
                      </Term>
                    </span>
                    <span className="text-muted-foreground">
                      {uiString("request", locale)}
                    </span>
                    <span style={{ color: resolveColor(o.requestItem) }}>
                      <ItemIcon item={o.requestItem} className="h-3.5 w-3.5" />{" "}
                      {o.requestAmount}{" "}
                      <Term term={o.requestItem}>
                        {locale === "zh"
                          ? localeName(o.requestItem, ITEM_NAMES_ZH, locale)
                          : countedGood(o.requestItem, o.requestAmount)}
                      </Term>
                    </span>
                    {isDirect && (
                      <span className="rounded-full bg-teal-500/15 px-1.5 py-0.5 text-[9px] font-medium text-teal-700 dark:text-teal-300">
                        🔒{" "}
                        {mine
                          ? locale === "zh"
                            ? `仅 ${o.targetName} 可见`
                            : `Just for ${o.targetName}`
                          : uiString("just_for_you", locale)}
                      </span>
                    )}
                  </div>
                  {mine ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      className="h-7 px-2.5 text-[10px] rounded shrink-0"
                      onClick={() => cancelOffer(o)}
                    >
                      {uiString("cancel", locale)}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className={cn(
                        "h-7 px-2.5 text-[10px] rounded shrink-0",
                        canAfford && "pm-grad-primary text-white",
                      )}
                      variant={canAfford ? "default" : "secondary"}
                      disabled={!canAfford}
                      onClick={() => barter.accept(o.id)}
                    >
                      🤝 {locale === "zh" ? "成交" : "Trade"}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          locale === "zh" ? "✅ 易物结束，继续" : "✅ Finish Barter, Continue"
        }
        onConfirm={() =>
          phaseSync.markReady((g, l) =>
            completeBarterPhase(g, barter.takeMyOpenRefunds(), l),
          )
        }
      />
    </div>
  );
}

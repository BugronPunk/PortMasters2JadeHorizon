"use client";

import type { Act } from "@/lib/useGameSession";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityInput } from "@/components/ui/quantityInput";
import { Select } from "@/components/ui/select";
import { ICONS, ITEM_NAMES_ZH, countedGood } from "@/lib/game/constants";
import { completeBarterPhase, getOwnedAmount } from "@/lib/game/engine";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
import { itemColorResolver } from "@/lib/useColorPreference";
import { ArrowLeftRight } from "lucide-react";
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
import { EmptyState, Grid, ItemIcon, Notice, Pill } from "../../shared";
import {
  BoardError,
  PhaseHeader,
  ReadyFooter,
  type Barter,
  type PhaseSync,
} from "./PhaseShared";

export function BarterPhase({
  game,
  barter,
  myUserId,
  phaseSync,
  members,
  colorFor,
}: {
  game: GameState;
  act: Act;
  barter: Barter;
  myUserId: string;
  phaseSync: PhaseSync;
  members: PublicUser[];
  colorFor?: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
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
  const withId = useId();

  const owned = getOwnedAmount(game, offerItem);
  const sameItem = offerItem === requestItem;
  const validAmounts =
    Number.isInteger(offerAmount) &&
    offerAmount >= 1 &&
    Number.isInteger(requestAmount) &&
    requestAmount >= 1;
  const canPost = !sameItem && validAmounts && offerAmount <= owned;
  const otherMembers = members.filter((m) => m.id !== myUserId);
  const targetName = otherMembers.find(
    (m) => m.id === targetUserId,
  )?.displayName;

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

  // Said once, under the form, where it explains why the button is off.
  const problem = sameItem
    ? zh
      ? "请选择两种不同的货物。"
      : "Pick two different items to barter."
    : offerAmount > owned
      ? zh
        ? `你只有 ${owned} 件${localeName(offerItem, ITEM_NAMES_ZH, locale)}。`
        : `You only have ${owned} ${countedGood(offerItem, owned)}.`
      : null;

  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="🤝"
        tone="tide"
        title={
          <Term term="Barter">{uiString("captains_exchange", locale)}</Term>
        }
        hint={
          zh
            ? "某种货物短缺，另一种积压？发布互换报价让港内其他船长看到，或接受别人的。"
            : "Short on one good and sitting on too much of another? Post a swap for the rest of the harbor to see, or take someone else's."
        }
      />
      {age === "trader" && (
        <Notice tone="gold" icon="📜" data-age-trader-hint>
          {zh
            ? `交易时代：每完成一笔易物交易，双方各得 ${AGE_TRADER_REPUTATION_PER_TRADE} 声望，每段航程至多 ${AGE_TRADER_MAX_TRADES} 次。`
            : `Age of the Trader: each completed barter trade grants both captains +${AGE_TRADER_REPUTATION_PER_TRADE} Reputation, up to ${AGE_TRADER_MAX_TRADES} a voyage.`}
        </Notice>
      )}
      {barter.error && (
        <BoardError
          text={localizeServerText(barter.error, locale)}
          onClear={barter.clearError}
        />
      )}

      <Grid min="20rem" className="items-start">
        <section className="pm-card" data-tone="tide">
          <h3 className="text-base font-bold">
            📤 {uiString("post_offer", locale)}
          </h3>
          <div className="grid grid-cols-[auto_minmax(3.6rem,5.5rem)_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2">
            <TradeSide
              label={uiString("offer", locale)}
              amountLabel={zh ? "提供的数量" : "Amount to offer"}
              itemLabel={zh ? "提供的货物" : "Good to offer"}
              amount={offerAmount}
              onAmount={setOfferAmount}
              item={offerItem}
              onItem={setOfferItem}
              items={offerItems}
            />
            <TradeSide
              label={uiString("request", locale)}
              amountLabel={zh ? "请求的数量" : "Amount to request"}
              itemLabel={zh ? "请求的货物" : "Good to request"}
              amount={requestAmount}
              onAmount={setRequestAmount}
              item={requestItem}
              onItem={setRequestItem}
              items={unlockedItems}
            />
            <label htmlFor={withId} className="text-sm font-bold">
              {zh ? "对象" : "With"}
            </label>
            <Select
              id={withId}
              className="col-span-2"
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              aria-describedby={targetName ? `${withId}-note` : undefined}
            >
              <option value="">
                {zh ? "🌊 港内所有人" : "🌊 Anyone in the harbor"}
              </option>
              {otherMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {zh
                    ? `🔒 仅 ${m.displayName} 可见`
                    : `🔒 ${m.displayName} only`}
                </option>
              ))}
            </Select>
            {targetName && (
              <p
                id={`${withId}-note`}
                className="pm-wrap col-span-2 col-start-2 text-xs text-muted-foreground"
              >
                {zh
                  ? `仅 ${targetName} 可见此报价。`
                  : `Only ${targetName} will see this offer.`}
              </p>
            )}
          </div>
          {problem && (
            <p className="text-xs font-semibold text-vermilion-ink">
              {problem}
            </p>
          )}
          <Button
            className="w-full"
            variant={canPost ? "gold" : "secondary"}
            disabled={!canPost}
            onClick={submitOffer}
          >
            🤝 {uiString("post_offer", locale)}
          </Button>
        </section>

        <section className="pm-card">
          <h3 className="text-base font-bold">
            {zh ? "📋 当前报价" : "📋 Open Offers"}
          </h3>
          {barter.offers.length === 0 ? (
            <EmptyState
              icon={ArrowLeftRight}
              title={
                zh
                  ? "暂无报价。做第一个吧。"
                  : "No offers on the board yet. Be the first."
              }
            />
          ) : (
            <ul className="grid gap-2">
              {barter.offers.map((o) => {
                const mine = o.fromUserId === myUserId;
                const canAfford =
                  getOwnedAmount(game, o.requestItem) >= o.requestAmount;
                const isDirect = Boolean(o.targetUserId);
                return (
                  <li key={o.id} className="pm-row">
                    <div className="grid gap-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="pm-wrap text-sm">
                          {mine ? uiString("you", locale) : o.fromName}
                        </strong>
                        {isDirect && (
                          <Pill tone="tide">
                            🔒{" "}
                            <span className="pm-chip-text">
                              {mine
                                ? zh
                                  ? `仅 ${o.targetName} 可见`
                                  : `Just for ${o.targetName}`
                                : uiString("just_for_you", locale)}
                            </span>
                          </Pill>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
                        <span className="text-muted-foreground">
                          {uiString("offer", locale)}
                        </span>
                        <TradeGood
                          item={o.offerItem}
                          amount={o.offerAmount}
                          color={resolveColor(o.offerItem)}
                        />
                        <span className="text-muted-foreground">
                          {uiString("request", locale)}
                        </span>
                        <TradeGood
                          item={o.requestItem}
                          amount={o.requestAmount}
                          color={resolveColor(o.requestItem)}
                        />
                      </div>
                    </div>
                    {mine ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-vermilion-ink"
                        onClick={() => cancelOffer(o)}
                      >
                        {uiString("cancel", locale)}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant={canAfford ? "default" : "secondary"}
                        disabled={!canAfford}
                        onClick={() => barter.accept(o.id)}
                      >
                        🤝 {zh ? "成交" : "Trade"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </Grid>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={zh ? "✅ 易物结束，继续" : "✅ Finish Barter, Continue"}
        onConfirm={() =>
          phaseSync.markReady((g, l) =>
            completeBarterPhase(g, barter.takeMyOpenRefunds(), l),
          )
        }
      />
    </div>
  );
}

// One side of the swap on a line of its own: how many, of what.
function TradeSide({
  label,
  amountLabel,
  itemLabel,
  amount,
  onAmount,
  item,
  onItem,
  items,
}: {
  label: string;
  amountLabel: string;
  itemLabel: string;
  amount: number;
  onAmount: (n: number) => void;
  item: string;
  onItem: (item: string) => void;
  items: string[];
}) {
  const { locale } = useLocale();
  return (
    <>
      <span className="text-sm font-bold">{label}</span>
      <QuantityInput
        value={amount}
        onCommit={onAmount}
        min={1}
        aria-label={amountLabel}
        className="w-full px-1"
      />
      <Select
        value={item}
        onChange={(e) => onItem(e.target.value)}
        aria-label={itemLabel}
      >
        {items.map((it) => (
          <option key={it} value={it}>
            {ICONS[it]} {localeName(it, ITEM_NAMES_ZH, locale)}
          </option>
        ))}
      </Select>
    </>
  );
}

function TradeGood({
  item,
  amount,
  color,
}: {
  item: string;
  amount: number;
  color?: string;
}) {
  const { locale } = useLocale();
  return (
    <span className="font-bold" style={{ color }}>
      <ItemIcon item={item} /> {amount}{" "}
      <Term term={item}>
        {locale === "zh"
          ? localeName(item, ITEM_NAMES_ZH, locale)
          : countedGood(item, amount)}
      </Term>
    </span>
  );
}

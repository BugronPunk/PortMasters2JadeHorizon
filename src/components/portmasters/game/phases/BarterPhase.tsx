"use client";

import type { Act } from "@/lib/useGameSession";
import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ITEM_NAMES_ZH, countedGood } from "@/lib/game/constants";
import { completeBarterPhase, getOwnedAmount } from "@/lib/game/engine";
import { unlockedProducts, unlockedResources } from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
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
import { Picto } from "../../Picto";
import { Avatar, GoodTile } from "../../shared";
import { GoodPicker, Stepper } from "../GoodPicker";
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
}: {
  game: GameState;
  act: Act;
  barter: Barter;
  myUserId: string;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const age = currentAgeId();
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

  const goodName = (good: string) => localeName(good, ITEM_NAMES_ZH, locale);
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={
          <Term term="Barter">{uiString("captains_exchange", locale)}</Term>
        }
        lead={
          zh
            ? "发布互换报价，或接受其他船长的报价。"
            : "Offer a swap to the harbor, or take someone else's."
        }
      >
        {age === "trader" && (
          <p className="pm-ink pm-stage-tool" data-age-trader-hint>
            <Picto glyph="📜" />
            {zh
              ? `交易时代：成交双方各得 ${AGE_TRADER_REPUTATION_PER_TRADE} 声望，每次航程至多 ${AGE_TRADER_MAX_TRADES} 笔`
              : `Age of the Trader: +${AGE_TRADER_REPUTATION_PER_TRADE} Reputation to both, for up to ${AGE_TRADER_MAX_TRADES} swaps`}
          </p>
        )}
      </PhaseHeader>
      {barter.error && (
        <BoardError
          text={localizeServerText(barter.error, locale)}
          onClear={barter.clearError}
        />
      )}

      <div className="pm-exchange">
        <section
          className="pm-swap"
          aria-label={uiString("post_offer", locale)}
        >
          <div
            className="pm-swap-with"
            role="group"
            aria-label={zh ? "报价对象" : "Offer it to"}
            data-sea-block
          >
            <span aria-hidden>{zh ? "报价给" : "Offer it to"}</span>
            <button
              type="button"
              aria-pressed={targetUserId === ""}
              onClick={() => setTargetUserId("")}
            >
              {zh ? "所有人" : "Anyone"}
            </button>
            {otherMembers.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={targetUserId === m.id}
                aria-label={m.displayName}
                title={
                  zh
                    ? `仅 ${m.displayName} 可见此报价`
                    : `Only ${m.displayName} will see this offer`
                }
                onClick={() => setTargetUserId(m.id)}
              >
                <Avatar hue={m.avatarHue} name={m.displayName} size={48} />
              </button>
            ))}
          </div>
          <SwapSide
            side="give"
            label={zh ? "你给出" : "You give"}
            pickLabel={zh ? "提供的货物" : "Good to offer"}
            amountLabel={zh ? "提供的数量" : "Amount to offer"}
            note={
              offerItem === "Gold"
                ? zh
                  ? `钱袋中 ${owned}`
                  : `${owned} in your purse`
                : zh
                  ? `舱中 ${owned}`
                  : `${owned} aboard`
            }
            bad={offerAmount > owned}
            amount={offerAmount}
            onAmount={setOfferAmount}
            max={Math.max(1, owned)}
            item={offerItem}
            onItem={(it) => {
              setOfferItem(it);
              setOfferAmount((n) =>
                Math.max(1, Math.min(n, getOwnedAmount(game, it))),
              );
            }}
            items={offerItems}
          />
          <SwapSide
            side="ask"
            label={zh ? "你想要" : "You ask for"}
            pickLabel={zh ? "请求的货物" : "Good to request"}
            amountLabel={zh ? "请求的数量" : "Amount to request"}
            note={
              zh
                ? `你有 ${getOwnedAmount(game, requestItem)}`
                : `You have ${getOwnedAmount(game, requestItem)}`
            }
            amount={requestAmount}
            onAmount={setRequestAmount}
            item={requestItem}
            onItem={setRequestItem}
            items={unlockedItems}
          />
          <div className="pm-swap-send" data-sea-block>
            {problem && <p role="status">{problem}</p>}
            <Button
              size="tool"
              variant="ink"
              disabled={!canPost}
              onClick={submitOffer}
            >
              <ArrowLeftRight aria-hidden />
              {targetName
                ? zh
                  ? `发给${targetName}`
                  : `Send to ${targetName}`
                : uiString("post_offer", locale)}
            </Button>
          </div>
        </section>

        <section
          className="pm-offers"
          aria-label={zh ? "当前报价" : "Open Offers"}
        >
          {barter.offers.length === 0 ? (
            <div className="pm-sheet pm-offer" data-sea-block>
              <p className="pm-offer-none">
                {zh
                  ? "暂无报价。做第一个吧。"
                  : "No offers on the board yet. Be the first."}
              </p>
            </div>
          ) : (
            <ul>
              {barter.offers.map((o) => {
                const mine = o.fromUserId === myUserId;
                const canAfford =
                  getOwnedAmount(game, o.requestItem) >= o.requestAmount;
                return (
                  <li key={o.id} className="pm-sheet pm-offer" data-sea-block>
                    <p className="pm-offer-who">
                      <strong className="pm-wrap">
                        {mine
                          ? zh
                            ? "你的报价"
                            : "You offer"
                          : zh
                            ? `${o.fromName}的报价`
                            : `${o.fromName} offers`}
                      </strong>
                      <span>
                        {!o.targetUserId
                          ? zh
                            ? "所有人可见"
                            : "to everyone"
                          : mine
                            ? zh
                              ? `仅 ${o.targetName} 可见`
                              : `just for ${o.targetName}`
                            : uiString("just_for_you", locale)}
                      </span>
                    </p>
                    <p className="pm-offer-swap">
                      <TradeGood item={o.offerItem} amount={o.offerAmount} />
                      <span>{zh ? "换" : "for"}</span>
                      <TradeGood
                        item={o.requestItem}
                        amount={o.requestAmount}
                      />
                    </p>
                    {mine ? (
                      <Button
                        variant="secondary"
                        onClick={() => cancelOffer(o)}
                      >
                        {zh ? "撤回报价" : "Take it back"}
                      </Button>
                    ) : (
                      <Button
                        disabled={!canAfford}
                        onClick={() => barter.accept(o.id)}
                      >
                        {canAfford
                          ? zh
                            ? "接受"
                            : "Accept"
                          : zh
                            ? `${goodName(o.requestItem)}不足`
                            : `Not enough ${countedGood(o.requestItem, 2)}`}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={zh ? "易物结束" : "Finish barter"}
        onConfirm={() =>
          phaseSync.markReady((g, l) =>
            completeBarterPhase(g, barter.takeMyOpenRefunds(), l),
          )
        }
      />
    </div>
  );
}

// One side of the swap: which good, by its picture, and how many of it.
function SwapSide({
  side,
  label,
  pickLabel,
  amountLabel,
  note,
  bad,
  amount,
  onAmount,
  max,
  item,
  onItem,
  items,
}: {
  side: "give" | "ask";
  label: string;
  pickLabel: string;
  amountLabel: string;
  note: string;
  // The note says why the offer cannot go out.
  bad?: boolean;
  amount: number;
  onAmount: (n: number) => void;
  max?: number;
  item: string;
  onItem: (item: string) => void;
  items: string[];
}) {
  const { locale } = useLocale();
  return (
    <div className="pm-sheet pm-swap-side" data-side={side} data-sea-block>
      <h3>{label}</h3>
      <GoodTile item={item} />
      <p>
        <strong className="pm-serif">
          <Term term={item}>{localeName(item, ITEM_NAMES_ZH, locale)}</Term>
        </strong>
        <span data-short={bad || undefined}>{note}</span>
      </p>
      <Stepper
        value={amount}
        onChange={onAmount}
        max={max}
        label={amountLabel}
      />
      <GoodPicker
        label={pickLabel}
        goods={items}
        value={item}
        onPick={onItem}
      />
    </div>
  );
}

function TradeGood({ item, amount }: { item: string; amount: number }) {
  const { locale } = useLocale();
  return (
    <span
      className="pm-offer-good"
      title={localeName(item, ITEM_NAMES_ZH, locale)}
    >
      <GoodTile item={item} />
      <span className="sr-only">
        {locale === "zh"
          ? localeName(item, ITEM_NAMES_ZH, locale)
          : countedGood(item, amount)}
      </span>
      <strong className="pm-num">×{amount}</strong>
    </span>
  );
}

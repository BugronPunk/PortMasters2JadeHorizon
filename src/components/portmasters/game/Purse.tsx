"use client";

import { assessmentGoldNeeded } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { useLocale } from "@/lib/i18n";
import { roundDues } from "./roundDues";

// What becomes of the captain's Gold before the round is out, once the marked
// lots are paid for and the marked orders delivered. The dock, the market and
// the trade board all read it here.
export function purseAfter(game: GameState, after: GameState) {
  const dues = roundDues(after);
  const due = dues.owed ? dues.total : 0;
  const tribute = dues.owed ? assessmentGoldNeeded(after) : 0;
  const change = after.money - game.money;
  return {
    spent: Math.max(0, -change),
    earned: Math.max(0, change),
    due,
    tribute,
    free: after.money - due - tribute,
  };
}

// Whether this round's trade is still ahead.
export const ordersToCome = (game: Pick<GameState, "phase">) =>
  ["chart", 5, 1, "barter", "worker_mgmt"].includes(game.phase);

/**
 * The purse at a glance: what is free to spend, what the round will take, and
 * a bar of the two. What is owed is hatched, so the parts are told apart
 * without their colors too.
 */
export function Purse({ game, after }: { game: GameState; after: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  // Until the orders have gone out they can still fill the purse.
  const orders = ordersToCome(game);
  const { spent, earned, due, tribute, free } = purseAfter(game, after);
  const parts = [
    { fill: "spent", amount: spent },
    { fill: "gold", amount: Math.max(0, free - earned) },
    { fill: "earned", amount: Math.min(earned, Math.max(0, free)) },
    { fill: "due", amount: due },
    { fill: "tribute", amount: tribute },
  ].filter((part) => part.amount > 0);
  const owes = due + tribute;
  return (
    <span className="pm-purse" data-short={free < 0 || undefined}>
      <span className="pm-purse-words">
        <span>
          <strong className="pm-num">{Math.abs(free)}</strong>{" "}
          <span>
            {free < 0
              ? orders
                ? zh
                  ? "金币须由订单赚回"
                  : "to earn from orders"
                : zh
                  ? "金币缺口"
                  : "Gold short"
              : zh
                ? "可用"
                : "free"}
            {free >= 0 && (
              <span className="pm-purse-more">{zh ? "金币" : " to spend"}</span>
            )}
          </span>
        </span>
        {owes > 0 && (
          <span className="pm-purse-due">
            <span className="pm-num">{owes}</span> {zh ? "应付" : "due"}
            <span className="pm-purse-more">
              {zh ? "（结算时）" : " at Settlement"}
            </span>
          </span>
        )}
      </span>
      <span className="pm-purse-bar" aria-hidden>
        {parts.map((part) => (
          <span
            key={part.fill}
            data-fill={part.fill}
            style={{ flexGrow: part.amount }}
          />
        ))}
      </span>
    </span>
  );
}

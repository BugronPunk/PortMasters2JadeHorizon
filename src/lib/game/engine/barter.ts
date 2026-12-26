import type { LogLine } from "../logEntry";
import {
  AGE_TRADER_MAX_TRADES,
  AGE_TRADER_REPUTATION_PER_TRADE,
  clampAgeTraderTrades,
  type AgeId,
} from "../ages";
import type { GameState } from "../types";
import { claimTradeReceipt, validBarterSide } from "../trade";
import { addOwnedAmount, getOwnedAmount } from "./core";

function grantAgeTraderBonus(
  state: GameState,
  logs: LogLine[],
  age: AgeId | null,
) {
  if (age !== "trader") return;
  const used = clampAgeTraderTrades(state.ageTraderTrades);
  if (used >= AGE_TRADER_MAX_TRADES) return;
  state.ageTraderTrades = used + 1;
  state.score += AGE_TRADER_REPUTATION_PER_TRADE;
  logs.push({
    key: "barter.ageTrader",
    params: { reputation: AGE_TRADER_REPUTATION_PER_TRADE },
  });
}

export function postBarterOffer(
  state: GameState,
  offerItem: string,
  offerAmount: number,
  requestItem: string,
  requestAmount: number,
  logs: LogLine[],
  offerId?: string,
): boolean {
  if (offerItem === requestItem) {
    logs.push({ key: "barter.sameItem" });
    return false;
  }
  if (
    !validBarterSide(offerItem, offerAmount) ||
    !validBarterSide(requestItem, requestAmount)
  ) {
    logs.push({ key: "barter.wholeNumbers" });
    return false;
  }
  if (
    offerId &&
    (state.phase !== "barter" ||
      state.tradeReceipts?.includes(`barter:${offerId}`) ||
      state.barterEscrow?.some((e) => e.id === offerId))
  )
    return false;
  const owned = getOwnedAmount(state, offerItem);
  if (offerAmount > owned) {
    logs.push({
      key: "barter.cantOffer",
      params: { n: offerAmount, good: offerItem, have: owned },
    });
    return false;
  }
  if (offerId) {
    (state.barterEscrow ??= []).push({
      id: offerId,
      item: offerItem,
      amount: offerAmount,
    });
  }
  addOwnedAmount(state, offerItem, -offerAmount);
  logs.push({
    key: "barter.posted",
    params: {
      n: offerAmount,
      good: offerItem,
      forN: requestAmount,
      forGood: requestItem,
    },
  });
  return true;
}

function closeOffer(state: GameState, id: string) {
  const escrow = state.barterEscrow?.find((o) => o.id === id);
  if (
    state.phase !== "barter" ||
    !escrow ||
    !claimTradeReceipt(state, `barter:${id}`)
  )
    return null;
  state.barterEscrow = (state.barterEscrow ?? []).filter((o) => o.id !== id);
  return escrow;
}

export function refundBarterOffer(
  state: GameState,
  offerItem: string,
  offerAmount: number,
  logs: LogLine[],
  offerId?: string,
) {
  if (offerId) {
    const escrow = closeOffer(state, offerId);
    if (!escrow) return;
    offerItem = escrow.item;
    offerAmount = escrow.amount;
  }
  if (!validBarterSide(offerItem, offerAmount)) return;
  addOwnedAmount(state, offerItem, offerAmount);
  logs.push({
    key: "barter.withdrawn",
    params: { n: offerAmount, good: offerItem },
  });
}

export function acceptBarterOffer(
  state: GameState,
  requestItem: string,
  requestAmount: number,
  offerItem: string,
  offerAmount: number,
  logs: LogLine[],
  age: AgeId | null = null,
  offerId?: string,
): boolean {
  if (
    offerItem === requestItem ||
    !validBarterSide(offerItem, offerAmount) ||
    !validBarterSide(requestItem, requestAmount)
  )
    return false;
  if (
    offerId &&
    (state.phase !== "barter" ||
      state.tradeReceipts?.includes(`barter:${offerId}`))
  )
    return false;
  const owned = getOwnedAmount(state, requestItem);
  if (requestAmount > owned) {
    logs.push({
      key: "barter.cantPay",
      params: { n: requestAmount, good: requestItem, have: owned },
    });
    return false;
  }
  if (offerId) claimTradeReceipt(state, `barter:${offerId}`);
  addOwnedAmount(state, requestItem, -requestAmount);
  addOwnedAmount(state, offerItem, offerAmount);
  logs.push({
    key: "barter.traded",
    params: {
      n: requestAmount,
      good: requestItem,
      forN: offerAmount,
      forGood: offerItem,
    },
  });
  grantAgeTraderBonus(state, logs, age);
  return true;
}

export function settleBarterTrade(
  state: GameState,
  requestItem: string,
  requestAmount: number,
  logs: LogLine[],
  age: AgeId | null = null,
  offerId?: string,
  offered?: { offerItem: string; offerAmount: number },
) {
  if (!validBarterSide(requestItem, requestAmount)) return;
  if (offerId && state.tradeReceipts?.includes(`barter:${offerId}`)) return;
  // The server may have accepted this trade just before the post reached
  // autosave. Recover its missing escrow on replay, never on a duplicate.
  if (
    offerId &&
    offered &&
    !state.barterEscrow?.some((o) => o.id === offerId)
  ) {
    if (
      !postBarterOffer(
        state,
        offered.offerItem,
        offered.offerAmount,
        requestItem,
        requestAmount,
        logs,
        offerId,
      )
    )
      return;
  }
  if (offerId && !closeOffer(state, offerId)) return;
  addOwnedAmount(state, requestItem, requestAmount);
  logs.push({
    key: "barter.accepted",
    params: { n: requestAmount, good: requestItem },
  });
  grantAgeTraderBonus(state, logs, age);
}

export function completeBarterPhase(
  state: GameState,
  refunds: { item: string; amount: number }[],
  logs: LogLine[],
) {
  if (state.phase !== "barter") return;
  // Use the board snapshot only for saves from before escrow was tracked.
  const open = state.barterEscrow ?? refunds;
  for (const r of open) {
    const id = "id" in r && typeof r.id === "string" ? r.id : undefined;
    refundBarterOffer(state, r.item, r.amount, logs, id);
  }
  delete state.barterEscrow;
  logs.push({ key: open.length ? "barter.endedUnmatched" : "barter.ended" });
  state.phase = "worker_mgmt";
}

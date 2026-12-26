// Marks are applied in selection order to a copy of the current voyage.
import type { LogLine } from "../logEntry";
import type { AgeId } from "../ages";
import type { GameState } from "../types";
import { canPay } from "./core";
import { nextAssessment, openTerms, scaledDemand } from "./horizon";
import { purchaseCard } from "./market";
import { deliverOrder, type OrderQuote } from "./orders";
import { getCardFinalCost } from "./pricing";

type Plan = {
  ids: number[];
  after: GameState;
};
export type PurchasePlan = Plan & { costs: Record<number, number> };
export type DeliveryPlan = Plan & {
  age: AgeId | null;
  quotes: Record<number, OrderQuote>;
};

export function planPurchases(
  state: GameState,
  marked: readonly number[],
): PurchasePlan {
  const after = structuredClone(state);
  const unread: LogLine[] = [];
  const costs: Record<number, number> = {};
  const ids = marked.filter((id) => {
    const bought = after.purchasedCards.length;
    const purse = after.money;
    purchaseCard(after, id, unread);
    if (after.purchasedCards.length === bought) return false;
    costs[id] = purse - after.money;
    return true;
  });
  return { ids, after, costs };
}

// Delivery previews omit audits and freight refunds until the sale settles.
export function planDeliveries(
  state: GameState,
  marked: readonly number[],
  age: AgeId | null = null,
): DeliveryPlan {
  const after = structuredClone(state);
  const quotes: Record<number, OrderQuote> = {};
  const ids = marked.filter((id) => {
    const quote = deliverOrder(after, id, age, "preview");
    if (!quote) return false;
    quotes[id] = quote;
    return true;
  });
  return { ids, after, quotes, age };
}

export function goodsShort(
  state: GameState,
  good: string,
  needed: number,
): number {
  return Math.max(0, needed - (state.inventory[good] || 0));
}

export function lotShort(state: GameState, cardId: number): number {
  const card = state.resourceCards.find((c) => c.id === cardId);
  if (!card) return 0;
  const cost = getCardFinalCost(state, card);
  return canPay(state, cost) ? 0 : cost - state.money;
}

export function cargoChange(
  before: GameState,
  after: GameState,
): Record<string, number> {
  const change: Record<string, number> = {};
  for (const good of new Set([
    ...Object.keys(before.inventory),
    ...Object.keys(after.inventory),
  ])) {
    const by = (after.inventory[good] || 0) - (before.inventory[good] || 0);
    if (by !== 0) change[good] = by;
  }
  return change;
}

export function levyGoods(
  state: GameState,
): { good: string; needed: number; short: number }[] | undefined {
  const next = nextAssessment(state);
  if (!next || openTerms(state)) return undefined;
  const demand = scaledDemand(state, next);
  if (demand.kind !== "levy") return undefined;
  const delivered = state.customerCards.some(
    (o) => o.isLevy && state.completedOrders.includes(o.id),
  );
  // The previous board remains in the save through the reward draft and
  // Shipyard. Only a delivery on the named round can clear this Levy.
  if (delivered && next.round === state.currentRound) return undefined;
  return demand.resources.map((r) => ({
    good: r.type,
    needed: r.required,
    short: goodsShort(state, r.type, r.required),
  }));
}

export function levyLossFrom(
  state: GameState,
  orderId: number,
): { good: string; short: number }[] {
  const order = state.customerCards.find((o) => o.id === orderId);
  if (!order || order.isLevy) return [];
  return (levyGoods(state) ?? []).flatMap(({ good, needed, short }) => {
    const spent = order.resources.find((r) => r.type === good)?.required ?? 0;
    const then = Math.max(0, needed - ((state.inventory[good] || 0) - spent));
    return then > short ? [{ good, short: then }] : [];
  });
}

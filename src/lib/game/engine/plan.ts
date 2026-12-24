// =====================================================================
// What the captain's marked lots and orders would do, worked out on a copy
// of the voyage before anything is paid.
//
// The market and the trade board let a captain mark first and pay once, so
// both need to show what is left afterwards. Neither does that arithmetic:
// the marks run here through the very functions that charge for them, in the
// order they will be charged, and the screens read the voyage that comes
// out. That is the only way a forecast can keep up with every boon, curio
// and module, the ones that depend on what was bought just before included.
// =====================================================================
import type { LogLine } from "../logEntry";
import type { AgeId } from "../ages";
import type { GameState } from "../types";
import { canPay, hasModule } from "./core";
import { nextAssessment, scaledDemand } from "./horizon";
import { purchaseCard } from "./market";
import { quoteOrder, type OrderQuote } from "./orders";
import { getCardFinalCost } from "./pricing";

type Plan = {
  // The marks that can be carried out, in the order they were made.
  ids: number[];
  // The voyage as it would stand once they are.
  after: GameState;
};
// What each marked lot will cost when its turn comes.
export type PurchasePlan = Plan & { costs: Record<number, number> };
// What each marked order will settle for when its turn comes.
export type DeliveryPlan = Plan & { quotes: Record<number, OrderQuote> };

// The marked lots, bought one after another. A lot the purse no longer
// reaches is left out, so a plan never spends what the captain does not have.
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
    costs[id] = purse - after.money;
    return after.purchasedCards.length > bought;
  });
  return { ids, after, costs };
}

// The marked orders, delivered one after another. It follows completeOrder
// step by step and stops short of its two rolls, the Salvage Crane's refund
// and the Tax Evasion audit: those are settled at the sale, and showing them
// here would tell a captain which order to hold back.
export function planDeliveries(
  state: GameState,
  marked: readonly number[],
  age: AgeId | null = null,
): DeliveryPlan {
  const after = structuredClone(state);
  const quotes: Record<number, OrderQuote> = {};
  const ids = marked.filter((id) => {
    const order = after.customerCards.find((o) => o.id === id);
    if (!order || after.completedOrders.includes(id)) return false;
    if (order.resources.some((r) => goodsShort(after, r.type, r.required!) > 0))
      return false;
    const quote = quoteOrder(after, order, age);
    quotes[id] = quote;
    for (const r of order.resources) after.inventory[r.type] -= r.required!;
    after.money += quote.net;
    after.score += Math.floor(quote.net);
    after.completedOrders.push(id);
    after.orderCount++;
    after.totalOrdersCompleted++;
    return true;
  });
  return { ids, after, quotes };
}

// Whether a delivery on this ship still has a roll to come, which the trade
// board says beside its forecast.
export function deliveryHasChance(state: GameState): boolean {
  return hasModule(state, "salvage_crane") || hasModule(state, "tax_evasion");
}

// How many of a good the hold is short of `needed`.
export function goodsShort(
  state: GameState,
  good: string,
  needed: number,
): number {
  return Math.max(0, needed - (state.inventory[good] || 0));
}

// What a lot still needs in Gold, 0 when the purse covers it.
export function lotShort(state: GameState, cardId: number): number {
  const card = state.resourceCards.find((c) => c.id === cardId);
  if (!card) return 0;
  const cost = getCardFinalCost(state, card);
  return canPay(state, cost) ? 0 : cost - state.money;
}

// What the hold gains and loses between two moments of one voyage. A good
// that does not change is left out.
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

// What the next Levy asks for and how much of each good is aboard. Undefined
// when the next Assessment is not a Levy, and on a classic voyage. An order
// that has been delivered already, the Levy's own included, is behind the
// captain and asks for nothing.
export function levyGoods(
  state: GameState,
): { good: string; needed: number; short: number }[] | undefined {
  const next = nextAssessment(state);
  if (!next) return undefined;
  const demand = scaledDemand(state, next);
  if (demand.kind !== "levy") return undefined;
  const delivered = state.customerCards.some(
    (o) => o.isLevy && state.completedOrders.includes(o.id),
  );
  if (delivered) return undefined;
  return demand.resources.map((r) => ({
    good: r.type,
    needed: r.required,
    short: goodsShort(state, r.type, r.required),
  }));
}

// The goods the next Levy would lack once `order` is delivered, and has
// today. Selling what the Emperor is waiting for is a captain's right, but
// not something to learn at Settlement.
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

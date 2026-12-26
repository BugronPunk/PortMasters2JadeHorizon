import { ITEM_NAMES_ZH, countedGood } from "@/lib/game/constants";
import {
  assessmentGoldNeeded,
  currentAssessment,
  levyGoods,
  nextAssessment,
  scaledDemand,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { localeName, type Locale } from "@/lib/i18n";
import { ordersToCome } from "./Purse";
import { roundDues } from "./roundDues";

// Having the cargo is different from delivering it. On the trade board
// `after` includes the marks. At Settlement the board has already closed.
export function unmetDelivery(after: GameState) {
  if (after.phase !== 2 && after.phase !== 3) return;
  const a = currentAssessment(after);
  if (!a || a.result) return;
  const d = scaledDemand(after, a);
  if (d.kind === "levy" && levyGoods(after)) return d;
  if (d.kind === "feat" && d.feat === "orders" && after.orderCount < d.count)
    return d;
}

export function mateSays(after: GameState, locale: Locale): string {
  const zh = locale === "zh";
  const dues = roundDues(after);
  const lacks = dues.owed
    ? dues.total + assessmentGoldNeeded(after) - after.money
    : 0;
  if (lacks > 0 && ordersToCome(after))
    return zh
      ? `本回合的订单至少要带来 ${lacks} 金币，才够结算。`
      : `Orders must bring in ${lacks} Gold before Settlement, Captain.`;
  if (lacks > 0)
    return zh
      ? `船长，结算时还差 ${lacks} 金币。`
      : `We are ${lacks} Gold short of the bills at Settlement, Captain.`;
  const unmet = unmetDelivery(after);
  if (unmet?.kind === "feat")
    return zh
      ? `本回合考核的订单完成数为 ${after.orderCount}/${unmet.count}。`
      : `This round's Assessment has ${after.orderCount} of ${unmet.count} ${unmet.count === 1 ? "order" : "orders"}.`;
  if (unmet && after.phase === 3)
    return zh
      ? "征课未交付，交易已结束。"
      : "The Levy was not delivered. Trade has closed.";
  const missing = (levyGoods(after) ?? []).filter((g) => g.short > 0);
  if (missing.length > 0) {
    const now = nextAssessment(after)?.round === after.currentRound;
    const list = missing
      .map((g) =>
        zh
          ? `${g.short} 件${localeName(g.good, ITEM_NAMES_ZH, locale)}`
          : `${g.short} ${countedGood(g.good, g.short)}`,
      )
      .join(zh ? "、" : " and ");
    if (now)
      return zh
        ? `考核就在本回合，还缺${list}。`
        : `The Assessment is this round and we still lack ${list}.`;
    return zh ? `考核之前还缺${list}。` : `The Assessment still wants ${list}.`;
  }
  if (unmet)
    return zh
      ? "征课货物已齐，请选中征课订单交付。"
      : "The goods are aboard. Mark the Levy to deliver them.";
  if (!dues.owed) return zh ? "一切就绪，船长。" : "All shipshape, Captain.";
  return zh
    ? "一切就绪，船长。费用足够。"
    : "All shipshape, Captain. The bills are covered.";
}

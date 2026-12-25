import { ITEM_NAMES_ZH } from "@/lib/game/constants";
import {
  assessmentGoldNeeded,
  levyGoods,
  nextAssessment,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { localeName, type Locale } from "@/lib/i18n";
import { ordersToCome } from "./Purse";
import { roundDues } from "./roundDues";

// What the mate has to say when the step itself has nothing to add: the one
// thing that would trouble the captain most, or that nothing does.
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
  const missing = (levyGoods(after) ?? []).filter((g) => g.short > 0);
  if (missing.length > 0) {
    const now = nextAssessment(after)?.round === after.currentRound;
    const list = missing
      .map((g) =>
        zh
          ? `${g.short} 件${localeName(g.good, ITEM_NAMES_ZH, locale)}`
          : `${g.short} ${g.good}`,
      )
      .join(zh ? "、" : " and ");
    if (now)
      return zh
        ? `考核就在本回合，还缺${list}。`
        : `The Assessment is this round and we still lack ${list}.`;
    return zh ? `考核之前还缺${list}。` : `The Assessment still wants ${list}.`;
  }
  if (!dues.owed) return zh ? "一切就绪，船长。" : "All shipshape, Captain.";
  return zh
    ? "一切就绪，船长。费用足够。"
    : "All shipshape, Captain. The bills are covered.";
}

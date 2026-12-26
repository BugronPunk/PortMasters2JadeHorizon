import {
  APP_NAME,
  APP_NAME_ZH,
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  ICONS,
  ITEM_NAMES_ZH,
  MERCHANT_RATINGS,
  MODULES,
  ORIGINS,
  PORT_NAMES_ZH,
  WORKER_TYPES,
  countedGood,
} from "./constants";
import {
  describeDemand,
  edictDescription,
  FINAL_ASSESSMENT_REPUTATION,
} from "./engine/horizon";
import {
  boon,
  burden,
  curio,
  demand,
  edict,
  fixed,
  flag,
  good,
  list,
  module_,
  msg,
  num,
  origin,
  port,
  rating,
  shape,
  story,
  text,
  tidingPick,
  trait,
  worker,
  type Shape,
} from "./logKinds";
import { TIDINGS } from "./tidings";
import { TIDINGS_ZH } from "./tidings.zh";
import { CHART_TRAIT_INFO, type ChartTrait } from "./types";

export type LogMessage = {
  params: Shape;
  en: (p: never) => string;
  zh: (p: never) => string;
};

// The validators in logKinds only let known identifiers through.
function byId<T extends { id: string }>(table: readonly T[], id: string): T {
  return table.find((entry) => entry.id === id) as T;
}
const goodZh = (name: string) => ITEM_NAMES_ZH[name];
const portZh = (name: string) => PORT_NAMES_ZH[name];
const iconed = (name: string) => `${ICONS[name]}${name}`;
const iconedZh = (name: string) => `${ICONS[name]}${goodZh(name)}`;

const countedZh = (name: string, n: number, icon = "") =>
  name === "Gold" ? `${n} ${goodZh(name)}` : `${n} 件${icon}${goodZh(name)}`;

type Quantity = { type: string; n: number };
const quantity = shape({ type: good, n: num });
const goodsEn = (items: Quantity[]) =>
  items.map((i) => `${iconed(i.type)}×${i.n}`).join(" + ");
const goodsZh = (items: Quantity[]) =>
  items.map((i) => `${iconedZh(i.type)}×${i.n}`).join("、");

const baseMarket = (lots: number) =>
  `Before modifiers, the market offers ${lots} cargo lot${lots === 1 ? "" : "s"} and ${lots} buyer${lots === 1 ? "" : "s"} per round.`;

const RULE = "=".repeat(50);

const gold = (en: (n: number) => string, zh: (n: number) => string) =>
  msg(
    { gold: num },
    (p) => en(p.gold),
    (p) => zh(p.gold),
  );

const chosenOrigin = (fleet: boolean) =>
  msg(
    { origin },
    (p) => {
      const o = byId(ORIGINS, p.origin);
      return `⚓ Captain Origin: ${o.icon} ${o.name}. ${fleet && o.fleetRule ? o.fleetRule : o.rule}`;
    },
    (p) => {
      const o = byId(ORIGINS, p.origin);
      return `⚓ 船长出身：${o.icon} ${o.nameZh}。${fleet && o.fleetRuleZh ? o.fleetRuleZh : o.ruleZh}`;
    },
  );

const edictNotice = (halved: boolean) =>
  msg(
    { edict },
    (p) => {
      const e = byId(EDICTS, p.edict);
      return `${e.icon} ${e.name}: ${edictDescription(e, "en", halved)}`;
    },
    (p) => {
      const e = byId(EDICTS, p.edict);
      return `${e.icon} ${e.nameZh}：${edictDescription(e, "zh", halved)}`;
    },
  );

export const LOG_CATALOG = {
  "writ.spent": fixed("📜 The Imperial Writ is spent.", "📜 皇命恩诏已用去。"),
  "assessment.commends": fixed(
    `🏆 The Emperor commends your voyage: +${FINAL_ASSESSMENT_REPUTATION} Reputation.`,
    `🏆 朝廷嘉奖你的航程：声望 +${FINAL_ASSESSMENT_REPUTATION}。`,
  ),
  "assessment.completes": fixed(
    "🌤️ On these waters the voyage still completes, without the Emperor's commendation.",
    "🌤️ 在这片水域，航程仍可照常完成，只是没有朝廷嘉奖。",
  ),
  "assessment.underWatchStays": msg(
    {},
    () => {
      const b = byId(BURDENS, "under_watch");
      return `${b.icon} You sail on Under Watch, and an exile stays watched: every Assessment demands 25% more until a Temple rite or a Tiding lifts it.`;
    },
    () => {
      const b = byId(BURDENS, "under_watch");
      return `${b.icon} 你在朝廷监视下继续航行。贬谪之身，监视不会自行解除：此后每次考核要求都提高25%，直到庙宇祈福或一则见闻解除。`;
    },
  ),
  "assessment.underWatch": msg(
    {},
    () => {
      const b = byId(BURDENS, "under_watch");
      return `${b.icon} You sail on Under Watch: ${b.desc}`;
    },
    () => {
      const b = byId(BURDENS, "under_watch");
      return `${b.icon} 你在朝廷监视下继续航行：${b.descZh}`;
    },
  ),

  // fleet
  "fleet.theft": gold(
    (n) => `👑 The Lord of the Red Sails takes ${n} Gold from your hold.`,
    (n) => `👑 赤帆首领从你的货舱夺走 ${n} 金币。`,
  ),

  // convoyState
  "convoy.needGold": msg(
    { need: num, have: num },
    (p) => `❌ Need ${p.need} Gold to back that Convoy Venture, have ${p.have}`,
    (p) => `❌ 资助这项同舟投资需要 ${p.need} 金币，你只有 ${p.have}`,
  ),
  "convoy.backed": gold(
    (n) => `⚓ Backed a Convoy Venture with ${n} Gold`,
    (n) => `⚓ 已出资 ${n} 金币，支持一项同舟投资`,
  ),
  "convoy.filled": gold(
    (n) => `⚓ Convoy Venture filled! Your share: ${n} Gold`,
    (n) => `⚓ 同舟投资已筹足！你的份额：${n} 金币`,
  ),
  "convoy.failed": gold(
    (n) => `⚓ Convoy Venture missed its deadline. Partial refund: ${n} Gold`,
    (n) => `⚓ 同舟投资未能在期限内筹足。部分本金退回：${n} 金币`,
  ),
  "convoy.destroyed": gold(
    (n) =>
      `⚓ Convoy Venture canceled: another venture in the harbor already claimed this voyage's one chance. Full refund: ${n} Gold`,
    (n) =>
      `⚓ 同舟投资已取消：本港另一项同舟投资已经占用了这段航程的唯一机会。本金全部退回：${n} 金币`,
  ),

  // pirates
  "pirates.secondSail": fixed(
    "🏴‍☠️ A second sail appeared in the final leg, and this one found you.",
    "🏴‍☠️ 终局航段又出现一叶帆影，这一艘盯上了你。",
  ),
  "pirates.lostAll": gold(
    (n) => `🏴‍☠️ Pirates raided your hold! Lost all ${n} Gold.`,
    (n) => `🏴‍☠️ 海盗洗劫了你的船！损失全部 ${n} 金币。`,
  ),
  "pirates.lostHalf": gold(
    (n) =>
      `🏴‍☠️ Pirates raided your hold, but the Watertight Bulkheads held! Lost half your purse, ${n} Gold.`,
    (n) => `🏴‍☠️ 海盗洗劫了你的船，幸有水密隔舱挡住！损失一半，共 ${n} 金币。`,
  ),
  "pirates.arrows": gold(
    (n) =>
      `🏹 Pirates loosed volley after volley into your straw decoys and fled. You sold the arrows for ${n} Gold.`,
    (n) => `🏹 海盗朝你的草人连放数轮箭，无功而返。你把箭卖了 ${n} 金币。`,
  ),
  "pirates.clear": fixed(
    "🌊 Clear seas. No pirates sighted this round.",
    "🌊 海面清明，本回合不见海盗踪影。",
  ),
  "escort.tooLate": fixed(
    "❌ Too late, this round's waters are already resolved",
    "❌ 来迟一步，本回合的海面已经平定",
  ),
  "escort.forbidden": fixed(
    "❌ The Admiralty Envoy has forbidden escorts this round",
    "❌ 水师钦差本回合禁止雇佣护航",
  ),
  "escort.hired": gold(
    (n) =>
      `🛡️ Hired an escort for ${n} Gold. Safe passage guaranteed this round.`,
    (n) => `🛡️ 花 ${n} 金币雇下护航。本回合确保平安通过。`,
  ),

  // backingState
  "backing.needGold": msg(
    { need: num, have: num },
    (p) => `❌ Need ${p.need} Gold to back that loan, have ${p.have}`,
    (p) => `❌ 为这笔借款担保需要 ${p.need} 金币，你只有 ${p.have}`,
  ),
  "backing.pledged": gold(
    (n) => `🛡️ Pledged ${n} Gold to back a fellow captain's loan`,
    (n) => `🛡️ 已押下 ${n} 金币，为同行船长的借款担保`,
  ),
  "backing.returnedWithReputation": msg(
    { gold: num, reputation: num },
    (p) =>
      `🛡️ Your backing was never called on. Pledge returned in full: ${p.gold} Gold. Reputation +${p.reputation} for the risk paying off.`,
    (p) =>
      `🛡️ 你的担保未被追偿，押金全额退回：${p.gold} 金币。承担风险终有回报，声望 +${p.reputation}。`,
  ),
  "backing.returned": gold(
    (n) =>
      `🛡️ Your backing was never called on. Pledge returned in full: ${n} Gold.`,
    (n) => `🛡️ 你的担保未被追偿，押金全额退回：${n} 金币。`,
  ),
  "backing.partial": msg(
    { spent: num, returned: num },
    (p) =>
      `🛡️ Your backing partially covered a captain's shortfall: ${p.spent} Gold spent, ${p.returned} Gold returned.`,
    (p) =>
      `🛡️ 你的担保补上了一部分亏空：花去 ${p.spent} 金币，退回 ${p.returned} 金币。`,
  ),
  "backing.full": gold(
    (n) =>
      `🛡️ Your backing fully covered a captain's shortfall: all ${n} Gold pledged was spent helping the lender.`,
    (n) => `🛡️ 你的担保补足了全部亏空：押下的 ${n} 金币都用来帮助放贷人了。`,
  ),
  "backing.ageLender": msg(
    { renown: num },
    (p) =>
      `📜 Age of the Lender: +${p.renown} bonus Renown for backing a loan that paid off.`,
    (p) => `📜 借贷时代：担保的借款平安还清，额外名望 +${p.renown}。`,
  ),
  "backing.covered": msg(
    { backer: text, gold: num, borrower: text },
    (p) =>
      `🛡️ ${p.backer} covered ${p.gold} Gold of ${p.borrower}'s shortfall as a backer.`,
    (p) =>
      `🛡️ 担保人 ${p.backer} 为 ${p.borrower} 补上了 ${p.gold} 金币的亏空。`,
  ),

  // origins
  "origin.pilgrimCurios": fixed(
    "🏺 The Pilgrim's road begins with jade: choose one of two curios to carry from the first day.",
    "🏺 朝圣香客之路自玉而起：从两件玉制珍玩中择一件，自第一日起随身。",
  ),
  "origin.locked": fixed(
    "⚓ That origin is still locked. You sail as the Free Trader this voyage.",
    "⚓ 这位出身尚未解锁。本段航程你以自由商人身份启航。",
  ),
  "origin.chosen": chosenOrigin(false),
  "origin.fleetChosen": chosenOrigin(true),
  "origin.weaver": fixed(
    "🧵 A skilled Master Weaver joins, 6 Silk fill the hold, and 30 Gold is spent on your name.",
    "🧵 一位熟练的纺织大师加入，6 匹丝绸入舱，另花 30 金币打点声名。",
  ),
  "origin.yard": fixed(
    "🛠️ The yard remembers its own: you start at ship level 1, 25 Gold lighter.",
    "🛠️ 船坞不忘旧人：你以 1 级船启航，少 25 金币。",
  ),
  "origin.clerk": fixed(
    "📜 A clerk's purse is a light purse: 20 Gold less to start.",
    "📜 书吏的钱袋轻：启航资金少 20 金币。",
  ),
  "origin.temple": fixed(
    "🏺 30 Gold goes to the temple before the first tide.",
    "🏺 第一潮之前，30 金币先敬了庙宇。",
  ),
  "origin.stars": fixed(
    "🌌 The stars have paid you 20 Gold in passages already, and they show you open water where others see none.",
    "🌌 凭观星引路，你已挣得 20 金币；旁人眼中的绝路，在你眼中皆是坦途。",
  ),
  "origin.dragonLoan": gold(
    (n) =>
      `🐉 The Dragon King lends you 100 Gold. He will collect ${n} at every Assessment.`,
    (n) => `🐉 龙王借给你 100 金币。此后每次考核，他都会来收 ${n} 金币。`,
  ),
  "origin.winds": fixed(
    "🎐 20 Gold buys the chimes that hold a wind for a second round.",
    "🎐 20 金币换来一串风铃，能把每阵好风多留一个回合。",
  ),
  "origin.exile": fixed(
    "🍂 You leave the court under every Burden it could lay on you. Those who trade with an exile pay well for the silence.",
    "🍂 你背着朝廷能加的每一重负担离京。愿与贬谪之人往来的买家，出手格外大方。",
  ),
  "origin.heirlooms": msg(
    { curios: list(curio) },
    (p) =>
      `🥀 What is left of the palace comes aboard: ${p.curios
        .map((id) => `${byId(CURIOS, id).icon} ${byId(CURIOS, id).name}`)
        .join(", ")}.`,
    (p) =>
      `🥀 宫中仅存的旧物随你登船：${p.curios
        .map((id) => `${byId(CURIOS, id).icon} ${byId(CURIOS, id).nameZh}`)
        .join("、")}。`,
  ),
  "origin.terms": fixed(
    "🪑 No crown, but 30 Gold from those still loyal, and assessors who ask what terms you will accept. Choose them on the Sea Chart as each leg begins.",
    "🪑 虽无冠冕，旧臣仍奉上 30 金币，考核使也要先问你愿应何种要求。每个航段开始时，请在海图上作出选择。",
  ),
  "origin.fleetTerms": fixed(
    "🪑 Those still loyal send 30 Gold to your own purse.",
    "🪑 旧臣奉上 30 金币，归你个人所有。",
  ),

  // barter
  "barter.ageTrader": msg(
    { reputation: num },
    (p) =>
      `📜 Age of the Trader: +${p.reputation} Reputation for a completed barter trade.`,
    (p) => `📜 交易时代：完成一笔易物交易，声望 +${p.reputation}。`,
  ),
  "barter.sameItem": fixed(
    "❌ Can't barter an item for itself",
    "❌ 不能拿同一种货物自换自",
  ),
  "barter.wholeNumbers": fixed(
    "❌ Barter amounts must be whole numbers of at least 1",
    "❌ 易物数量必须是至少 1 的整数",
  ),
  "barter.cantOffer": msg(
    { n: num, good, have: num },
    (p) =>
      `❌ Can't offer ${p.n} ${countedGood(p.good, p.n)}, only have ${p.have}`,
    (p) =>
      `❌ 你只有 ${countedZh(p.good, p.have)}，无法挂出 ${countedZh(p.good, p.n)}`,
  ),
  "barter.posted": msg(
    { n: num, good, forN: num, forGood: good },
    (p) =>
      `🤝 Posted a barter offer: ${p.n} ${countedGood(p.good, p.n)} for ${p.forN} ${countedGood(p.forGood, p.forN)}`,
    (p) =>
      `🤝 已挂出易物报价：以 ${countedZh(p.good, p.n)}换 ${countedZh(p.forGood, p.forN)}`,
  ),
  "barter.withdrawn": msg(
    { n: num, good },
    (p) =>
      `↩️ Barter offer withdrawn, ${p.n} ${countedGood(p.good, p.n)} returned`,
    (p) => `↩️ 易物报价已撤回，${countedZh(p.good, p.n)}原样退回`,
  ),
  "barter.cantPay": msg(
    { n: num, good, have: num },
    (p) =>
      `❌ Can't pay ${p.n} ${countedGood(p.good, p.n)}, only have ${p.have}`,
    (p) =>
      `❌ 你只有 ${countedZh(p.good, p.have)}，付不出 ${countedZh(p.good, p.n)}`,
  ),
  "barter.traded": msg(
    { n: num, good, forN: num, forGood: good },
    (p) =>
      `🤝 Traded ${p.n} ${countedGood(p.good, p.n)} for ${p.forN} ${countedGood(p.forGood, p.forN)}`,
    (p) =>
      `🤝 已用 ${countedZh(p.good, p.n)}换得 ${countedZh(p.forGood, p.forN)}`,
  ),
  "barter.accepted": msg(
    { n: num, good },
    (p) =>
      `🤝 Barter offer accepted, received ${p.n} ${countedGood(p.good, p.n)}`,
    (p) => `🤝 易物报价已被接受，收到 ${countedZh(p.good, p.n)}`,
  ),
  "barter.endedUnmatched": fixed(
    "✅ Barter ended, unmatched offers returned",
    "✅ 易物已结束，无人接手的报价原样退回",
  ),
  "barter.ended": fixed("⏭️ Barter ended", "⏭️ 易物已结束"),

  // aid
  "aid.lentToYou": msg(
    { name: text, gold: num },
    (p) =>
      `🆘 ${p.name} lent you ${p.gold} Gold. Repay it before the voyage ends, or it's deducted automatically.`,
    (p) =>
      `🆘 ${p.name} 借给你 ${p.gold} 金币。请在航程结束前归还，否则会自动扣除。`,
  ),
  "aid.reputationCapped": msg(
    { cap: num },
    (p) =>
      `🤝 No Reputation this time: you have already earned this voyage's full ${p.cap} for helping other captains.`,
    (p) =>
      `🤝 这次没有声望：本段航程帮助其他船长的声望上限 ${p.cap} 你已拿满。`,
  ),
  "aid.lentForReputation": msg(
    { name: text, gold: num, reputation: num },
    (p) =>
      `🤝 Lent ${p.name} ${p.gold} Gold. Reputation +${p.reputation} for helping a fellow captain.`,
    (p) =>
      `🤝 借给 ${p.name} ${p.gold} 金币。帮助同行船长，声望 +${p.reputation}。`,
  ),
  "aid.lent": msg(
    { name: text, gold: num },
    (p) => `🤝 Lent ${p.name} ${p.gold} Gold.`,
    (p) => `🤝 借给 ${p.name} ${p.gold} 金币。`,
  ),
  "aid.cantRepay": msg(
    { need: num, name: text, have: num },
    (p) => `❌ Need ${p.need} Gold to repay ${p.name}, have ${p.have}`,
    (p) => `❌ 归还 ${p.name} 需要 ${p.need} 金币，你只有 ${p.have}`,
  ),
  "aid.repaid": msg(
    { name: text, gold: num },
    (p) => `💰 Repaid ${p.name}: ${p.gold} Gold`,
    (p) => `💰 已归还 ${p.name}：${p.gold} 金币`,
  ),
  "aid.repaidToYou": msg(
    { name: text, gold: num },
    (p) =>
      p.gold === 0
        ? `⚠️ ${p.name}'s loan closed without repayment.`
        : `💰 ${p.name} repaid you ${p.gold} Gold`,
    (p) =>
      p.gold === 0
        ? `⚠️ ${p.name} 的借款已结清，未能偿还任何金币。`
        : `💰 ${p.name} 归还了你 ${p.gold} 金币`,
  ),
  "aid.bequest": msg(
    { name: text },
    (p) => `🤝 Your bequest was paid out to ${p.name}`,
    (p) => `🤝 你的遗赠已支付给 ${p.name}`,
  ),
  "aid.settling": fixed(
    "\n📋=== Settling Outstanding Loans ===",
    "\n📋=== 结清未了借款 ===",
  ),
  "aid.shortfall": msg(
    { name: text, paid: num, owed: num },
    (p) =>
      `⚠️ Could not fully repay ${p.name}: paid ${p.paid} of ${p.owed} Gold owed`,
    (p) => `⚠️ 未能全额归还 ${p.name}：欠款 ${p.owed} 金币，已还 ${p.paid}`,
  ),
  "aid.settled": msg(
    { name: text, gold: num },
    (p) => `💰 Settled outstanding loan to ${p.name}: ${p.gold} Gold`,
    (p) => `💰 已结清对 ${p.name} 的借款：${p.gold} 金币`,
  ),

  // market
  "market.tidewatch": fixed(
    "🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins the Port Purchase board, every round, for the rest of this voyage.",
    "🌊 潮讯：港口注意到来往繁忙的船队！本段航程余下的每个回合，港口采购板都会多出一批货物。",
  ),
  "market.cantAfford": msg(
    { need: num, have: num },
    (p) => `❌ Insufficient funds! Need ${p.need} Gold, have ${p.have} Gold`,
    (p) => `❌ 资金不足！需要 ${p.need} 金币，现有 ${p.have} 金币`,
  ),
  "market.boughtProduct": msg(
    { port, good, n: num, price: num, materials: num, total: num },
    (p) =>
      `🛒 Bought finished goods at ${p.port}: ${iconed(p.good)}×${p.n} (list price ${p.price} Gold/item, materials average ${p.materials} Gold per batch), Total ${p.total} Gold`,
    (p) =>
      `🛒 在${portZh(p.port)}买入成品：${iconedZh(p.good)}×${p.n}（原价 ${p.price} 金币/件，每批材料均价 ${p.materials} 金币），合计 ${p.total} 金币`,
  ),
  "market.vatTip": fixed(
    "   💡 Tip: VAT applies when selling finished goods",
    "   💡 提示：出售成品时需缴增值税",
  ),
  "market.bought": msg(
    { port, lots: list(shape({ type: good, n: num, price: num })), total: num },
    (p) => {
      const lots = p.lots
        .map(
          (l) => `${iconed(l.type)}×${l.n} (list price ${l.price} Gold/item)`,
        )
        .join(" + ");
      return `🛒 Bought at ${p.port}: ${lots}, Total ${p.total} Gold`;
    },
    (p) => {
      const lots = p.lots
        .map((l) => `${iconedZh(l.type)}×${l.n}（原价 ${l.price} 金币/件）`)
        .join("、");
      return `🛒 在${portZh(p.port)}买入：${lots}，合计 ${p.total} 金币`;
    },
  ),
  "market.saved": gold(
    (n) => `   ✨ Discount applied! Saved ${n} Gold`,
    (n) => `   ✨ 折扣生效！省下 ${n} 金币`,
  ),
  "market.batches": msg(
    { n: num },
    (p) => `📊 Purchased ${p.n} cargo batch${p.n === 1 ? "" : "es"}`,
    (p) => `📊 已购入 ${p.n} 批货物`,
  ),
  "market.farsight": msg(
    { port, good },
    (p) =>
      `🔮 Farsight: 'Word from ${p.port}: High demand for ${p.good}!' (free)`,
    (p) =>
      `🔮 千里慧眼：『${portZh(p.port)}传来消息：${goodZh(p.good)}需求正旺！』（免费）`,
  ),
  "market.header": msg(
    { round: num },
    (p) => `\n⚓=== Round ${p.round} · Port Purchase ===`,
    (p) => `\n⚓=== 第 ${p.round} 回合 · 港口采购 ===`,
  ),
  "market.funds": gold(
    (n) => `💰 Current Funds: ${n} Gold`,
    (n) => `💰 当前资金：${n} 金币`,
  ),
  "market.horizonWidens": msg(
    { leg: num, ports: list(port), lots: num },
    (p) =>
      `🧭 Leg ${p.leg} begins. Trade opens at ${p.ports.join(", ")}. ${baseMarket(p.lots)}`,
    (p) =>
      `🧭 第 ${p.leg} 航段开始，海天渐阔：${p.ports.map(portZh).join("、")}开放通商。每回合的基础供应为 ${p.lots} 批货物和 ${p.lots} 位买家。`,
  ),
  "market.charter": msg(
    { lots: num },
    (p) => `🗺️ The Silk Road Charter opens! ${baseMarket(p.lots)}`,
    (p) =>
      `🗺️ 丝路特许开启！每回合的基础供应为 ${p.lots} 批货物和 ${p.lots} 位买家。`,
  ),
  "market.inspectorTwo": fixed(
    "🌾 The Grain Inspector's Edict: two fewer cargo lots at market this round.",
    "🌾 粮道巡检的敕令：本回合市场少两批货物。",
  ),
  "market.inspectorOne": fixed(
    "🌾 The Grain Inspector's Edict: one fewer cargo lot, halved by Friends Everywhere.",
    "🌾 粮道巡检的敕令：本回合市场少一批货物，左右逢源减半。",
  ),
  "market.marketDay": msg(
    { port },
    (p) => `🎪 Market Day at ${p.port}: two extra cargo lots crowd the quay.`,
    (p) => `🎪 ${portZh(p.port)}的集市日：码头多挤进两批货物。`,
  ),
  "market.heldAt": msg(
    { port },
    (p) => `⚓ The market is held at ${p.port}, your port of call.`,
    (p) => `⚓ 集市设在你的停靠港：${portZh(p.port)}。`,
  ),
  "market.skippedForFleet": fixed(
    "⏭️ Port Purchase skipped: this ship was volunteered for the fleet's Tiding",
    "⏭️ 已跳过港口采购：本船是船队见闻的志愿船",
  ),
  "market.skipped": fixed("⏭️ Port Purchase skipped", "⏭️ 已跳过港口采购"),
  "market.ended": msg(
    { n: num },
    (p) =>
      `✅ Port Purchase ended, bought ${p.n} batch${p.n === 1 ? "" : "es"}`,
    (p) => `✅ 港口采购结束，共购入 ${p.n} 批`,
  ),

  // workers
  "workers.cantHire": fixed(
    "❌ Insufficient funds to hire artisans!",
    "❌ 资金不足，雇不起匠人！",
  ),
  "workers.hired": msg(
    { worker, wage: num },
    (p) => {
      const w = byId(WORKER_TYPES, p.worker);
      return `${w.icon} Hired a ${w.label}! Current wage is ${p.wage} Gold, paid at Settlement.`;
    },
    (p) => {
      const w = byId(WORKER_TYPES, p.worker);
      return `${w.icon} 雇得一位${w.labelZh}！当前工钱为 ${p.wage} 金币，结算时支付。`;
    },
  ),
  "workers.skilledByCurio": msg(
    { worker },
    (p) =>
      `⭐ Your curio's craft shows: the ${byId(WORKER_TYPES, p.worker).label} arrives skilled.`,
    (p) =>
      `⭐ 珍玩显灵：这位${byId(WORKER_TYPES, p.worker).labelZh}一到手便是熟练匠。`,
  ),
  "workers.skilledByGuild": msg(
    { worker },
    (p) =>
      `⭐ The Guild Hall's masters show their craft: the ${byId(WORKER_TYPES, p.worker).label} arrives skilled.`,
    (p) =>
      `⭐ 会馆的师傅们露了一手：这位${byId(WORKER_TYPES, p.worker).labelZh}一到手便是熟练匠。`,
  ),
  "workers.cantSever": msg(
    { worker, gold: num },
    (p) =>
      `❌ Insufficient funds for ${byId(WORKER_TYPES, p.worker).label}'s severance: ${p.gold} Gold`,
    (p) =>
      `❌ 资金不足，付不起这位${byId(WORKER_TYPES, p.worker).labelZh}的遣散费：${p.gold} 金币`,
  ),
  "workers.dismissed": msg(
    { worker, gold: num },
    (p) =>
      `💔 Dismissed a ${byId(WORKER_TYPES, p.worker).label}. Severance: ${p.gold} Gold`,
    (p) =>
      `💔 辞退了一位${byId(WORKER_TYPES, p.worker).labelZh}。遣散费：${p.gold} 金币`,
  ),
  "workers.wasMaking": msg(
    { good },
    (p) => `  This artisan was making: ${p.good}`,
    (p) => `  这位匠人原本在制作：${goodZh(p.good)}`,
  ),
  "workers.shortage": msg(
    { good, materials: list(shape({ type: good, have: num, need: num })) },
    (p) => {
      const have = p.materials
        .map(
          (m) =>
            `${iconed(m.type)} ${m.have}/${m.need}${m.have < m.need ? " ⚠️" : ""}`,
        )
        .join(" + ");
      return `❌ Material shortage to produce ${p.good}! (Have: ${have})`;
    },
    (p) => {
      const have = p.materials
        .map(
          (m) =>
            `${iconedZh(m.type)} ${m.have}/${m.need}${m.have < m.need ? " ⚠️" : ""}`,
        )
        .join("、");
      return `❌ 制作${goodZh(p.good)}的材料不足！（现有：${have}）`;
    },
  ),
  "workers.assigned": msg(
    { good, materials: list(quantity) },
    (p) =>
      `📋 Assigned: Produce ${iconed(p.good)} (Req: ${goodsEn(p.materials)})`,
    (p) =>
      `📋 已安排：制作 ${iconedZh(p.good)}（用料：${goodsZh(p.materials)}）`,
  ),
  "workers.allBusy": fixed(
    "❌ All artisans are already assigned tasks!",
    "❌ 所有匠人都已安排妥当！",
  ),
  "workers.finishedBonus": msg(
    { worker, skilled: flag, good, n: num, bonus: num },
    (p) =>
      `✅ ${p.skilled ? "Skilled " : ""}${byId(WORKER_TYPES, p.worker).label} finished ${p.n}× ${iconed(p.good)}! (+${p.bonus} bonus)`,
    (p) =>
      `✅ ${byId(WORKER_TYPES, p.worker).labelZh}${p.skilled ? "（熟练匠）" : ""}完成了 ${p.n} 件 ${iconedZh(p.good)}！（额外 +${p.bonus}）`,
  ),
  "workers.finishedSkilled": msg(
    { worker, good },
    (p) =>
      `✅ Skilled ${byId(WORKER_TYPES, p.worker).label} finished 2× ${iconed(p.good)}!`,
    (p) =>
      `✅ ${byId(WORKER_TYPES, p.worker).labelZh}（熟练匠）完成了 2 件 ${iconedZh(p.good)}！`,
  ),
  "workers.finished": msg(
    { worker, good },
    (p) =>
      `✅ ${byId(WORKER_TYPES, p.worker).label} finished ${iconed(p.good)}!`,
    (p) =>
      `✅ ${byId(WORKER_TYPES, p.worker).labelZh}完成了 1 件 ${iconedZh(p.good)}！`,
  ),
  "workers.transmuted": msg(
    { good },
    (p) =>
      `🌈 Kiln Transmutation! That batch of ${iconed(p.good)} came out double.`,
    (p) => `🌈 窑变！这一批 ${iconedZh(p.good)} 数量翻倍。`,
  ),
  "workers.promoted": msg(
    { worker },
    (p) =>
      `⭐ ${byId(WORKER_TYPES, p.worker).label} Promotion! Now makes 2 items per batch before bonuses.`,
    (p) =>
      `⭐ ${byId(WORKER_TYPES, p.worker).labelZh}晋阶！每批基础产量提升至 2 件，另计加成。`,
  ),
  "workers.paid": msg(
    { worker, count: num, gold: num },
    (p) => {
      const w = byId(WORKER_TYPES, p.worker);
      return `💰 Paid wages for ${p.count} ${p.count === 1 ? w.label : w.plural}: ${p.gold} Gold`;
    },
    (p) => {
      const w = byId(WORKER_TYPES, p.worker);
      return `💰 已为 ${p.count} 位${p.count === 1 ? w.labelZh : w.pluralZh}支付工钱：${p.gold} 金币`;
    },
  ),
  "workers.cantPay": msg(
    { need: num, have: num },
    (p) =>
      `⚠️ Insufficient funds! Needed: ${p.need} Gold, Have: ${p.have} Gold`,
    (p) => `⚠️ 资金不足！应付 ${p.need} 金币，现有 ${p.have} 金币`,
  ),
  "workers.strike": fixed(
    "💥 Could not pay wages, artisans strike…",
    "💥 付不出工钱，匠人罢工……",
  ),
  "maintenance.paid": gold(
    (n) => `💸 Paid Ship Maintenance Fee: ${n} Gold`,
    (n) => `💸 已付船只维护费：${n} 金币`,
  ),
  "maintenance.forced": msg(
    { paid: num, needed: num },
    (p) => `⚠️ Forced payment of ${p.paid} Gold (Needed ${p.needed} Gold)`,
    (p) => `⚠️ 被强制扣款 ${p.paid} 金币（应付 ${p.needed} 金币）`,
  ),
  "maintenance.emptyPurse": gold(
    (n) => `⚠️ No Gold left to pay the Ship Maintenance Fee of ${n} Gold`,
    (n) => `⚠️ 已无金币支付 ${n} 金币的船只维护费`,
  ),

  // boons
  "boons.gold": gold(
    (n) => `💰 Boon applied: Gained ${n} Gold!`,
    (n) => `💰 福缘生效：获得 ${n} 金币！`,
  ),
  "ship.cantUpgrade": gold(
    (n) => `❌ Need ${n} Gold to upgrade the ship`,
    (n) => `❌ 升级船只需要 ${n} 金币`,
  ),
  "ship.upgraded": msg(
    { level: num },
    (p) =>
      `🎉 Ship upgraded to Level ${p.level}! One more Module slot and 5 Gold more off base freight, subject to the minimum.`,
    (p) =>
      `🎉 船只升至 ${p.level} 级！船只模块槽 +1，基础运费再减 5 金币，最低运费仍适用。`,
  ),
  "ship.yardTrait": fixed(
    "🛠️ The Shipyard trait took 25% off the yard's price.",
    "🛠️ 船坞特质让升级费用便宜了四分之一。",
  ),
  "modules.swapped": msg(
    { from: module_, to: module_ },
    (p) =>
      `🔄 Swapped ${byId(MODULES, p.from).name} for ${byId(MODULES, p.to).name}!`,
    (p) =>
      `🔄 已将${byId(MODULES, p.from).nameZh}换成${byId(MODULES, p.to).nameZh}！`,
  ),
  "modules.installed": msg(
    { module: module_ },
    (p) => `✅ Installed ${byId(MODULES, p.module).name}!`,
    (p) => `✅ 已装配${byId(MODULES, p.module).nameZh}！`,
  ),
  "modules.mulberry": msg(
    { n: num },
    (p) => `🐛 The Mulberry Deck spins ${p.n} ${iconed("Silk")}.`,
    (p) => `🐛 桑蚕甲板吐丝，得 ${countedZh("Silk", p.n, ICONS.Silk)}。`,
  ),
  "modules.full": fixed(
    "❌ No empty slots! Must swap.",
    "❌ 没有空槽了，需要换下一件。",
  ),
  "boons.assessmentHeader": msg(
    { round: num },
    (p) => `\n⚖️=== Assessment Round ${p.round} ===`,
    (p) => `\n⚖️=== 第 ${p.round} 回合朝廷考核 ===`,
  ),
  "boons.edict": edictNotice(false),
  "boons.edictHalved": edictNotice(true),
  "boons.stillBlowing": msg(
    { boon },
    (p) => {
      const b = byId(BOONS, p.boon);
      return `🎐 Last round's boon still blows: ${b.icon} ${b.name}.`;
    },
    (p) => {
      const b = byId(BOONS, p.boon);
      return `🎐 上回合的福缘仍在生效：${b.icon} ${b.nameZh}。`;
    },
  ),
  "boons.compass": fixed(
    "\n🧭=== The Navigator's Compass ===",
    "\n🧭=== 福缘罗盘 ===",
  ),
  "boons.forbiddenNotice": fixed(
    "The Ministry of Rites forbids boons this round. Sail on without one.",
    "礼部本回合禁止抽取福缘。收起心思，照常启航。",
  ),
  "boons.choose": fixed(
    "Choose a Boon to bend the rules of the upcoming round…",
    "抽取一份福缘，为即将到来的回合暗中添力……",
  ),
  "boons.noneByOrder": fixed(
    "🏯 No boon this round, by order of the Ministry of Rites.",
    "🏯 依礼部之令，本回合没有福缘。",
  ),
  "boons.forbidden": fixed(
    "❌ The Ministry of Rites forbids boons this round",
    "❌ 礼部本回合禁止抽取福缘",
  ),
  "boons.alreadySwapped": fixed(
    "❌ You've already swapped your boon choices this round",
    "❌ 本回合你已经换过一次福缘选项",
  ),
  "boons.cantSwap": gold(
    (n) => `❌ Need ${n} Gold to swap boon choices`,
    (n) => `❌ 更换福缘选项需要 ${n} 金币`,
  ),
  "boons.swappedBySignal": fixed(
    "🔄 Swapped Boon Choices for free with the Flagship's Signal Flags",
    "🔄 福缘选项已免费更换（旗舰的旗语传令）",
  ),
  "boons.swappedByTrader": fixed(
    "🔄 Swapped Boon Choices for free: the Free Trader's first swap this leg",
    "🔄 福缘选项已免费更换，这是自由商人本航段的第一次",
  ),
  "boons.swapped": gold(
    (n) => `🔄 Swapped Boon Choices for ${n} Gold`,
    (n) => `🔄 已花 ${n} 金币更换福缘选项`,
  ),
  "boons.locked": msg(
    { boon },
    (p) => {
      const b = byId(BOONS, p.boon);
      return `🧭 Boon Locked In: ${b.icon} ${b.name}`;
    },
    (p) => {
      const b = byId(BOONS, p.boon);
      return `🧭 福缘已选定：${b.icon} ${b.nameZh}`;
    },
  ),
  "modules.alreadySwapped": fixed(
    "❌ You've already swapped your module choices this round",
    "❌ 本回合你已经换过一次船只模块选项",
  ),
  "modules.nothingToSwap": fixed(
    "❌ Nothing to swap, draft your modules first",
    "❌ 没有可以更换的选项，请先抽取船只模块",
  ),
  "modules.noOthers": fixed(
    "❌ No other modules are available to swap in yet",
    "❌ 暂时没有其他船只模块可以换入",
  ),
  "modules.freshBatch": fixed(
    "🔄 Swapped Module Choices for a fresh batch",
    "🔄 已换上一批新的船只模块选项",
  ),
  "modules.partBatch": msg(
    { fresh: num, kept: num },
    (p) =>
      `🔄 Swapped Module Choices: ${p.fresh} new, ${p.kept} kept from the last batch`,
    (p) => `🔄 已更换船只模块选项：新增 ${p.fresh} 个，保留上一批 ${p.kept} 个`,
  ),

  // orders
  "orders.short": msg(
    { good, n: num },
    (p) => `❌ Inventory short! Need ${p.good}×${p.n}`,
    (p) => `❌ 存货不足！需要${goodZh(p.good)}×${p.n}`,
  ),
  "orders.vat": gold(
    (n) => `🧾 VAT on finished goods: ${n} Gold`,
    (n) => `🧾 成品增值税：${n} 金币`,
  ),
  "orders.fleetFreight": gold(
    (n) => `⛵ Fleet of Treasures: freight ${n} Gold cheaper`,
    (n) => `⛵ 万宝商船：运费省下 ${n} 金币`,
  ),
  "bonus.silkMonopoly": fixed(
    "👘 Silk Road Monopoly: +20% Reward!",
    "👘 丝路垄断：报酬 +20%！",
  ),
  "bonus.kilnGuild": msg(
    { percent: num },
    (p) => `🏮 Kiln and Forge Guild: +${p.percent}% Reward!`,
    (p) => `🏮 陶铜联号：报酬 +${p.percent}%！`,
  ),
  "bonus.bureauToken": fixed(
    "🎫 Maritime Bureau Token: +10% Reward!",
    "🎫 市舶金符：报酬 +10%！",
  ),
  "bonus.exotic": msg(
    { percent: num },
    (p) => `💎 Exotic Treasures: +${p.percent}% Reward!`,
    (p) => `💎 蕃国奇珍：报酬 +${p.percent}%！`,
  ),
  "bonus.auction": msg(
    { percent: num },
    (p) => `🌕 Moonlit Auction: +${p.percent}% Reward!`,
    (p) => `🌕 月下竞宝：报酬 +${p.percent}%！`,
  ),
  "bonus.patchRobe": fixed(
    "🥋 Hundred Patch Robe: +25% Reward!",
    "🥋 百衲衣：报酬 +25%！",
  ),
  "bonus.emptyGourd": fixed(
    "🫙 Empty Gourd: +10% Reward for the last of a good!",
    "🫙 空葫芦：用尽一样货物，报酬 +10%！",
  ),
  "bonus.dryIsland": fixed(
    "🏜️ Dry Island: +10% Reward!",
    "🏜️ 无水之岛：报酬 +10%！",
  ),
  "bonus.dragonKiln": fixed(
    "🔥 Dragon Kiln Ember: +10% Reward!",
    "🔥 龙窑余烬：报酬 +10%！",
  ),
  "bonus.spiceScale": fixed(
    "⚖️ Spice Merchant's Scale: +10% Reward!",
    "⚖️ 香料宝秤：报酬 +10%！",
  ),
  "bonus.abacus": fixed(
    "🧮 Quanzhou Abacus: +10% on the round's first order!",
    "🧮 泉州算盘：本回合首笔订单报酬 +10%！",
  ),
  "bonus.loomLine": fixed(
    "🧵 Loom line: +15% Reward!",
    "🧵 织造商路：报酬 +15%！",
  ),
  "bonus.kilnLine": fixed(
    "🏮 Kiln line: +15% Reward!",
    "🏮 窑火商路：报酬 +15%！",
  ),
  "bonus.southernLine": fixed(
    "🧭 Southern Seas line: +15% Reward!",
    "🧭 南洋商路：报酬 +15%！",
  ),
  "bonus.brokerLine": fixed(
    "🕵️ Broker line: this tipped order pays +15%!",
    "🕵️ 牙行商路：这笔密语保底的订单报酬 +15%！",
  ),
  "bonus.pirateWaters": fixed(
    "🏴‍☠️ Pirate Waters: +20% Reward! The crossing is watched.",
    "🏴‍☠️ 海盗水域：报酬 +20%！这段航路有人盯着。",
  ),
  "bonus.exiledMinister": msg(
    { percent: num },
    (p) =>
      `🍂 The Exiled Minister: +${p.percent}% Reward for the Burdens you carry!`,
    (p) => `🍂 贬谪重臣：背负重担，报酬 +${p.percent}%！`,
  ),
  "bonus.silkCensor": fixed(
    "👘 The Silk Censor's Edict: this order pays 20% less.",
    "👘 丝绸御史的敕令：这笔订单少付两成。",
  ),
  "bonus.silkCensorHalved": fixed(
    "👘 The Silk Censor's Edict: this order pays 10% less, halved by Friends Everywhere.",
    "👘 丝绸御史的敕令：这笔订单少付一成，左右逢源减半。",
  ),
  "bonus.illRepute": fixed(
    "🌫️ Ill Repute: this order pays 5% less.",
    "🌫️ 名声不佳：这笔订单少付 5%。",
  ),
  "orders.salvage": gold(
    (n) => `♻️ Salvage Crane: Refunded ${n} Gold of freight!`,
    (n) => `♻️ 沧海沉钩：退回 ${n} 金币运费！`,
  ),
  "orders.audit": fixed(
    "🚨 AUDIT! Tax Evasion Ledger triggered. Lost 20 Gold!",
    "🚨 查账！避税账本被识破，损失 20 金币！",
  ),
  "orders.commission": msg(
    { percent: num, gold: num },
    (p) => `🤝 Broker's Commission (${p.percent}%): ${p.gold} Gold`,
    (p) => `🤝 牙行佣金（${p.percent}%）：${p.gold} 金币`,
  ),
  "orders.ageBroker": fixed(
    "📜 Age of the Broker: the Broker's cut is 25% lighter.",
    "📜 牙行时代：牙行抽成减少 25%。",
  ),
  "orders.completed": msg(
    { port, items: list(quantity) },
    (p) => `📦 Completed Order at ${p.port}: ${goodsEn(p.items)}`,
    (p) => `📦 在${portZh(p.port)}完成订单：${goodsZh(p.items)}`,
  ),
  "orders.reward": msg(
    { reward: num, freight: num, profit: num },
    (p) =>
      `   💰 Reward: ${p.reward} Gold · ⚓ Freight: ${p.freight} Gold · 📊 Net change: ${p.profit} Gold`,
    (p) =>
      `   💰 报酬：${p.reward} 金币 · ⚓ 运费：${p.freight} 金币 · 📊 金币变动：${p.profit} 金币`,
  ),
  "orders.count": msg(
    { n: num },
    (p) => `📊 Completed ${p.n} transaction${p.n === 1 ? "" : "s"}`,
    (p) => `📊 已完成 ${p.n} 笔交易`,
  ),
  "docks.first": msg(
    { orders: num, gold: num },
    (p) =>
      `📣 Word on the Docks: you were first to complete ${p.orders} trade order${p.orders === 1 ? "" : "s"} this voyage! +${p.gold} Gold`,
    (p) =>
      `📣 码头传闻：本段航程你抢先完成 ${p.orders} 笔交易订单！+${p.gold} 金币`,
  ),
  "broker.locked": msg(
    { level: num },
    (p) => `❌ Broker's Favor unlocks at Renown Level ${p.level}`,
    (p) => `❌ 牙行恩惠在名望 ${p.level} 级解锁`,
  ),
  "broker.used": fixed(
    "❌ You've already called in a Broker's Favor this voyage",
    "❌ 本段航程你已经调用过一次牙行恩惠",
  ),
  "broker.noBuyer": msg(
    { good },
    (p) => `❌ The Broker can't find a buyer for ${p.good}`,
    (p) => `❌ 牙行找不到愿意买${goodZh(p.good)}的买家`,
  ),
  "broker.noStock": msg(
    { good },
    (p) => `❌ You have no ${p.good} in the hold for the Broker to sell`,
    (p) => `❌ 舱里没有${goodZh(p.good)}可供牙行出售`,
  ),
  "broker.chooseAmount": msg(
    { held: num, good },
    (p) =>
      `❌ Choose a whole number for the Broker to sell: at least 1, at most the ${p.held} ${countedGood(p.good, p.held)} you hold`,
    (p) =>
      `❌ 请选择交给牙行出售的数量：至少 1 件，至多为你现有的 ${countedZh(p.good, p.held)}`,
  ),
  "broker.favor": msg(
    { port, items: list(quantity) },
    (p) =>
      `🤝 Broker's Favor called in: a buyer at ${p.port} now wants ${goodsEn(p.items)}. The bigger the ask, the bigger the Broker's cut.`,
    (p) =>
      `🤝 牙行恩惠已调用：${portZh(p.port)}有一位买家想要 ${goodsZh(p.items)}。要价越高，牙行的抽成也越多。`,
  ),
  "broker.whisper": msg(
    { port, good },
    (p) =>
      `🗣️ Broker's Whisper: 'Word from ${p.port}: High demand for ${p.good}!'`,
    (p) =>
      `🗣️ 牙行密语：『${portZh(p.port)}传来消息：${goodZh(p.good)}需求正旺！』`,
  ),
  "broker.corrupt": msg(
    { points: num },
    (p) =>
      `🕵️ The rumor is true, but the broker leaked your position. This round's raid odds rise by ${p.points} percentage point${p.points === 1 ? "" : "s"} before reductions and protection.`,
    (p) =>
      `🕵️ 消息不假，但牙行向海盗泄露了你的位置。本回合袭扰概率在各项防护和减免前提高 ${p.points} 个百分点。`,
  ),
  "broker.silent": fixed(
    "🔮 The Broker has no more whispers…",
    "🔮 牙行再没有密语可说了……",
  ),
  "broker.cantAffordFirst": gold(
    (n) => `❌ Need ${n} Gold for a rumor`,
    (n) => `❌ 买一条密语需要 ${n} 金币`,
  ),
  "broker.feeWaived": fixed(
    "🧾 The Customs House waives the Broker's fee.",
    "🧾 税关免去了牙行的费用。",
  ),
  "broker.cantAffordAnother": gold(
    (n) => `❌ Need ${n} Gold for another rumor`,
    (n) => `❌ 再买一条密语需要 ${n} 金币`,
  ),
  "broker.lantern": fixed(
    "🏮 Celadon Lantern: that rumor cost nothing.",
    "🏮 青瓷宝灯：这条密语分文未花。",
  ),
  "trade.header": msg(
    { round: num },
    (p) => `\n🤝=== Round ${p.round} · Trade Transaction ===`,
    (p) => `\n🤝=== 第 ${p.round} 回合 · 交易阶段 ===`,
  ),
  "trade.converge": fixed(
    "🛍️ Merchants Converge: One extra order appeared.",
    "🛍️ 万商云集：多出一笔订单。",
  ),
  "trade.teahouse": fixed(
    "🍵 Teahouse Token: one extra buyer joined your board.",
    "🍵 茶楼金牌：又有一位买家来到你的交易板。",
  ),
  "trade.mandate": msg(
    { port, items: list(quantity), reward: num },
    (p) =>
      `📜 Emperor's Mandate at ${p.port}: ${goodsEn(p.items)} for ${p.reward} Gold. The Emperor's commission is exempt from VAT.`,
    (p) =>
      `📜 ${portZh(p.port)}的朝廷旨意：${goodsZh(p.items)}，报酬 ${p.reward} 金币。朝廷差事免缴增值税。`,
  ),
  "trade.levy": msg(
    { port, items: list(quantity), reward: num },
    (p) =>
      `⚖️ The Imperial Levy waits at ${p.port}: ${goodsEn(p.items)}, paying ${p.reward} Gold. Deliver it before settlement, or fail the Assessment.`,
    (p) =>
      `⚖️ 朝廷征课在${portZh(p.port)}等候：${goodsZh(p.items)}，报酬 ${p.reward} 金币。请在结算前送达，否则考核失败。`,
  ),

  // horizon: the temple, the chart and Tidings
  "temple.offer": fixed(
    "⛩️ The temple keeper sets a tray of jade before you, for a price that rises with each leg.",
    "⛩️ 庙祝在你面前摆出一盘玉制珍玩，价钱随航段递增。",
  ),
  "chart.portSet": msg(
    { port },
    (p) => `⚓ Port of Call set: ${p.port}.`,
    (p) => `⚓ 停靠港已定：${portZh(p.port)}。`,
  ),
  "chart.trait": msg(
    { trait },
    (p) => {
      const t = CHART_TRAIT_INFO[p.trait as ChartTrait];
      return `${t.icon} ${t.name}: ${t.desc}`;
    },
    (p) => {
      const t = CHART_TRAIT_INFO[p.trait as ChartTrait];
      return `${t.icon} ${t.nameZh}：${t.descZh}`;
    },
  ),
  "tiding.gainedGold": gold(
    (n) => `💰 Gained ${n} Gold.`,
    (n) => `💰 获得 ${n} 金币。`,
  ),
  "tiding.lostGold": gold(
    (n) => `💸 Lost ${n} Gold.`,
    (n) => `💸 失去 ${n} 金币。`,
  ),
  "tiding.noGoldToLose": fixed(
    "💸 You had no Gold to lose.",
    "💸 你身上本无金币可失。",
  ),
  "tiding.gainedReputation": msg(
    { reputation: num },
    (p) => `⭐ Gained ${p.reputation} Reputation.`,
    (p) => `⭐ 获得 ${p.reputation} 声望。`,
  ),
  "tiding.lostReputation": msg(
    { reputation: num },
    (p) => `💔 Lost ${p.reputation} Reputation.`,
    (p) => `💔 失去 ${p.reputation} 声望。`,
  ),
  "tiding.gainedGoods": msg(
    { good, n: num },
    (p) =>
      `📦 Gained ${p.n} ${ICONS[p.good] ?? ""}${countedGood(p.good, p.n)}.`,
    (p) => `📦 获得 ${countedZh(p.good, p.n, ICONS[p.good])}。`,
  ),
  "tiding.lostCargo": msg(
    { items: list(quantity) },
    (p) => {
      const lost = p.items
        .map((i) => `${i.n} ${countedGood(i.type, i.n)}`)
        .join(", ");
      return `📦 Lost cargo: ${lost}.`;
    },
    (p) => {
      const lost = p.items.map((i) => countedZh(i.type, i.n)).join("、");
      return `📦 失去货物：${lost}。`;
    },
  ),
  "burden.taken": msg(
    { burden },
    (p) => {
      const b = byId(BURDENS, p.burden);
      return `${b.icon} Burden taken: ${b.name}. ${b.desc}`;
    },
    (p) => {
      const b = byId(BURDENS, p.burden);
      return `${b.icon} 落下负担：${b.nameZh}。${b.descZh}`;
    },
  ),
  "burden.takenToStay": msg(
    { burden },
    (p) => {
      const b = byId(BURDENS, p.burden);
      return `${b.icon} Burden taken: ${b.name}. It stays until a Temple rite or a Tiding lifts it.`;
    },
    (p) => {
      const b = byId(BURDENS, p.burden);
      return `${b.icon} 落下负担：${b.nameZh}。直到庙宇祈福或一则见闻才能解除。`;
    },
  ),
  "burden.lifted": msg(
    { burden },
    (p) => {
      const b = byId(BURDENS, p.burden);
      return `${b.icon} The Burden ${b.name} is lifted.`;
    },
    (p) => {
      const b = byId(BURDENS, p.burden);
      return `${b.icon} 负担「${b.nameZh}」已卸下。`;
    },
  ),
  "tiding.crewJoins": msg(
    { worker },
    (p) => {
      const w = byId(WORKER_TYPES, p.worker);
      return `${w.icon} A skilled ${w.label} joins your crew. Wages are due at settlement.`;
    },
    (p) => {
      const w = byId(WORKER_TYPES, p.worker);
      return `${w.icon} 一位熟练的${w.labelZh}加入船队。工钱在结算时支付。`;
    },
  ),
  "curio.won": msg(
    { curio },
    (p) => {
      const c = byId(CURIOS, p.curio);
      return `🏺 Jade Curio won: ${c.icon} ${c.name}. ${c.desc}`;
    },
    (p) => {
      const c = byId(CURIOS, p.curio);
      return `🏺 获得玉制珍玩：${c.icon} ${c.nameZh}。${c.descZh}`;
    },
  ),
  "tiding.header": msg(
    { story },
    (p) => `\n📜=== Tiding · ${byId(TIDINGS, p.story).title} ===`,
    (p) => `\n📜=== 见闻 · ${TIDINGS_ZH[p.story].title} ===`,
  ),
  "tiding.story": msg(
    { story },
    (p) => byId(TIDINGS, p.story).text,
    (p) => TIDINGS_ZH[p.story].text,
  ),
  "tiding.result": msg(
    { pick: tidingPick },
    ({ pick }) => {
      const choice = byId(byId(TIDINGS, pick.story).choices, pick.choice);
      return `📜 ${choice.label}. ${choice.outcomes[pick.outcome].text}`;
    },
    ({ pick }) => {
      const choice = TIDINGS_ZH[pick.story].choices[pick.choice];
      return `📜 ${choice.label}。${choice.outcomes[pick.outcome]}`;
    },
  ),
  "curio.cantAfford": msg(
    { cost: num, held: num },
    (p) => `❌ Need ${p.cost} Gold for that curio, and you hold ${p.held}`,
    (p) => `❌ 买下这件珍玩需要 ${p.cost} 金币，你持有 ${p.held}`,
  ),
  "temple.bought": msg(
    { curio, cost: num },
    (p) => {
      const c = byId(CURIOS, p.curio);
      return `⛩️ Bought ${c.icon} ${c.name} at the temple for ${p.cost} Gold. ${c.desc}`;
    },
    (p) => {
      const c = byId(CURIOS, p.curio);
      return `⛩️ 在庙宇以 ${p.cost} 金币买下 ${c.icon} ${c.nameZh}。${c.descZh}`;
    },
  ),
  "temple.cantAffordRite": msg(
    { cost: num, held: num },
    (p) => `❌ Need ${p.cost} Gold for the temple rite, and you hold ${p.held}`,
    (p) => `❌ 庙宇仪式需要 ${p.cost} 金币，你持有 ${p.held}`,
  ),
  "temple.freeRite": msg(
    { burden },
    (p) =>
      `⛩️ The temple rite lifts ${byId(BURDENS, p.burden).name}, freely, for the Pilgrim.`,
    (p) =>
      `⛩️ 朝圣香客免费受庙宇仪式，卸下「${byId(BURDENS, p.burden).nameZh}」。`,
  ),
  "temple.rite": msg(
    { burden, cost: num },
    (p) =>
      `⛩️ The temple rite lifts ${byId(BURDENS, p.burden).name} for ${p.cost} Gold.`,
    (p) =>
      `⛩️ 庙宇仪式花去 ${p.cost} 金币，卸下「${byId(BURDENS, p.burden).nameZh}」。`,
  ),
  "chart.header": msg(
    { round: num },
    (p) => `\n🧭=== Round ${p.round} · The Sea Chart ===`,
    (p) => `\n🧭=== 第 ${p.round} 回合 · 海图 ===`,
  ),
  "chart.waters": msg(
    { leg: num, ports: list(port) },
    (p) => `Leg ${p.leg} begins. These waters: ${p.ports.join(", ")}.`,
    (p) =>
      `第 ${p.leg} 航段开始。本片水域有：${p.ports.map(portZh).join("、")}。`,
  ),
  "chart.newWaters": msg(
    { leg: num, ports: list(port) },
    (p) =>
      `Leg ${p.leg} begins. New waters join the chart: ${p.ports.join(", ")}.`,
    (p) =>
      `第 ${p.leg} 航段开始。新的水域加入海图：${p.ports.map(portZh).join("、")}。`,
  ),
  "chart.courseSet": msg(
    { port },
    (p) => `Your course is set for ${p.port}.`,
    (p) => `本回合航向已定：${portZh(p.port)}。`,
  ),
  "chart.choose": msg(
    { ports: list(port) },
    (p) => `Choose the port of call: ${p.ports.join(" or ")}.`,
    (p) => `选择停靠港：${p.ports.map(portZh).join("或")}。`,
  ),
  "chart.assessorWaits": msg(
    { port },
    (p) => `⚖️ The Emperor's assessor waits at ${p.port} this round.`,
    (p) => `⚖️ 朝廷考核使本回合在${portZh(p.port)}等候。`,
  ),

  // horizon: the Assessment
  "assessment.header": msg(
    { leg: num },
    (p) => `\n⚖️=== Imperial Assessment · Leg ${p.leg} ===`,
    (p) => `\n⚖️=== 朝廷考核 · 第 ${p.leg} 航段 ===`,
  ),
  "assessment.collectsArrears": gold(
    (n) =>
      `⚖️ The assessor also asks for ${n} Gold left unpaid at an earlier Assessment.`,
    (n) => `⚖️ 考核使还要求补缴此前考核未缴的 ${n} 金币。`,
  ),
  "assessment.dragonAsks": gold(
    (n) =>
      `🐉 The Dragon King's collector waits beside the assessor for ${n} Gold.`,
    (n) => `🐉 龙王的使者候在考核使身旁，要收 ${n} 金币。`,
  ),
  "assessment.dragonPaid": gold(
    (n) => `🐉 The Dragon King takes his ${n} Gold.`,
    (n) => `🐉 龙王收走了 ${n} 金币。`,
  ),
  "assessment.tributePaid": gold(
    (n) => `⚖️ Tribute paid: ${n} Gold to the Emperor's assessor.`,
    (n) => `⚖️ 贡金已缴：向朝廷考核使缴纳 ${n} 金币。`,
  ),
  "assessment.tributeAndArrears": msg(
    { gold: num, owed: num, held: num },
    (p) =>
      `⚖️ The assessor asks ${p.gold} Gold in Tribute plus the ${p.owed} Gold you owe, and you hold ${p.held}.`,
    (p) =>
      `⚖️ 考核使索取 ${p.gold} 金币贡金，外加你欠缴的 ${p.owed} 金币，你持有 ${p.held}。`,
  ),
  "assessment.tributeShort": msg(
    { gold: num, held: num },
    (p) =>
      `⚖️ The assessor asks ${p.gold} Gold in Tribute, and you hold ${p.held}.`,
    (p) => `⚖️ 考核使索取 ${p.gold} 金币贡金，你持有 ${p.held}。`,
  ),
  "assessment.levyDelivered": fixed(
    "⚖️ The Imperial Levy was delivered in full.",
    "⚖️ 朝廷征课已如数送达。",
  ),
  "assessment.levyMissing": fixed(
    "⚖️ The Imperial Levy was never delivered.",
    "⚖️ 朝廷征课未能送达。",
  ),
  "assessment.orderCount": msg(
    { done: num, asked: num },
    (p) =>
      `⚖️ The assessor counts ${p.done} of ${p.asked} required trade order${p.asked === 1 ? "" : "s"}.`,
    (p) => `⚖️ 考核使清点出 ${p.done} 笔交易订单，要求为 ${p.asked} 笔。`,
  ),
  "assessment.holdAfterArrears": msg(
    { gold: num, owed: num, held: num },
    (p) =>
      `⚖️ The assessor asks to see ${p.gold} Gold in your purse after the ${p.owed} Gold you owe, and you hold ${p.held}.`,
    (p) =>
      `⚖️ 考核使要求你在补缴欠款 ${p.owed} 金币后仍持有 ${p.gold} 金币，你现有 ${p.held}。`,
  ),
  "assessment.hold": msg(
    { gold: num, held: num },
    (p) =>
      `⚖️ The assessor asks to see ${p.gold} Gold in your purse, and you hold ${p.held}.`,
    (p) => `⚖️ 考核使要求你持有 ${p.gold} 金币，你现有 ${p.held}。`,
  ),
  "assessment.stillOwe": msg(
    { owed: num, held: num },
    (p) => `⚖️ You also owe ${p.owed} Gold and hold only ${p.held}.`,
    (p) => `⚖️ 你另欠 ${p.owed} 金币，手中却只有 ${p.held}。`,
  ),
  "assessment.arrearsPaid": gold(
    (n) => `⚖️ Arrears paid: ${n} Gold.`,
    (n) => `⚖️ 已补缴欠款：${n} 金币。`,
  ),
  "assessment.passed": fixed("✅ Assessment passed.", "✅ 考核通过。"),
  "assessment.failed": fixed("❌ Assessment failed.", "❌ 考核失败。"),
  "assessment.carried": gold(
    (n) => `⚖️ The unpaid ${n} Gold is carried to your next Assessment.`,
    (n) => `⚖️ 未缴的 ${n} 金币将转入下一次考核。`,
  ),
  "assessment.curioOffer": fixed(
    "🏺 The assessor offers a Jade Curio for a duty well done. Choose one to keep for the rest of the voyage.",
    "🏺 考核使念你尽职，赠你一件玉制珍玩。择一件随身，直至航程结束。",
  ),
  "assessment.curioDemanded": fixed(
    "🏺 The court will let you sail on, for one of your own Jade Curios. Choose which to hand over.",
    "🏺 朝廷准你继续航行，但要你交出一件玉制珍玩。请选择交出哪一件。",
  ),
  "assessment.noCurioToTake": fixed(
    "🏺 You hold no working Jade Curio to hand over, so the court takes nothing.",
    "🏺 你手中已无仍在生效的玉制珍玩，朝廷一无所取。",
  ),
  "curio.surrendered": msg(
    { curio },
    (p) => {
      const c = byId(CURIOS, p.curio);
      return `🏺 Jade Curio handed over: ${c.icon} ${c.name}.`;
    },
    (p) => {
      const c = byId(CURIOS, p.curio);
      return `🏺 已交出玉制珍玩：${c.icon} ${c.nameZh}。`;
    },
  ),
  "curio.cricket": gold(
    (n) =>
      `🦗 The Cricket Cage sang all night and nobody slept on watch: +${n} Gold.`,
    (n) => `🦗 金丝蟋蟀笼中鸣声彻夜不歇，守夜人无一瞌睡：+${n} 金币。`,
  ),
  "curio.casket": gold(
    (n) => `🐟 The Twin Carp Casket held ${n} Gold.`,
    (n) => `🐟 双鲤信匣中另有 ${n} 金币。`,
  ),
  "curio.chickenCup": msg(
    { reputation: num },
    (p) => `🐓 Chicken Cup: +${p.reputation} Reputation.`,
    (p) => `🐓 斗彩鸡缸杯：声望 +${p.reputation}。`,
  ),
  "curio.cicada": fixed(
    "🪲 The Jade Cicada sings: your creditors take what you hold, and the voyage sails on with 0 Gold.",
    "🪲 翠玉金蝉轻鸣：债主取走你手中的一切，航程以 0 金币继续。",
  ),

  // lifecycle
  "round.header": msg(
    { round: num },
    (p) => `\n📊=== Round ${p.round} Summary ===`,
    (p) => `\n📊=== 第 ${p.round} 回合小结 ===`,
  ),
  "round.revenue": gold(
    (n) => `💰 Revenue this round: ${n} Gold`,
    (n) => `💰 本回合收入：${n} 金币`,
  ),
  "round.totalCost": gold(
    (n) => `💸 Total Cost this round: ${n} Gold`,
    (n) => `💸 本回合总支出：${n} 金币`,
  ),
  "round.maintenance": gold(
    (n) => `   🔧 Maintenance: ${n} Gold`,
    (n) => `   🔧 维护费：${n} 金币`,
  ),
  "round.materials": gold(
    (n) => `   📦 Materials: ${n} Gold`,
    (n) => `   📦 材料费：${n} 金币`,
  ),
  "round.freight": gold(
    (n) => `   ⚓ Freight: ${n} Gold`,
    (n) => `   ⚓ 运费：${n} 金币`,
  ),
  "round.otherCosts": gold(
    (n) => `   🧾 Other Costs: ${n} Gold`,
    (n) => `   🧾 其他支出：${n} 金币`,
  ),
  "round.wages": gold(
    (n) => `   👥 Wages: ${n} Gold`,
    (n) => `   👥 工钱：${n} 金币`,
  ),
  "round.preTaxProfit": gold(
    (n) => `📈 Pretax Profit: ${n} Gold`,
    (n) => `📈 税前利润：${n} 金币`,
  ),
  "tax.income": msg(
    { percent: num, gold: num },
    (p) => `🏛️ Income Tax Paid (${p.percent}%): ${p.gold} Gold`,
    (p) => `🏛️ 已缴所得税（${p.percent}%）：${p.gold} 金币`,
  ),
  "tax.lacquer": fixed(
    "📒 Lacquer Ledger: three or more orders this round, so no income tax is due",
    "📒 漆面账册：本回合完成三笔以上订单，无需缴纳所得税",
  ),
  "tax.cicada": fixed(
    "🪲 The Jade Cicada's creditors waive this round's income tax as well",
    "🪲 翠玉金蝉的债主也免去了本回合的所得税",
  ),
  "tax.noProfit": fixed(
    "🏛️ No profit, no income tax due",
    "🏛️ 没有利润，无需缴纳所得税",
  ),
  "tax.tooSmall": fixed(
    "🏛️ Profit too small to tax, no income tax due",
    "🏛️ 利润微薄，不足以计税，无需缴纳所得税",
  ),
  "tax.vatSoFar": gold(
    (n) => `🧾 VAT paid so far this voyage: ${n} Gold`,
    (n) => `🧾 本段航程累计增值税：${n} 金币`,
  ),
  "round.preparing": msg(
    { round: num },
    (p) => `\n🔄=== Preparing for Round ${p.round} ===`,
    (p) => `\n🔄=== 准备第 ${p.round} 回合 ===`,
  ),
  "trade.skipped": fixed("⏭️ Trade Transaction skipped", "⏭️ 已跳过交易阶段"),
  "trade.ended": msg(
    { n: num },
    (p) =>
      `✅ Trade Transaction ended, completed ${p.n} trade${p.n === 1 ? "" : "s"}`,
    (p) => `✅ 交易阶段结束，共完成 ${p.n} 笔`,
  ),
  "crew.production": fixed(
    "\n👥=== Processing Artisan Production ===",
    "\n👥=== 匠人生产 ===",
  ),
  "crew.wagesHeader": fixed(
    "\n💰=== Paying Artisan Wages ===",
    "\n💰=== 支付匠人工钱 ===",
  ),
  // Written when wages go unpaid. Reputation itself is untouched, so the line
  // names the crew; the key is the one older saves already carry.
  "bankrupt.reputation": fixed(
    "💥 Your artisans walk out, forced bankruptcy!",
    "💥 匠人散去，被迫破产！",
  ),
  "bankrupt.funds": fixed(
    "⚠️ Funds depleted! Cannot continue sailing…",
    "⚠️ 资金耗尽，无法继续航行……",
  ),
  "settlement.header": msg(
    { round: num },
    (p) => `\n🔧=== Round ${p.round} · Settlement ===`,
    (p) => `\n🔧=== 第 ${p.round} 回合 · 结算 ===`,
  ),
  "settlement.maintenanceWaived": fixed(
    "🪲 The Jade Cicada's creditors waive this round's ship maintenance as well.",
    "🪲 翠玉金蝉的债主也免去了本回合的船只维护费。",
  ),
  "end.impounded": fixed(
    "⛓️ The assessor impounds your ship. The voyage ends here.",
    "⛓️ 考核使扣押了你的船。航程到此为止。",
  ),
  divider: fixed(RULE, RULE),
  "divider.spaced": fixed(`\n${RULE}`, `\n${RULE}`),
  "end.impoundedTitle": fixed(
    `🎮 ${APP_NAME} · Voyage Impounded`,
    `🎮 ${APP_NAME_ZH} · 船只被扣押`,
  ),
  "end.title": fixed(
    `🎮 ${APP_NAME} · Game Over!`,
    `🎮 ${APP_NAME_ZH} · 航程结束！`,
  ),
  "end.funds": gold(
    (n) => `💰 Final Funds: ${n} Gold`,
    (n) => `💰 最终资金：${n} 金币`,
  ),
  "end.reputation": msg(
    { reputation: num },
    (p) => `🏆 Final Reputation: ${p.reputation}`,
    (p) => `🏆 最终声望：${p.reputation}`,
  ),
  "end.taxes": gold(
    (n) => `🧾 Total Taxes Paid: ${n} Gold`,
    (n) => `🧾 累计缴税：${n} 金币`,
  ),
  "end.rating": msg(
    { rating },
    (p) => {
      const r = MERCHANT_RATINGS.find((m) => m.label === p.rating)!;
      return `📈 Rating: ${r.icon} ${r.label}`;
    },
    (p) => {
      const r = MERCHANT_RATINGS.find((m) => m.label === p.rating)!;
      return `📈 评级：${r.icon} ${r.labelZh}`;
    },
  ),
  "end.defaulted": fixed(
    "📈 Rating: 💥 Defaulted on a Loan",
    "📈 评级：💥 借贷违约",
  ),
  "shipyard.header": msg(
    { round: num },
    (p) => `\n🚢=== Round ${p.round} · Shipyard ===`,
    (p) => `\n🚢=== 第 ${p.round} 回合 · 船坞 ===`,
  ),
  "shipyard.skipped": fixed("🚢 Left the Shipyard", "🚢 已离开船坞"),
  "assessments.title": fixed(
    "\n⚖️=== The Emperor's Assessments ===",
    "\n⚖️=== 朝廷考核 ===",
  ),
  "assessments.line": msg(
    { round: num, final: flag, demand },
    (p) =>
      `• Round ${p.round}${p.final ? " (final)" : ""}: ${describeDemand(p.demand)}`,
    (p) =>
      `• 第 ${p.round} 回合${p.final ? "（终局）" : ""}：${describeDemand(p.demand, "zh")}`,
  ),
  "assessments.fleetShare": msg(
    { round: num, final: flag, gold: num },
    (p) =>
      `• Round ${p.round}${p.final ? " (final)" : ""}: The Treasury pays your ${p.gold} Gold share of the Tribute.`,
    (p) =>
      `• 第 ${p.round} 回合${p.final ? "（终局）" : ""}：金库支付你的贡金份额 ${p.gold} 金币。`,
  ),
  "assessments.termsLine": msg(
    { round: num, final: flag, first: demand, second: demand },
    (p) =>
      `• Round ${p.round}${p.final ? " (final)" : ""}, your choice of two. ${describeDemand(p.first)}. Or ${describeDemand(p.second)}.`,
    (p) =>
      `• 第 ${p.round} 回合${p.final ? "（终局）" : ""}，二选一。${describeDemand(p.first, "zh")}；或${describeDemand(p.second, "zh")}。`,
  ),
  "assessments.termsSet": msg(
    { round: num, demand },
    (p) =>
      `🪑 Your terms for the Round ${p.round} Assessment are set. ${describeDemand(p.demand)}.`,
    (p) =>
      `🪑 第 ${p.round} 回合朝廷考核的要求已定。${describeDemand(p.demand, "zh")}。`,
  ),
  "welcome.title": fixed(
    `⚓ Welcome to ${APP_NAME}!`,
    `⚓ 欢迎来到${APP_NAME_ZH}！`,
  ),
  "welcome.sail": fixed(
    "🚢 Sail across ports, build your business empire!",
    "🚢 往来诸港，建立你的商业帝国！",
  ),
  "welcome.hire": fixed(
    "👥 Hire artisans to craft valuable goods for higher profits!",
    "👥 雇佣匠人，制成珍货，赚取更丰厚的利润！",
  ),
  "chart.noPortChosen": msg(
    { port },
    (p) =>
      `⚓ No port was chosen, so the ship sails for ${p.port}, the first on the chart.`,
    (p) => `⚓ 未选择停靠港，船只驶向海图上的第一个港口：${portZh(p.port)}。`,
  ),
} satisfies Record<string, LogMessage>;

export type LogKey = keyof typeof LOG_CATALOG;

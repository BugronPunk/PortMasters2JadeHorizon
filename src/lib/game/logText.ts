// =====================================================================
// [BILINGUAL] Translation of ledger lines that arrive as English sentences.
//
// The engine now records each line as a key and its values, worded by
// logCatalog.ts, so this is only for builds from before that: another
// captain still on one sends just the sentence, and it is matched against
// the old log formats here and rebuilt in Chinese.
//
// The patterns describe what those builds wrote, so leave them as they are.
// A new or reworded message needs nothing here: an older tab translates with
// its own copy of this file. It all goes in stage 3 of docs/LEDGER_PLAN.md.
//
// English passes through untouched. A line this table has not met falls
// back to its English text rather than disappearing.
// =====================================================================
import type { Locale } from "@/lib/i18n";
import {
  APP_NAME,
  APP_NAME_ZH,
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  COUNTED_GOODS,
  ITEM_NAMES_ZH,
  MERCHANT_RATINGS,
  MODULES,
  ORIGINS,
  PORT_NAMES_ZH,
  WORKER_TYPES,
} from "@/lib/game/constants";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "@/lib/game/difficulty";
import { CHART_TRAIT_INFO } from "@/lib/game/types";
import { MERITS } from "./merits";
import { SEALS } from "./seals";
import { TIDINGS } from "./tidings";
import { TIDINGS_ZH } from "./tidings.zh";
import { RENOWN_TITLES } from "./legacy";

// ----- The content dictionary -----
// English game data to its Chinese counterpart. Used for names inside a
// log line and as a whole line fallback for logs that push content
// verbatim, such as a Tiding's story text.
const CONTENT_ZH = new Map<string, string>();
function add(en: string | undefined, zh: string | undefined) {
  if (en && zh && !CONTENT_ZH.has(en)) CONTENT_ZH.set(en, zh);
}

// Every spelling a ledger line can carry for a good, the counted forms
// included.
const GOODS_ZH: Record<string, string> = { ...ITEM_NAMES_ZH };
for (const [item, forms] of Object.entries(COUNTED_GOODS))
  for (const form of forms) GOODS_ZH[form] = ITEM_NAMES_ZH[item];

for (const [en, zh] of Object.entries(GOODS_ZH)) add(en, zh);
for (const [en, zh] of Object.entries(PORT_NAMES_ZH)) add(en, zh);
for (const w of WORKER_TYPES) {
  add(w.label, w.labelZh);
  add(w.plural, w.pluralZh);
}
for (const b of BOONS) {
  add(b.name, b.nameZh);
  add(b.desc, b.descZh);
}
for (const m of MODULES) {
  add(m.name, m.nameZh);
  add(m.desc, m.descZh);
}
for (const c of CURIOS) {
  add(c.name, c.nameZh);
  add(c.desc, c.descZh);
}
for (const e of EDICTS) {
  add(e.name, e.nameZh);
  add(e.desc, e.descZh);
}
for (const b of BURDENS) {
  add(b.id, b.nameZh);
  add(b.name, b.nameZh);
  add(b.desc, b.descZh);
}
for (const o of ORIGINS) {
  add(o.name, o.nameZh);
  add(o.loadout, o.loadoutZh);
  add(o.rule, o.ruleZh);
}
for (const s of SEALS) {
  add(s.name, s.nameZh);
  add(s.rule, s.ruleZh);
  add(s.effect, s.effectZh);
}
for (const s of Object.values(CHART_TRAIT_INFO)) {
  add(s.name, s.nameZh);
  add(s.desc, s.descZh);
}
for (const key of DIFFICULTY_ORDER) {
  const d = DIFFICULTIES[key];
  add(d.name, d.nameZh);
  add(d.tagline, d.taglineZh);
  add(d.summary, d.summaryZh);
}
for (const r of MERCHANT_RATINGS) add(r.label, r.labelZh);
for (const m of MERITS) {
  add(m.name, m.nameZh);
  add(m.desc, m.descZh);
}
for (const t of RENOWN_TITLES) add(t.title, t.titleZh);

// Tidings are keyed in a parallel table, so the map is rebuilt by id and
// by outcome position, the same pairing the resolved card relies on.
const TIDING_CHOICES: [string, string][] = [];
// The ledger writes one line per resolved choice, label and outcome together.
// Several stories reuse a plain label like "Leave it" or "Decline", so a map
// keyed by the label alone would hand a later story the first story's Chinese
// label. The full line is unique, so it is the primary key and the label
// prefix stays only as a fallback.
const TIDING_LINES: [string, string][] = [];
for (const story of TIDINGS) {
  const z = TIDINGS_ZH[story.id];
  if (!z) continue;
  add(story.title, z.title);
  add(story.text, z.text);
  for (const choice of story.choices) {
    const zc = z.choices[choice.id];
    if (!zc) continue;
    add(choice.label, zc.label);
    TIDING_CHOICES.push([choice.label, zc.label]);
    choice.outcomes.forEach((outcome, i) => {
      add(outcome.text, zc.outcomes[i]);
      TIDING_LINES.push([
        `${choice.label}. ${outcome.text}`,
        `${zc.label}。${zc.outcomes[i]}`,
      ]);
    });
  }
}

// The order bonus lines, pushed onto the ledger from the trade quote.
add("👘 Silk Monopoly: +20% Reward!", "👘 丝路垄断：报酬 +20%！");
add(
  "👘 The Silk Censor's edict: this order pays 20% less.",
  "👘 丝绸御史的敕令：这笔订单少付两成。",
);
add(
  "👘 The Silk Censor's edict: this order pays 10% less, halved by Friends Everywhere.",
  "👘 丝绸御史的敕令：这笔订单少付一成，左右逢源减半。",
);
add(
  "🌫️ Ill Repute: this order pays 5% less.",
  "🌫️ 名声不佳：这笔订单少付 5%。",
);
add("🏮 Kiln and Forge Guild: +15% Reward!", "🏮 陶铜联号：报酬 +15%！");
add("🎫 Maritime Bureau Token: +10% Reward!", "🎫 市舶金符：报酬 +10%！");
add("💎 Exotic Treasures: +15% Reward!", "💎 蕃国奇珍：报酬 +15%！");
add("🔥 Dragon Kiln Ember: +10% Reward!", "🔥 龙窑余烬：报酬 +10%！");
add("⚖️ Spice Merchant's Scale: +10% Reward!", "⚖️ 香料宝秤：报酬 +10%！");
add(
  "🧮 Quanzhou Abacus: +10% on the round's first order!",
  "🧮 泉州算盘：本回合首笔订单报酬 +10%！",
);
add("🧵 Loom line: +15% Reward!", "🧵 织造商路：报酬 +15%！");
add("🏮 Kiln line: +15% Reward!", "🏮 窑火商路：报酬 +15%！");
add("🧭 Southern Seas line: +15% Reward!", "🧭 南洋商路：报酬 +15%！");
add(
  "🕵️ Broker line: this tipped order pays +15%!",
  "🕵️ 牙行商路：这笔密语保底的订单报酬 +15%！",
);
add(
  "🏴‍☠️ Pirate Waters: +20% Reward! The crossing is watched.",
  "🏴‍☠️ 海盗水域：报酬 +20%！这段航路有人盯着。",
);

function tr(text: string): string {
  return CONTENT_ZH.get(text) ?? text;
}

// ----- Name lists inside a log line -----
const GOOD_NAMES = Object.keys(GOODS_ZH).sort((a, b) => b.length - a.length);
const PORT_NAME_KEYS = Object.keys(PORT_NAMES_ZH).sort(
  (a, b) => b.length - a.length,
);

function replaceNames(
  text: string,
  names: string[],
  map: Record<string, string>,
): string {
  let out = text;
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(
      new RegExp(`(?<![A-Za-z])${escaped}(?![A-Za-z])`, "g"),
      map[name],
    );
  }
  return out;
}

// A goods expression such as "3 Silk + 1 Tea" or "2 Linen Clothes×1".
function goodsZh(text: string): string {
  return replaceNames(text, GOOD_NAMES, GOODS_ZH)
    .replace(/ \+ /g, "、")
    .replace(/, /g, "、");
}

// A purchase line's goods list, with its per item price in Chinese.
function goodsBuyZh(text: string): string {
  // Repair the unit before the item pass, since Gold is itself a content
  // name and would otherwise be translated inside the price label.
  return goodsZh(text.replace(/ Gold\/item/g, " @每件"))
    .replace(/ @每件/g, " 金币/件")
    .replace(/\(/g, "（")
    .replace(/\)/g, "）");
}

// A list of ports joined the English way, rebuilt with Chinese connectors.
function portsZh(text: string): string {
  return replaceNames(text, PORT_NAME_KEYS, PORT_NAMES_ZH)
    .replace(/ and /g, "与")
    .replace(/ or /g, "或")
    .replace(/, /g, "、")
    .replace(/ ([与或、]) /g, "$1");
}

// Lifecycle lines quote the game's own name. In Chinese that line reads
// with the localized title, not the English product name.
function appNameZh(name: string): string {
  return name === APP_NAME ? APP_NAME_ZH : name;
}

// The Assessment demand as the engine phrases it.
function demandZh(text: string): string {
  let m = text.match(/^Tribute: pay (\d+) Gold$/);
  if (m) return `贡金：缴纳 ${m[1]} 金币`;
  m = text.match(/^Levy: deliver (.+) to (.+)$/);
  if (m) return `征课：将 ${goodsZh(m[1])} 送到 ${tr(m[2])}`;
  m = text.match(/^Feat: complete (\d+) trade orders in the round$/);
  if (m) return `功业：本回合完成 ${m[1]} 笔交易订单`;
  m = text.match(/^Feat: hold (\d+) Gold after wages and maintenance$/);
  if (m) return `功业：支付工钱和维护费后仍持有 ${m[1]} 金币`;
  // The wording before the check moment was named. Kept so a ledger saved
  // before that change still reads in Chinese.
  m = text.match(/^Feat: end the round holding (\d+) Gold$/);
  if (m) return `功业：支付工钱和维护费后仍持有 ${m[1]} 金币`;
  return text;
}

function ratingZh(text: string): string {
  if (text === "💥 Defaulted on a Loan") return "💥 借贷违约";
  const m = text.match(/^(\S+) (.+)$/);
  if (m) return `${m[1]} ${tr(m[2])}`;
  return tr(text);
}

type Rule = {
  re: RegExp;
  zh: (m: RegExpMatchArray) => string | null;
};

const RULES: Rule[] = [
  // ===== Loans, backing and barter =====
  {
    re: /^🆘 (.+) lent you (\d+) Gold\. Repay it before the voyage ends, or it's deducted automatically\.$/,
    zh: (m) =>
      `🆘 ${m[1]} 借给你 ${m[2]} 金币。请在航程结束前归还，否则会自动扣除。`,
  },
  {
    re: /^🤝 No Reputation this time: you have already earned this voyage's full (\d+) for helping other captains\.$/,
    zh: (m) =>
      `🤝 这次没有声望：本段航程帮助其他船长的声望上限 ${m[1]} 你已拿满。`,
  },
  {
    re: /^🤝 Lent (.+) (\d+) Gold\. Reputation \+(\d+) for helping a fellow captain\.$/,
    zh: (m) => `🤝 借给 ${m[1]} ${m[2]} 金币。帮助同行船长，声望 +${m[3]}。`,
  },
  {
    re: /^🤝 Lent (.+) (\d+) Gold\.$/,
    zh: (m) => `🤝 借给 ${m[1]} ${m[2]} 金币。`,
  },
  {
    re: /^❌ Need (\d+) Gold to repay (.+), have (-?\d+)$/,
    zh: (m) => `❌ 归还 ${m[2]} 需要 ${m[1]} 金币，你只有 ${m[3]}`,
  },
  {
    re: /^💰 Repaid (.+): (\d+) Gold$/,
    zh: (m) => `💰 已归还 ${m[1]}：${m[2]} 金币`,
  },
  {
    re: /^💰 (.+) repaid you (\d+) Gold$/,
    zh: (m) => `💰 ${m[1]} 归还了你 ${m[2]} 金币`,
  },
  {
    re: /^🤝 Your bequest was paid out to (.+)$/,
    zh: (m) => `🤝 你的遗赠已支付给 ${m[1]}`,
  },
  {
    re: /^📋=== Settling Outstanding Loans ===$/,
    zh: () => "📋=== 结清未了借款 ===",
  },
  {
    re: /^⚠️ Could not fully repay (.+): paid (\d+) of (\d+) Gold owed$/,
    zh: (m) => `⚠️ 未能全额归还 ${m[1]}：欠款 ${m[3]} 金币，已还 ${m[2]}`,
  },
  {
    re: /^💰 Settled outstanding loan to (.+): (\d+) Gold$/,
    zh: (m) => `💰 已结清对 ${m[1]} 的借款：${m[2]} 金币`,
  },
  {
    re: /^❌ Need (\d+) Gold to back that loan, have (-?\d+)$/,
    zh: (m) => `❌ 为这笔借款担保需要 ${m[1]} 金币，你只有 ${m[2]}`,
  },
  {
    re: /^🛡️ Pledged (\d+) Gold to back a fellow captain's loan$/,
    zh: (m) => `🛡️ 已押下 ${m[1]} 金币，为同行船长的借款担保`,
  },
  {
    re: /^🛡️ Your backing was never called on\. Pledge returned in full: (\d+) Gold\. Reputation \+(\d+) for the risk paying off\.$/,
    zh: (m) =>
      `🛡️ 你的担保未被追偿，押金全额退回：${m[1]} 金币。承担风险终有回报，声望 +${m[2]}。`,
  },
  {
    re: /^🛡️ Your backing was never called on\. Pledge returned in full: (\d+) Gold\.$/,
    zh: (m) => `🛡️ 你的担保未被追偿，押金全额退回：${m[1]} 金币。`,
  },
  {
    re: /^🛡️ Your backing partially covered a captain's shortfall: (\d+) Gold spent, (\d+) Gold returned\.$/,
    zh: (m) =>
      `🛡️ 你的担保补上了一部分亏空：花去 ${m[1]} 金币，退回 ${m[2]} 金币。`,
  },
  {
    re: /^🛡️ Your backing fully covered a captain's shortfall: all (\d+) Gold pledged was spent helping the lender\.$/,
    zh: (m) =>
      `🛡️ 你的担保补足了全部亏空：押下的 ${m[1]} 金币都用来帮助放贷人了。`,
  },
  {
    re: /^📜 Age of the Lender: \+(\d+) bonus Renown for backing a loan that paid off\.$/,
    zh: (m) => `📜 借贷时代：担保的借款平安还清，额外名望 +${m[1]}。`,
  },
  {
    re: /^🛡️ (.+) covered (\d+) Gold of (.+)'s shortfall as a backer\.$/,
    zh: (m) => `🛡️ 担保人 ${m[1]} 为 ${m[3]} 补上了 ${m[2]} 金币的亏空。`,
  },
  {
    re: /^❌ Can't barter an item for itself$/,
    zh: () => "❌ 不能拿同一种货物自换自",
  },
  {
    re: /^❌ Barter amounts must be whole numbers of at least 1$/,
    zh: () => "❌ 易物数量必须是至少 1 的整数",
  },
  {
    re: /^❌ Can't offer (\d+) (.+), only have (-?\d+)$/,
    zh: (m) => `❌ 你只有 ${m[3]}，无法挂出 ${m[1]} ${tr(m[2])}`,
  },
  {
    re: /^🤝 Posted a barter offer: (\d+) (.+?) for (\d+) (.+)$/,
    zh: (m) =>
      `🤝 已挂出易物报价：以 ${m[1]} ${tr(m[2])} 换 ${m[3]} ${tr(m[4])}`,
  },
  {
    re: /^↩️ Barter offer withdrawn, (\d+) (.+) returned$/,
    zh: (m) => `↩️ 易物报价已撤回，${m[1]} ${tr(m[2])} 原样退回`,
  },
  {
    re: /^❌ Can't pay (\d+) (.+), only have (-?\d+)$/,
    zh: (m) => `❌ 你只有 ${m[3]}，付不出 ${m[1]} ${tr(m[2])}`,
  },
  {
    re: /^🤝 Traded (\d+) (.+?) for (\d+) (.+)$/,
    zh: (m) => `🤝 已用 ${m[1]} ${tr(m[2])} 换得 ${m[3]} ${tr(m[4])}`,
  },
  {
    re: /^🤝 Barter offer accepted, received (\d+) (.+)$/,
    zh: (m) => `🤝 易物报价已被接受，收到 ${m[1]} ${tr(m[2])}`,
  },
  {
    re: /^📜 Age of the Trader: \+(\d+) Reputation for a completed barter trade\.$/,
    zh: (m) => `📜 交易时代：完成一笔易物交易，声望 +${m[1]}。`,
  },
  {
    re: /^📜 Age of the Broker: the Broker's cut is 25% lighter\.$/,
    zh: () => "📜 牙行时代：牙行抽成减少 25%。",
  },
  {
    re: /^✅ Barter ended, unmatched offers returned$/,
    zh: () => "✅ 易物已结束，无人接手的报价原样退回",
  },
  { re: /^⏭️ Barter ended$/, zh: () => "⏭️ 易物已结束" },

  // ===== Boons, module drafts and the yard =====
  {
    re: /^💰 Boon applied: Gained (\d+) Gold!$/,
    zh: (m) => `💰 福缘生效：获得 ${m[1]} 金币！`,
  },
  {
    re: /^❌ Need (\d+) Gold to upgrade the ship$/,
    zh: (m) => `❌ 升级船只需要 ${m[1]} 金币`,
  },
  {
    re: /^🎉 Ship Upgraded to Level (\d+)! \+1 Module Slot, \+5 Discount$/,
    zh: (m) => `🎉 船只升至 ${m[1]} 级！船只模块槽 +1，运费折扣 +5`,
  },
  {
    re: /^🛠️ The Shipyard trait took 25% off the yard's price\.$/,
    zh: () => "🛠️ 船坞特质让升级费用便宜了四分之一。",
  },
  {
    re: /^🔄 Swapped (.+) for (.+)!$/,
    zh: (m) => `🔄 已将 ${tr(m[1])} 换成 ${tr(m[2])}！`,
  },
  {
    re: /^✅ Installed (.+)!$/,
    zh: (m) => `✅ 已装配 ${tr(m[1])}！`,
  },
  {
    re: /^❌ No empty slots! Must swap\.$/,
    zh: () => "❌ 没有空槽了，需要换下一件。",
  },
  {
    re: /^⚖️=== Assessment Round (\d+) ===$/,
    zh: (m) => `⚖️=== 第 ${m[1]} 回合朝廷考核 ===`,
  },
  {
    re: /^(\S+) (.+?): (.+)$/,
    zh: (m) => {
      // Only a line whose name and description are both known content is
      // an edict, trait or similarly shaped card line. Requiring both keeps
      // this from swallowing an unrelated line that merely begins with a
      // known word, such as "Lacquer Ledger: three or more orders...".
      const name = CONTENT_ZH.get(m[2]);
      const desc = CONTENT_ZH.get(m[3]);
      if (!name || !desc) return null;
      return `${m[1]} ${name}：${desc}`;
    },
  },
  {
    re: /^🧭=== The Navigator's Compass ===$/,
    zh: () => "🧭=== 福缘罗盘 ===",
  },
  {
    re: /^The Ministry of Rites forbids boons this round\. Sail on without one\.$/,
    zh: () => "礼部本回合禁止抽取福缘。收起心思，照常起航。",
  },
  {
    re: /^Choose a Boon to bend the rules of the upcoming round\.\.\.$/,
    zh: () => "抽取一份福缘，为即将到来的回合暗中添力……",
  },
  {
    re: /^🏯 No boon this round, by order of the Ministry of Rites\.$/,
    zh: () => "🏯 依礼部之令，本回合没有福缘。",
  },
  {
    re: /^❌ The Ministry of Rites forbids boons this round$/,
    zh: () => "❌ 礼部本回合禁止抽取福缘",
  },
  {
    re: /^❌ You've already swapped your boon choices this round$/,
    zh: () => "❌ 本回合你已经换过一次福缘选项",
  },
  {
    re: /^❌ Need (\d+) Gold to swap boon choices$/,
    zh: (m) => `❌ 更换福缘选项需要 ${m[1]} 金币`,
  },
  {
    re: /^🔄 Swapped Boon Choices free, the Free Trader's first this leg$/,
    zh: () => "🔄 福缘选项已免费更换，这是自由商人本航段的第一次",
  },
  {
    re: /^🔄 Swapped Boon Choices free, the Flagship's Signal Flags$/,
    zh: () => "🔄 福缘选项已免费更换（旗舰的旗语传令）",
  },
  {
    re: /^🔄 Swapped Boon Choices for (\d+) Gold$/,
    zh: (m) => `🔄 已花 ${m[1]} 金币更换福缘选项`,
  },
  {
    re: /^🧭 Boon Locked In: (\S+) (.+)$/,
    zh: (m) => `🧭 福缘已选定：${m[1]} ${tr(m[2])}`,
  },
  {
    re: /^❌ You've already swapped your module choices this round$/,
    zh: () => "❌ 本回合你已经换过一次船只模块选项",
  },
  {
    re: /^❌ Nothing to swap, draft your modules first$/,
    zh: () => "❌ 没有可以更换的选项，请先抽取船只模块",
  },
  {
    re: /^🔄 Swapped Module Choices for a fresh batch$/,
    zh: () => "🔄 已换上一批新的船只模块选项",
  },
  {
    re: /^🔄 Swapped Module Choices: (\d+) new, (\d+) kept from the last batch$/,
    zh: (m) => `🔄 已更换船只模块选项：新增 ${m[1]} 个，保留上一批 ${m[2]} 个`,
  },
  {
    re: /^❌ No other modules are available to swap in yet$/,
    zh: () => "❌ 暂时没有其他船只模块可以换入",
  },

  // ===== Convoy Ventures =====
  {
    re: /^❌ Need (\d+) Gold to back that Convoy Venture, have (-?\d+)$/,
    zh: (m) => `❌ 资助这项同舟投资需要 ${m[1]} 金币，你只有 ${m[2]}`,
  },
  {
    re: /^⚓ Backed a Convoy Venture with (\d+) Gold$/,
    zh: (m) => `⚓ 已出资 ${m[1]} 金币，支持一项同舟投资`,
  },
  {
    re: /^⚓ Convoy Venture filled! Your share: (\d+) Gold$/,
    zh: (m) => `⚓ 同舟投资已筹足！你的份额：${m[1]} 金币`,
  },
  {
    re: /^⚓ Convoy Venture missed its deadline\. Partial refund: (\d+) Gold$/,
    zh: (m) => `⚓ 同舟投资未能在期限内筹足。部分本金退回：${m[1]} 金币`,
  },
  {
    re: /^⚓ Convoy Venture cancelled: another venture in the harbor already claimed this voyage's one chance\. Full refund: (\d+) Gold$/,
    zh: (m) =>
      `⚓ 同舟投资已取消：本港另一项同舟投资已经占用了这段航程的唯一机会。本金全部退回：${m[1]} 金币`,
  },

  // ===== Horizon Voyage: chart, tidings, temple, Assessment =====
  {
    re: /^⛩️ The temple keeper sets two jade pieces before you, for a price that rises with each leg\.$/,
    zh: () => "⛩️ 庙祝在你面前摆出两件玉制珍玩，价钱随航段递增。",
  },
  {
    re: /^⚓ Port of Call set: (.+)\.$/,
    zh: (m) => `⚓ 停靠港已定：${tr(m[1])}。`,
  },
  {
    re: /^💰 Gained (\d+) Gold\.$/,
    zh: (m) => `💰 获得 ${m[1]} 金币。`,
  },
  {
    re: /^💸 Lost (\d+) Gold\.$/,
    zh: (m) => `💸 失去 ${m[1]} 金币。`,
  },
  {
    re: /^⭐ Gained (\d+) Reputation\.$/,
    zh: (m) => `⭐ 获得 ${m[1]} 声望。`,
  },
  {
    re: /^💔 Lost (\d+) Reputation\.$/,
    zh: (m) => `💔 失去 ${m[1]} 声望。`,
  },
  {
    re: /^📦 Gained (\d+) (.+)\.$/,
    zh: (m) => {
      const rest = m[2];
      for (const good of GOOD_NAMES) {
        if (rest.endsWith(good)) {
          const icon = rest.slice(0, rest.length - good.length);
          return `📦 获得 ${m[1]} ${icon}${GOODS_ZH[good]}。`;
        }
      }
      return null;
    },
  },
  {
    re: /^📦 Lost cargo: (.+)\.$/,
    zh: (m) => `📦 失去货物：${goodsZh(m[1])}。`,
  },
  {
    re: /^(\S+) Burden taken: (.+?)\. (.+)$/,
    zh: (m) => `${m[1]} 落下负担：${tr(m[2])}。${tr(m[3])}`,
  },
  {
    re: /^(\S+) The Burden (.+) is lifted\.$/,
    zh: (m) => `${m[1]} 负担「${tr(m[2])}」已卸下。`,
  },
  {
    re: /^(\S+) A skilled (.+) joins your crew\. Wages are due at settlement\.$/,
    zh: (m) => `${m[1]} 一位熟练的${tr(m[2])}加入船队。工钱在结算时支付。`,
  },
  {
    re: /^🏺 Jade Curio won: (\S+) (.+?)\. (.+)$/,
    zh: (m) => `🏺 获得玉制珍玩：${m[1]} ${tr(m[2])}。${tr(m[3])}`,
  },
  {
    re: /^📜=== Tiding · (.+) ===$/,
    zh: (m) => `📜=== 见闻 · ${tr(m[1])} ===`,
  },
  {
    re: /^📜 (.+)$/,
    zh: (m) => {
      for (const [line, lineZh] of TIDING_LINES) {
        if (m[1] === line) return `📜 ${lineZh}`;
      }
      for (const [label, labelZh] of TIDING_CHOICES) {
        if (m[1].startsWith(`${label}. `)) {
          return `📜 ${labelZh}。${tr(m[1].slice(label.length + 2))}`;
        }
      }
      return null;
    },
  },
  {
    re: /^❌ Need (\d+) Gold for that curio, and you hold (-?\d+)$/,
    zh: (m) => `❌ 买下这件珍玩需要 ${m[1]} 金币，你持有 ${m[2]}`,
  },
  {
    re: /^⛩️ Bought (\S+) (.+?) at the temple for (\d+) Gold\. (.+)$/,
    zh: (m) => `⛩️ 在庙宇以 ${m[3]} 金币买下 ${m[1]} ${tr(m[2])}。${tr(m[4])}`,
  },
  {
    re: /^❌ Need (\d+) Gold for the temple rite, and you hold (-?\d+)$/,
    zh: (m) => `❌ 庙宇仪式需要 ${m[1]} 金币，你持有 ${m[2]}`,
  },
  {
    re: /^⛩️ The temple rite lifts (.+), freely, for the Pilgrim\.$/,
    zh: (m) => `⛩️ 朝圣者免费受庙宇仪式，卸下「${tr(m[1])}」。`,
  },
  {
    re: /^⛩️ The temple rite lifts (.+) for (\d+) Gold\.$/,
    zh: (m) => `⛩️ 庙宇仪式花去 ${m[2]} 金币，卸下「${tr(m[1])}」。`,
  },
  {
    re: /^🧭=== Round (\d+) · The Sea Chart ===$/,
    zh: (m) => `🧭=== 第 ${m[1]} 回合 · 海图 ===`,
  },
  {
    re: /^Leg (\d+) begins\. These waters: (.+)\.$/,
    zh: (m) => `第 ${m[1]} 航段开始。本片水域有：${portsZh(m[2])}。`,
  },
  {
    re: /^Leg (\d+) begins\. New waters join the chart: (.+)\.$/,
    zh: (m) => `第 ${m[1]} 航段开始。新的水域加入海图：${portsZh(m[2])}。`,
  },
  {
    re: /^Choose the port of call: (.+)\.$/,
    zh: (m) => `选择停靠港：${portsZh(m[1])}。`,
  },
  {
    re: /^Your course is set for (.+)\.$/,
    zh: (m) => `本回合航向已定：${tr(m[1])}。`,
  },
  {
    re: /^⚓ No port was chosen, so the ship sails for (.+), the first on the chart\.$/,
    zh: (m) => `⚓ 未选择停靠港，船只驶向海图上的第一个港口：${tr(m[1])}。`,
  },
  {
    re: /^⚖️ The Emperor's assessor waits at (.+) this round\.$/,
    zh: (m) => `⚖️ 朝廷考核使本回合在 ${tr(m[1])} 等候。`,
  },
  {
    re: /^⚖️=== Imperial Assessment · Leg (\d+) ===$/,
    zh: (m) => `⚖️=== 朝廷考核 · 第 ${m[1]} 航段 ===`,
  },
  {
    re: /^⚖️ Tribute paid: (\d+) Gold to the Emperor's assessor\.$/,
    zh: (m) => `⚖️ 贡金已缴：向朝廷考核使缴纳 ${m[1]} 金币。`,
  },
  {
    re: /^⚖️ The assessor asks (\d+) Gold in tribute, and you hold (-?\d+)\.$/,
    zh: (m) => `⚖️ 考核使索取 ${m[1]} 金币贡金，你持有 ${m[2]}。`,
  },
  {
    re: /^⚖️ The assessor also collects the (\d+) Gold left unpaid from an earlier Tribute\.$/,
    zh: (m) => `⚖️ 考核使一并追缴此前未缴的贡金 ${m[1]} 金币。`,
  },
  {
    re: /^⚖️ The assessor asks (\d+) Gold in tribute plus the (\d+) Gold you owe, and you hold (-?\d+)\.$/,
    zh: (m) =>
      `⚖️ 考核使索取 ${m[1]} 金币贡金，外加你欠缴的 ${m[2]} 金币，你持有 ${m[3]}。`,
  },
  {
    re: /^⚖️ The assessor asks to see (\d+) Gold in your hold after the (\d+) Gold you owe, and you hold (-?\d+)\.$/,
    zh: (m) =>
      `⚖️ 考核使要求你在补缴欠款 ${m[2]} 金币后仍持有 ${m[1]} 金币，你现有 ${m[3]}。`,
  },
  {
    re: /^⚖️ You still owe (\d+) Gold from an unpaid Tribute and hold only (-?\d+)\.$/,
    zh: (m) => `⚖️ 你仍欠缴贡金 ${m[1]} 金币，手中却只有 ${m[2]}。`,
  },
  {
    re: /^⚖️ Arrears paid: (\d+) Gold\.$/,
    zh: (m) => `⚖️ 已补缴欠款：${m[1]} 金币。`,
  },
  {
    re: /^⚖️ The unpaid (\d+) Gold is carried to your next Assessment\.$/,
    zh: (m) => `⚖️ 未缴的 ${m[1]} 金币将转入下一次考核。`,
  },
  {
    re: /^⚖️ The Imperial Levy was delivered in full\.$/,
    zh: () => "⚖️ 朝廷征课已如数送达。",
  },
  {
    re: /^⚖️ The Imperial Levy was never delivered\.$/,
    zh: () => "⚖️ 朝廷征课未能送达。",
  },
  {
    re: /^⚖️ The assessor counts (\d+) of the (\d+) trade orders asked for\.$/,
    zh: (m) => `⚖️ 考核使清点出 ${m[1]} 笔交易订单，要求为 ${m[2]} 笔。`,
  },
  {
    re: /^⚖️ The assessor asks to see (\d+) Gold in your hold, and you hold (-?\d+)\.$/,
    zh: (m) => `⚖️ 考核使要求你持有 ${m[1]} 金币，你现有 ${m[2]}。`,
  },
  {
    re: /^📜 The Imperial Writ is spent\.$/,
    zh: () => "📜 皇命恩诏已用去。",
  },
  { re: /^✅ Assessment passed\.$/, zh: () => "✅ 考核通过。" },
  {
    re: /^🏆 The Emperor commends your voyage: \+(\d+) Reputation\.$/,
    zh: (m) => `🏆 朝廷嘉奖你的航程：声望 +${m[1]}。`,
  },
  { re: /^❌ Assessment failed\.$/, zh: () => "❌ 考核失败。" },
  {
    re: /^🌤️ On these waters the voyage still completes, without the Emperor's commendation\.$/,
    zh: () => "🌤️ 在这片水域，航程仍可照常完成，只是没有朝廷嘉奖。",
  },
  {
    re: /^(\S+) You sail on Under Watch: (.*)$/,
    zh: (m) => `${m[1]} 你在朝廷监视下继续航行：${tr(m[2])}`,
  },
  {
    re: /^🏺 The assessor offers a Jade Curio for a duty well done\. Choose one to keep for the rest of the voyage\.$/,
    zh: () => "🏺 考核使念你尽职，赠你一件玉制珍玩。择一件随身，直至航程结束。",
  },
  {
    re: /^🪲 The Jade Cicada sings: your creditors take what you hold, and the voyage sails on with 0 Gold\.$/,
    zh: () => "🪲 翠玉金蝉轻鸣：债主取走你手中的一切，航程以 0 金币继续。",
  },
  {
    re: /^🪲 The Jade Cicada's creditors waive this round's ship maintenance as well\.$/,
    zh: () => "🪲 翠玉金蝉的债主也免去了本回合的船只维护费。",
  },
  {
    re: /^🪲 The Jade Cicada's creditors waive this round's income tax as well$/,
    zh: () => "🪲 翠玉金蝉的债主也免去了本回合的所得税",
  },

  // ===== Round settlement and the phases around it =====
  {
    re: /^📊=== Round (\d+) Summary ===$/,
    zh: (m) => `📊=== 第 ${m[1]} 回合小结 ===`,
  },
  {
    re: /^💰 Revenue this round: (\d+) Gold$/,
    zh: (m) => `💰 本回合收入：${m[1]} 金币`,
  },
  {
    re: /^💸 Total Cost this round: (\d+) Gold$/,
    zh: (m) => `💸 本回合总支出：${m[1]} 金币`,
  },
  // The settlement block indents these four lines under the total. Match
  // whatever indentation the engine actually wrote and carry it through,
  // so the line can never drift out of the dictionary again. The same
  // pattern is used for every indented line below.
  {
    re: /^( *)🔧 Maintenance: (\d+) Gold$/,
    zh: (m) => `${m[1]}🔧 维护费：${m[2]} 金币`,
  },
  {
    re: /^( *)📦 Materials: (\d+) Gold$/,
    zh: (m) => `${m[1]}📦 材料费：${m[2]} 金币`,
  },
  {
    re: /^( *)⚓ Freight: (\d+) Gold$/,
    zh: (m) => `${m[1]}⚓ 运费：${m[2]} 金币`,
  },
  {
    re: /^( *)🧾 Other Costs: (\d+) Gold$/,
    zh: (m) => `${m[1]}🧾 其他支出：${m[2]} 金币`,
  },
  {
    re: /^( *)👥 Wages: (\d+) Gold$/,
    zh: (m) => `${m[1]}👥 工钱：${m[2]} 金币`,
  },
  {
    re: /^📈 Pre tax Profit: (-?\d+) Gold$/,
    zh: (m) => `📈 税前利润：${m[1]} 金币`,
  },
  {
    re: /^🏛️ Income Tax Paid \((\d+)%\): (\d+) Gold$/,
    zh: (m) => `🏛️ 已缴所得税（${m[1]}%）：${m[2]} 金币`,
  },
  {
    re: /^📒 Lacquer Ledger: three or more orders this round, so no income tax is due$/,
    zh: () => "📒 漆面账册：本回合完成三笔以上订单，无需缴纳所得税",
  },
  {
    re: /^🏛️ No profit, no income tax due$/,
    zh: () => "🏛️ 没有利润，无需缴纳所得税",
  },
  {
    re: /^🧾 VAT paid so far this voyage: (\d+) Gold$/,
    zh: (m) => `🧾 本段航程累计增值税：${m[1]} 金币`,
  },
  {
    re: /^🔄=== Preparing for Round (\d+) ===$/,
    zh: (m) => `🔄=== 准备第 ${m[1]} 回合 ===`,
  },
  { re: /^⏭️ Trade Transaction skipped$/, zh: () => "⏭️ 已跳过交易阶段" },
  {
    re: /^✅ Trade Transaction ended, completed (\d+) trades?$/,
    zh: (m) => `✅ 交易阶段结束，共完成 ${m[1]} 笔`,
  },
  {
    re: /^👥=== Processing Artisan Production ===$/,
    zh: () => "👥=== 匠人生产 ===",
  },
  {
    re: /^💰=== Paying Artisan Wages ===$/,
    zh: () => "💰=== 支付匠人工钱 ===",
  },
  {
    re: /^🔧=== Round (\d+) · Phase 3: Settlement ===$/,
    zh: (m) => `🔧=== 第 ${m[1]} 回合 · 第三阶段：结算 ===`,
  },
  {
    re: /^⛓️ The assessor impounds your ship\. The voyage ends here\.$/,
    zh: () => "⛓️ 考核使扣押了你的船。航程到此为止。",
  },
  {
    re: /^🎮 (.+) · Voyage Impounded$/,
    zh: (m) => `🎮 ${appNameZh(m[1])} · 船只被扣押`,
  },
  {
    re: /^💰 Final Funds: (-?\d+) Gold$/,
    zh: (m) => `💰 最终资金：${m[1]} 金币`,
  },
  {
    re: /^🏆 Final Reputation: (\d+)$/,
    zh: (m) => `🏆 最终声望：${m[1]}`,
  },
  {
    re: /^🚢=== Round (\d+) · Phase 4: Shipyard & Modules ===$/,
    zh: (m) => `🚢=== 第 ${m[1]} 回合 · 第四阶段：船坞与船只模块 ===`,
  },
  { re: /^⏭️ Skipped Shipyard Actions$/, zh: () => "⏭️ 已跳过船坞操作" },
  {
    re: /^🎮 (.+) · Game Over!$/,
    zh: (m) => `🎮 ${appNameZh(m[1])} · 航程结束！`,
  },
  {
    re: /^🧾 Total Taxes Paid: (\d+) Gold$/,
    zh: (m) => `🧾 累计缴税：${m[1]} 金币`,
  },
  {
    // Rank was this line's old name, kept so a ledger saved before the
    // wording changed still reads in Chinese.
    re: /^📈 (?:Rank|Rating): (.+)$/,
    zh: (m) => `📈 评级：${ratingZh(m[1])}`,
  },
  {
    re: /^⚖️=== The Emperor's Assessments ===$/,
    zh: () => "⚖️=== 朝廷考核 ===",
  },
  {
    re: /^• Round (\d+)( \(final\))?: (.+)$/,
    zh: (m) => `• 第 ${m[1]} 回合${m[2] ? "（终局）" : ""}：${demandZh(m[3])}`,
  },
  {
    re: /^⚓ Welcome to (.+)!$/,
    zh: (m) => `⚓ 欢迎来到${appNameZh(m[1])}！`,
  },
  {
    re: /^🚢 Sail across ports, build your business empire!$/,
    zh: () => "🚢 往来诸港，建立你的商业帝国！",
  },
  {
    re: /^👥 Hire artisans to craft valuable goods for higher profits!$/,
    zh: () => "👥 雇佣匠人，制成珍货，赚取更丰厚的利润！",
  },

  // ===== Port purchase =====
  {
    re: /^🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins the Port Purchase board, every round, for the rest of this voyage\.$/,
    zh: () =>
      "🌊 潮讯：港口注意到来往繁忙的船队！本段航程余下的每个回合，港口采购板都会多出一批货物。",
  },
  {
    re: /^❌ Insufficient funds! Need (\d+) Gold, Have (-?\d+) Gold$/,
    zh: (m) => `❌ 资金不足！需要 ${m[1]} 金币，现有 ${m[2]} 金币`,
  },
  {
    re: /^🛒 Bought Product at (.+): (.+?)×(\d+) \(@(\d+) Gold\/item, Mat Cost (\d+(?:\.\d+)?) Gold\), Total (\d+) Gold$/,
    zh: (m) =>
      `🛒 在${tr(m[1])}买入货物：${goodsZh(m[2])}×${m[3]}（每件 ${m[4]} 金币，材料成本 ${m[5]} 金币），合计 ${m[6]} 金币`,
  },
  {
    re: /^( *)💡 Tip: VAT applies when selling finished products$/,
    zh: (m) => `${m[1]}💡 提示：出售成品时需缴增值税`,
  },
  {
    re: /^🛒 Bought at (.+): (.+), Total (\d+) Gold$/,
    zh: (m) => `🛒 在${tr(m[1])}买入：${goodsBuyZh(m[2])}，合计 ${m[3]} 金币`,
  },
  {
    re: /^( *)✨ Discount applied! Saved (\d+) Gold$/,
    zh: (m) => `${m[1]}✨ 折扣生效！省下 ${m[2]} 金币`,
  },
  {
    re: /^📊 Purchased (\d+) cargo batch(?:es)?$/,
    zh: (m) => `📊 已购入 ${m[1]} 批货物`,
  },
  {
    re: /^🔮 Farsight: 'Word from (.+): High demand for (.+)!' \(free\)$/,
    zh: (m) =>
      `🔮 千里慧眼：『${tr(m[1])}传来消息：${tr(m[2])}需求正旺！』（免费）`,
  },
  {
    re: /^⚓=== Round (\d+) · Phase 1: Port Purchase ===$/,
    zh: (m) => `⚓=== 第 ${m[1]} 回合 · 第一阶段：港口采购 ===`,
  },
  {
    re: /^💰 Current Funds: (-?\d+) Gold$/,
    zh: (m) => `💰 当前资金：${m[1]} 金币`,
  },
  {
    re: /^🧭 Leg (\d+) begins and the horizon widens: (.+) open to trade, with (\d+) cargo lots and as many buyers from this round on\.$/,
    zh: (m) =>
      `🧭 第 ${m[1]} 航段开始，海天渐阔：${portsZh(m[2])}开放通商，自本回合起有 ${m[3]} 批货物与同样多的买家。`,
  },
  {
    re: /^🗺️ The Silk Road Charter opens! The harbor grows busier: (\d+) cargo lots and as many buyers from this round on\.$/,
    zh: (m) =>
      `🗺️ 丝路特许开启！港口愈发繁忙：自本回合起有 ${m[1]} 批货物与同样多的买家。`,
  },
  {
    re: /^🌾 The Grain Inspector's edict: two fewer cargo lots at market this round\.$/,
    zh: () => "🌾 粮道巡检的敕令：本回合市场少两批货物。",
  },
  {
    re: /^🌾 The Grain Inspector's edict: one fewer cargo lot, halved by Friends Everywhere\.$/,
    zh: () => "🌾 粮道巡检的敕令：本回合市场少一批货物，左右逢源减半。",
  },
  {
    re: /^🎪 Market Day at (.+): two extra cargo lots crowd the quay\.$/,
    zh: (m) => `🎪 ${tr(m[1])}的集市日：码头多挤进两批货物。`,
  },
  {
    re: /^⚓ The market is held at (.+), your port of call\.$/,
    zh: (m) => `⚓ 集市设在你的停靠港 ${tr(m[1])}。`,
  },
  { re: /^⏭️ Port Purchase skipped$/, zh: () => "⏭️ 已跳过港口采购" },
  {
    re: /^⏭️ Port Purchase skipped: this ship volunteered for the fleet's tiding$/,
    zh: () => "⏭️ 已跳过港口采购：本船自愿响应船队见闻",
  },
  {
    re: /^✅ Port Purchase ended, bought (\d+) batch(?:es)?$/,
    zh: (m) => `✅ 港口采购结束，共购入 ${m[1]} 批`,
  },

  // ===== Trade orders and the Broker =====
  {
    re: /^❌ Inventory short! Need (.+)×(\d+)$/,
    zh: (m) => `❌ 存货不足！需要 ${tr(m[1])}×${m[2]}`,
  },
  {
    re: /^🧾 Product Sales VAT: (\d+) Gold$/,
    zh: (m) => `🧾 成品销售增值税：${m[1]} 金币`,
  },
  {
    re: /^⛵ Fleet of Treasures: freight (\d+) Gold cheaper$/,
    zh: (m) => `⛵ 万宝商船：运费省下 ${m[1]} 金币`,
  },
  {
    re: /^♻️ Salvage Crane: Refunded (\d+) Gold of freight!$/,
    zh: (m) => `♻️ 沧海沉钩：退回 ${m[1]} 金币运费！`,
  },
  {
    re: /^🚨 AUDIT! Tax Evasion Ledger triggered\. Lost 20 Gold!$/,
    zh: () => "🚨 查账！避税账本被识破，损失 20 金币！",
  },
  {
    re: /^👑 The Lord of the Red Sails takes (\d+) Gold from your hold\.$/,
    zh: (m) => `👑 赤帆首领从你的货舱夺走 ${m[1]} 金币。`,
  },
  {
    re: /^🤝 Broker's Commission \((\d+)%\): (\d+) Gold$/,
    zh: (m) => `🤝 牙行佣金（${m[1]}%）：${m[2]} 金币`,
  },
  {
    re: /^📦 Completed Order at (.+): (.+)$/,
    zh: (m) => `📦 在 ${tr(m[1])} 完成订单：${goodsZh(m[2])}`,
  },
  {
    re: /^( *)💰 Reward: (\d+) Gold · ⚓ Freight: (\d+) Gold = 📊 Net Profit: (-?\d+) Gold$/,
    zh: (m) =>
      `${m[1]}💰 报酬：${m[2]} 金币 · ⚓ 运费：${m[3]} 金币 = 📊 净利润：${m[4]} 金币`,
  },
  {
    re: /^📊 Completed (\d+) transactions?$/,
    zh: (m) => `📊 已完成 ${m[1]} 笔交易`,
  },
  {
    re: /^📣 Word on the Docks: you were first to complete (\d+) trade orders this voyage! \+(\d+) Gold$/,
    zh: (m) =>
      `📣 码头传闻：本段航程你抢先完成 ${m[1]} 笔交易订单！+${m[2]} 金币`,
  },
  {
    re: /^❌ Broker's Favor unlocks at Renown Level (\d+)$/,
    zh: (m) => `❌ 牙行恩惠在名望 ${m[1]} 级解锁`,
  },
  {
    re: /^❌ You've already called in a Broker's Favor this voyage$/,
    zh: () => "❌ 本段航程你已经调用过一次牙行恩惠",
  },
  {
    re: /^❌ The Broker can't find a buyer for (.+)$/,
    zh: (m) => `❌ 牙行找不到愿意买 ${tr(m[1])} 的买家`,
  },
  {
    re: /^❌ You have no (.+) in the hold for the Broker to sell$/,
    zh: (m) => `❌ 舱里没有 ${tr(m[1])} 可供牙行出售`,
  },
  {
    re: /^❌ Choose between 1 and (\d+) (.+) for the Broker to sell$/,
    zh: (m) => `❌ 请选择 1 到 ${m[1]} 件 ${tr(m[2])} 交给牙行出售`,
  },
  {
    re: /^🤝 Broker's Favor called in: a buyer at (.+) now wants (.+?)\. The bigger the ask, the bigger the Broker's cut\.$/,
    zh: (m) =>
      `🤝 牙行恩惠已调用：${tr(m[1])}有一位买家想要 ${goodsZh(m[2])}。要价越高，牙行的抽成也越多。`,
  },
  {
    re: /^🗣️ Broker's Whisper: 'Word from (.+): High demand for (.+)!'$/,
    zh: (m) => `🗣️ 牙行密语：『${tr(m[1])}传来消息：${tr(m[2])}需求正旺！』`,
  },
  {
    re: /^🕵️ That broker was corrupt\. The word is good, but your position leaked: raid (?:risk is|odds are) up (\d+) points this round\.$/,
    zh: (m) =>
      `🕵️ 那牙行暗通海盗。消息不假，你的底细却泄露了：本回合袭扰概率高出 ${m[1]} 个百分点。`,
  },
  {
    re: /^🔮 The Broker has no more whispers\.\.\.$/,
    zh: () => "🔮 牙行再没有密语可说了……",
  },
  {
    re: /^❌ Need (\d+) Gold for a rumor$/,
    zh: (m) => `❌ 买一条密语需要 ${m[1]} 金币`,
  },
  {
    re: /^🧾 The Customs House waves the Broker's fee\.$/,
    zh: () => "🧾 税关免去了牙行的费用。",
  },
  {
    re: /^❌ Need (\d+) Gold for another rumor$/,
    zh: (m) => `❌ 再买一条密语需要 ${m[1]} 金币`,
  },
  {
    re: /^🏮 Celadon Lantern: that rumor cost nothing\.$/,
    zh: () => "🏮 青瓷宝灯：这条密语分文未花。",
  },
  {
    re: /^🤝=== Round (\d+) · Phase 2: Trade Transaction ===$/,
    zh: (m) => `🤝=== 第 ${m[1]} 回合 · 第二阶段：交易 ===`,
  },
  {
    re: /^🛍️ Merchants Converge: One extra order appeared\.$/,
    zh: () => "🛍️ 万商云集：多出一笔订单。",
  },
  {
    re: /^🍵 Teahouse Token: one extra buyer joined your board\.$/,
    zh: () => "🍵 茶楼金牌：又有一位买家来到你的交易板。",
  },
  {
    re: /^📜 Imperial Mandate at (.+): (.+) for (\d+) Gold\. The Emperor's commission is exempt from VAT\.$/,
    zh: (m) =>
      `📜 ${tr(m[1])}的朝廷旨意：${goodsZh(m[2])}，报酬 ${m[3]} 金币。朝廷差事免缴增值税。`,
  },
  {
    re: /^⚖️ The Imperial Levy waits at (.+): (.+), paying (\d+) Gold\. Deliver it before settlement, or fail the Assessment\.$/,
    zh: (m) =>
      `⚖️ 朝廷征课在 ${tr(m[1])} 等候：${goodsZh(m[2])}，报酬 ${m[3]} 金币。请在结算前送达，否则考核失败。`,
  },

  // ===== Origins =====
  {
    re: /^🏺 The Pilgrim's road begins with jade: choose one of two curios to carry from the first day\.$/,
    zh: () => "🏺 朝圣者之路自玉而起：从两件玉制珍玩中择一件，自第一日起随身。",
  },
  {
    re: /^⚓ That origin is still locked\. You sail as the Free Trader this voyage\.$/,
    zh: () => "⚓ 这位出身尚未解锁。本段航程你以自由商人身份起航。",
  },
  {
    re: /^⚓ Captain Origin: (\S+) (.+?)\. (.+)$/,
    zh: (m) => `⚓ 船长出身：${m[1]} ${tr(m[2])}。${tr(m[3])}`,
  },
  {
    re: /^🧵 A skilled Master Weaver joins, 6 Silk fill the hold, and 30 Gold is spent on your name\.$/,
    zh: () => "🧵 一位熟练的纺织大师加入，6 匹丝绸入舱，另花 30 金币打点声名。",
  },
  {
    re: /^🛠️ The yard remembers its own: you start at ship level 1, 25 Gold lighter\.$/,
    zh: () => "🛠️ 船坞不忘旧人：你以 1 级船起航，少 25 金币。",
  },
  {
    re: /^📜 A clerk's purse is a light purse: 20 Gold less to start\.$/,
    zh: () => "📜 书吏的钱袋轻：起航资金少 20 金币。",
  },
  {
    re: /^🏺 30 Gold goes to the temple before the first tide\.$/,
    zh: () => "🏺 第一潮之前，30 金币先敬了庙宇。",
  },

  // ===== Pirates and escorts =====
  {
    re: /^🏴‍☠️ A second sail appeared in the final leg, and this one found you\.$/,
    zh: () => "🏴‍☠️ 终局航段又出现一叶帆影，这一艘盯上了你。",
  },
  {
    re: /^🏴‍☠️ Pirates raided your hold! Lost all (\d+) Gold\.$/,
    zh: (m) => `🏴‍☠️ 海盗洗劫了你的船！损失全部 ${m[1]} 金币。`,
  },
  {
    re: /^🌊 Clear seas\. No pirates sighted this round\.$/,
    zh: () => "🌊 海面清明，本回合不见海盗踪影。",
  },
  {
    re: /^❌ Too late, this round's waters are already resolved$/,
    zh: () => "❌ 来迟一步，本回合的海面已经平定",
  },
  {
    re: /^❌ The Admiralty Envoy has forbidden escorts this round$/,
    zh: () => "❌ 水师钦差本回合禁止雇佣护航",
  },
  {
    re: /^🛡️ Hired an escort for (\d+) Gold\. Safe passage guaranteed this round\.$/,
    zh: (m) => `🛡️ 花 ${m[1]} 金币雇下护航。本回合确保平安通过。`,
  },

  // ===== Artisans =====
  {
    re: /^❌ Insufficient funds to hire artisans!$/,
    zh: () => "❌ 资金不足，雇不起匠人！",
  },
  {
    re: /^(\S+) Hired a (.+)! Wage: (\d+) Gold \/ Round \(paid at round end\)$/,
    zh: (m) =>
      `${m[1]} 雇得一位${tr(m[2])}！工钱：每回合 ${m[3]} 金币（回合末支付）`,
  },
  {
    re: /^⭐ Your curio's craft shows: the (.+) arrives skilled\.$/,
    zh: (m) => `⭐ 珍玩显灵：这位${tr(m[1])}一到手便是熟练匠。`,
  },
  {
    re: /^⭐ The Guild Hall's masters show their craft: the (.+) arrives skilled\.$/,
    zh: (m) => `⭐ 会馆的师傅们露了一手：这位${tr(m[1])}一到手便是熟练匠。`,
  },
  {
    re: /^❌ Insufficient funds for (.+)'s severance: (\d+) Gold$/,
    zh: (m) => `❌ 资金不足，付不起这位${tr(m[1])}的遣散费：${m[2]} 金币`,
  },
  {
    re: /^💔 Dismissed a (.+)\. Severance: (\d+) Gold$/,
    zh: (m) => `💔 辞退了一位${tr(m[1])}。遣散费：${m[2]} 金币`,
  },
  {
    re: /^( *)This artisan was making: (.+)$/,
    zh: (m) => `${m[1]}这位匠人原本在制作：${tr(m[2])}`,
  },
  {
    re: /^❌ Material shortage to produce (.+)! \(Have: (.+)\)$/,
    zh: (m) => `❌ 制作${tr(m[1])}的材料不足！（现有：${goodsZh(m[2])}）`,
  },
  {
    re: /^📋 Assigned: Produce (.+) \(Req: (.+)\)$/,
    zh: (m) => `📋 已安排：制作 ${goodsZh(m[1])}（用料：${goodsZh(m[2])}）`,
  },
  {
    re: /^❌ All artisans are already assigned tasks!$/,
    zh: () => "❌ 所有匠人都已安排妥当！",
  },
  {
    re: /^✅ Skilled (.+) finished (\d+)× (.+)! \(\+(\d+) bonus\)$/,
    zh: (m) =>
      `✅ ${tr(m[1])}（熟练匠）完成了 ${m[2]} 件 ${goodsZh(m[3])}！（额外 +${m[4]}）`,
  },
  {
    re: /^✅ (.+) finished (\d+)× (.+)! \(\+(\d+) bonus\)$/,
    zh: (m) =>
      `✅ ${tr(m[1])} 完成了 ${m[2]} 件 ${goodsZh(m[3])}！（额外 +${m[4]}）`,
  },
  {
    re: /^✅ Skilled (.+) finished 2× (.+)!$/,
    zh: (m) => `✅ ${tr(m[1])}（熟练匠）完成了 2 件 ${goodsZh(m[2])}！`,
  },
  {
    re: /^✅ (.+) finished (.+)!$/,
    zh: (m) => `✅ ${tr(m[1])} 完成了 1 件 ${goodsZh(m[2])}！`,
  },
  {
    re: /^⭐ (.+) Promotion! Can now produce 2 items per round!$/,
    zh: (m) => `⭐ ${tr(m[1])} 晋阶！此后每回合可制作 2 件！`,
  },
  {
    re: /^💰 Paid wages for (\d+) (.+): (\d+) Gold$/,
    zh: (m) => `💰 已为 ${m[1]} 位${tr(m[2])}支付工钱：${m[3]} 金币`,
  },
  {
    re: /^⚠️ Insufficient funds! Needed: (\d+) Gold, Have: (-?\d+) Gold$/,
    zh: (m) => `⚠️ 资金不足！应付 ${m[1]} 金币，现有 ${m[2]} 金币`,
  },
  {
    re: /^💥 Could not pay wages, artisans strike\.\.\.$/,
    zh: () => "💥 付不出工钱，匠人罢工……",
  },
  {
    re: /^💥 Reputation collapsed, forced bankruptcy!$/,
    zh: () => "💥 声望崩塌，被迫破产！",
  },
  {
    re: /^💸 Paid Ship Maintenance Fee: (\d+) Gold$/,
    zh: (m) => `💸 已付船只维护费：${m[1]} 金币`,
  },
  {
    re: /^⚠️ Forced payment of (\d+) Gold \(Needed (\d+) Gold\)$/,
    zh: (m) => `⚠️ 被强制扣款 ${m[1]} 金币（应付 ${m[2]} 金币）`,
  },
  {
    re: /^⚠️ No Gold left to pay the Ship Maintenance Fee of (\d+) Gold$/,
    zh: (m) => `⚠️ 已无金币支付 ${m[1]} 金币的船只维护费`,
  },
  {
    re: /^⚠️ Funds depleted! Cannot continue sailing\.\.\.$/,
    zh: () => "⚠️ 资金耗尽，无法继续航行……",
  },
];

function translateLogLine(line: string, locale: Locale): string {
  if (locale !== "zh" || !line) return line;
  for (const rule of RULES) {
    const match = line.match(rule.re);
    if (!match) continue;
    const out = rule.zh(match);
    if (out !== null) return out;
  }
  return CONTENT_ZH.get(line) ?? line;
}

// One ledger entry may hold several lines (settlement blocks and tidings
// push a leading newline), so each line is matched on its own.
export function translateLogEntry(entry: string, locale: Locale): string {
  if (locale !== "zh") return entry;
  return entry
    .split("\n")
    .map((line) => translateLogLine(line, locale))
    .join("\n");
}

// =====================================================================
// [BILINGUAL] Chinese glossary, parallel to glossary.ts. Keyed by the
// same English term names so Term.tsx can look up either glossary with
// the same key. Dynamic entries (boons, modules, curios, edicts,
// burdens, origins, seals) are generated from the game data's descZh
// fields, exactly as the English glossary generates from desc.
//
// Vocabulary is kept uniform with the rest of the Chinese UI: 朝廷考核
// for Assessment, 航段 for Leg, 敕令 for Edict, 见闻 for Tiding, and
// 玉制珍玩 for Jade Curios.
// =====================================================================
import {
  BOONS,
  BURDENS,
  COMMODITIES,
  CURIOS,
  EDICTS,
  ITEM_NAMES_ZH,
  MODULES,
  ORIGINS,
  originSummary,
  PORT_NAMES_ZH,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  TRADE_LINES,
} from "./constants";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "./difficulty";
import { SEALS, sealRoman } from "./seals";
import { CHART_TRAIT_INFO, STANDING_TRAITS } from "./types";

const pct = (n: number) => `${Math.round(n * 100)}%`;
const calmest = DIFFICULTIES[DIFFICULTY_ORDER[0]];
const roughest = DIFFICULTIES[DIFFICULTY_ORDER[DIFFICULTY_ORDER.length - 1]];
const roughestRaid = roughest.pirateChance[roughest.pirateChance.length - 1];

// The ports known for a good, in one phrase.
function soldAt(good: string): string {
  const names = COMMODITIES[good].ports.map((p) => PORT_NAMES_ZH[p] ?? p);
  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join("、")}与${names[names.length - 1]}`;
}

export const GLOSSARY_ZH: Record<string, string> = {
  // Raw materials
  Hemp: "便宜的原材料，港口有售。织女用它织成麻衣，也可搭配丝绸织成布衣。",
  Silk: "较贵的原材料。可制作布衣、绫罗绸缎与香囊，最终档航线开放后还可制作蕃香脂与珠链。大多数高价配方都离不开丝绸。",
  Tea: "原材料，只用于制作香囊，需与丝绸搭配。",
  "Porcelain Clay": `中价原材料，第一档航线开放后可于${soldAt("Porcelain Clay")}购得。陶匠投入 3 份瓷土可烧制 1 件青瓷器。`,
  "Copper Ore": `中价原材料，第一档航线开放后可于${soldAt("Copper Ore")}购得。铜匠投入 3 份铜矿可铸造 1 面紫铜镜。`,
  Spices: `珍稀南洋原材料，最终档航线开放后可于${soldAt("Spices")}购得。香料师将 2 份香料搭配 1 匹丝绸调制为蕃香脂。`,
  Pearls: `最昂贵的原材料，最终档航线开放后可于${soldAt("Pearls")}购得。珠宝匠将 2 颗珍珠搭配 1 匹丝绸串成珠链。`,

  // Finished goods
  "Linen Clothes":
    "织女的成品：投入 2 匹麻布，产出 1 件麻衣。制作成本最低的成品。",
  "Cotton Clothes":
    "织女的成品：投入 2 匹麻布加 1 匹丝绸，产出 1 件布衣。比麻衣更值钱，用料也更多。",
  Brocade:
    "纺织大师的成品：投入 3 匹丝绸，产出 1 匹绫罗绸缎。后续高阶航线开放之前，已是价值最高的成品之一。",
  Sachet:
    "香囊师的成品：投入 1 匹丝绸加 2 份茶叶，产出 1 只香囊。高阶航线开放之前价值最高的成品，也是唯一用到茶叶的成品。",
  "Bronze Mirror":
    "铜匠的成品：投入 3 份铜矿，产出 1 面紫铜镜。随第一档航线解锁，价值高于布衣。",
  "Celadon Ware":
    "陶匠的成品：投入 3 份瓷土，产出 1 件青瓷器。随第一档航线解锁，价值高于绫罗绸缎。",
  "Foreign Balm":
    "香料师的成品：投入 2 份香料加 1 匹丝绸，产出 1 罐蕃香脂。随最终档航线解锁，报酬高于香囊。",
  "Pearl String":
    "珠宝匠的成品：投入 2 颗珍珠加 1 匹丝绸，产出 1 串珠链。丝路上价值最高的成品。",

  // Artisans
  Weaver: "制作麻衣或布衣。工钱在结算时支付，无论当回合是否在岗。",
  "Master Weaver":
    "制作麻衣、布衣或绫罗绸缎。工钱比织女高，也是唯一能做绫罗绸缎的匠人。",
  "Sachet Maker":
    "制作香囊。后续高阶航线开放之前工钱最高的匠人，但香囊也是早期报酬最好的成品。",
  Coppersmith:
    "第一档航线开放后可雇佣，能将铜矿铸为紫铜镜。每回合结算时收取工钱，无论是否开工。",
  Potter:
    "第一档航线开放后可雇佣，能将瓷土烧成青瓷器。每回合结算时收取工钱，无论是否开工。",
  Perfumer:
    "最终档航线开放后可雇佣，能将香料与丝绸调制成蕃香脂。每回合结算时收取工钱，无论是否开工。",
  Jeweler:
    "最终档航线开放后可雇佣，能将珍珠与丝绸制为珠链。工钱最高，也能制成最值钱的成品。",

  // Core stats
  Reputation:
    "你在本段航程中的声望，大致等于累计的贸易利润。顺利完成航程的船长之中声望最高者获胜；借贷违约或被考核扣押的船长都不参与角逐。",
  Gold: "你可以支配的资金。工钱与维护费到期时若金币不足，航程便以破产告终。",
  VAT: "对成品销售利润征收的 5% 增值税（售价减去材料成本，再减去工钱）。出售原材料不征此税。",
  "Income Tax":
    "按每回合净利润征收的 10% 所得税，于船坞阶段之后、其余费用结清之后计征。港口带有税关特质时，该回合再加五个百分点。",
  Freight:
    "完成交易订单时的运费，按运送的件数计算。船只等级、部分福缘与船只模块都能降低它。",
  Maintenance: "船只每回合的固定维护费，在结算时到期，不论当回合经营如何。",
  "Ship Level": "提升船只模块槽位数量，并降低运费。在船坞中升级。",
  Wages: "雇佣匠人每回合的工钱，在结算时支付，无论他们是否开工。",
  Boon: "每回合开始时抽取的福缘，只在当回合有效。每人各自抽取，所以你的三个选项与旁人不同。守风人的福缘可多持续一个回合。",
  "Trade Line":
    "围绕同一类货物聚成的福缘、船只模块与珍玩。远洋船长会统计全部已装配的船只模块，以及随船珍玩中属于该商路者，外加当回合抽取的福缘：集齐两件点亮第一重加成，集齐三件点亮压轴加成，除非某位出身另有规定。",
  Module:
    "永久的船只升级，在船坞中抽选，占用一个空槽。装上后一直生效，直到你换下它。",
  Barter:
    "采购刚结束的一小段窗口，船长们不经市场、直接彼此交易。挂出你有的与你想要的；挂出的数量当场预留，若撤回或无人接手便原样退回。",
  "Pirate Attack": `在结算时、工钱与维护费到期之前掷骰，可能夺走你随身的每一枚金币。概率随水域档次变化：${calmest.nameZh ?? calmest.name}为 ${pct(calmest.pirateChance[0])}，${roughest.nameZh ?? roughest.name}后期高达 ${pct(roughestRaid)}。提前雇一支护航，便可确保平安通过。`,
  Escort: `花去当前金币的一定比例，确保本回合免受海盗袭扰：${calmest.nameZh ?? calmest.name}为 ${pct(calmest.escortCostRate)}，${roughest.nameZh ?? roughest.name}高达 ${pct(roughest.escortCostRate)}。雇佣之后，本回合的海盗不再是威胁。`,
  "Financial Aid":
    "当你的金币不足以支付本回合工钱或维护费时，向另一位船长借款。对方的金币立刻转到你手里；你需在航程结束前归还，否则会在航程结束时自动扣除并交还对方。",
  Debt: "借款之后欠另一位船长的金币。请在最后一回合结束前归还。若到时仍还不清，欠款会直接从你的资金中划出，航程以借贷违约收场，而不是顺利完成。",

  // [HORIZON 01, 03, 04] Horizon Voyage terms. The named curios, edicts, and
  // burdens below are generated from the content tables at the bottom of this
  // file, so their glossary text is always the same text shown in play.
  "Horizon Voyage":
    "分为若干航段的航程，每个航段以一场朝廷考核收尾。通过之后可择一件玉制珍玩。同一港口共用一种航程模式，所以港内每位船长驶过的是同一种航程。",
  "Captain Origin":
    "启航之前的身份：一份初始配置，外加一条贯穿全程的规矩，在扬帆之前选定。每位船长各选各的，部分出身随名望增长而解锁。",
  Leg: "远洋航程的一段。每个航段以一场朝廷考核收尾，且多数航段在开始时会带来新的货物、港口与匠人。",
  "Imperial Assessment":
    "在每个航段末尾核对的朝廷要求，紧随工钱与维护费之后。贡金索取金币，征课要求把货送到指定港口，功业要求完成订单或持有金币。考核失败会扣押船只或让你处于朝廷监视之下，视水域而定。在风平浪静的最后一场考核失败，只会失去皇帝的嘉奖。",
  Tribute: "要求缴纳定额金币的朝廷考核。只有在你付得起全额时才会扣除。",
  Levy: "在你的交易板上放下一笔订单、要求把货送到指定港口的朝廷考核。清掉那笔订单便清掉了征课，且它免征增值税。",
  Feat: "考核本回合表现的朝廷考核：完成一定数量的交易订单，或在支付本回合工钱和维护费后仍持有一定数额的金币。",
  Edict:
    "随朝廷考核一同昭告、贯穿全回合的规则。敕令可能让运费或增值税翻倍、缩减市场、禁止护航、削减丝绸订单，或取消福缘抽取。敕令对无冕之君无效。",
  Burden:
    "考核失败或海上恶交易所留下的持久负担，直到一场考核、一次庙宇祈福或一则见闻将其卸下。共有三种：朝廷监视、欠下人情与名声不佳。考核无法为贬谪重臣卸下负担。",
  "Jade Curios":
    "通过朝廷考核的个人奖励：从三件中择一，玉印 VII 及以上只呈两件，此后整个航程随船。船只页会列出你携带的珍玩，并标出已经用去的那几件。落难王孙则须反过来交出一件。",
  "The Sea Chart":
    "每个远洋回合的第一屏。它按列铺开本航段的港口卡片，每回合为一列，每张卡片都写明下一站通往哪些港口。扬帆之前选定一处停靠港；最后一列只有考核港。观星客可以选择下一列的任意港口。",
  Tiding:
    "在海图某些停靠点等候的短故事。选定该港之后，从它的答案中挑一个；代价与概率都写在卡片上，结果掷一次便定，并记录在案。故事未答完之前，扬帆按钮不会开启。",
  "Port of Call":
    "从海图中为当回合选定的港口。它坐拥当回合的市场；若带有特质，特质会一直生效到回合结束。",
  "Market Day": "港口特质：本港市场额外提供两批货物。",
  Shipyard:
    "港口特质：该回合升级费用便宜四分之一，船只模块抽取提供四个选项。船坞阶段本身在任何航程中都一样运转。",
  "Guild Hall": "港口特质：以此为停靠港时雇得的匠人，一到手便是熟练匠。",
  "Customs House":
    "港口特质：本回合牙行密语免费，所得税高出五个百分点，所以忙碌的一回合在结算时花费更重。",
  "Pirate Waters":
    "港口特质：本回合订单报酬多两成，但结算时海盗袭扰概率在各项减免之前高出十个百分点。",
  Temple:
    "港口特质：花些钱卸下一重负担，买下两件玉制珍玩之一，或两样都办。两样价格都随航段递增。",

  // [HORIZON 08, 09, 10] The Wave Three terms.
  Renown:
    "账号的永久等级。经典航程中，每比第一级高一级，启航资金便多 3 金币，至多 +60。远洋航程不添金币，名望转而开启航海宝鉴的书页与更多船长出身。玉印则随你逐枚通过而逐枚开启。",
  "Jade Seal":
    "在航程水域之上的更严苛设定，扬帆之前选择。选定的玉印之下每一枚也都生效，且每枚玉印让航程所得名望增加一成。在同一档以某枚玉印完成航程，便开启该档的下一枚。",
  "The Almanac":
    "船长的账号级书卷，记录每一件珍玩、福缘、船只模块、港口、见闻与出身，以及最近五十段航程。名望开启书页，每一条在初次呈上时标记为「已见」，被选用后标记为「已用」。从大厅的船长传承卡片打开。",
  "Daily Voyage":
    "每天一段固定种子的航程，对所有船长而言，水域、出身、海图、市场与考核都相同。可以续上，不能重新开始。它的榜单按通过的航段、再按声望、再按金币，为与你同行过的船长排位。",
  "Shared Sea Chart":
    "远洋港口的一项设置，让每位船长绘出同样的港口与见闻。市场、订单、抽选与考核仍各自独立。",
  "Emperor's Mandate":
    "在碧波远航或惊涛骇浪的指定回合，向全港船长同时发布的朝廷旨意，免征增值税。",
  "Broker's Favor":
    "名望达 5 级后，每次航程可在交易阶段调用一次，为舱中任意货物召来确定买家。牙行会抽取佣金，要得越多，抽得越多。",
  Guaranteed: "因你本回合早些时候买下或获得的牙行密语而必定现身的交易订单。",
};

// [HORIZON 02] The three traits that belong to one port each.
for (const [port, trait] of Object.entries(STANDING_TRAITS)) {
  const info = CHART_TRAIT_INFO[trait];
  GLOSSARY_ZH[info.name] =
    `${PORT_NAMES_ZH[port] ?? port}独有的港口特质。${info.descZh ?? info.desc}`;
}
for (const b of BOONS) GLOSSARY_ZH[b.name] = b.descZh ?? b.desc;
for (const m of MODULES) GLOSSARY_ZH[m.name] = m.descZh ?? m.desc;
for (const c of CURIOS) GLOSSARY_ZH[c.name] = c.descZh ?? c.desc;
for (const e of EDICTS) GLOSSARY_ZH[e.name] = e.descZh ?? e.desc;
for (const b of BURDENS) GLOSSARY_ZH[b.name] = b.descZh ?? b.desc;
// [HORIZON 07] Each origin card reads its loadout and rule from the table, so
// the hover text and the card itself can never disagree.
for (const o of ORIGINS)
  GLOSSARY_ZH[o.name] = `${originSummary(o, "zh")}${
    o.unlockLevel <= 1 ? "所有船长均可选择。" : `名望 ${o.unlockLevel} 级解锁。`
  }`;
// [HORIZON 08] Each seal card reads its rule from the table, and its glossary
// entry spells out where it sits in the stack.
for (const s of SEALS)
  GLOSSARY_ZH[s.name] =
    `玉印 ${sealRoman(s.level)}。${s.ruleZh ?? s.rule}此印在玉印 ${sealRoman(s.level)} 及以上的航程中始终生效，且每枚玉印都让航程所得名望增加一成。`;

for (const l of TRADE_LINES)
  GLOSSARY_ZH[`${l.name} line`] =
    `${l.nameZh ?? l.name}商路。两件：${l.lightZh ?? l.light} 三件：${l.capstoneZh ?? l.capstone}`;

const PORT_TIER_DESCS_ZH = [
  "近海港口",
  "外岛港口，随第一档航线开放",
  "远海港口，随最终档航线开放",
];
for (const [tier, ports] of [PORTS_TIER0, PORTS_TIER1, PORTS_TIER2].entries()) {
  for (const port of ports) {
    const goods = Object.entries(COMMODITIES)
      .filter(([, c]) => c.ports.includes(port))
      .map(([g]) => ITEM_NAMES_ZH[g] ?? g);
    const list =
      goods.length > 2
        ? `${goods.slice(0, -1).join("、")}与${goods[goods.length - 1]}`
        : goods.join("与");
    const standing = STANDING_TRAITS[port];
    const info = standing ? CHART_TRAIT_INFO[standing] : undefined;
    const trait = info
      ? `在海图上此港常为「${info.nameZh ?? info.name}」：${info.descZh ?? info.desc}`
      : "";
    GLOSSARY_ZH[port] = goods.length
      ? `${PORT_TIER_DESCS_ZH[tier]}。特产${list}，在此购入可低于基础价 1 金币。${trait}`
      : `${PORT_TIER_DESCS_ZH[tier]}。${trait}`;
  }
}

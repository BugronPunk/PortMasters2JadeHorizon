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
import { CHART_TRAIT_INFO, STANDING_TRAITS, WANDERING_TRAITS } from "./types";

const pct = (n: number) => `${Math.round(n * 100)}%`;
const calmest = DIFFICULTIES[DIFFICULTY_ORDER[0]];
const roughest = DIFFICULTIES[DIFFICULTY_ORDER[DIFFICULTY_ORDER.length - 1]];
const roughestRaid = roughest.pirateChance[roughest.pirateChance.length - 1];

function soldAt(good: string): string {
  const names = COMMODITIES[good].ports.map((p) => PORT_NAMES_ZH[p] ?? p);
  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join("、")}与${names[names.length - 1]}`;
}

export const GLOSSARY_ZH: Record<string, string> = {
  Hemp: "便宜的原材料，港口有售。织女用它织成麻衣，也可搭配丝绸织成布衣。",
  Silk: "较贵的原材料。可制作布衣、绫罗绸缎与香囊，最终档航线开放后还可制作蕃香脂与珠链。大多数高价配方都离不开丝绸。",
  Tea: "原材料，只用于制作香囊，需与丝绸搭配。",
  "Porcelain Clay": `中价原材料，第一档航线开放后，特产港为${soldAt("Porcelain Clay")}。陶匠投入 3 份瓷土可烧制 1 件青瓷器。`,
  "Copper Ore": `中价原材料，第一档航线开放后，特产港为${soldAt("Copper Ore")}。铜匠投入 3 份铜矿可铸造 1 面紫铜镜。`,
  Spices: `珍稀南洋原材料，最终档航线开放后，特产港为${soldAt("Spices")}。香料师将 2 份香料搭配 1 匹丝绸调制为蕃香脂。`,
  Pearls: `最昂贵的原材料，最终档航线开放后，特产港为${soldAt("Pearls")}。珠宝匠将 2 颗珍珠搭配 1 匹丝绸串成珠链。`,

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

  Reputation:
    "本次航程的得分。每笔订单的实际收入扣除运费后计入声望，再加额外声望奖励。进货成本不扣声望。多人航程中，顺利完航且有资格的船长中声望最高者获胜。",
  Gold: "你可以支配的资金。工钱或维护费不足时通常会破产。翠玉金蝉或船队救援可补足缺口。",
  VAT: "每件成品售价减去平均材料成本和配方基础工钱后，按正差额的 5% 计算基础税额，向下取整。原材料、朝廷旨意与征课免征增值税。",
  "Income Tax":
    "船坞阶段结束后对本回合正利润征税，基础税率为 10%。税关提高五个百分点。其他效果可调整或免除税款。",
  Freight:
    "基础运费每件 2 金币，通常最低 5 金币。船只每升一级减 5 金币，减至下限为止。部分效果可进一步降低运费。",
  Maintenance: "每回合结算时应付的船只维护费。在「费用」页查看调整后的金额。",
  "Ship Level": "提升船只模块槽位数量，并降低运费。在船坞中升级。",
  Wages: "雇佣匠人每回合的工钱，在结算时支付，无论他们是否开工。",
  Boon: "每回合各自抽取的增益，通常最多三项可选，持有香篆时钟时最多四项。「礼部传旨」可取消抽取。守风人的福缘延续至下一回合，遇「礼部传旨」则失效。即时金币只发放一次。",
  "Trade Line":
    "远洋航程中，已装备的船只模块、随船珍玩与所有生效中的福缘计入各自商路。两件点亮第一重加成，三件点亮压轴加成。丝绸世家的织造商路每重少需一件。",
  Module:
    "在船坞抽取的船只改装件。槽位已满时可替换现有模块，只有装备期间才生效。",
  Barter:
    "采购刚结束的一小段窗口，船长们不经市场、直接彼此交易。挂出你有的与你想要的；挂出的数量当场预留，若撤回或无人接手便原样退回。",
  "Pirate Attack": `在工钱与维护费到期前判定海盗袭扰。每次判定的基础概率从${calmest.nameZh}的 ${pct(calmest.pirateChance[0])} 到${roughest.nameZh}后期的 ${pct(roughestRaid)}。遇袭通常会失去全部金币，实际风险与损失请查看结算界面。`,
  Escort: `雇佣后本回合免受海盗袭扰。基础费用按当前金币的一定比例向下取整，${calmest.nameZh}为 ${pct(calmest.escortCostRate)}，${roughest.nameZh}为 ${pct(roughest.escortCostRate)}。须在判定前雇佣。`,
  "Financial Aid":
    "结算时若无力支付工钱或维护费，可向另一位船长借款。在「费用」页还款。航程结束时会自动用剩余金币偿还未清借款。",
  Debt: "欠另一位船长的金币。航程结束时，若剩余金币不足以偿还借款，即视为违约。破产或扣押的结局不变。",

  "Horizon Voyage":
    "分为若干航段的航程，每段以一场朝廷考核收尾。通过前几场考核有机会获赠玉制珍玩，通过最后一场可获声望奖励。",
  "Captain Origin":
    "决定本次航程的初始配置与特殊规则。名望增长可解锁更多出身。启航前自行选择，每日航程则由系统指定。",
  Leg: "远洋航程的一段。每个航段以一场朝廷考核收尾。从第二个航段开始，每段都会开放新的货物、港口与匠人。",
  "Imperial Assessment":
    "在每个航段末尾核对的朝廷要求，紧随工钱与维护费之后。贡金索取金币，征课要求把货送到指定港口，功业要求完成订单或持有金币。考核失败会扣押船只或让你处于朝廷监视之下，视水域而定。在风平浪静的最后一场考核失败，只会失去皇帝的嘉奖。",
  Tribute: "要求缴纳定额金币的朝廷考核。只有在你付得起全额时才会扣除。",
  Levy: "向考核港交付指定订单，免征增值税。若有欠款或龙王另收的金币，也须付清。",
  Feat: "本回合完成指定数量的交易订单，或持有指定数额的金币。两种功业都要先付清工钱、维护费、拖欠的贡金与龙王欠款。要求持有的金币无需上缴。",
  Edict:
    "随朝廷考核一同昭告、贯穿全回合的规则。敕令可能让运费或增值税翻倍、缩减市场、禁止护航、降低丝绸类订单的报酬，或取消福缘抽取。敕令对无冕之君无效。",
  Burden:
    "考核失败或在海上接受不利条件后留下的负担，直到一场考核、一次庙宇祈福或一则见闻将其卸下。共有三种：朝廷监视、欠下人情与名声不佳。考核无法为贬谪重臣卸下负担。",
  "Jade Curios":
    "通过最后一个航段之前的考核，可从剩余珍玩中择一。通常最多呈上三件，玉印 VII 及以上最多两件。落难王孙若有仍生效的珍玩，须交出一件。「船只」页会标出已用的珍玩。",
  "The Sea Chart":
    "每个远洋回合的第一屏。它按列铺开本航段的港口卡片，每回合为一列，每张卡片都写明下一站通往哪些港口。扬帆之前选定一处停靠港；最后一列只有考核港。观星客可以选择下一列的任意港口。",
  Tiding:
    "在海图某些停靠点等候的短故事。选定该港之后，从它的答案中挑一个；代价与概率都写在卡片上，结果掷一次便定，并记录在案。故事未答完之前，扬帆按钮不会开启。",
  "Port of Call":
    "从海图中为当回合选定的港口。它坐拥当回合的市场；若带有特质，特质会一直生效到回合结束。",

  Renown:
    "账号的永久等级。经典航程中，每比第一级高一级，启航资金便多 3 金币，至多 +60。远洋航程不添金币，名望转而开启航海宝鉴的书页与更多船长出身。玉印则随你逐枚通过而逐枚开启。",
  "Jade Seal":
    "在航程水域之上的更严苛设定，扬帆之前选择。选定的玉印之下每一枚也都生效，且每枚玉印让航程所得名望增加一成。在同一档以某枚玉印完成普通远洋航程，便开启该档的下一枚。",
  "The Almanac":
    "船长的账号级书卷，记录每一件珍玩、福缘、船只模块、港口、见闻与出身，以及最近五十段航程。名望开启书页，每一条在初次呈上时标记为「已见」，被选用后标记为「已用」。从大厅的船长传承卡片打开。",
  "Daily Voyage":
    "每天一次，所有船长的水域、出身、海图和考核相同，市场取决于航线。可以继续，不能重新开始。榜单按通过的航段数、声望、金币依次排名。",
  "Shared Sea Chart":
    "远洋港口的一项设置，让每位船长绘出同样的港口。名望相同的船长也会遇到同样的见闻，名望更高者会开启更多故事。市场、订单、抽选与考核仍各自独立。",
  "Emperor's Mandate":
    "在碧波远航或惊涛骇浪的指定回合，向全港船长同时发布的朝廷旨意，免征增值税。",
  "Broker's Favor":
    "名望达 5 级后，每次航程可在交易阶段调用一次，为舱中任意货物召来确定买家。召来买家即消耗恩惠，只有完成该订单才支付佣金。",
  Guaranteed: "因你本回合早些时候买下或获得的牙行密语而必定现身的交易订单。",
};

for (const trait of WANDERING_TRAITS) {
  const info = CHART_TRAIT_INFO[trait];
  GLOSSARY_ZH[info.name] = info.descZh ?? "港口特质。";
}

for (const [port, trait] of Object.entries(STANDING_TRAITS)) {
  const info = CHART_TRAIT_INFO[trait];
  GLOSSARY_ZH[info.name] =
    `${PORT_NAMES_ZH[port] ?? port}独有的港口特质。${info.descZh ?? info.desc}`;
}
for (const effect of [...BOONS, ...MODULES, ...CURIOS, ...EDICTS, ...BURDENS])
  GLOSSARY_ZH[effect.name] = effect.descZh ?? "暂无说明。";

for (const o of ORIGINS)
  GLOSSARY_ZH[o.name] = `${originSummary(o, "zh")}${
    o.unlockLevel <= 1 ? "所有船长均可选择。" : `名望 ${o.unlockLevel} 级解锁。`
  }`;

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
      ? `在海图上此港固定带有「${info.nameZh ?? info.name}」：${info.descZh ?? info.desc}`
      : "";
    GLOSSARY_ZH[port] = goods.length
      ? `${PORT_TIER_DESCS_ZH[tier]}。特产${list}，在其他调整前，每件特产低于基础价 1 金币。${trait}`
      : `${PORT_TIER_DESCS_ZH[tier]}。${trait}`;
  }
}

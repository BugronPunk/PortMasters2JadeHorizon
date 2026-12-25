// =====================================================================
// [FLEET 03] The text Fleet's screens show, in English and Chinese.
//
// Kept here rather than in the shared UI dictionary, so Fleet adds nothing
// to the strings Classic and Horizon read. Chinese follows the game's own
// words (贡金 for Tribute, 房主 for host, 航段 for leg, 金币 for Gold), and
// unit.fleet.ts checks that every entry has both languages and that no
// Chinese line carries English.
// =====================================================================
import { FLEET_TERMS, type Bilingual, type FleetRoleId } from "./names";
import { fleetNameList, fleetPortName } from "./events";
import type { FormationView } from "./formation";
import type { RedSailsStageId } from "./redsails";
import type { FleetOrderId } from "./roles";
import type { FleetTalentId } from "./talents";
import type { RescuePolicy } from "./tiers";

export type FleetLocale = "en" | "zh";

export const FLEET_UI = {
  charterPitch: {
    en: "Two to four captains share one Treasury and one Assessment, and win or lose together.",
    zh: "两到四位船长共用一个金库，一起接受朝廷考核，同进同退。",
  },
  charterButton: { en: "Charter as a Fleet", zh: "组建船队" },
  setupFleet: { en: "Set up the Fleet", zh: "安排船队" },
  charterHostOnly: {
    en: "The host can charter this harbor as a fleet before the voyage begins.",
    zh: "启航之前，房主可以把本港组建成船队。",
  },
  // [FLEET 12] The dock's short notes; each keeps its full sentence above
  // as a tooltip.
  charterWaitShort: { en: "The host can charter", zh: "房主可组建船队" },
  charterClosedShort: { en: "Needs the Shared Sea Chart", zh: "需要共享海图" },
  captainRange: { en: "Two to four captains", zh: "需两到四位船长" },
  dismiss: { en: "Dismiss", zh: "关闭" },
  charterNeedsSharedChart: {
    en: "This harbor has no Shared Sea Chart, so it cannot sail as a fleet. Chart a new one with it turned on.",
    zh: "本港没有共享海图，不能组建船队。请新开一座港口，并打开共享海图。",
  },
  chartered: {
    en: "This harbor sails as a fleet.",
    zh: "本港将结成船队出海。",
  },
  treasury: FLEET_TERMS.treasury,
  tributeDue: { en: "Fleet Tribute this leg", zh: "本航段船队贡金" },
  pardonsLeft: { en: "Pardons left", zh: "剩余宽限" },
  unlimited: { en: "Unlimited", zh: "不限" },
  deposit: { en: "Deposit", zh: "存入" },
  gold: { en: "Gold", zh: "金币" },
  openFleet: { en: "Fleet", zh: "船队" },
  guide: { en: "How a fleet sails", zh: "船队怎么玩" },
  // [FLEET 13] The pages of the Fleet window, and the mark on the ones with
  // something this captain can do now.
  ordersPage: { en: "Orders", zh: "号令" },
  tradePage: { en: "Trade", zh: "订单" },
  councilPage: { en: "Council", zh: "会议" },
  logPage: { en: "Log", zh: "日志" },
  waiting: { en: "Something here is waiting for you", zh: "这里有事等你处理" },
  purse: { en: "You carry", zh: "你身上有" },
  tributeCovered: { en: "The Tribute is covered.", zh: "贡金已经备齐。" },
  captains: { en: "Captains", zh: "船长" },
  sailing: { en: "Sailing", zh: "航行中" },
  laidUp: FLEET_TERMS.laidUp,
  departed: { en: "Departed", zh: "已离队" },
  feed: { en: "Fleet log", zh: "船队日志" },
  noEvents: { en: "Nothing has happened yet.", zh: "暂时还没有记录。" },
  voyageEnded: {
    en: "The voyage is over. The harbor's standings and the merits this fleet earned appear on the room's end screen.",
    zh: "航程已经结束。港内排名与船队赢得的功绩，会出现在航程结算画面。",
  },
  tributeByLeg: { en: "Tribute per captain, by leg", zh: "每位船长各航段贡金" },
  rescues: { en: "Rescues", zh: "救援" },
  waitingToStart: {
    en: "The fleet forms when the voyage begins.",
    zh: "启航之后，船队正式成形。",
  },
  // [FLEET 06] Roles and Fleet Orders.
  roles: FLEET_TERMS.roles,
  rolePitch: {
    en: "Each captain may claim one role before the voyage. Roles are unique, and a ship without one sails as an ordinary member.",
    zh: "启航之前，每位船长可以认领一项分工。分工不能重复，不认领的船就做普通的一员。",
  },
  yourRole: { en: "Your role", zh: "你的分工" },
  noRole: { en: "No role", zh: "不担分工" },
  noRoleNote: {
    en: "This ship sails without a role this voyage.",
    zh: "本船这趟航程不担分工。",
  },
  release: { en: "Release", zh: "让出" },
  claim: { en: "Claim", zh: "认领" },
  orderNow: { en: "Give the order", zh: "发出号令" },
  orderUsed: { en: "Order given this leg", zh: "本航段号令已发" },
  orderOnChart: {
    en: "Orders are given on the Sea Chart.",
    zh: "号令要在海图阶段发出。",
  },
  orderTarget: { en: "Whose wages?", zh: "支付谁的工钱" },
  ordersThisLeg: { en: "Orders this leg", zh: "本航段号令" },
  noOrders: {
    en: "No order has been given this leg.",
    zh: "本航段还没有号令。",
  },
  nextEdict: { en: "Next leg's Edict", zh: "下个航段敕令" },
  scoutSight: { en: "Scout's sight", zh: "探路所见" },
  // [FLEET 07] The Red Sails.
  redSails: { en: "Red Sails", zh: "赤帆" },
  redSailsHunt: { en: "Hunt", zh: "出海猎杀" },
  redSailsHuntNote: {
    en: "The Warship may hunt once a round, lowering the Red Sails by 2. The Treasury pays",
    zh: "护航战船每回合可以出海猎杀一次，赤帆降低 2 级。金库支付",
  },
  redSailsHuntUsed: { en: "Hunted this round", zh: "本回合已猎杀" },
  redSailsBounty: { en: "Post a bounty", zh: "发出悬赏" },
  redSailsBountyNote: {
    en: "Any captain may post a bounty, lowering the Red Sails by 1. The Treasury pays",
    zh: "任何船长都可以发出悬赏，赤帆降低 1 级。金库支付",
  },
  redSailsOnChart: {
    en: "Hunts and bounties are given on the Sea Chart.",
    zh: "猎杀和悬赏要在海图阶段发出。",
  },
  redSailsClosed: { en: "Closed by the Blockade", zh: "被封锁关闭" },
  redSailsCover: {
    en: "A Warship's escort covers your port.",
    zh: "战船的护航覆盖了你的港口。",
  },
  // [FLEET 08] Grand Commissions and Fleet Honor.
  commissions: FLEET_TERMS.commissions,
  honor: FLEET_TERMS.honor,
  commissionNoOpen: {
    en: "No commission is open this leg.",
    zh: "本航段没有进行中的订单。",
  },
  commissionCompleted: { en: "Completed", zh: "已完成" },
  commissionExpired: { en: "Expired", zh: "已到期" },
  commissionDeliver: { en: "Deliver", zh: "交付" },
  commissionUnits: { en: "Units", zh: "数量" },
  commissionHave: { en: "In your hold", zh: "你的货舱" },
  commissionDelivered: { en: "Delivered", zh: "已交付" },
  commissionReward: { en: "Reward", zh: "报酬" },
  commissionTradeOnly: {
    en: "Goods are delivered during the Trade Transaction.",
    zh: "货物要在交易阶段交付。",
  },
  commissionMerchant: {
    en: "A sailing Merchantman adds a tenth to the reward.",
    zh: "贸易商船在航时，报酬多加一成。",
  },
  commissionHistory: { en: "Past commissions", zh: "以往的订单" },
  // [FLEET 09] Fleet Talents and the Fleet Council.
  talents: FLEET_TERMS.talents,
  councilOpen: {
    en: "The Council sits on the opening round of a leg: vote for a Talent before the fleet sets sail.",
    zh: "船队会议在航段第一回合召开：启航之前投票选出天赋。",
  },
  councilNoCouncil: {
    en: "The Council sits on the opening round of legs 2 and 3.",
    zh: "船队会议在第 2、3 航段的第一回合召开。",
  },
  councilVote: { en: "Vote", zh: "投票" },
  councilVoted: { en: "Your vote", zh: "你的选择" },
  councilVotes: { en: "Votes", zh: "票数" },
  councilCost: { en: "Cost", zh: "花费" },
  councilOwned: { en: "Bought", zh: "已买下" },
  councilLocked: { en: "Later step", zh: "后一级" },
  councilWinner: {
    en: "The majority buys it as the fleet sets sail; the Flagship, or the host, breaks a tie.",
    zh: "启航时由多数票买下；票数相同时由领航旗舰，没有旗舰则由房主决定。",
  },
  // [FLEET 10] Fleet Tidings and the Imperial Audience.
  tidings: FLEET_TERMS.tidings,
  tidingNoTiding: {
    en: "No Tiding has reached the fleet on these waters.",
    zh: "这些海域没有船队见闻。",
  },
  tidingAnswered: {
    en: "The fleet has answered this Tiding.",
    zh: "船队已经回应了这则见闻。",
  },
  tidingVote: { en: "Vote", zh: "投票" },
  tidingVoted: { en: "Your answer", zh: "你的选择" },
  tidingVotes: { en: "Votes", zh: "票数" },
  tidingVolunteer: { en: "Volunteer a ship", zh: "派船自愿" },
  tidingVolunteered: { en: "Your ship has volunteered", zh: "你的船已自愿" },
  tidingVolunteerNone: { en: "No ship has volunteered", zh: "还没有船自愿" },
  tidingVolunteerNamed: { en: "Volunteer", zh: "自愿出力的船" },
  tidingWinner: {
    en: "The majority answers as the fleet sets sail; the Flagship, or the host, breaks a tie.",
    zh: "启航时由多数票决定；票数相同时由领航旗舰，没有旗舰则由房主决定。",
  },
  tidingNoAnswer: {
    en: "The ballot closed without an answer, and the fleet sailed on.",
    zh: "投票无人回应，船队照常航行。",
  },
  tidingChosen: { en: "The fleet chose", zh: "船队选择" },
  tidingSuccess: { en: "The gamble paid off.", zh: "这一把赌赢了。" },
  tidingFailure: { en: "The gamble did not pay off.", zh: "这一把没能如愿。" },
  tidingChance: { en: "Chance", zh: "概率" },
  audience: FLEET_TERMS.audience,
  audienceIntro: {
    en: "On the final leg the Emperor asks for a Tribute, a Levy and a Feat, and all three must be met.",
    zh: "最后一个航段，皇上要船队交贡金、备征课、立功业，三样缺一不可。",
  },
  audienceLevy: { en: "Levy", zh: "征课" },
  audienceLevyNote: {
    en: "Deliver these goods during the Trade Transaction.",
    zh: "在交易阶段交付这些货物。",
  },
  audienceFeat: { en: "Feat", zh: "功业" },
  audienceFeatNote: {
    en: "The Treasury must still hold this much Gold after the Tribute is paid.",
    zh: "缴完贡金之后，金库还得留下这么多金币。",
  },
  audienceHeld: { en: "In the Treasury", zh: "金库现有" },
  audiencePassed: {
    en: "The Emperor is pleased. The fleet earns its triumph.",
    zh: "龙颜大悦，船队凯旋。",
  },
  audienceFailed: {
    en: "The Emperor is not satisfied. The fleet is impounded.",
    zh: "圣意不悦，整支船队被扣押。",
  },
  audienceNotYet: {
    en: "The Audience is heard at the final Assessment.",
    zh: "进宫面圣在最后一次考核时进行。",
  },
  audienceDeliver: { en: "Deliver", zh: "交付" },
  // [FLEET 11] Fleet Ensigns.
  ensigns: FLEET_TERMS.ensigns,
  ensignPitch: {
    en: "The host may set one Ensign for the voyage. Every lower Ensign still applies, and each one adds 10% Renown.",
    zh: "房主可以为整趟航程设定一面船旗。下面的船旗一并生效，每面船旗都让名望多一成。",
  },
  ensignHost: {
    en: "Only the host sets the Ensign.",
    zh: "船旗由房主设定。",
  },
  ensignNone: { en: "No Ensign", zh: "不挂船旗" },
  ensignLocked: {
    en: "Win a Fleet Triumph under your highest open Ensign to open the next.",
    zh: "以已开启的最高一级船旗赢得同舟凯旋，即可开启下一级。",
  },
  ensignRenown: { en: "Renown", zh: "名望" },
  ensignCurrent: { en: "This voyage's Ensign", zh: "本航程船旗" },
} as const satisfies Record<string, Bilingual>;

// [FLEET 09] What each Talent does, for the Council panel. The Fleet log has
// its own wording for a purchase, in ./events.
export const FLEET_TALENT_HELP: Record<FleetTalentId, Bilingual> = {
  commerce_1: {
    en: "One extra cargo lot at every market.",
    zh: "每回合的市场多一批货物。",
  },
  commerce_2: {
    en: "Grand Commissions pay 15% more.",
    zh: "大宗订单的报酬多一成半。",
  },
  commerce_3: {
    en: "VAT is halved for every captain.",
    zh: "每位船长的增值税减半。",
  },
  commerce_4: {
    en: "The Treasury earns 10% at each leg's end, stacking with the Quartermaster's.",
    zh: "每个航段结束时金库多生一成利息，与补给粮船叠加。",
  },
  seamanship_1: {
    en: "No Red Sails rise on a leg's first round.",
    zh: "每个航段第一回合，赤帆不上升。",
  },
  seamanship_2: {
    en: "Convoys cut raid odds 15 points per extra ship.",
    zh: "结伴同行时，每多一艘船，袭扰概率低十五个百分点。",
  },
  seamanship_3: {
    en: "Freight has a floor of 3 Gold.",
    zh: "运费最低 3 金币。",
  },
  seamanship_4: {
    en: "Raids on a leg's first round are driven off.",
    zh: "每个航段第一回合的袭扰会被击退。",
  },
  diplomacy_1: {
    en: "Fleet Tidings show exact odds.",
    zh: "船队见闻显示准确的概率。",
  },
  diplomacy_2: {
    en: "Edict price effects are halved; an outright ban stays.",
    zh: "敕令带来的价格变化减半；彻底禁止的敕令不变。",
  },
  diplomacy_3: {
    en: "One more Pardon.",
    zh: "多一次宽限。",
  },
  diplomacy_4: {
    en: "Assessment demands are 15% lower.",
    zh: "朝廷考核的贡金低一成半。",
  },
};

// [FLEET 06] What each role does for its holder, apart from its Fleet Order.
export const FLEET_ROLE_PASSIVE: Record<FleetRoleId, Bilingual> = {
  flagship: {
    en: "Breaks tied Council and Tiding votes; sees the next leg's Edict.",
    zh: "定夺船队会议与船队见闻的平票；提前看到下个航段的敕令。",
  },
  merchantman: {
    en: "One extra cargo lot each round; Grand Commissions pay a tenth more while sailing.",
    zh: "每回合多一批货物；在航时大宗订单报酬多一成。",
  },
  warship: {
    en: "Escorts cost half and cover every ship at its port; may Hunt once a round; its guard drives off the Red Sails Lord at its port.",
    zh: "雇用护航只要半价，护航护住同港所有船只；每回合可出海猎杀一次；同港的赤帆首领会由其护航击退。",
  },
  scout: {
    en: "Sees the next round's chart ports and their traits.",
    zh: "提前看到下回合海图上的港口与特质。",
  },
  quartermaster: {
    en: "While sailing, Rescues cost a quarter less and the Treasury earns a tenth at each leg's end.",
    zh: "在航时，救援费用少四分之一，每个航段结束时金库多生一成利息。",
  },
};

export function fleetText(entry: Bilingual, locale: FleetLocale): string {
  return locale === "zh" ? entry.zh : entry.en;
}

// [FLEET 06] What each Fleet Order does, for the order section of the Fleet
// dialog. The Fleet log has its own wording for the same effects, in
// ./events, because a log line names the captain and the target.
export const FLEET_ORDER_HELP: Record<FleetOrderId, Bilingual> = {
  signal_flags: {
    en: "This round every captain may swap their boon choices once, free.",
    zh: "本回合每位船长都能免费换一批福缘。",
  },
  open_market: {
    en: "Three extra cargo lots at this round's market.",
    zh: "本回合的市场多三批货物。",
  },
  broadside: {
    en: "The Red Sails fall by 4.",
    zh: "赤帆降低 4 级。",
  },
  sound_shoals: {
    en: "Reroll one port on this round's chart.",
    zh: "重抽本回合海图上的一个港口。",
  },
  open_stores: {
    en: "The Treasury pays one captain's wages this round, as far as it can.",
    zh: "本回合由船队金库以所有为限，替一位船长支付工钱。",
  },
};

// [FLEET 07] What each stage of the Red Sails means, for the Fleet dialog.
export const RED_SAILS_STAGE_HELP: Record<RedSailsStageId, Bilingual> = {
  quiet: {
    en: "No pirates raid while the Red Sails fly this low.",
    zh: "赤帆还在低位，本回合没有海盗袭扰。",
  },
  sighted: {
    en: "Pirates may raid at the tier's odds, and convoys face lower odds.",
    zh: "海盗可能按所在海域的概率袭扰，结伴同行概率更低。",
  },
  blockade: {
    en: "Pirates may raid, and one chart port closes each round, never the assessor's.",
    zh: "海盗可能袭扰，而且每回合有一处港口关闭，考核港口除外。",
  },
  lord: {
    en: "Pirates may raid. At the round's end the Lord takes half the richest purse unless a Warship shares its port.",
    zh: "海盗可能袭扰。回合结束时，赤帆首领会夺走最富船长一半的金币，除非有战船同港护航。",
  },
};

// A label's colon: the full width one in Chinese, as the game's own Chinese
// uses (第三阶段：结算), and a colon and space in English.
export function fleetColon(locale: FleetLocale): string {
  return locale === "zh" ? "：" : ": ";
}

// The tier's Rescue rule in plain words, with the count where a reader
// expects it in each language.
export function rescuePolicyText(
  policy: RescuePolicy,
  locale: FleetLocale,
): string {
  const zh = locale === "zh";
  if (policy.per === "unlimited")
    return zh ? "金库付得起就能救" : "Whenever the Treasury can pay";
  if (policy.per === "leg")
    return zh
      ? `每位船长每航段 ${policy.count} 次`
      : `${policy.count} per captain, each leg`;
  return zh
    ? `每位船长整段航程 ${policy.count} 次`
    : `${policy.count} per captain, whole voyage`;
}

// [FLEET 13] Where the voyage stands, for the top of the Fleet window.
export function fleetLegText(
  leg: number,
  legs: number,
  locale: FleetLocale,
): string {
  return locale === "zh"
    ? `第 ${leg} 航段，共 ${legs} 段`
    : `Leg ${leg} of ${legs}`;
}

export function fleetAssessmentText(
  round: number,
  locale: FleetLocale,
): string {
  return locale === "zh"
    ? `第 ${round} 回合考核`
    : `Assessment in round ${round}`;
}

// What the Treasury still lacks for this leg's Tribute, and the part of the
// Tribute that a Pardon carried over from the leg before.
export function tributeShortText(gold: number, locale: FleetLocale): string {
  return locale === "zh"
    ? `还差 ${gold} 金币。`
    : `${gold} Gold still to raise.`;
}

export function arrearsText(gold: number, locale: FleetLocale): string {
  return locale === "zh"
    ? `贡金里有 ${gold} 金币是宽限后结转的欠款。`
    : `The Tribute includes ${gold} Gold carried over by a Pardon.`;
}

// "A fleet sails with two to four captains" with this harbor's count, for
// the charter card when the harbor holds too few or too many.
// [FLEET 04b] What a laid up captain is told: the leg their ship rejoins at,
// or that it sits out the rest of the voyage on the final leg.
export function laidUpNoticeText(
  rejoinLeg: number | null,
  gold: number,
  locale: FleetLocale,
): string {
  if (locale === "zh")
    return rejoinLeg === null
      ? "你的船靠港休整，直到航程结束。"
      : `你的船正在靠港休整，第 ${rejoinLeg} 航段归队，带着 ${gold} 金币，船只模块和珍玩都还在。`;
  return rejoinLeg === null
    ? "Your ship is laid up for the rest of the voyage."
    : `Your ship is laid up. It rejoins the fleet at leg ${rejoinLeg} with ${gold} Gold, keeping its modules and curios.`;
}

export function captainCountText(count: number, locale: FleetLocale): string {
  if (locale === "zh") return `船队需要两到四位船长，本港现有 ${count} 位。`;
  return `A fleet sails with two to four captains. This harbor has ${count} ${count === 1 ? "captain" : "captains"}.`;
}

// [FLEET 05] Where this captain sails this round, in plain words: one line
// for the Fleet dialog. The port and the fleetmates' names are the game's own.
export function formationText(
  view: FormationView,
  nameOf: (userId: string) => string,
  locale: FleetLocale,
): string {
  const zh = locale === "zh";
  const port = fleetPortName(view.port, locale);
  if (view.kind === "rendezvous")
    return zh ? `🤝 港口会合：全队同赴${port}` : `🤝 Rendezvous at ${port}`;
  if (view.kind === "together") {
    const names = fleetNameList(view.mates.map(nameOf), zh);
    return zh
      ? `⛵ 结伴同行：与${names}同赴${port}`
      : `⛵ Sail Together with ${names} at ${port}`;
  }
  return zh
    ? `🧭 分头出航：${port}${view.wide ? "，下回合海图多一个港口" : ""}`
    : `🧭 Spread Out at ${port}${view.wide ? ", with one more port on next round's chart" : ""}`;
}

// What a refusal code from the server (or a core rule) means, in plain
// words. Every code the Fleet rules and the server send has an entry.
const REFUSALS: Record<string, Bilingual> = {
  too_few_captains: {
    en: "A fleet needs at least two captains.",
    zh: "船队至少需要两位船长。",
  },
  too_many_captains: {
    en: "A fleet can hold at most four captains.",
    zh: "船队最多只能有四位船长。",
  },
  duplicate_captain: {
    en: "The same captain cannot sail twice in one fleet.",
    zh: "同一位船长不能在船队里出现两次。",
  },
  unknown_captain: {
    en: "You are not part of this fleet.",
    zh: "你不在这支船队里。",
  },
  captain_laid_up: {
    en: "Your ship is laid up and cannot do that until it rejoins.",
    zh: "你的船正在靠港休整，归队之前不能这样做。",
  },
  invalid_amount: {
    en: "Enter a whole number of Gold above zero.",
    zh: "请输入大于零的整数金币。",
  },
  not_enough_gold: {
    en: "You do not have that much Gold.",
    zh: "你的金币不够。",
  },
  voyage_over: {
    en: "The fleet's voyage is already over.",
    zh: "船队的航程已经结束了。",
  },
  not_host: {
    en: "Only the host can charter a fleet.",
    zh: "只有房主才能组建船队。",
  },
  already_started: {
    en: "A fleet must be chartered before the voyage begins.",
    zh: "船队必须在启航之前组建。",
  },
  not_horizon: {
    en: "Only a Horizon Voyage harbor can sail as a fleet.",
    zh: "只有远洋航程的港口才能组建船队。",
  },
  solo_voyage: {
    en: "A solo voyage cannot sail as a fleet.",
    zh: "独自航行不能组建船队。",
  },
  daily_voyage: {
    en: "A Daily Voyage cannot sail as a fleet.",
    zh: "每日航程不能组建船队。",
  },
  no_shared_chart: {
    en: "A Fleet Voyage sails on the Shared Sea Chart. Chart the harbor with Shared Sea Chart turned on.",
    zh: "船队要在共享海图上航行：开设港口时请打开共享海图。",
  },
  unknown_room: {
    en: "This harbor could not be found.",
    zh: "找不到这个港口。",
  },
  no_fleet: {
    en: "This harbor is not sailing as a fleet.",
    zh: "本港没有组建船队。",
  },
  // [FLEET 06] Roles and Fleet Orders.
  role_taken: {
    en: "Another captain already holds that role.",
    zh: "这个分工已经有船长担任了。",
  },
  no_role: {
    en: "Claim a Fleet Role before giving an order.",
    zh: "先认领一项船队分工，才能发出号令。",
  },
  order_used: {
    en: "Your Fleet Order for this leg is already given.",
    zh: "你本航段的号令已经发过了。",
  },
  invalid_target: {
    en: "Choose a captain who is sailing with the fleet.",
    zh: "请选择一位正在航行的船队船长。",
  },
  not_enough_treasury: {
    en: "The Fleet Treasury cannot pay for that right now.",
    zh: "船队金库现在付不起这笔钱。",
  },
  not_on_chart: {
    en: "Fleet Orders are given while the fleet is on the Sea Chart.",
    zh: "号令要在船队看海图的时候发出。",
  },
  invalid_round: {
    en: "That order does not belong to this round.",
    zh: "这手号令不属于这一回合。",
  },
  invalid_role: {
    en: "That is not a Fleet Role.",
    zh: "没有这项船队分工。",
  },
  // [FLEET 07] The Red Sails.
  not_warship: {
    en: "Only the Warship can hunt the Red Sails.",
    zh: "只有护航战船才能出海猎杀赤帆。",
  },
  hunt_used: {
    en: "The Warship has already hunted this round.",
    zh: "本回合战船已经出海猎杀过了。",
  },
  red_sails_calm: {
    en: "The Red Sails are calm, with nothing to hunt.",
    zh: "赤帆已经平息，没什么可打的。",
  },
  // [FLEET 08] Grand Commissions.
  unknown_commission: {
    en: "That commission is not open this leg.",
    zh: "本航段没有这份订单。",
  },
  commission_closed: {
    en: "This commission is already closed.",
    zh: "这份订单已经结束了。",
  },
  not_enough_goods: {
    en: "Your hold does not have that many units.",
    zh: "你的货舱没有这么多货物。",
  },
  not_trading: {
    en: "Goods are delivered during the Trade Transaction.",
    zh: "货物要在交易阶段交付。",
  },
  // [FLEET 09] Fleet Talents and the Fleet Council.
  unknown_talent: {
    en: "That Talent cannot be bought now.",
    zh: "现在买不了这项天赋。",
  },
  talent_owned: {
    en: "The fleet already has that Talent.",
    zh: "船队已经有这项天赋了。",
  },
  talent_locked: {
    en: "Buy the earlier Talent in that branch first.",
    zh: "要先买下同一分支的前一级天赋。",
  },
  not_enough_honor: {
    en: "The fleet does not have enough Fleet Honor.",
    zh: "船队荣誉不够。",
  },
  no_council: {
    en: "The Fleet Council is not sitting this round.",
    zh: "本回合船队会议没有召开。",
  },
  // [FLEET 10] Fleet Tidings and the Imperial Audience.
  no_tiding: {
    en: "No Tiding is before the fleet this round.",
    zh: "本回合船队面前没有见闻。",
  },
  tiding_closed: {
    en: "The fleet has already answered this Tiding.",
    zh: "船队已经回应了这则见闻。",
  },
  unknown_tiding: {
    en: "That is not an answer to this Tiding.",
    zh: "这不是对这则见闻的回应。",
  },
  no_volunteer: {
    en: "This answer does not ask for a volunteer.",
    zh: "这个选择不需要派船。",
  },
  volunteer_taken: {
    en: "Another ship has already volunteered.",
    zh: "已经有别的船自愿了。",
  },
  no_audience: {
    en: "The Imperial Audience is not being held this leg.",
    zh: "本航段不举行进宫面圣。",
  },
  levy_done: {
    en: "The Levy does not need any more of that good.",
    zh: "征课不再需要这种货物了。",
  },
  // [FLEET 11] Fleet Ensigns.
  unknown_ensign: {
    en: "That is not a Fleet Ensign.",
    zh: "没有这面船旗。",
  },
  ensign_locked: {
    en: "Win a Fleet Triumph under the previous Ensign first.",
    zh: "先以低一级船旗赢得同舟凯旋。",
  },
};

export function fleetRefusalText(code: string, locale: FleetLocale): string {
  const entry = REFUSALS[code];
  if (entry) return fleetText(entry, locale);
  return locale === "zh"
    ? "船队出了点问题，请稍后再试。"
    : "Something went wrong with the fleet. Please try again.";
}

// The guide behind the "How a fleet sails" button.
export const FLEET_GUIDE: readonly { title: Bilingual; body: Bilingual }[] = [
  {
    title: { en: "One fleet, one fate", zh: "同舟共济" },
    body: {
      en: "Two to four captains sail one Horizon Voyage together. Each captain still runs their own ship, purse, cargo and crew, but the fleet wins or loses as one: there is no rival to beat, only the voyage.",
      zh: "两到四位船长一起走一趟远洋航程。每人仍然经营自己的船、钱袋、货物和匠人，但船队同进同退：没有对手要打败，只有这段航程要走完。",
    },
  },
  {
    title: { en: "The Fleet Treasury", zh: "船队金库" },
    body: {
      en: "Any captain may deposit Gold into the Fleet Treasury. A deposit cannot be taken back, and pirates can never touch the Treasury, so Gold kept there is safe from a raid.",
      zh: "任何船长都可以把金币存进船队金库。存进去就不能取回，但海盗永远抢不到金库，所以放在那里的金币不怕被劫。",
    },
  },
  {
    title: { en: "The Fleet Tribute", zh: "船队贡金" },
    body: {
      en: "At the end of each leg the Treasury pays the Fleet Tribute, the fleet's one Imperial Assessment. Each captain's Assessment card shows their own share: the Horizon Tribute through their own modifiers, such as the Imperial Clerk, the Imperial Writ, Owed a Favor or a Jade Seal. The Fleet Tribute is every share added together, and it is paid in full or not at all. A captain who leaves the harbor still counts until the leg ends, and no longer after that. Pass, and each captain is offered a Jade Curio as usual. Two origins read differently in a fleet: the Dragon King's 50 Gold joins his Debtor's share, and the Uncrowned Emperor has no demand to choose, so their share is not raised, though no Edict binds them.",
      zh: "每个航段结束时，由船队金库缴纳船队贡金，这就是船队唯一的朝廷考核。每位船长的考核卡片上显示自己那一份：远洋航程里的贡金，再算上自己的各项加减，比如朝廷书吏、皇命恩诏、欠下人情或玉印。船队贡金就是各人份额相加，要么全数缴清，要么一文不交。中途离开港口的船长，到本航段结束前仍算一份，之后便不再计入。过关之后，每位船长照常可以挑一件玉制珍玩。有两种出身在船队里略有不同：龙王要收的 50 金币并入龙王债客的份额；无冕之君没有可选的要求，份额也就不会提高，但敕令对其依然无效。",
    },
  },
  {
    title: { en: "Formation", zh: "编队" },
    body: {
      en: "Each round, as the fleet sets sail, the Formation is settled from the ports the captains chose. Ships at the same port sail together: they share one pirate roll at 10 points lower odds for each other ship at the port (never below 5%), a Warship's escort covers the whole convoy, and each has one fewer cargo lot at market. Ships at different ports spread out and keep their full markets, and when the fleet stands at three or more ports, every ship sees one more port on next round's chart. Every fleet sails on the Shared Sea Chart, so on a leg's last round the chart offers the assessor's port alone and the whole fleet meets there as one convoy.",
      zh: "每回合启航时，船队根据各位船长选定的港口排好编队。停在同一港口的船结伴同行：共用一次海盗掷骰，每多一艘船，袭扰概率低十个百分点（最低百分之五），护航战船雇的护航能护住整队，每艘船的市场少一批货物。分散在不同港口的船分头出航，货源充足；船队分布在三个或更多港口时，每艘船下回合的海图多一个港口可选。船队都走共享海图，所以每个航段最后一回合，海图上只有考核港口，全队在那里会合。",
    },
  },
  {
    title: { en: "Roles and orders", zh: "船队分工与号令" },
    body: {
      en: "Before the voyage, each captain may claim one of five roles, and no role is held twice: Flagship, Merchantman, Warship, Scout or Quartermaster. A role works for the whole voyage: the Flagship breaks tied votes and sees the next leg's Edict; the Merchantman takes one extra cargo lot each round and earns a tenth more on Grand Commissions while sailing; the Warship hires escorts at half price, its escort covers every ship at its port and its guard drives off the Red Sails Lord there; the Scout sees the next round's chart ports and traits; the Quartermaster cuts Rescue costs by a quarter and earns the Treasury a tenth at each leg's end. Each role also brings one Fleet Order, usable once per leg from the Sea Chart. Signal Flags makes everyone's boon swap free that round; Open the Market adds three cargo lots; Broadside lowers the Red Sails; Sound the Shoals rerolls one chart port; Open the Stores has the Treasury pay one captain's wages, as far as the Treasury can.",
      zh: "启航之前，每位船长可以认领五项分工之一，同一项分工只能有一位船长：领航旗舰、贸易商船、护航战船、探路快船、补给粮船。分工整段航程都有效：领航旗舰定夺平票，并提前看到下个航段的敕令；贸易商船每回合多一批货物，在航时大宗订单报酬多一成；护航战船雇用护航只要半价，护航护住同港所有船只，同港的赤帆首领会由其护航击退；探路快船提前看到下回合海图上的港口与特质；补给粮船在航时让救援费用少四分之一，并让金库在每个航段结束时多生一成利息。每项分工还各有一手号令，每个航段能在海图阶段发一次。旗语传令让本回合所有人的福缘重抽免费；大开集市多三批货物；火炮齐发让赤帆降低；另寻航路重抽一个海图港口；开仓放粮由船队金库以所有为限，替一位船长支付工钱。",
    },
  },
  {
    title: { en: "The Red Sails", zh: "赤帆" },
    body: {
      en: "The Red Sails are the fleet's shared pirate threat. They rise by one each round, by one more when the fleet spreads across three or more ports, and by one for each ship standing at Pirate Waters, never above the tier's cap. Below Sails Sighted the pirates stay in port. From Sails Sighted they raid at the tier's odds, and convoys face lower odds. From Blockade one chart port closes each round, never the assessor's. At Lord of the Red Sails, the round's end brings the Lord himself: he takes half the richest purse unless a Warship shares that port, and a Warship's guard drives him off. The Red Sails fall by three at each leg's end and when a Warship's guard drives the Lord off, by two for a Warship's hunt (15 Gold from the Treasury, once a round), and by one for a bounty the Treasury pays at 10 Gold per captain. A Broadside lowers them by four.",
      zh: "赤帆是船队共同面对的海盗威胁。每回合升 1 级；船队分散在三个或更多港口时再升 1 级；每有一艘船停在海盗水域也升 1 级，但不会超过所在海域的上限。赤帆低于帆影出没时，海盗按兵不动。到了帆影出没，海盗按所在海域的概率袭扰，结伴同行概率更低。到了封锁港口，每回合有一处港口关闭，考核港口除外。到了赤帆首领，回合结束时首领会亲自现身：夺走最富船长一半的金币，除非有战船同港护航，战船的护航能把他击退。每个航段结束时、战船击退首领时，赤帆各降 3 级；战船出海猎杀降 2 级（金库付 15 金币，每回合一次）；每出一份悬赏降 1 级（金库按每位船长付 10 金币）；火炮齐发降 4 级。",
    },
  },
  {
    title: { en: "Grand Commissions", zh: "大宗订单" },
    body: {
      en: "Each leg offers one or two Grand Commissions, asking three units per captain of goods from the Trade Lines the voyage has opened: the Loom from the first leg, the Kiln from the second, the Southern Seas from the third. Any captain may deliver part of a commission while the room is in the Trade Transaction. Completing one pays the Treasury about 30% more than the goods' base value, and a tenth more while a Merchantman sails, and earns the fleet one Fleet Honor. A commission still open when the leg ends is closed, and every delivered unit is refunded at base price to the captain who delivered it, as far as the Treasury can pay.",
      zh: "每个航段会有一到两份大宗订单，按每位船长三件货物，从航程已经开放的商路里挑选：第一航段有织造，第二航段添上窑火，第三航段再添南洋。任何船长都可以在交易阶段分批交付。交齐之后，船队金库按货物底价多出约三成付酬；贸易商船在航时再多一成，同时船队得到一点船队荣誉。航段结束时还没交齐的订单就此作罢，已经交付的货物按底价退钱给交货的船长，金库付得起多少就退多少。",
    },
  },
  {
    title: { en: "Fleet Talents and the Council", zh: "船队天赋与船队会议" },
    body: {
      en: "Passing an Assessment before the last earns the fleet two Fleet Honor, and each completed Grand Commission earns one more. The Fleet Council sits on the opening round of legs 2 and 3: every captain votes for the next Talent of one of three branches, the majority buys it as the fleet sets sail, and the Flagship, or the host, breaks a tie. A branch is bought in order, at 1, 2, 3 and 4 Honor. Commerce enriches markets, commissions and the Treasury; Seamanship calms the Red Sails, deepens the convoy's cover and lowers freight; Diplomacy reads Tidings exactly, halves Edicts, grants a Pardon and lowers the Tribute.",
      zh: "除最后一个航段外，每通过一次考核，船队得到两点船队荣誉；每完成一份大宗订单，再加一点。船队会议在第 2、3 航段的第一回合召开：每位船长给三个分支里下一项天赋投票，启航时由多数票买下，票数相同时由领航旗舰，没有旗舰则由房主决定。每个分支按顺序买，依次花 1、2、3、4 点荣誉。经商让市场、订单和金库更丰厚；航海安抚赤帆、加深结伴护航、压低运费；外交让船队见闻显示准确概率、让敕令减半、多一次宽限，并压低贡金。",
    },
  },
  {
    title: {
      en: "Fleet Tidings and the Imperial Audience",
      zh: "船队见闻与进宫面圣",
    },
    body: {
      en: "On Open Waters and Monsoon Season one Tiding reaches the fleet each leg, drawn when the leg opens. The fleet votes on how to answer while the Sea Chart of the leg's opening round is open, and the majority decides as the fleet sets sail; the Flagship, or the host, breaks a tie. Some answers ask one ship to volunteer, sitting out that round's Port Purchase for a reward. On Monsoon Season the last leg ends not with the Tribute alone but with the Imperial Audience: the Emperor asks for the Tribute, a Levy of two goods from the Trade Lines the voyage has opened, one unit per captain of each, and a Feat that leaves 20 Gold per captain in the Treasury after the Tribute. Pass all three and the fleet earns its triumph; fail any one and it is impounded.",
      zh: "碧波远航和惊涛骇浪的每个航段，都会有一则船队见闻，在航段开始时抽定。船队在第一回合的海图上投票决定如何应对，启航时由多数票定夺；票数相同时由领航旗舰，没有旗舰则由房主决定。有些选择需要一艘船自愿出力，这艘船本回合不进港进货，换来一份回报。惊涛骇浪的最后一个航段，除了贡金还要进宫面圣：皇上要船队交贡金、备征课、立功业。征课是从已开放的商路里挑两种货物，每种每位船长各一件；功业是缴完贡金之后，金库还要留下每位船长 20 金币。三样都做到，船队凯旋；缺一样，整支船队被扣押。",
    },
  },
  {
    title: { en: "Fleet Ensigns", zh: "船旗" },
    body: {
      en: "Before the voyage the host may set one Ensign, a hardship for the whole fleet. Ensigns stack: every lower one still applies, and each adds 10% to the Renown every captain earns. Winning a Fleet Triumph under an Ensign opens the next one on that difficulty tier. Rising Gale starts the Red Sails at 2; Pressing Decree raises fleet demands by fifteen percent; Scarce Mercy takes a Pardon away and leaves Fair Winds with 2; Empty Coffers stops Treasury interest and makes Rescues cost twenty percent more; Red Sky brings every Red Sails stage one level earlier; Thin Purses starts every captain 20 Gold lighter; Dimmed Honor takes 1 Fleet Honor off every pass; and Wrath of the Red Sails raises the cap to 10 and lets the Lord strike twice.",
      zh: "启航之前，房主可以为整支船队设定一面船旗，作为额外的难处。船旗逐级叠加：下面的船旗一并生效，每面都让每位船长多得一成名望。在某一面船旗下赢得同舟凯旋，就能在同一海域挂上下一面。风急浪高让赤帆开局就是 2 级；朝廷加码让船队贡金提高一成半；宽限难求少一次宽限，风平浪静也只剩 2 次；金库空虚让金库不再生息，救援费用提高两成；赤帆压境让赤帆的每个阶段提前一级；盘缠不足让每位船长起始少 20 金币；荣誉难得让每次通过考核少得 1 点船队荣誉；赤帆震怒把赤帆上限提到 10 级，首领会出手两次。",
    },
  },
  {
    title: { en: "Pardons", zh: "宽限" },
    body: {
      en: "If the Treasury falls short, a Pardon lets the fleet sail on and carries the whole sum to the next Assessment, and every captain sails Under Watch, so their next share is a quarter higher. Fair Winds forgives every failure but the last, Open Waters forgives one, and Monsoon Season forgives none. On the final leg there is no later Assessment, so a shortfall ends the voyage: on Fair Winds without the Emperor's commendation, and on the other waters with the fleet impounded.",
      zh: "金库不够时，一次宽限能让船队继续航行，欠下的全部贡金并入下次考核；每位船长都会受到朝廷监视，下次的份额多出四分之一。风平浪静除了最后一次都能宽限，碧波远航只能宽限一次，惊涛骇浪一次也不行。最后一个航段之后没有下次考核，交不上航程就此结束：风平浪静只是得不到朝廷嘉奖，其他海域则整支船队被扣押。",
    },
  },
  {
    title: { en: "Rescue and Laid Up", zh: "救援与靠港休整" },
    body: {
      en: "When a captain's purse cannot meet the round's wages and maintenance, the Treasury rescues them by paying the difference, as long as their tier still allows a Rescue: on Fair Winds whenever the Treasury can pay, on Open Waters once per captain each leg, on Monsoon Season once per captain for the whole voyage. A captain holding an unspent Jade Cicada is left to it. Otherwise the captain is laid up: their ship sits out until the next leg, then rejoins at the Shipyard with 30 Gold, keeping its modules, curios, cargo and artisans. A ship laid up on the final leg, or whose captain has left the harbor, sits out the rest of the voyage, and if every ship is laid up at once, the fleet is lost.",
      zh: "船长的钱袋付不起本回合的工钱和维护费时，只要所在海域还允许救援，船队金库就会补上差额：风平浪静只要金库付得起就能救，碧波远航每位船长每航段一次，惊涛骇浪每位船长整段航程一次。身上还有没用过的翠玉金蝉的船长，先靠金蝉渡过难关。否则这位船长就要靠港休整：船停到下一航段，在船坞环节带着 30 金币归队，船只模块、珍玩、货物和匠人都还在。最后一个航段靠港休整的船，就停到航程结束；如果所有船同时靠港休整，船队就全船覆没了。",
    },
  },
];

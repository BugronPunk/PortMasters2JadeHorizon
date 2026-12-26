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
  // The dock's short notes; each keeps its full sentence above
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
  // The pages of the Fleet window, and the mark on the ones with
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
  // Roles and Fleet Orders.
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
  // The Red Sails.
  redSails: { en: "Red Sails", zh: "赤帆" },
  redSailsHunt: { en: "Hunt", zh: "出海猎杀" },
  redSailsHuntNote: {
    en: "The Warship may hunt once a round, lowering the Red Sails by up to 2. The Treasury pays",
    zh: "护航战船每回合可出海猎杀一次，赤帆最多降低 2 级。金库支付",
  },
  redSailsHuntUsed: { en: "Hunted this round", zh: "本回合已猎杀" },
  redSailsBounty: { en: "Post a bounty", zh: "发出悬赏" },
  redSailsBountyNote: {
    en: "Any sailing captain may post a bounty to lower the Red Sails by 1. The Treasury pays",
    zh: "在航船长均可发出悬赏，赤帆降低 1 级。金库支付",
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
  // Grand Commissions and Fleet Honor.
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
  // Fleet Talents and the Fleet Council.
  talents: FLEET_TERMS.talents,
  councilOpen: {
    en: "The Council sits on the opening round of a leg: vote for a Talent before the fleet sets sail.",
    zh: "船队会议在航段第一回合召开：启航之前投票选出天赋。",
  },
  councilNoCouncil: {
    en: "The Council meets at the start of each leg after the first.",
    zh: "从第 2 航段起，船队会议在每个航段的第一回合召开。",
  },
  councilVote: { en: "Vote", zh: "投票" },
  councilVoted: { en: "Your vote", zh: "你的选择" },
  councilVotes: { en: "Votes", zh: "票数" },
  councilCost: { en: "Cost", zh: "花费" },
  councilOwned: { en: "Bought", zh: "已买下" },
  councilLocked: { en: "Later step", zh: "后一级" },
  councilRemaining: { en: "Councils left", zh: "剩余会议次数" },
  councilUnavailable: {
    en: "Out of reach this voyage",
    zh: "本次航程无法获得",
  },
  councilWinner: {
    en: "The fleet buys the Talent with the most votes at Set Sail. Ties follow the Flagship, then the host, then the earliest captain to join who backed a tied choice.",
    zh: "启航时买下得票最多的天赋。若平票，在投给并列选项的船长中，依次以领航旗舰、房主、最早加入者的投票为准。",
  },
  // Fleet Tidings and the Imperial Audience.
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
  tidingVolunteer: { en: "Volunteer a ship", zh: "自愿派船" },
  tidingVolunteered: { en: "Your ship has volunteered", zh: "你已自愿派船" },
  tidingVolunteerNone: {
    en: "If nobody volunteers and this option wins, the Flagship skips Port Purchase. The host or earliest sailing captain fills in if needed.",
    zh: "若此选项胜出且无人自愿，领航旗舰将跳过港口采购。若旗舰不在航，则由房主或最早加入的在航船长代替。",
  },
  tidingVolunteerNamed: { en: "Volunteer", zh: "自愿出力的船" },
  tidingSkipped: { en: "Skipping Port Purchase", zh: "跳过港口采购的船长" },
  tidingWinner: {
    en: "The most votes win at Set Sail. Ties follow the Flagship, then the host, then the earliest sailing captain who voted.",
    zh: "启航时选择得票最多的回应。若平票，在参与投票的在航船长中，依次以领航旗舰、房主、最早加入者的投票为准。",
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
  audienceEstimate: {
    en: "After current Tribute, before any further Treasury spending",
    zh: "预留当前贡金后，尚未扣除后续金库支出",
  },
  audienceHeld: { en: "At the Audience", zh: "面圣时可计入功业" },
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
  // Fleet Ensigns.
  ensigns: FLEET_TERMS.ensigns,
  ensignPitch: {
    en: "Each Ensign adds 10% Renown and keeps the lower Ensigns in force. Jade Seals still apply and grant bonus Renown. Only the Ensign ladder advances in a Fleet Voyage.",
    zh: "每级船旗让名望增加一成，以下各级同时生效。玉印规则和名望加成依然有效，但同舟航程只能解锁下一级船旗。",
  },
  ensignHost: {
    en: "Only the host sets the Ensign. Jade Seals still apply and grant bonus Renown. Only the Ensign ladder advances in a Fleet Voyage.",
    zh: "船旗由房主设定。玉印规则和名望加成依然有效，但同舟航程只能解锁下一级船旗。",
  },
  ensignNone: { en: "No Ensign", zh: "不挂船旗" },
  ensignLocked: {
    en: "Win a Fleet Triumph under your highest open Ensign to open the next.",
    zh: "以已开启的最高一级船旗赢得同舟凯旋，即可开启下一级。",
  },
  ensignRenown: { en: "Renown", zh: "名望" },
  ensignCurrent: { en: "This voyage's Ensign", zh: "本航程船旗" },
} as const satisfies Record<string, Bilingual>;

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
    en: "At the start of each new leg, the Treasury earns 10% interest after the Quartermaster’s interest. Empty Coffers blocks both.",
    zh: "进入下一航段时，金库先结算补给粮船的利息，再生一成利息。「金库空虚」会取消两项利息。",
  },
  seamanship_1: {
    en: "No Red Sails rise on a leg's first round.",
    zh: "每个航段第一回合，赤帆不上升。",
  },
  seamanship_2: {
    en: "Each extra ship in a convoy cuts raid odds by 15 percentage points, down to 5%.",
    zh: "结伴同行时，每多一艘船，袭扰概率降低 15 个百分点，最低为 5%。",
  },
  seamanship_3: {
    en: "The standard freight minimum falls from 5 to 3 Gold. Further reductions from Modules and Borrowed East Wind still apply.",
    zh: "常规运费下限从 5 金币降至 3 金币。船只模块与「巧借东风」仍可进一步减免运费。",
  },
  seamanship_4: {
    en: "Raids on a leg's first round are driven off.",
    zh: "每个航段第一回合的袭扰会被击退。",
  },
  diplomacy_1: {
    en: "Shows exact odds for Fleet Tidings. Fair Winds has no Fleet Tidings.",
    zh: "船队见闻显示准确的概率。风平浪静没有船队见闻。",
  },
  diplomacy_2: {
    en: "Halves Edict changes to cargo lots, freight, VAT and Silk rewards. Bans still apply.",
    zh: "敕令对货物批数、运费、增值税和丝绸订单报酬的影响减半。禁令仍然有效。",
  },
  diplomacy_3: {
    en: "One more Pardon.",
    zh: "多一次宽限。",
  },
  diplomacy_4: {
    en: "The current leg’s Tribute falls by 15% before arrears are added.",
    zh: "本段贡金降低一成半，再加上欠款。",
  },
};

export const FLEET_ROLE_PASSIVE: Record<FleetRoleId, Bilingual> = {
  flagship: {
    en: "Breaks tied Council and Tiding votes and sees the next leg’s Edict.",
    zh: "定夺船队会议与船队见闻的平票；提前看到下个航段的敕令。",
  },
  merchantman: {
    en: "One extra cargo lot at your market. Grand Commissions pay 10% more while you sail.",
    zh: "每回合多一批货物；在航时大宗订单报酬多一成。",
  },
  warship: {
    en: "Escorts cost half and cover ships still in port. The Warship can Hunt once a round and drives off the Red Sails Lord at its port.",
    zh: "雇用护航只要半价，可保护同港尚未出航的船只。每回合可出海猎杀一次，并能击退同港的赤帆首领。",
  },
  scout: {
    en: "Sees the next round’s ports and traits within the current leg.",
    zh: "提前看到本航段下一回合海图上的港口与特质。",
  },
  quartermaster: {
    en: "While sailing, cuts Rescue costs by 25% and earns the Treasury 10% interest before the next leg. Empty Coffers blocks interest.",
    zh: "在航时，救援费用减少四分之一，进入下一航段前金库生一成利息。「金库空虚」会取消利息。",
  },
};

export function fleetText(entry: Bilingual, locale: FleetLocale): string {
  return locale === "zh" ? entry.zh : entry.en;
}

export const FLEET_ORDER_HELP: Record<FleetOrderId, Bilingual> = {
  signal_flags: {
    en: "Each captain drafting Boons this round can swap their choices once for free.",
    zh: "本回合能抽取福缘的船长都能免费换一批。",
  },
  open_market: {
    en: "Three extra cargo lots at your market this round. Skipping Port Purchase for a Tiding forfeits these lots.",
    zh: "本回合你的市场多三批货物。若因船队见闻跳过港口采购，这三批货物也会错过。",
  },
  broadside: {
    en: "Lower the Red Sails by 4 levels, down to a minimum of 0.",
    zh: "赤帆降低 4 级，最低降至 0 级。",
  },
  sound_shoals: {
    en: "Reroll one available alternative port before locking your course. The Assessment port is fixed.",
    zh: "锁定航线前，重抽本回合海图上的一个备选港口。考核港口固定。",
  },
  open_stores: {
    en: "The Treasury pays one sailing captain’s wages before Rescues, up to its available balance.",
    zh: "本回合救援前，船队金库先替一位在航船长支付工钱，以余额为限。",
  },
};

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
    en: "Pirates may raid. The Blockade closes one port on the next chart if possible, never the assessor’s port.",
    zh: "海盗可能袭扰。若下回合海图上有可封锁的港口，则关闭一处，考核港口除外。",
  },
  lord: {
    en: "The Blockade continues. After bills, the Lord takes half the richest nonempty purse, rounded down to a minimum of 1 Gold. Wrath of the Red Sails can add a second target. A Warship at the target’s port ends the attack.",
    zh: "封锁持续。付清账单后，赤帆首领夺走余钱最多的船长一半的金币，向下取整，尚有余钱时至少夺走 1 金币。「赤帆震怒」可使首领再袭击一艘船。与目标同港的护航战船会将其击退。",
  },
};

export function fleetColon(locale: FleetLocale): string {
  return locale === "zh" ? "：" : ": ";
}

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

export function formationText(
  view: FormationView,
  nameOf: (userId: string) => string,
  locale: FleetLocale,
): string {
  const zh = locale === "zh";
  const port = fleetPortName(view.port, locale);
  if (view.kind === "rendezvous")
    return zh ? `港口会合：全队同赴${port}` : `Rendezvous at ${port}`;
  const chart = !view.wide
    ? ""
    : zh
      ? "，下回合海图最多增加一个可选港口"
      : ", with up to one extra port on next round's chart";
  if (view.kind === "together") {
    const names = fleetNameList(view.mates.map(nameOf), zh);
    return zh
      ? `结伴同行：与${names}同赴${port}${chart}`
      : `Sail Together with ${names} at ${port}${chart}`;
  }
  return zh ? `分头出航：${port}${chart}` : `Spread Out at ${port}${chart}`;
}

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
    en: "Enter a positive whole number within the available amount.",
    zh: "请输入大于零且不超过可用数量的整数。",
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
    en: "Only the host can charter a fleet or set its Ensign.",
    zh: "只有房主才能组建船队或设置船旗。",
  },
  already_started: {
    en: "Fleet setup closes when the voyage begins.",
    zh: "启航后无法更改船队设置。",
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
  // Roles and Fleet Orders.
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
  fixed_assessment_port: {
    en: "The assessor's port is fixed. Use Sound the Shoals before the Assessment round.",
    zh: "考核港口固定，无法重抽。请在考核回合之前使用「另寻航路」。",
  },
  no_port_to_reroll: {
    en: "No alternative port can be rerolled. Use Sound the Shoals before committing to a course.",
    zh: "当前没有可重抽的备选港口。请在锁定航线之前使用「另寻航路」。",
  },
  invalid_target: {
    en: "Select a sailing captain or goods still needed for delivery.",
    zh: "请选择一位在航船长，或选择仍需交付的货物。",
  },
  not_enough_treasury: {
    en: "The Fleet Treasury cannot pay for that right now.",
    zh: "船队金库现在付不起这笔钱。",
  },
  not_on_chart: {
    en: "This action is available only on the Sea Chart.",
    zh: "此操作仅在海图阶段可用。",
  },
  invalid_round: {
    en: "The voyage has changed. Check the current round and balances before trying again.",
    zh: "航程状态已变更。请核对当前回合和余额后再试。",
  },
  invalid_role: {
    en: "That is not a Fleet Role.",
    zh: "没有这项船队分工。",
  },
  // The Red Sails.
  not_warship: {
    en: "Only the Warship can hunt the Red Sails.",
    zh: "只有护航战船才能出海猎杀赤帆。",
  },
  escort_not_hired: {
    en: "The Warship's escort hire has not reached the harbor. Reconnect to confirm cover.",
    zh: "港口尚未收到护航战船的雇用记录。请重新连接以确保护航生效。",
  },
  hunt_used: {
    en: "The Warship has already hunted this round.",
    zh: "本回合战船已经出海猎杀过了。",
  },
  red_sails_calm: {
    en: "The Red Sails are calm, with nothing to hunt.",
    zh: "赤帆已经平息，没什么可打的。",
  },
  // Grand Commissions.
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
  // Fleet Talents and the Fleet Council.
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
  // Fleet Tidings and the Imperial Audience.
  no_tiding: {
    en: "No Tiding is before the fleet this round.",
    zh: "本回合船队面前没有见闻。",
  },
  tiding_closed: {
    en: "Voting on this Tiding has closed.",
    zh: "这则见闻的投票已结束。",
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
    zh: "已有其他船长自愿派船。",
  },
  no_audience: {
    en: "The Imperial Audience is not being held this leg.",
    zh: "本航段不举行进宫面圣。",
  },
  levy_done: {
    en: "The Levy does not need any more of that good.",
    zh: "征课不再需要这种货物了。",
  },
  // Fleet Ensigns.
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
  const entry = Object.hasOwn(REFUSALS, code) && REFUSALS[code];
  if (entry) return fleetText(entry, locale);
  return locale === "zh"
    ? "船队出了点问题，请稍后再试。"
    : "Something went wrong with the fleet. Please try again.";
}

export const FLEET_GUIDE: readonly { title: Bilingual; body: Bilingual }[] = [
  {
    title: { en: "One fleet, one fate", zh: "同舟共济" },
    body: {
      en: "Two to four captains share a Horizon Voyage and its outcome. Each manages their own ship, purse, cargo and crew. A Fleet Triumph counts as 25 extra Reputation when calculating each captain’s Renown. This bonus does not change the standings. Captains still sailing also get the Emperor’s 25 Reputation commendation.",
      zh: "两到四位船长共同完成一趟远洋航程，同进同退。每人管理自己的船只、金币、货物和匠人。赢得同舟凯旋后，每位船长在结算名望时额外计入 25 点声望，这项奖励不影响排名。仍在航的船长还会获得朝廷嘉奖的 25 点声望。",
    },
  },
  {
    title: { en: "The Fleet Treasury", zh: "船队金库" },
    body: {
      en: "Any sailing captain may deposit Gold into the Fleet Treasury. A deposit cannot be taken back, and pirates can never touch the Treasury, so Gold kept there is safe from a raid.",
      zh: "任何在航船长都可以把金币存进船队金库。存进去就不能取回，但海盗永远抢不到金库，所以放在那里的金币不怕被劫。",
    },
  },
  {
    title: { en: "The Fleet Tribute", zh: "船队贡金" },
    body: {
      en: "At the end of each leg the Treasury pays the Fleet Tribute, the fleet's one Imperial Assessment. Each captain's Assessment card shows their own share: the Horizon Tribute through their own modifiers, such as the Imperial Clerk, the Imperial Writ, Owed a Favor or a Jade Seal. The Treasury adds up the shares, applies any fleet modifiers, then adds arrears. It pays in full or not at all. A captain who leaves the harbor still counts until the leg ends, and no longer after that. On a pass before the final Assessment, captains still sailing can take a Jade Curio. The Fallen Prince gives up an active Curio instead if they have one. Two origins read differently in a fleet: the Dragon King's 50 Gold joins his Debtor's share, and the Uncrowned Emperor has no demand to choose, so their share is not raised, though no Edict binds them.",
      zh: "每个航段结束时，由船队金库缴纳船队贡金，这就是船队唯一的朝廷考核。每位船长的考核卡片上显示自己那一份：远洋航程里的贡金，再算上自己的各项加减，比如朝廷书吏、皇命恩诏、欠下人情或玉印。金库将各人份额相加，计入船队的加减效果，最后加上欠款。贡金要么全数缴清，要么一文不交。中途离开港口的船长，到本航段结束前仍算一份，之后便不再计入。最终考核前，每次过关后仍在航的船长可选一件玉制珍玩。落难王孙则须交出一件仍生效的珍玩，若没有则免交。有两种出身在船队里略有不同：龙王要收的 50 金币并入龙王债客的份额；无冕之君没有可选的要求，份额也就不会提高，但敕令对其依然无效。",
    },
  },
  {
    title: { en: "Formation", zh: "编队" },
    body: {
      en: "Each round, the captains' chosen ports determine the Formation. Ships at the same port sail together. Each pirate search uses a shared roll against each ship’s own odds. Each extra ship cuts the odds by 10 points, or 15 with A Thousand Sails, down to 5%. Under Twice Woken, ships missed on the first search share a second roll in the final leg. A Warship’s escort protects ships still in port. Each ship in a convoy has one fewer cargo lot at market. A ship alone at its port keeps its full market. When the fleet spreads across three or more ports, each ship can reach one extra port if next round's chart has an open port beyond its usual routes. On a leg's last round the Shared Sea Chart offers the assessor's port alone and the whole fleet meets there as one convoy.",
      zh: "每回合启航时，船队根据各位船长选定的港口排好编队。停在同一港口的船结伴同行，每次海盗搜寻共用一次掷骰，按各船的概率判定。每多一艘船，袭扰概率降低 10 个百分点，习得「千帆竞发」后降低 15 个百分点，最低为 5%。「海寇再袭」生效时，最后一段航程中首次未被发现的船只再共用一次掷骰。护航战船雇下的护航可保护同港尚未出航的船只。结伴同行的船只各少一批市场货物。独自停靠的船货源充足。船队分布在三个或更多港口时，若下回合海图上还有原航线以外的开放港口，每艘船可多选一个港口。每个航段最后一回合，共享海图上只有考核港口，全队在那里会合。",
    },
  },
  {
    title: { en: "Roles and orders", zh: "船队分工与号令" },
    body: {
      en: "Before launch, each captain may claim one unique role. Its benefits apply while the ship is sailing. Each role can issue one Fleet Order per leg on the Sea Chart. The Flagship makes this round’s Boon swap free for the fleet. The Merchantman adds three lots to its own market. The Warship cuts Red Sails by up to four levels. The Scout rerolls an alternative port before locking a course. The Quartermaster assigns Treasury funds to one captain’s wages before Rescues. The Orders page shows your role and remaining order.",
      zh: "启航前，每位船长可认领一项分工，不可重复。分工效果仅在航时生效。每个航段可在海图上发出一次号令。领航旗舰让全队本回合免费重抽福缘。贸易商船为自己的市场增加三批货物。护航战船使赤帆最多降低 4 级。探路快船可在锁定航线前重抽一个备选港口。补给粮船让金库在救援前替一位船长支付工钱。在「号令」页查看分工和号令状态。",
    },
  },
  {
    title: { en: "The Red Sails", zh: "赤帆" },
    body: {
      en: `The Red Sails rise by 1 each round, plus 1 for spreading across at least three ports and 1 per ship in Pirate Waters, up to the fleet’s cap. With the Current prevents all of this rise on the first round of each leg. Raids begin at Sails Sighted. At Blockade, one port on the next chart closes if possible. The assessor’s port stays open. At Lord of the Red Sails, the Lord attacks at Settlement. ${RED_SAILS_STAGE_HELP.lord.en} The Red Sails fall by 3 before each new leg and when the Warship drives off the Lord. A Hunt lowers them by 2 for 15 Gold once a round, a bounty by 1 for 10 Gold per captain at the leg’s start, and a Broadside by 4. The Treasury pays for Hunts and bounties. The level never drops below 0.`,
      zh: `赤帆每回合升 1 级，船队分散到至少三个港口时再升 1 级，每有一艘船停在海盗水域也升 1 级，最高升至船队上限。习得「顺流而行」后，每个航段第一回合赤帆不升。到了帆影出没，海盗开始袭扰。达到封锁港口后，若下回合海图上有可封锁的港口，则关闭一处，考核港口除外。到了赤帆首领，首领会在结算时现身。${RED_SAILS_STAGE_HELP.lord.zh} 进入下一航段前、战船击退首领时，赤帆各降 3 级。战船每回合可出海猎杀一次，金库支付 15 金币，赤帆降 2 级。每次悬赏按本段开始时的船长人数由金库每人支付 10 金币，赤帆降 1 级。火炮齐发降 4 级。赤帆最低降至 0 级。`,
    },
  },
  {
    title: { en: "Grand Commissions", zh: "大宗订单" },
    body: {
      en: "Each leg offers one or two Grand Commissions, asking three units per captain from the open Trade Lines. The Loom opens first, the Kiln in leg two and the Southern Seas in leg three. Any sailing captain can deliver goods during Trade Transaction. Completing a commission earns one Fleet Honor and pays the Treasury 130% of the goods' base value, multiplied by 1.10 while a Merchantman sails and 1.15 with North and South. Round down once at the end. Unfinished commissions expire at the end of the leg. After Tribute, the Treasury refunds deliveries at base price in crew order while funds last. Captains who leave the harbor forfeit their refunds.",
      zh: "每个航段有一到两份大宗订单，按每位船长三件货物，从已开放的商路中挑选。第一航段有织造，第二航段添上窑火，第三航段再添南洋。在航船长都可以在交易阶段分批交付。交齐后，船队得到一点船队荣誉，金库收到货物底价的 130%，贸易商船在航时再乘以 1.10，习得「货通南北」后再乘以 1.15，最后统一向下取整。未完成的订单在航段结束时到期。缴纳贡金后，金库按加入顺序以底价退款，退完为止。离开港口的船长不再收到退款。",
    },
  },
  {
    title: { en: "Fleet Talents and the Council", zh: "船队天赋与船队会议" },
    body: {
      en: "Each Assessment passed before the final earns 2 Fleet Honor, or 1 under Dimmed Honor. Each completed Grand Commission earns 1 more. The Council meets at the start of each leg after the first, once on Fair Winds and twice on Open Waters or Monsoon Season. Each Council buys at most one Talent. Steps in a branch cost 1, 2, 3 and 4 Honor in order. Current voyages cannot reach steps 3 or 4. The most votes win at Set Sail. Among tied choices, the Flagship’s vote takes priority, then the host’s, then the earliest sailing captain’s.",
      zh: "最终考核前，每次通过考核获得 2 点船队荣誉，挂上「荣誉难得」时获得 1 点。每完成一份大宗订单再得 1 点。第 2 航段起，每段开始时召开一次会议，风平浪静共 1 次，碧波远航和惊涛骇浪共 2 次。每次会议最多买下一项天赋。每个分支按顺序花费 1、2、3、4 点荣誉，目前的航程无法达到第 3、4 级。启航时票数最多者胜出。若平票，在投给并列选项的在航船长中，依次以领航旗舰、房主、最早加入者的投票为准。",
    },
  },
  {
    title: {
      en: "Fleet Tidings and the Imperial Audience",
      zh: "船队见闻与进宫面圣",
    },
    body: {
      en: "On Open Waters and Monsoon Season one Tiding reaches the fleet each leg, drawn when the leg opens. The fleet votes on how to answer while the Sea Chart of the leg's opening round is open, and the most votes win at Set Sail. The same tie rules apply as at the Council. Some answers ask one ship to volunteer, sitting out that round's Port Purchase for a reward. On Monsoon Season the last leg ends not with the Tribute alone but with the Imperial Audience: the Emperor asks for the Tribute, a Levy of two goods from the Trade Lines the voyage has opened, one unit per captain of each, and a Feat that leaves 20 Gold per captain in the Treasury after the Tribute. Pass all three and the fleet earns its triumph; fail any one and it is impounded.",
      zh: "碧波远航和惊涛骇浪的每个航段，都会有一则船队见闻，在航段开始时抽定。船队在第一回合的海图上投票决定如何应对，启航时票数最多者胜出，平票时按船队会议的规则定夺。有些选择需要一艘船自愿出力，这艘船本回合不进港进货，换来一份回报。惊涛骇浪的最后一个航段，除了贡金还要进宫面圣：皇上要船队交贡金、备征课、立功业。征课是从已开放的商路里挑两种货物，每种每位船长各一件；功业是缴完贡金之后，金库还要留下每位船长 20 金币。三样都做到，船队凯旋；缺一样，整支船队被扣押。",
    },
  },
  {
    title: { en: "Fleet Ensigns", zh: "船旗" },
    body: {
      en: "Before the voyage the host may set one Ensign, a hardship for the whole fleet. Ensigns stack: every lower one still applies, and each adds 10% to the Renown every captain earns. Winning a Fleet Triumph under an Ensign opens the next one on that difficulty tier. Jade Seals still apply and grant bonus Renown, but their ladder advances only outside Fleet voyages. Rising Gale starts the Red Sails at 2; Pressing Decree raises Fleet Tribute by 15% before adding arrears; Scarce Mercy takes a Pardon away and leaves Fair Winds with 2; Empty Coffers stops Treasury interest and makes Rescues cost twenty percent more; Red Sky brings every Red Sails stage one level earlier; Thin Purses starts every captain 20 Gold lighter; Dimmed Honor takes 1 Fleet Honor off each pass before the final; and Wrath of the Red Sails raises the cap to 10 and lets the Lord target up to two ships, richest first. A Warship at the target's port ends the attack.",
      zh: "启航之前，房主可以为整支船队设定一面船旗，作为额外的难处。船旗逐级叠加：下面的船旗一并生效，每面都让每位船长多得一成名望。在某一面船旗下赢得同舟凯旋，就能在同一海域挂上下一面。玉印规则和名望加成仍然生效，但只有在同舟航程之外才能解锁下一枚玉印。风急浪高让赤帆开局就是 2 级；朝廷加码让船队本段贡金提高一成半，再加上欠款；宽限难求少一次宽限，风平浪静也只剩 2 次；金库空虚让金库不再生息，救援费用提高两成；赤帆压境让赤帆的每个阶段提前一级；盘缠不足让每位船长起始少 20 金币；挂上荣誉难得后，最终考核前每次通过考核少得 1 点船队荣誉；赤帆震怒把赤帆上限提到 10 级，首领从最富的船开始，最多袭击两艘船。目标同港的护航战船会击退首领，终止袭击。",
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
      zh: "船长的钱袋付不起本回合的工钱和维护费时，只要所在海域还允许救援，船队金库就会补上差额：风平浪静只要金库付得起就能救，碧波远航每位船长每航段一次，惊涛骇浪每位船长整段航程一次。身上还有没用过的翠玉金蝉的船长，先靠金蝉渡过难关。否则这位船长就要靠港休整：船停到下一航段，在船坞环节带着 30 金币归队，船只模块、珍玩、货物和匠人都还在。最后一个航段靠港休整或已离队的船只不会归队。如果所有船同时靠港休整，船队就全船覆没了。",
    },
  },
];

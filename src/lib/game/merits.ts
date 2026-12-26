import { MERCHANT_RATINGS } from "./constants";
import { RENOWN_TITLES } from "./legacy";
import { DIFFICULTIES, type Difficulty } from "./difficulty";

const topRating = MERCHANT_RATINGS[0];
const topTitle = RENOWN_TITLES[RENOWN_TITLES.length - 1];
const openWaters = DIFFICULTIES.open_waters;
const monsoon = DIFFICULTIES.monsoon;

const EYE_OF_THE_STORM_REPUTATION = 200;

export type MeritId =
  | "first_voyage"
  | "first_crown"
  | "king_of_silk_road"
  | "renown_legend"
  | "iron_hull"
  | "century_club"
  | "open_water_captain"
  | "storm_sovereign"
  | "eye_of_the_storm"
  // Fleet merits are evaluated in fleet/merits.ts.
  | "one_boat"
  | "pillar_of_the_coffers"
  | "four_seas_trader"
  | "red_sails_struck"
  | "lifeline";

type MeritDef = {
  id: MeritId;
  name: string;
  desc: string;
  nameZh: string;
  descZh: string;
};

export const MERITS: MeritDef[] = [
  {
    id: "first_voyage",
    name: "First Landfall",
    desc: "Record your first voyage, whatever its outcome.",
    nameZh: "初次靠岸",
    descZh: "留下第一段航程记录，结局不限。",
  },
  {
    id: "first_crown",
    name: "Sea Master",
    desc: "Get crowned Sea Master for the first time.",
    nameZh: "海上霸主",
    descZh: "首次获封海上霸主。",
  },
  {
    id: "king_of_silk_road",
    name: topRating.label,
    desc: `End a single voyage with ${topRating.minScore}+ Reputation.`,
    nameZh: topRating.labelZh ?? topRating.label,
    descZh: `以 ${topRating.minScore} 点以上声望结束一段航程。`,
  },
  {
    id: "renown_legend",
    name: topTitle.title,
    desc: `Reach Renown Level ${topTitle.minLevel}.`,
    nameZh: topTitle.titleZh,
    descZh: `达到名望 ${topTitle.minLevel} 级。`,
  },
  {
    id: "iron_hull",
    name: "Iron Hull",
    desc: "Complete three voyages in a row without bankruptcy, loan default or impoundment.",
    nameZh: "铁骨船身",
    descZh: "连续完成三段航程，期间没有破产、借贷违约或船只被扣。",
  },
  {
    id: "century_club",
    name: "Century Club",
    desc: "Record ten voyages, whatever their outcomes.",
    nameZh: "十度扬帆",
    descZh: "留下十段航程记录，结局不限。",
  },
  {
    id: "open_water_captain",
    name: "Open Water Captain",
    desc: `Complete an ${openWaters.name} voyage without bankruptcy, loan default or impoundment.`,
    nameZh: "碧波船长",
    descZh: `完成一段${openWaters.nameZh ?? openWaters.name}航程，没有破产、借贷违约或船只被扣。`,
  },
  {
    id: "storm_sovereign",
    name: "Storm Sovereign",
    desc: `Get crowned Sea Master on a ${monsoon.name} voyage.`,
    nameZh: "风暴之主",
    descZh: `在${monsoon.nameZh ?? monsoon.name}航程中获封海上霸主。`,
  },
  {
    id: "eye_of_the_storm",
    name: "Eye of the Storm",
    desc: `Complete a ${monsoon.name} voyage with ${EYE_OF_THE_STORM_REPUTATION}+ Reputation and no bankruptcy, loan default or impoundment.`,
    nameZh: "风暴之眼",
    descZh: `以 ${EYE_OF_THE_STORM_REPUTATION} 点以上声望完成一段${monsoon.nameZh ?? monsoon.name}航程，且没有破产、借贷违约或船只被扣。`,
  },
  {
    id: "one_boat",
    name: "One Boat",
    desc: "Win a Fleet Triumph.",
    nameZh: "同舟共济",
    descZh: "赢得一次同舟凯旋。",
  },
  {
    id: "pillar_of_the_coffers",
    name: "Pillar of the Coffers",
    desc: "Deposit the most Gold into the Fleet Treasury in one voyage. Ties count.",
    nameZh: "慷慨解囊",
    descZh: "在一段航程中向船队金库存入最多的金币，并列第一也算。",
  },
  {
    id: "four_seas_trader",
    name: "Four Seas Trader",
    desc: "Deliver the most goods to Grand Commissions in one voyage. Ties count.",
    nameZh: "四海通商",
    descZh: "在一段航程中向大宗订单交付最多的货物，并列第一也算。",
  },
  {
    id: "red_sails_struck",
    name: "Red Sails Struck",
    desc: "Drive off the Lord of the Red Sails with a Warship.",
    nameZh: "击退赤帆",
    descZh: "用护航战船击退赤帆首领。",
  },
  {
    id: "lifeline",
    name: "Lifeline",
    desc: "Have your deposits help pay a fleetmate's Rescue.",
    nameZh: "雪中送炭",
    descZh: "用你存入金库的金币帮船友渡过一次救援。",
  },
];

export function meritById(id: string): MeritDef | undefined {
  return MERITS.find((m) => m.id === id);
}

type MeritEvalInput = {
  newVoyagesCompleted: number;
  crowned: boolean;
  priorSeaMasterCrowns: number;
  reputation: number;
  newRenownLevel: number;
  consecutiveSolventVoyages: number;
  difficulty: Difficulty;
  // The caller marks bankruptcies, defaults and impoundments as insolvent.
  bankrupt: boolean;
};

const IRON_HULL_STREAK = 3;
const CENTURY_CLUB_VOYAGES = 10;

export function renownMeritForLevel(level: number): MeritId | null {
  return level >= topTitle.minLevel ? "renown_legend" : null;
}

export function qualifyingMerits(input: MeritEvalInput): MeritId[] {
  const earned: MeritId[] = [];
  if (input.newVoyagesCompleted >= 1) earned.push("first_voyage");
  if (input.crowned || input.priorSeaMasterCrowns > 0)
    earned.push("first_crown");
  if (input.reputation >= topRating.minScore) earned.push("king_of_silk_road");
  const renownMerit = renownMeritForLevel(input.newRenownLevel);
  if (renownMerit) earned.push(renownMerit);
  if (input.consecutiveSolventVoyages >= IRON_HULL_STREAK)
    earned.push("iron_hull");
  if (input.newVoyagesCompleted >= CENTURY_CLUB_VOYAGES)
    earned.push("century_club");
  if (input.difficulty === "open_waters" && !input.bankrupt)
    earned.push("open_water_captain");
  if (input.difficulty === "monsoon" && input.crowned)
    earned.push("storm_sovereign");
  if (
    input.difficulty === "monsoon" &&
    !input.bankrupt &&
    input.reputation >= EYE_OF_THE_STORM_REPUTATION
  )
    earned.push("eye_of_the_storm");
  return earned;
}

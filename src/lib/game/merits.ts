// =====================================================================
// PortMasters 2: Jade Horizon: Captain's Merits
// One time, account wide achievement badges, a third strand of persistent
// progression alongside Renown (see legacy.ts) and Daily Check In (see
// checkin.ts). Pure functions only (no React, no Prisma), so both the
// client (the trophy row in CaptainLegacyCard) and the server (the voyage
// conclusion check in src/server/realtime/conclusion.ts, the only place a merit is
// ever granted) share the exact same rules for what counts.
//
// Unlike Renown XP and Check In rewards, a merit carries no gameplay
// power of its own, purely bragging rights, so this list can grow freely
// without ever touching the voyage economy.
// =====================================================================
import { MERCHANT_RATINGS } from "./constants";
import { RENOWN_TITLES } from "./legacy";
import { DIFFICULTIES, type Difficulty } from "./difficulty";

const topRating = MERCHANT_RATINGS[0];
const topTitle = RENOWN_TITLES[RENOWN_TITLES.length - 1];
const openWaters = DIFFICULTIES.open_waters;
const monsoon = DIFFICULTIES.monsoon;

// Reputation bar for the hardest tier's endurance badge. Deliberately below the
// top merchant rating (see MERCHANT_RATINGS), since surviving sixteen rounds of
// Monsoon at all is the achievement being recognized here, not out earning
// every other captain.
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
  // [FLEET 11] Merits won in a Fleet Voyage. They are evaluated by the
  // Fleet's own rules at the voyage's conclusion and ride in the same
  // CaptainMerit table as the rest, so the trophy case shows them without
  // a second list.
  | "one_boat"
  | "pillar_of_the_coffers"
  | "four_seas_trader"
  | "red_sails_struck"
  | "lifeline";

// No icon field here on purpose: this file stays framework agnostic (see
// the header), so the lucide-react icon for each id lives client side
// instead, in the MeritIcon component in src/components/portmasters/shared.tsx.
export type MeritDef = {
  id: MeritId;
  name: string;
  desc: string;
  // [BILINGUAL] The same badge in Chinese, read by the client screens.
  nameZh: string;
  descZh: string;
};

// minLevel/minScore below intentionally read from RENOWN_TITLES and
// MERCHANT_RATINGS rather than repeating the numbers, so a future tier
// added to either ladder can't silently leave this list one step behind.
export const MERITS: MeritDef[] = [
  {
    id: "first_voyage",
    name: "First Landfall",
    desc: "Complete your first voyage.",
    nameZh: "初次靠岸",
    descZh: "完成你的第一段航程。",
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
    desc: "Complete three voyages in a row without going bankrupt.",
    nameZh: "铁骨船身",
    descZh: "连续三段航程未以破产收场。",
  },
  {
    id: "century_club",
    name: "Century Club",
    desc: "Complete ten voyages.",
    nameZh: "十度扬帆",
    descZh: "完成十段航程。",
  },
  // Difficulty scoped. These are the only merits tied to a tier, and they are
  // what make choosing rougher waters worth something permanently, alongside
  // the Renown multiplier (see renownXpMultiplier in ./difficulty).
  {
    id: "open_water_captain",
    name: "Open Water Captain",
    desc: `Finish an ${openWaters.name} voyage without going bankrupt.`,
    nameZh: "碧波船长",
    descZh: `完成一段${openWaters.nameZh ?? openWaters.name}航程且未破产。`,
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
    desc: `Finish a ${monsoon.name} voyage with ${EYE_OF_THE_STORM_REPUTATION}+ Reputation.`,
    nameZh: "风眼",
    descZh: `以 ${EYE_OF_THE_STORM_REPUTATION} 点以上声望完成一段${monsoon.nameZh ?? monsoon.name}航程。`,
  },
  // [FLEET 11] The Fleet's five merits. Their names match FLEET_MERITS in
  // src/lib/game/fleet/names.ts; the Fleet rules decide who earns them.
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
    desc: "Deposit the most Gold into the Fleet Treasury in one voyage.",
    nameZh: "慷慨解囊",
    descZh: "在一趟航程中向船队金库存入最多的金币。",
  },
  {
    id: "four_seas_trader",
    name: "Four Seas Trader",
    desc: "Deliver the most goods to Grand Commissions in one voyage.",
    nameZh: "四海通商",
    descZh: "在一趟航程中向大宗订单交付最多的货物。",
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

// Everything the voyage conclusion check needs to decide which merits a
// captain qualifies for, gathered into one plain object so the rule set
// itself stays a pure function (see maybeConcludeVoyage in
// src/server/realtime/conclusion.ts for where each field comes from). All the
// "new" fields already include this voyage's own contribution, since the
// caller has usually just computed them anyway for Renown.
export type MeritEvalInput = {
  newVoyagesCompleted: number;
  crowned: boolean;
  priorSeaMasterCrowns: number;
  reputation: number;
  newRenownLevel: number;
  consecutiveSolventVoyages: number;
  // The tier this voyage was sailed on, and whether it ended in bankruptcy,
  // for the difficulty scoped merits below.
  difficulty: Difficulty;
  bankrupt: boolean;
};

const IRON_HULL_STREAK = 3;
const CENTURY_CLUB_VOYAGES = 10;

// Every merit this outcome currently qualifies for, not just the ones
// newly crossed this voyage. The caller diffs the result against
// whatever merit ids the account already has on file to find what's
// actually new, the same shape renownProgress and checkInStatus already
// use elsewhere: derive the full current status from plain state, let
// the caller work out the delta.
export function qualifyingMerits(input: MeritEvalInput): MeritId[] {
  const earned: MeritId[] = [];
  if (input.newVoyagesCompleted >= 1) earned.push("first_voyage");
  if (input.crowned || input.priorSeaMasterCrowns > 0)
    earned.push("first_crown");
  if (input.reputation >= topRating.minScore) earned.push("king_of_silk_road");
  if (input.newRenownLevel >= topTitle.minLevel) earned.push("renown_legend");
  if (input.consecutiveSolventVoyages >= IRON_HULL_STREAK)
    earned.push("iron_hull");
  if (input.newVoyagesCompleted >= CENTURY_CLUB_VOYAGES)
    earned.push("century_club");
  // Difficulty scoped. Judged on the voyage that just ended rather than on
  // history, since the account carries no record of which tier a past crown
  // was won on. That is fine: the caller only ever adds merits it doesn't
  // already have, so one qualifying voyage banks the badge permanently.
  if (input.difficulty === "open_waters" && !input.bankrupt)
    earned.push("open_water_captain");
  if (input.difficulty === "monsoon" && input.crowned)
    earned.push("storm_sovereign");
  // Finishing means surviving: a captain who went bankrupt on the way
  // ended their voyage early, whatever Reputation they had reached by then.
  if (
    input.difficulty === "monsoon" &&
    !input.bankrupt &&
    input.reputation >= EYE_OF_THE_STORM_REPUTATION
  )
    earned.push("eye_of_the_storm");
  return earned;
}

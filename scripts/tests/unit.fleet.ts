import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fleetStateNeeded } from "../../src/components/portmasters/fleet/useFleet";
import { CouncilPage } from "../../src/components/portmasters/fleet/FleetPages";
import { Bankruptcy } from "../../src/components/portmasters/game/phases/Bankruptcy";
import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { suite, test, assert, assertClose, summary, english } from "./harness";
import {
  BOONS,
  BURDENS,
  COMMODITIES,
  CURIOS,
  EDICTS,
  ITEM_NAMES_ZH,
  MODULES,
  ORIGINS,
  type OriginId,
  PRODUCT_PRICES,
  TRADE_LINES,
  WORKER_TYPES,
} from "../../src/lib/game/constants";
import {
  DIFFICULTIES,
  HORIZON_LEGS,
  horizonLegFor,
  pirateChanceFor,
  type Difficulty,
} from "../../src/lib/game/difficulty";
import {
  RENOWN_TITLES,
  parseStatsByDifficulty,
  recordVoyageInStats,
  renownPayout,
} from "../../src/lib/game/legacy";
import { MERITS } from "../../src/lib/game/merits";
import { localizeServerText } from "../../src/lib/i18n/serverText";
import { SEALS } from "../../src/lib/game/seals";
import {
  FLEET_ENDINGS,
  FLEET_ENSIGNS,
  FLEET_FORMATIONS,
  FLEET_MODE_NAME,
  FLEET_ROLES,
  FLEET_TALENT_BRANCHES,
  FLEET_TERMS,
  LAID_UP_RETURN_GOLD,
  RED_SAILS_STAGES,
  beginNextLeg,
  createFleetState,
  depositToTreasury,
  fleetEventText,
  fleetCaptainName,
  fleetPortName,
  pendingFleetEffects,
  fleetTier,
  fleetTributeDue,
  normalizeFleetState,
  rescueAvailable,
  rescueCaptain,
  settleFleetTribute,
  type FleetEvent,
  type FleetState,
  charterRefusal,
  chartedStartRefusal,
  FLEET_TOO_MANY_TO_SAIL,
  depositCap,
  fleetFlagOn,
  savedPurse,
  FLEET_GUIDE,
  FLEET_ROLE_PASSIVE,
  FLEET_UI,
  applyFleetDeposit,
  applyFleetDebits,
  captainCountText,
  fleetRefusalText,
  fleetColon,
  fleetText,
  rescuePolicyText,
  alignFleetAssessments,
  fleetAlignmentNeeded,
  fleetFallbackShare,
  fleetLegForRound,
  fleetShare,
  fleetVerdictFor,
  rememberFleetVerdict,
  rememberFleetVerdicts,
  withFleetVerdict,
  applyFleetRejoin,
  applyLaidUpAssessment,
  pendingLaidUpAssessment,
  holdsJadeCicada,
  laidUpNoticeText,
  planFleetSettlement,
  settlementBills,
  settlementShortfall,
  type FleetAdvance,
  type FleetLegVerdict,
  FORMATION_WIDE_PORTS,
  applyFleetFormation,
  fleetFormationMissing,
  fleetFormationSeed,
  formationText,
  formationView,
  isChartPort,
  normalizeFleetFormation,
  planFleetFormation,
  rememberFleetAdvance,
  rememberFleetFormation,
  savedCourse,
  withFleetAdvance,
  withFleetFormation,
  type FleetFormation,
  FLEET_ORDER_IDS,
  FLEET_ORDER_HELP,
  FLEET_ROLE_ORDER,
  claimFleetRole,
  fleetHasSailingRole,
  fleetRoleEffects,
  fleetRoleNeeded,
  applyFleetRoleEffects,
  shoalsOrderKey,
  normalizeFleetRoleMap,
  normalizeFleetRoster,
  placeFleetOrder,
  rescueCost,
  FLEET_MERCHANT_LOT,
  FLEET_MARKET_ORDER_LOTS,
  FLEET_WARSHIP_ESCORT_SCALE,
  FLEET_BROADSIDE_CUT,
  FLEET_QUARTERMASTER_INTEREST_SHARE,
  type FleetRoleEffects,
  type FleetRoleId,
  RED_SAILS_RAID_FROM,
  RED_SAILS_BLOCKADE_FROM,
  RED_SAILS_LORD_FROM,
  RED_SAILS_LEG_DROP,
  RED_SAILS_HUNT_COST,
  RED_SAILS_HUNT_CUT,
  RED_SAILS_BOUNTY_PER_CAPTAIN,
  RED_SAILS_BOUNTY_CUT,
  RED_SAILS_LORD_CUT,
  RED_SAILS_LORD_SHARE,
  RED_SAILS_STAGE_HELP,
  applyFleetRedSailsEffects,
  applyFleetTheft,
  blockadePortFor,
  bountyRedSails,
  captainsThisLeg,
  fleetRedSailsEffects,
  fleetRedSailsNeeded,
  huntRedSails,
  lowerRedSails,
  pirateWatersShips,
  raiseRedSails,
  redSailsStage,
  redSailsStageId,
  reportEscortCover,
  resolveRedSailsLord,
  COMMISSION_HONOR,
  COMMISSION_LINES,
  COMMISSION_LINE_GOODS,
  COMMISSION_MERCHANT_BONUS,
  COMMISSION_REWARD_SCALE,
  COMMISSION_UNITS_PER_CAPTAIN,
  FLEET_HONOR_PER_ASSESSMENT,
  applyFleetDelivery,
  commissionBasePrice,
  commissionDelivered,
  commissionLinesForLeg,
  commissionRemaining,
  commissionReward,
  deliverCommission,
  expireFleetCommissions,
  fleetCommissionName,
  fleetItemName,
  makeFleetCommissions,
  normalizeFleetCommission,
  savedItemCount,
  startFleetCommissions,
  FLEET_TALENT_BRANCH_IDS,
  FLEET_TALENT_COSTS,
  FLEET_TALENT_COMMISSION_SCALE,
  FLEET_TALENT_EDICT_SCALE,
  FLEET_TALENT_EXTRA_LOTS,
  FLEET_TALENT_EXTRA_PARDON,
  FLEET_TALENT_FORMATION_CUT,
  FLEET_TALENT_FREIGHT_FLOOR,
  FLEET_TALENT_HELP,
  FLEET_TALENT_IDS,
  FLEET_TALENT_MAX_LEVEL,
  FLEET_TALENT_TRIBUTE_SCALE,
  FLEET_TALENT_VAT_SCALE,
  applyFleetTalentEffects,
  availableTalents,
  buyFleetTalent,
  councilWinner,
  fleetCouncilsLeft,
  fleetLegStartRound,
  fleetTalentEffects,
  fleetTalentNeeded,
  hasFleetTalent,
  isFleetTalentId,
  nextTalentFor,
  normalizeFleetTalents,
  normalizeFleetVotes,
  pardonsLeft,
  resolveFleetCouncil,
  talentBranch,
  talentCost,
  talentId,
  talentLevel,
  talentName,
  talentPurchasable,
  voteForTalent,
  type FleetTalentEffects,
  fleetDesk,
  type FleetDesk,
  FLEET_TIDING_IDS,
  FLEET_TIDINGS,
  applyFleetTidingEffects,
  fleetTidingEffects,
  fleetTidingNeeded,
  isFleetTidingOptionId,
  makeFleetTiding,
  normalizeFleetTiding,
  resolveFleetTiding,
  startFleetTidings,
  tidingAsksVolunteer,
  tidingOutcome,
  tidingWinner,
  voteForTiding,
  volunteerForTiding,
  type FleetTiding,
  AUDIENCE_FEAT_PER_CAPTAIN,
  AUDIENCE_LEVY_GOODS,
  AUDIENCE_LEVY_PER_CAPTAIN,
  audienceFeatBalance,
  audienceLevyDelivered,
  audienceLevyDone,
  audienceLevyRemaining,
  deliverLevy,
  evaluateFleetAudience,
  makeFleetAudience,
  normalizeFleetAudience,
  startFleetAudience,
  FLEET_ALMANAC_GROUPS,
  FLEET_ALMANAC_PAGES,
  FLEET_ENSIGN_RULES,
  FLEET_MERIT_IDS,
  FLEET_ROLE_IDS,
  FLEET_TRIUMPH_REPUTATION,
  MAX_FLEET_ENSIGN,
  applyFleetEnsignEffects,
  ensignDemandScale,
  ensignHonorPenalty,
  ensignLordStrikes,
  ensignNoTreasuryInterest,
  ensignPardonTotal,
  ensignRedSailsCap,
  ensignRedSailsStart,
  ensignRenownMultiplier,
  ensignRescueScale,
  ensignStageShift,
  ensignStartingGoldPenalty,
  FLEET_LOG_LIMIT,
  fleetDeliveredBy,
  fleetEnsignEffects,
  fleetEnsignName,
  fleetEnsignNeeded,
  fleetEnsignRule,
  fleetEnsignRoman,
  fleetEnsignsUnlockedFor,
  fleetMeritsFor,
  highestFleetEnsignFor,
  isFleetEnsignLevel,
  layUpCaptain,
  normalizeFleetEnsign,
  rememberFleetEvents,
} from "../../src/lib/game/fleet";
import {
  fleetClosedPort,
  fleetEdictScale,
  fleetEscortCoversPort,
  fleetEscortScale,
  fleetExtraCargoLots,
  fleetFormationCut,
  fleetFreeBoonReroll,
  fleetFreightFloor,
  fleetRaidWard,
  fleetRaidsAllowed,
  fleetRoleHook,
  fleetSpreadWide,
  fleetTalentHook,
  fleetTidingsHook,
  fleetSkipPurchase,
  fleetVatScale,
  sailingTogether,
} from "../../src/lib/game/engine/core";
import {
  FORMATION_RAID_CUT,
  FORMATION_RAID_FLOOR,
} from "../../src/lib/game/engine/pirates";
import {
  createInitialGameState,
  type GameState,
} from "../../src/lib/game/types";
import {
  activeEdict,
  assessorPortForLeg,
  beginVoyage,
  boonRerollCost,
  calcTransportCost,
  calcVAT,
  chartNewPortsForLeg,
  chartOptions,
  chartPortsForLeg,
  completePhase1,
  ensureChart,
  escortCost,
  explainTransportCost,
  finishSettlement,
  hireWorker,
  minFreight,
  pendingTerms,
  raidChance,
  receiveBackingOutcome,
  receiveRepayment,
  resolvePirateAttack,
  startBoonDrafting,
  startPhase1,
  swapBoonChoices,
} from "../../src/lib/game/engine";
import { createRng } from "../../src/lib/game/rng";

// Ordered, deep equality for the plain data Fleet rules return (event lists,
// stored state). The shared assertEqual compares by reference, and
// assertArrayEqual ignores order, which would hide a misordered event list.
function assertSame<T>(actual: T, expected: T, msg: string) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg}: expected ${b}, got ${a}`);
}

const TIERS: Difficulty[] = ["fair_winds", "open_waters", "monsoon"];

function fleet(difficulty: Difficulty, captains = 2): FleetState {
  const made = createFleetState(
    difficulty,
    Array.from({ length: captains }, (_, i) => ({
      userId: `c${i + 1}`,
      name: `Captain ${i + 1}`,
    })),
  );
  assert(made.ok, "a valid fleet is created");
  return made.value;
}

function fund(state: FleetState, gold: number) {
  const result = depositToTreasury(state, "c1", gold, gold);
  assert(result.ok, "the deposit is accepted");
}

suite("Fleet tiers");

test("tiers read the Horizon and difficulty tables and add only Fleet's own rules", () => {
  for (const d of TIERS) {
    const t = fleetTier(d);
    assertSame(t.legs, HORIZON_LEGS[d].legs, `${d} legs`);
    assertSame(t.tributePerCaptain, HORIZON_LEGS[d].tribute, `${d} Tribute`);
    assertSame(t.startingGold, DIFFICULTIES[d].startingGold, `${d} Gold`);
    assertSame(t.maintenance, DIFFICULTIES[d].maintenance, `${d} upkeep`);
    assertSame(
      t.renownMultiplier,
      DIFFICULTIES[d].renownXpMultiplier,
      `${d} Renown`,
    );
  }
  const [fw, ow, ms] = TIERS.map(fleetTier);
  assertSame(
    [fw.pardons, ow.pardons, ms.pardons],
    ["unlimited", 1, 0],
    "Pardons",
  );
  assertSame(
    [fw.rescues.per, ow.rescues.per, ms.rescues.per],
    ["unlimited", "leg", "voyage"],
    "Rescues",
  );
  assertSame(
    [fw.redSailsCap, ow.redSailsCap, ms.redSailsCap],
    [5, 8, 10],
    "Red Sails caps",
  );
  assertSame(
    [fw.commissionsPerLeg, ow.commissionsPerLeg, ms.commissionsPerLeg],
    [1, 1, 2],
    "Commissions",
  );
  assertSame(
    [fw.fleetTidings, ow.fleetTidings, ms.fleetTidings],
    [false, true, true],
    "Fleet Tidings",
  );
  assertSame(
    ms.finalTest,
    "imperial_audience",
    "Monsoon ends in the Imperial Audience",
  );
});

suite("Fleet Treasury and Tribute");

test("a fleet needs two to four distinct captains", () => {
  const crew = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ userId: `u${i}`, name: `N${i}` }));
  const reason = (r: ReturnType<typeof createFleetState>) =>
    r.ok ? "ok" : r.reason;
  assertSame(
    reason(createFleetState("open_waters", crew(1))),
    "too_few_captains",
    "one captain",
  );
  assertSame(
    reason(createFleetState("open_waters", crew(5))),
    "too_many_captains",
    "five captains",
  );
  assertSame(
    reason(
      createFleetState("open_waters", [
        { userId: "a", name: "A" },
        { userId: "a", name: "B" },
      ]),
    ),
    "duplicate_captain",
    "the same captain twice",
  );
  assertSame(
    reason(createFleetState("open_waters", crew(4))),
    "ok",
    "four captains",
  );
});

test("deposits move only whole, affordable Gold from a sailing captain", () => {
  const s = fleet("open_waters");
  const reason = (r: ReturnType<typeof depositToTreasury>) =>
    r.ok ? "ok" : r.reason;
  assertSame(
    reason(depositToTreasury(s, "c1", 0, 50)),
    "invalid_amount",
    "nothing",
  );
  assertSame(
    reason(depositToTreasury(s, "c1", 2.5, 50)),
    "invalid_amount",
    "a fraction",
  );
  assertSame(
    reason(depositToTreasury(s, "c1", 60, 50)),
    "not_enough_gold",
    "more than the purse",
  );
  assertSame(
    reason(depositToTreasury(s, "zz", 10, 50)),
    "unknown_captain",
    "a stranger",
  );
  assertSame(
    reason(depositToTreasury(s, "c1", 30, 50)),
    "ok",
    "a valid deposit",
  );
  assertSame(s.treasury, 30, "the Treasury holds it");
  assertSame(s.captains[0].deposited, 30, "the captain's deposits are counted");
  rescueCaptain(s, "c2", 999);
  assertSame(
    reason(depositToTreasury(s, "c2", 10, 50)),
    "captain_laid_up",
    "a laid up captain",
  );
});

test("the Tribute is the per captain figure times the fleet at the leg's start", () => {
  const s = fleet("open_waters", 3);
  assertSame(fleetTributeDue(s), 70 * 3, "three captains on the first leg");
  rescueCaptain(s, "c3", 999);
  assertSame(
    fleetTributeDue(s),
    70 * 3,
    "a captain laid up mid leg does not lower it",
  );
});

test("a paid Tribute leaves the rest in the Treasury, and the final one is a triumph", () => {
  const s = fleet("fair_winds");
  fund(s, 100);
  assertSame(
    settleFleetTribute(s).map((e) => e.kind),
    ["tribute_paid"],
    "the first leg is paid",
  );
  assertSame(s.treasury, 100 - 45 * 2, "the rest stays");
  beginNextLeg(s);
  fund(s, 240);
  assertSame(
    settleFleetTribute(s).map((e) => e.kind),
    ["tribute_paid", "triumph"],
    "the final leg is paid",
  );
  assertSame(s.outcome, "triumph", "Fleet Triumph");
});

test("Open Waters forgives one failure under Under Watch, then impounds", () => {
  const s = fleet("open_waters");
  const first = settleFleetTribute(s);
  assertSame(first[0].kind, "pardon_used", "the first failure is pardoned");
  assertSame(s.arrears, 140, "the whole Tribute is carried");
  beginNextLeg(s);
  assertSame(
    fleetTributeDue(s),
    Math.ceil(160 * 2 * 1.25) + 140,
    "Under Watch raises the next one, plus what was carried",
  );
  assertSame(
    settleFleetTribute(s).map((e) => e.kind),
    ["impounded"],
    "the second failure impounds",
  );
  assertSame(s.outcome, "impounded", "Impounded");
});

test("Fair Winds keeps its final leg ending under Scarce Mercy", () => {
  const made = createFleetState(
    "fair_winds",
    [
      { userId: "c1", name: "Captain 1" },
      { userId: "c2", name: "Captain 2" },
    ],
    undefined,
    3,
  );
  assert(made.ok, "a Fair Winds fleet under Scarce Mercy forms");
  if (!made.ok) return;
  const s = made.value;
  assertSame(
    pardonsLeft(s),
    2,
    "Scarce Mercy leaves Fair Winds with 2 Pardons",
  );
  beginNextLeg(s);
  assertSame(
    settleFleetTribute(s).map((e) => e.kind),
    ["voyage_complete"],
    "a final shortfall still ends without the Emperor's commendation",
  );
  assertSame(s.outcome, "completed", "Voyage Complete, not impounded");
});

test("Monsoon impounds on the first failure, and Fair Winds forgives every failure but the last", () => {
  const m = fleet("monsoon");
  assertSame(
    settleFleetTribute(m).map((e) => e.kind),
    ["impounded"],
    "Monsoon has no Pardon",
  );
  const f = fleet("fair_winds");
  assertSame(
    settleFleetTribute(f).map((e) => e.kind),
    ["pardon_used"],
    "Fair Winds pardons",
  );
  beginNextLeg(f);
  assertSame(
    settleFleetTribute(f).map((e) => e.kind),
    ["voyage_complete"],
    "the final failure ends the voyage",
  );
  assertSame(f.outcome, "completed", "Voyage Complete, not impounded");
});

suite("Rescue and Laid Up");

test("Fair Winds rescues whenever the Treasury can pay, then lays the captain up", () => {
  const s = fleet("fair_winds");
  fund(s, 50);
  const kinds = (r: ReturnType<typeof rescueCaptain>) =>
    r.ok ? r.value.map((e) => e.kind) : [r.reason];
  assertSame(kinds(rescueCaptain(s, "c2", 20)), ["rescued"], "first rescue");
  assertSame(
    kinds(rescueCaptain(s, "c2", 20)),
    ["rescued"],
    "second rescue in the same leg",
  );
  assertSame(s.treasury, 10, "both paid from the Treasury");
  const short = rescueCaptain(s, "c2", 20);
  assert(
    short.ok && short.value[0].kind === "laid_up",
    "too little left: laid up",
  );
  assert(
    short.ok &&
      short.value[0].kind === "laid_up" &&
      short.value[0].rejoinLeg === 2,
    "rejoins at leg 2",
  );
});

test("Open Waters rescues once per captain per leg, Monsoon once per voyage", () => {
  const ow = fleet("open_waters");
  fund(ow, 500);
  assert(rescueAvailable(ow, "c2"), "a Rescue is available");
  rescueCaptain(ow, "c2", 10);
  assertSame(rescueAvailable(ow, "c2"), false, "used for this leg");
  settleFleetTribute(ow);
  beginNextLeg(ow);
  assert(rescueAvailable(ow, "c2"), "restored at the next leg");

  const ms = fleet("monsoon");
  fund(ms, 500);
  rescueCaptain(ms, "c2", 10);
  settleFleetTribute(ms);
  beginNextLeg(ms);
  assertSame(
    rescueAvailable(ms, "c2"),
    false,
    "Monsoon allows one for the whole voyage",
  );
});

test("a laid up captain rejoins with Gold at the next leg; all laid up at once is lost at sea", () => {
  const s = fleet("open_waters", 3);
  rescueCaptain(s, "c3", 999);
  fund(s, 210);
  settleFleetTribute(s);
  const back = beginNextLeg(s);
  assertSame(
    back,
    [
      { kind: "rejoined", userId: "c3", gold: LAID_UP_RETURN_GOLD },
    ] as FleetEvent[],
    "rejoins with 30 Gold",
  );
  assertSame(s.captains[2].status, "sailing", "sailing again");
  s.leg = 3;
  const last = rescueCaptain(s, "c1", 999);
  assert(
    last.ok &&
      last.value[0].kind === "laid_up" &&
      last.value[0].rejoinLeg === null,
    "on the final leg there is no rejoining",
  );
  rescueCaptain(s, "c2", 999);
  const end = rescueCaptain(s, "c3", 999);
  assert(
    end.ok && end.value.some((e) => e.kind === "lost_at_sea"),
    "the last ship laid up loses the fleet",
  );
  assertSame(s.outcome, "lost_at_sea", "Lost at Sea");
});

suite("Stored fleet state");

test("a stored fleet state reads back unchanged, and damaged rows read as nothing", () => {
  const s = fleet("monsoon", 3);
  fund(s, 40);
  assertSame(
    normalizeFleetState(JSON.parse(JSON.stringify(s))),
    s,
    "round trip",
  );
  const broken = (patch: Record<string, unknown>) =>
    normalizeFleetState({ ...JSON.parse(JSON.stringify(s)), ...patch });
  assertSame(broken({ version: 2 }), null, "an unknown version");
  assertSame(broken({ treasury: -5 }), null, "a negative Treasury");
  assertSame(broken({ leg: 4 }), null, "a leg past the voyage");
  assertSame(
    broken({ captains: s.captains.slice(0, 1) }),
    null,
    "a fleet of one",
  );
  assertSame(
    broken({ captains: [s.captains[0], s.captains[0]] }),
    null,
    "the same captain twice",
  );
  assertSame(broken({ outcome: "sunk" }), null, "an unknown ending");
  assertSame(normalizeFleetState("nonsense"), null, "not an object");
});

suite("Fleet text and names");

test("every event reads in English and in Chinese, with no English left in Chinese", () => {
  const events: FleetEvent[] = [
    { kind: "deposit", userId: "c1", amount: 30, treasury: 80 },
    { kind: "tribute_paid", amount: 140, treasury: 10 },
    { kind: "pardon_used", due: 140, treasury: 20, pardonsLeft: 0 },
    { kind: "pardon_used", due: 140, treasury: 20, pardonsLeft: "unlimited" },
    { kind: "impounded", due: 400, treasury: 50 },
    { kind: "voyage_complete", due: 240, treasury: 30 },
    { kind: "triumph" },
    { kind: "rescued", userId: "c2", amount: 15, cost: 15, treasury: 25 },
    { kind: "rescued", userId: "c2", amount: 15, cost: 12, treasury: 25 },
    { kind: "laid_up", userId: "c2", rejoinLeg: 2 },
    { kind: "laid_up", userId: "c2", rejoinLeg: null },
    { kind: "rejoined", userId: "c2", gold: 30 },
    { kind: "lost_at_sea" },
    {
      kind: "sail_together",
      userIds: ["c1", "c2"],
      port: "Quanzhou Port",
    },
    { kind: "rendezvous", port: "Quanzhou Port", ships: 2 },
    { kind: "spread_wide", ports: 3 },
    { kind: "spread_out" },
  ];
  for (const e of events) {
    const en = fleetEventText(e, "en", () => "Captain Lin");
    const zh = fleetEventText(e, "zh", () => "林舟");
    assert(en.length > 0 && /[A-Za-z]/.test(en), `${e.kind} has English text`);
    assert(
      !/[A-Za-z]/.test(zh),
      `${e.kind} Chinese text has no English: ${zh}`,
    );
  }
  const left = (n: number) =>
    fleetEventText(
      { kind: "pardon_used", due: 1, treasury: 0, pardonsLeft: n },
      "en",
      () => "",
    );
  assert(left(1).endsWith("1 Pardon is left."), "one Pardon, singular");
  assert(left(2).endsWith("2 Pardons are left."), "two Pardons, plural");
});

test("the Empty Coffers Rescue log distinguishes the Treasury cost from the captain's credit", () => {
  const s = fleet("open_waters");
  s.ensign = 4;
  fund(s, 30);
  const rescue = rescueCaptain(s, "c2", 10);
  assert(rescue.ok, "Rescue allowed");
  const event = rescue.value[0];
  assertSame(
    event,
    { kind: "rescued", userId: "c2", amount: 10, cost: 12, treasury: 18 },
    "Empty Coffers adds 20% to the cost only",
  );
  for (const locale of ["en", "zh"] as const) {
    const line = fleetEventText(event, locale, () =>
      locale === "en" ? "Lin" : "林",
    );
    assert(
      line.includes("10") && line.includes("12") && line.includes("18"),
      line,
    );
    assert(line.includes(locale === "en" ? "Empty Coffers" : "金库空虚"), line);
  }
});

test("Fleet names keep the Chinese standard and never repeat a name already in the game", () => {
  const len = (s: string) => [...s].length;
  for (const t of Object.values(FLEET_TERMS))
    assert(
      len(t.zh) === 2 || len(t.zh) === 4,
      `system ${t.en} is two or four characters: ${t.zh}`,
    );
  const items = [
    FLEET_MODE_NAME,
    ...Object.values(FLEET_FORMATIONS),
    ...Object.values(FLEET_ROLES),
    ...Object.values(FLEET_ROLES).map((r) => r.order),
    ...RED_SAILS_STAGES,
    ...Object.values(FLEET_TALENT_BRANCHES).flatMap((b) => b.talents),
    ...FLEET_ENSIGNS,
    ...Object.values(FLEET_ENDINGS),
    ...FLEET_MERIT_IDS.map((id) => {
      const merit = MERITS.find((m) => m.id === id)!;
      return { en: merit.name, zh: merit.nameZh };
    }),
  ];
  for (const n of items)
    assert(len(n.zh) === 4, `named item ${n.en} is four characters: ${n.zh}`);
  for (const b of Object.values(FLEET_TALENT_BRANCHES))
    assert(len(b.zh) === 2, `talent branch ${b.en} is two characters: ${b.zh}`);
  const fleetZh = [...Object.values(FLEET_TERMS), ...items].map((n) => n.zh);
  const fleetEn = [...Object.values(FLEET_TERMS), ...items].map((n) => n.en);
  assertSame(
    new Set(fleetZh).size,
    fleetZh.length,
    "no Chinese name repeats within Fleet",
  );
  assertSame(
    new Set(fleetEn).size,
    fleetEn.length,
    "no English name repeats within Fleet",
  );
  const existing = new Set<string>([
    ...[BOONS, MODULES, CURIOS, EDICTS, BURDENS, ORIGINS, TRADE_LINES].flatMap(
      (list) =>
        (list as readonly { nameZh?: string }[]).map((x) => x.nameZh ?? ""),
    ),
    ...SEALS.map((s) => s.nameZh ?? ""),
    ...RENOWN_TITLES.map((t) => t.titleZh),
    // The Fleet merits are deliberately named in MERITS too, so they are
    // not names that predate the mode.
    ...MERITS.filter(
      (m) => !(FLEET_MERIT_IDS as readonly string[]).includes(m.id),
    ).map((m) => m.nameZh),
    ...WORKER_TYPES.map((w) => (w as { labelZh?: string }).labelZh ?? ""),
  ]);
  for (const zh of fleetZh)
    assert(!existing.has(zh), `${zh} is not already a name in the game`);
});

suite("Fleet server decisions");

test("Fleet stays off unless FLEET_ENABLED is 1 or true", () => {
  assertSame(
    [undefined, "", "0", "false", "yes", "TRUE"].map(fleetFlagOn),
    [false, false, false, false, false, false],
    "anything else leaves Fleet off",
  );
  assertSame(["1", "true"].map(fleetFlagOn), [true, true], "switched on");
});

test("only the host charters, before the voyage, a shared Horizon harbor on the shared chart", () => {
  const room = {
    hostId: "h",
    started: false,
    mode: "horizon",
    solo: false,
    dailyKey: null,
    sharedChart: true,
  };
  assertSame(
    charterRefusal(room, "h"),
    null,
    "the host of an open Horizon harbor",
  );
  assertSame(charterRefusal(room, "x"), "not_host", "another captain");
  assertSame(
    charterRefusal({ ...room, started: true }, "h"),
    "already_started",
    "after the voyage starts",
  );
  assertSame(
    charterRefusal({ ...room, mode: "classic" }, "h"),
    "not_horizon",
    "a Classic harbor",
  );
  assertSame(
    charterRefusal({ ...room, solo: true }, "h"),
    "solo_voyage",
    "a solo voyage",
  );
  assertSame(
    charterRefusal({ ...room, dailyKey: "2026-12-13" }, "h"),
    "daily_voyage",
    "a Daily Voyage",
  );
  assertSame(
    charterRefusal({ ...room, sharedChart: false }, "h"),
    "no_shared_chart",
    "a personal chart, where a Rendezvous could not meet",
  );
});

test("a chartered harbor with more than four captains cannot set sail", () => {
  assertSame(
    [2, 3, 4].map((n) => chartedStartRefusal(true, n)),
    [null, null, null],
    "two to four captains sail as a fleet",
  );
  assertSame(
    chartedStartRefusal(true, 5),
    FLEET_TOO_MANY_TO_SAIL,
    "a fifth captain keeps the fleet in harbor",
  );
  assertSame(
    chartedStartRefusal(false, 6),
    null,
    "a harbor that is not chartered keeps its own rules",
  );
  assertSame(
    localizeServerText(FLEET_TOO_MANY_TO_SAIL, "zh") !== FLEET_TOO_MANY_TO_SAIL,
    true,
    "the refusal reads in Chinese too",
  );
});

test("a deposit is capped by the purse the server last saved", () => {
  assertSame(savedPurse(JSON.stringify({ money: 80 })), 80, "a saved purse");
  assertSame(
    [savedPurse(null), savedPurse("not json"), savedPurse('{"money":"lots"}')],
    [null, null, null],
    "an unreadable save",
  );
  assertSame(depositCap(120, 80), 80, "never more than the saved purse");
  assertSame(depositCap(50, 80), 50, "the client's own purse when lower");
  assertSame(
    depositCap(70.9, null),
    0,
    "no credit without a stored purse to debit",
  );
  assertSame(depositCap(70.9, 80), 70, "whole Gold only");
  assertSame(
    [depositCap("x", 80), depositCap(-5, 80)],
    [0, 0],
    "a nonsense purse allows nothing",
  );
});

suite("Shared Assessment");

function captainSave(
  roomId: string,
  userId: string,
  difficulty: Difficulty = "open_waters",
  seal = 0,
): GameState {
  const seedBase = `${roomId}:${userId}`;
  const s = createInitialGameState(0, 21, 0, difficulty, {
    mode: "horizon",
    seedBase,
    seal,
  });
  beginVoyage(s, { seedBase }, []);
  return s;
}

// Puts a save at the Settlement of the given leg's Assessment round, with its
// raid already resolved, ready for finishSettlement.
function atSettlement(s: GameState, leg: number, money: number) {
  const a = s.assessments[leg - 1];
  s.currentRound = a.round;
  s.phase = 3;
  s.money = money;
  s.pirateAttackResolved = true;
  return a;
}

const verdict = (
  s: GameState,
  leg: number,
  result: FleetLegVerdict["result"],
  outcome: FleetAdvance["outcome"] = null,
): FleetAdvance => ({
  round: s.assessments[leg - 1].round,
  assessment: { leg, final: leg === s.assessments.length, result },
  rescues: {},
  laidUp: [],
  outcome,
});

// finishSettlement wrapped with a verdict, for the captain "me".
const settleWith = (v: FleetAdvance | undefined) =>
  withFleetVerdict(finishSettlement, v, "me");

test("the Fleet Tribute is every captain's share, and legs follow the Horizon Assessment rounds", () => {
  assertSame(
    fleetLegForRound("open_waters", 4),
    { leg: 1, final: false },
    "Open Waters leg 1",
  );
  assertSame(
    fleetLegForRound("open_waters", 12),
    { leg: 3, final: true },
    "Open Waters final",
  );
  assertSame(
    fleetLegForRound("monsoon", 6),
    { leg: 1, final: false },
    "Monsoon leg 1",
  );
  assertSame(
    fleetLegForRound("open_waters", 5),
    null,
    "not an Assessment round",
  );
  const s = fleet("open_waters");
  assertSame(fleetTributeDue(s, [70, 60]), 130, "the shares added together");
  s.arrears = 10;
  assertSame(fleetTributeDue(s, [70, 60]), 140, "plus anything carried");
  assertSame(
    fleetFallbackShare(s),
    70,
    "an unreadable save counts the plain share",
  );
  s.underWatch = true;
  assertSame(fleetFallbackShare(s), 88, "raised by the fleet's Under Watch");
  assertSame(
    fleetTributeDue(s),
    186,
    "two shares rounded up separately, then 10 Gold in arrears",
  );
});

test("the opening ledger follows the shared schedule instead of offering personal terms", () => {
  for (const [origin, expected] of [
    ["uncrowned_emperor", [70, 160, 280]],
    ["imperial_clerk", [60, 136, 238]],
    ["dragon_debtor", [120, 210, 330]],
  ] as const) {
    const s = createInitialGameState(0, 21, 0, "open_waters", {
      mode: "horizon",
      origin,
    });
    const logs: LogLine[] = [];
    beginVoyage(s, { seedBase: "R1:a" }, logs);
    alignFleetAssessments(s, "R1", logs);
    assert(
      !logs.some((l) => l.key === "assessments.termsLine"),
      "no personal terms",
    );
    assert(
      !logs.some((l) => l.key === "assessments.line"),
      "no personal bills",
    );
    const shares = logs.filter((l) => l.key === "assessments.fleetShare");
    assertSame(
      shares.map((l) => l.params.gold),
      [...expected],
      "all three adjusted shares",
    );
    for (const [i, line] of shares.entries()) {
      assert(
        renderLog(line, "en").includes(
          `The Treasury pays your ${expected[i]} Gold`,
        ),
        "the English ledger names the payer and full share",
      );
      assert(
        renderLog(line, "zh").includes(
          `金库支付你的贡金份额 ${expected[i]} 金币`,
        ),
        "the Chinese ledger names the payer and full share",
      );
    }
  }
});

test("each captain's own Assessments align to the fleet's: the same Tribute share and edict on every leg", () => {
  const a = captainSave("R1", "a");
  const b = captainSave("R1", "b");
  assert(fleetAlignmentNeeded(a, "R1"), "a fresh save needs aligning");
  alignFleetAssessments(a, "R1");
  alignFleetAssessments(b, "R1");
  const perCaptain = fleetTier("open_waters").tributePerCaptain;
  for (const s of [a, b])
    assertSame(
      s.assessments.map((x) => x.demand),
      perCaptain.map((gold) => ({ kind: "tribute" as const, gold })),
      "every leg is a Tribute of the share",
    );
  assertSame(
    a.assessments.map((x) => x.edict),
    b.assessments.map((x) => x.edict),
    "both captains face the same edicts",
  );
  assertSame(fleetAlignmentNeeded(a, "R1"), false, "nothing left to align");
  const settled = captainSave("R1", "c");
  settled.assessments[0].result = "passed";
  const before = JSON.stringify(settled.assessments[0]);
  alignFleetAssessments(settled, "R1");
  assertSame(
    JSON.stringify(settled.assessments[0]),
    before,
    "a settled Assessment is never rewritten",
  );
  const classic = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "classic",
  });
  assertSame(
    fleetAlignmentNeeded(classic, "R1"),
    false,
    "a Classic save is left alone",
  );
});

test("a captain's share runs through their own Assessment modifiers", () => {
  const s = captainSave("R2", "a");
  const round = s.assessments[0].round;
  assertSame(
    fleetShare(s, round),
    null,
    "an unaligned Assessment has no share",
  );
  alignFleetAssessments(s, "R2");
  assertSame(fleetShare(s, round), 70, "the plain share");
  s.origin = "imperial_clerk";
  assertSame(fleetShare(s, round), 60, "the Imperial Clerk asks 15% less");
  s.curios = ["imperial_writ"];
  assertSame(fleetShare(s, round), 48, "and the Imperial Writ 20% less again");
  const sealed = captainSave("R2", "b", "open_waters", 2);
  alignFleetAssessments(sealed, "R2");
  assertSame(
    fleetShare(sealed, sealed.assessments[0].round),
    81,
    "Seal II raises it 15%",
  );
});

test("a newly opened leg previews its Pardon and consumes old modifiers before clients catch up", () => {
  const s = captainSave("preview", "a");
  alignFleetAssessments(s, "preview");
  const prior = atSettlement(s, 1, 20);
  s.curios = ["imperial_writ"];
  s.burdens = ["owed_favor"];
  const old = JSON.stringify(s);
  const pardon = verdict(s, 1, "pardoned");
  assertSame(fleetShare(s, 8, [pardon]), 200, "160 raised by 25% only");
  assertSame(
    fleetShare(s, 8, [verdict(s, 1, "passed")]),
    160,
    "old effects expired",
  );
  assertSame(JSON.stringify(s), old, "preview leaves the save alone");
  prior.result = "failed";
  s.curiosSpent = ["imperial_writ"];
  s.currentRound = 5;
  s.burdens = [];
  assertSame(fleetShare(s, 8, [pardon]), 160, "a Temple may lift Under Watch");
});

test("a passed verdict settles the captain's own Assessment and offers a curio, whatever their own purse", () => {
  const s = captainSave("R3", "a");
  alignFleetAssessments(s, "R3");
  const a = atSettlement(s, 1, 20);
  s.curios = ["imperial_writ"];
  s.burdens = ["owed_favor"];
  const logs: LogLine[] = [];
  settleWith(verdict(s, 1, "passed"))(s, logs);
  assertSame(
    [s.gameOver, a.result, String(s.phase)],
    [false, "passed", "curio_draft"],
    "passed and offered a curio, though their own purse could not cover a share",
  );
  assert(
    !english(logs).some((l) => l.includes("· Shipyard ===")),
    "the Shipyard waits for the curio choice, as in Horizon",
  );
  assert(
    s.curiosSpent.includes("imperial_writ") &&
      !s.burdens.includes("owed_favor"),
    "the Writ is spent and Owed a Favor lifted",
  );
});

// A save born with one origin, aligned to its fleet.
function originSave(roomId: string, origin: OriginId): GameState {
  const seedBase = `${roomId}:${origin}`;
  const s = createInitialGameState(0, 21, 0, "open_waters", {
    mode: "horizon",
    seedBase,
    origin,
  });
  beginVoyage(s, { seedBase }, []);
  alignFleetAssessments(s, roomId);
  return s;
}

test("the later origins keep their rules under the fleet's one Tribute", () => {
  const share = (s: GameState) => fleetShare(s, s.assessments[0].round);
  assertSame(share(originSave("R9", "free_trader")), 70, "the plain share");
  assertSame(
    share(originSave("R9", "dragon_debtor")),
    120,
    "the Dragon King's 50 Gold joins the Debtor's",
  );
  assertSame(
    share(originSave("R9", "exiled_minister")),
    105,
    "the Minister's Burdens raise theirs",
  );
  const emperor = originSave("R9", "uncrowned_emperor");
  assertSame(share(emperor), 70, "the Emperor's is not raised");
  assert(
    pendingTerms(emperor) === undefined &&
      emperor.assessments.every((a) => a.terms === undefined),
    "since the fleet leaves no demand to choose",
  );
  emperor.currentRound = emperor.assessments[0].round;
  assertSame(activeEdict(emperor), null, "but still no Edict binds them");

  for (const result of ["passed", "pardoned"] as const) {
    const minister = originSave("R9", "exiled_minister");
    atSettlement(minister, 1, 200);
    settleWith(verdict(minister, 1, result))(minister, []);
    assertSame(minister.burdens.length, 3, `${result}: every Burden stays`);
  }

  const prince = originSave("R9", "fallen_prince");
  atSettlement(prince, 1, 200);
  settleWith(verdict(prince, 1, "passed"))(prince, []);
  assertSame(
    [String(prince.phase), prince.curioTribute, prince.curioChoices],
    ["curio_draft", true, prince.curios],
    "a pass asks the Prince for one of the four",
  );
  const pardoned = originSave("R9", "fallen_prince");
  atSettlement(pardoned, 1, 200);
  settleWith(verdict(pardoned, 1, "pardoned"))(pardoned, []);
  assertSame(
    [String(pardoned.phase), pardoned.curios.length],
    ["4", 4],
    "a pardon takes nothing",
  );
});

test("a pardon leaves Under Watch, a final failure impounds, and a final pass is commended", () => {
  const p = captainSave("R4", "a");
  alignFleetAssessments(p, "R4");
  const pa = atSettlement(p, 1, 200);
  const logs: LogLine[] = [];
  settleWith(verdict(p, 1, "pardoned"))(p, logs);
  assertSame(
    [pa.result, String(p.phase), p.burdens.includes("under_watch")],
    ["failed", "4", true],
    "pardoned: on to the Shipyard Under Watch",
  );
  const watch = english(logs).findIndex((l) =>
    l.includes("You sail on Under Watch"),
  );
  const header = english(logs).findIndex((l) => l.includes("· Shipyard ==="));
  assert(watch >= 0 && header > watch, "the ledger reads in Horizon's order");

  const f = captainSave("R4", "b");
  alignFleetAssessments(f, "R4");
  atSettlement(f, 3, 200);
  settleWith(verdict(f, 3, "failed", "impounded"))(f, []);
  assertSame([f.gameOver, f.outcome], [true, "impounded"], "impounded");

  const w = captainSave("R4", "c");
  alignFleetAssessments(w, "R4");
  atSettlement(w, 3, 200);
  const score = w.score;
  settleWith(verdict(w, 3, "passed", "triumph"))(w, []);
  assertSame(w.score, score + 25, "the Emperor's commendation");

  const c = captainSave("R4", "d", "fair_winds");
  alignFleetAssessments(c, "R4");
  atSettlement(c, 2, 200);
  const done: LogLine[] = [];
  settleWith(verdict(c, 2, "failed", "completed"))(c, done);
  assert(
    english(done).some((l) => l.includes("voyage still completes")) &&
      !c.gameOver,
    "Fair Winds completes without commendation",
  );
});

test("a captain's own bankruptcy stands, and no verdict means the transition is untouched", () => {
  const s = captainSave("R5", "a");
  alignFleetAssessments(s, "R5");
  atSettlement(s, 1, 0);
  settleWith(verdict(s, 1, "passed"))(s, []);
  assertSame(
    [s.gameOver, s.outcome],
    [true, "bankrupt"],
    "bankrupt, not offered a curio",
  );
  assert(
    withFleetVerdict(finishSettlement, undefined, "me") === finishSettlement,
    "no verdict, the same function",
  );
  const other = captainSave("R5", "b");
  alignFleetAssessments(other, "R5");
  const a = atSettlement(other, 1, 500);
  settleWith({
    ...verdict(other, 1, "failed", "impounded"),
    round: 99,
  })(other, []);
  assertSame(
    [a.result, other.gameOver],
    ["passed", false],
    "a verdict for another round is ignored, and the captain's own Assessment settles",
  );
});

test("verdicts are remembered per harbor, and a fresh list replaces the old", () => {
  const v4: FleetAdvance = {
    round: 4,
    assessment: { leg: 1, final: false, result: "passed" },
    rescues: {},
    laidUp: [],
    outcome: null,
  };
  const v8: FleetAdvance = {
    round: 6,
    assessment: null,
    rescues: { c2: 12 },
    laidUp: [],
    outcome: null,
  };
  rememberFleetVerdicts("RV", [v4]);
  rememberFleetVerdict("RV", v8);
  assertSame(
    [
      fleetVerdictFor("RV", 4),
      fleetVerdictFor("RV", 6),
      fleetVerdictFor("other", 4),
    ],
    [v4, v8, undefined],
    "known per harbor and round",
  );
  rememberFleetVerdicts("RV", []);
  assertSame(
    fleetVerdictFor("RV", 4),
    undefined,
    "a restarted voyage's empty list clears them",
  );
});

test("settled verdicts are stored with the fleet, and malformed ones are dropped", () => {
  const s = fleet("open_waters");
  s.settled.push({
    round: 4,
    assessment: { leg: 1, final: false, result: "passed" },
    rescues: { c2: 12 },
    laidUp: [],
    outcome: null,
  });
  assertSame(
    normalizeFleetState(JSON.parse(JSON.stringify(s))),
    s,
    "round trip",
  );
  const raw = JSON.parse(JSON.stringify(s));
  raw.settled.push(
    {
      round: 8,
      assessment: { leg: 2, final: "no", result: "passed" },
      rescues: {},
      laidUp: [],
      outcome: null,
    },
    {
      round: 6,
      assessment: null,
      rescues: { c1: -5 },
      laidUp: [],
      outcome: null,
    },
    { round: 8, result: "won" },
  );
  assertSame(
    normalizeFleetState(raw)?.settled.length,
    1,
    "malformed entries dropped",
  );
  delete raw.settled;
  assertSame(
    normalizeFleetState(raw)?.settled,
    [],
    "a row from before settled verdicts has none",
  );
});

suite("Fleet settlement");

test("private receipts catch up missed Gold and cargo once, even out of order", () => {
  const save = captainSave("receipt", "a");
  save.money = 100;
  save.inventory.Silk = 3;
  const first = { epoch: 0, sequence: 1, gold: 20, goods: {} };
  const last = { epoch: 0, sequence: 3, gold: 45, goods: { Silk: 2 } };
  applyFleetDebits(save, first);
  save.money += 7;
  applyFleetDebits(save, last);
  applyFleetDebits(save, last);
  applyFleetDebits(save, first);
  applyFleetDebits(save, { ...last, epoch: 1, sequence: 4, gold: 55 });
  assertSame([save.money, save.inventory.Silk], [62, 1], "only missing deltas");
  const before = JSON.stringify(save);
  applyFleetDebits(save, {
    ...last,
    sequence: 5,
    gold: 65,
    goods: { Silk: 4 },
  });
  applyFleetDebits(save, {
    ...last,
    sequence: 6,
    gold: 110,
    goods: { Silk: 3 },
  });
  assertSame(
    JSON.stringify(save),
    before,
    "a conflicting action cannot stamp a partial debit",
  );
});

// A fleet of the given captains, each with a stored save at round 2's
// Settlement holding the given purse (round 2 settles no Assessment).
function fleetWithSaves(difficulty: Difficulty, purses: number[], round = 2) {
  const s = fleet(difficulty, purses.length);
  const saves = new Map<string, GameState | null>();
  s.captains.forEach((c, i) => {
    const save = captainSave("RR", c.userId, difficulty);
    alignFleetAssessments(save, "RR");
    save.currentRound = round;
    save.phase = 3;
    save.money = purses[i];
    save.pirateAttackResolved = true;
    saves.set(c.userId, save);
  });
  return { s, saves };
}

test("an Assessment expires the Writ even if that round's bills lay up its owner", () => {
  for (const passed of [false, true]) {
    const { s, saves } = fleetWithSaves("open_waters", [0, 300], 12);
    s.leg = 3;
    s.captains[0].rescuesThisLeg = 1;
    if (passed) fund(s, 560);
    const g = saves.get("c1")!;
    g.curios = ["imperial_writ"];
    g.burdens = ["owed_favor"];
    const plan = planFleetSettlement(s, 12, saves, new Map())!;
    assertSame(s.outcome, passed ? "triumph" : "impounded", "fleet outcome");
    const logs: LogLine[] = [];
    const settle = withFleetVerdict(finishSettlement, plan.verdict, "c1");
    settle(g, logs);
    settle(g, logs);
    assertSame(
      [g.outcome, g.money, g.score, g.curioChoices],
      ["bankrupt", 0, 0, []],
      "no rejoin, reward or personal impoundment",
    );
    assertSame(
      [g.assessments[2].result, g.curiosSpent, g.burdens],
      [passed ? "passed" : "failed", ["imperial_writ"], []],
      "effects end with the demand",
    );
    assertSame(
      logs.filter((l) => l.key === "writ.spent").length,
      1,
      "one expiry",
    );
    // Earlier clients saved the verdict before noticing the ship was down.
    const legacy: GameState = {
      ...g,
      curiosSpent: [],
      burdens: ["owed_favor"],
    };
    applyLaidUpAssessment(legacy, s, "c1", []);
    assertSame(
      [legacy.curiosSpent, legacy.burdens],
      [["imperial_writ"], []],
      "legacy verdict",
    );
    assert(
      !pendingLaidUpAssessment(legacy, s, "c1"),
      "legacy repair is idempotent",
    );
  }
});

test("a ship laid up earlier catches up the terminal Assessment once across reload", () => {
  for (const minister of [false, true]) {
    const { s, saves } = fleetWithSaves("open_waters", [0, 300], 10);
    s.leg = 3;
    s.captains[0].rescuesThisLeg = 1;
    fund(s, 800);
    const g = saves.get("c1")!;
    g.curios = ["imperial_writ", "empty_gourd"];
    g.burdens = ["under_watch", "owed_favor", "ill_repute"];
    if (minister) g.origin = "exiled_minister";
    const plan = planFleetSettlement(s, 10, saves, new Map())!;
    withFleetVerdict(finishSettlement, plan.verdict, "c1")(g, []);
    assert(
      !pendingLaidUpAssessment(g, s, "c1"),
      "layup alone does not consume the Writ",
    );
    planFleetSettlement(s, 12, saves, new Map());
    const fleet = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
    const restored: GameState = JSON.parse(JSON.stringify(g));
    assertSame(
      fleet.outcome,
      "triumph",
      "another captain passed the final Assessment",
    );
    assert(
      !pendingLaidUpAssessment(restored, fleet, "c2"),
      "different captain",
    );
    assert(
      !pendingLaidUpAssessment({ ...restored, currentRound: 11 }, fleet, "c1"),
      "different layup round",
    );
    assert(
      !!pendingLaidUpAssessment(restored, fleet, "c1"),
      "missed verdict is available",
    );
    const logs: LogLine[] = [];
    applyLaidUpAssessment(restored, fleet, "c1", logs);
    assert(!pendingLaidUpAssessment(restored, fleet, "c1"), "no more writes");
    applyLaidUpAssessment(restored, fleet, "c1", logs);
    assertSame(
      [restored.assessments[2].result, restored.curiosSpent, restored.burdens],
      ["passed", ["imperial_writ"], minister ? g.burdens : ["ill_repute"]],
      "only expired effects",
    );
    assertSame(
      [
        restored.outcome,
        restored.currentRound,
        restored.score,
        restored.money,
        logs.length,
      ],
      ["bankrupt", 10, 0, 0, 1],
      "no reward, transfer or reopened voyage",
    );
  }
});

test("a captain's bills and shortfall are reckoned as their own settlement reckons them", () => {
  const save = captainSave("RB", "a");
  save.money = 100;
  save.phase = "worker_mgmt";
  hireWorker(save, "weaver", []);
  save.phase = 3;
  const bills = settlementBills(save);
  assertSame(bills, 8 + 18, "a Weaver's wage and Open Waters maintenance");
  save.money = 10;
  assertSame(settlementShortfall(save), bills - 10, "the shortfall");
  save.money = 500;
  assertSame(
    settlementShortfall(save),
    0,
    "no shortfall when the purse covers the bills",
  );
  assertSame(holdsJadeCicada(save), false, "no Cicada aboard");
  save.curios = ["jade_cicada"];
  assertSame(holdsJadeCicada(save), true, "an unspent Cicada aboard");
});

test("the Treasury rescues a short captain, capped by their own bills, and leaves a Cicada holder to it", () => {
  const { s, saves } = fleetWithSaves("open_waters", [5, 100]);
  saves.get("c1")!.pirateAttackResolved = false; // Report ahead of the save.
  fund(s, 50);
  const plan = planFleetSettlement(s, 2, saves, new Map([["c1", 999]]));
  assert(plan !== null, "the fleet acted");
  assertSame(
    plan.verdict.rescues,
    { c1: 18 },
    "a claim of 999 pays only the 18 Gold of bills",
  );
  assertSame(
    [plan.verdict.assessment, plan.verdict.laidUp, s.treasury],
    [null, [], 32],
    "no Assessment this round, nobody laid up",
  );
  const cicada = fleetWithSaves("open_waters", [0, 100]);
  fund(cicada.s, 50);
  cicada.saves.get("c1")!.curios = ["jade_cicada"];
  assertSame(
    planFleetSettlement(cicada.s, 2, cicada.saves, new Map()),
    null,
    "the Cicada saves its holder first; the fleet does nothing",
  );
  const fine = fleetWithSaves("open_waters", [100, 100]);
  assertSame(
    planFleetSettlement(fine.s, 2, fine.saves, new Map()),
    null,
    "a round with nothing to do sends nothing",
  );
  assertSame(fine.s.settled, [], "and records nothing");
});

test("a settled save wins over stale pre-raid reports and a replay keeps the original verdict", () => {
  for (const round of [2, 4, 8]) {
    const { s, saves } = fleetWithSaves("fair_winds", [0, 100], round);
    if (round === 8) s.leg = 2;
    fund(s, 400);
    const plan = planFleetSettlement(
      s,
      round,
      saves,
      new Map([
        ["c1", 0],
        ["c2", 15],
      ]),
    );
    assert(plan !== null, "the fleet acted");
    assertSame(plan.verdict.rescues, { c1: 15 }, "actual shortfall only");
    const restored = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
    const before = JSON.stringify(restored);
    const again = planFleetSettlement(restored, round, saves, new Map());
    assertSame(
      again,
      { verdict: plan.verdict, events: [] },
      "same verdict and no new events",
    );
    assertSame(JSON.stringify(restored), before, "no second Rescue or Tribute");
  }
});

test("a repeated settlement cannot debit the Treasury twice", () => {
  const { s, saves } = fleetWithSaves("fair_winds", [0, 100]);
  fund(s, 100);
  planFleetSettlement(s, 2, saves, new Map());
  planFleetSettlement(s, 2, saves, new Map());
  assertSame([s.treasury, s.settled.length], [85, 1], "one settlement");
});

test("all 4,752 simultaneous purse, Cicada and rescue budget combinations settle in crew order", () => {
  let checks = 0;
  for (const [tier, bill] of [
    ["fair_winds", 15],
    ["open_waters", 18],
    ["monsoon", 22],
  ] as const) {
    for (const size of [2, 3, 4]) {
      const template = fleetWithSaves(tier, Array(size).fill(0));
      for (let row = 0; row < 4 ** size; row++) {
        for (let budget = 0; budget <= size; budget++) {
          const { s, saves } = structuredClone(template);
          s.treasury = budget * bill;
          const down: string[] = [];
          const rescues: Record<string, number> = {};
          let remaining = budget;
          for (const [index, { userId }] of s.captains.entries()) {
            const save = saves.get(userId)!;
            const kind = Math.floor(row / 4 ** index) % 4;
            // Exact affordability, empty purse, fresh Cicada, spent Cicada.
            if (kind === 0) save.money = bill;
            if (kind >= 2) save.curios = ["jade_cicada"];
            if (kind === 3) save.curiosSpent = ["jade_cicada"];
            if (kind === 0 || kind === 2) continue;
            if (remaining > 0) {
              remaining--;
              rescues[userId] = bill;
            } else down.push(userId);
          }
          const plan = planFleetSettlement(s, 2, saves, new Map());
          const why = `${tier}, ${size} captains, row ${row}, budget ${budget}`;
          assertSame(
            [
              s.treasury,
              plan?.verdict.rescues ?? {},
              plan?.verdict.laidUp ?? [],
              s.outcome,
            ],
            [
              remaining * bill,
              rescues,
              down,
              down.length === size ? "lost_at_sea" : null,
            ],
            why,
          );
          for (const [userId, save] of saves) {
            assert(save !== null, why);
            withFleetVerdict(finishSettlement, plan?.verdict, userId)(save, []);
            assertSame(
              [save.gameOver, save.curiosSpent],
              [down.includes(userId), save.curios],
              why,
            );
            if (!save.gameOver) assertSame(save.money, 0, why);
          }
          checks++;
        }
      }
    }
  }
  assertSame(checks, 4752, "all crew permutations checked");
});

test("the Lord strikes after bills, before impoundment settles loans and reports final Gold", () => {
  for (const debt of [0, 78]) {
    const { s, saves } = fleetWithSaves("monsoon", [100, 99], 16);
    s.leg = 3;
    s.redSails = 10;
    const save = saves.get("c1")!;
    if (debt)
      save.debts.push({
        id: "d",
        amount: debt,
        counterpartyId: "c2",
        counterpartyName: "Mate",
      });
    const plan = planFleetSettlement(s, 16, saves, new Map());
    assertSame(
      plan?.verdict.thefts,
      [{ userId: "c1", amount: 39 }],
      "half after maintenance",
    );
    const logs: LogLine[] = [];
    withFleetVerdict(finishSettlement, plan?.verdict, "c1")(save, logs);
    const left = debt ? 0 : 39;
    assertSame(save.money, left, "ending purse");
    assertSame(
      logs.find((l) => l.key === "end.funds")?.params,
      { gold: left },
      "final summary",
    );
    if (debt)
      assertSame(
        save._pendingDebtSettlements?.[0].amount,
        39,
        "only the remaining purse",
      );
    assert(
      !logs.some((l) => l.key === "shipyard.header"),
      "no Shipyard after impoundment",
    );
  }
});

test("a laid-up captain sees a possible return only while another leg remains", () => {
  for (const round of [2, 10]) {
    const { s, saves } = fleetWithSaves("open_waters", [17, 100], round);
    s.leg = round === 2 ? 1 : 3;
    const game = saves.get("c1")!;
    const down = planFleetSettlement(s, round, saves, new Map());
    withFleetVerdict(finishSettlement, down?.verdict, "c1")(game, []);
    assertSame(game.fleetLayupPurse, 0, "empty purse still records a layup");
    const screen = (finished: boolean) =>
      renderToStaticMarkup(
        createElement(Bankruptcy, {
          game,
          myUserId: "c1",
          myLegacy: null,
          onRestart() {},
          onShowTips() {},
          voyageResult: finished
            ? {
                roomId: "RR",
                voyageEpoch: game.voyageEpoch,
                winnerId: null,
                standings: [],
              }
            : null,
        }),
      );
    const waiting = screen(false);
    assert(waiting.includes("Laid Up"), "the Fleet's status is visible");
    assert(
      !/Final Gold|Final Reputation|Your voyage has ended/.test(waiting),
      "no premature final result",
    );
    if (round === 2) {
      assert(waiting.includes("Shipyard"), "captain knows when to come back");
      assert(
        depositToTreasury(s, "c2", 200, 200).ok,
        "sailing ship funds the Tribute",
      );
      planFleetSettlement(s, 4, saves, new Map());
      applyFleetRejoin(game, 4, 30, s.settled, [], "c1");
      assertSame(
        [game.phase, game.money, game.gameOver],
        [4, 30, false],
        "rejoins at the Shipyard",
      );
    } else {
      assert(
        waiting.includes("rest of the voyage"),
        "cannot rejoin on the final leg",
      );
      const final = screen(true);
      assert(
        final.includes("Final Gold") && final.includes("Final Reputation"),
        "final standing",
      );
      assert(!final.includes("Shipyard"), "no rejoin after conclusion");
    }
  }
  const game = createInitialGameState();
  game.phase = 3;
  game.money = 0;
  game.pirateAttackResolved = true;
  finishSettlement(game, []);
  const ordinary = renderToStaticMarkup(
    createElement(Bankruptcy, {
      game,
      myUserId: "c1",
      myLegacy: null,
      onRestart() {},
      onShowTips() {},
      voyageResult: null,
    }),
  );
  assert(
    ordinary.includes("Your voyage has ended"),
    "ordinary bankruptcy remains final",
  );
});

test("a commission refund cannot reverse a layup and reaches the returning captain once", () => {
  for (const downRound of [2, 4]) {
    const { s, saves } = fleetWithSaves("open_waters", [17, 100], downRound);
    s.captains[0].rescuesThisLeg = 1;
    startFleetCommissions(s, "room:shared", 1);
    const commission = s.commissions[0];
    const { item } = commission.items[0];
    assert(
      deliverCommission(s, "c1", commission.id, item, 2, 2).ok,
      "delivered",
    );
    fund(s, 500);
    const save = saves.get("c1")!;
    const down = planFleetSettlement(s, downRound, saves, new Map());
    withFleetVerdict(finishSettlement, down?.verdict, "c1")(save, []);
    assertSame(save.outcome, "bankrupt", "bills before commission refund");
    if (downRound < 4) planFleetSettlement(s, 4, saves, new Map());
    applyFleetRejoin(save, 4, 30, s.settled, [], "c1");
    assertSame(
      save.money,
      30 + 2 * commissionBasePrice(item),
      "rejoining Gold and refunded goods",
    );
  }
});

test("repayment and backing receipts survive a layup whichever side of rejoining they arrive", () => {
  for (const earlyLoan of [false, true])
    for (const earlyBacking of [false, true]) {
      const { s, saves } = fleetWithSaves("open_waters", [2, 100, 100], 2);
      s.captains[0].rescuesThisLeg = 1;
      startFleetCommissions(s, "room:shared", 1);
      assert(
        deliverCommission(s, "c1", "L1C1", "Hemp", 1, 1).ok,
        "one Hemp delivered",
      );
      fund(s, 500);
      let save = saves.get("c1")!;
      save.workers.weaver.push({
        task: null,
        producedCount: 0,
        isSkilled: false,
      });
      save.loansGiven.push({
        id: "loan",
        amount: 25,
        counterpartyId: "c2",
        counterpartyName: "Mate",
      });
      const down = planFleetSettlement(s, 2, saves, new Map());
      withFleetVerdict(finishSettlement, down?.verdict, "c1")(save, []);
      assertSame(
        [save.outcome, save.money],
        ["bankrupt", 2],
        "unpaid wages leave the old purse",
      );
      const loan = () => receiveRepayment(save, "loan", 25, "Mate", []);
      const backing = () =>
        receiveBackingOutcome(save, 7, 0, [], null, "other");
      if (earlyLoan) loan();
      if (earlyBacking) backing();
      planFleetSettlement(s, 4, saves, new Map());
      save = JSON.parse(JSON.stringify(save));
      const restored = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
      applyFleetRejoin(save, 4, 30, restored.settled, [], "c1");
      // A replay after reconnect may also send both receipts again.
      loan();
      backing();
      save = JSON.parse(JSON.stringify(save));
      applyFleetRejoin(save, 4, 30, restored.settled, [], "c1");
      loan();
      backing();
      assertSame(
        save.money,
        30 + 4 + 25 + 7,
        "rejoin, Hemp refund, repayment and pledge once each",
      );
      assertSame(save.loansGiven, [], "the debt stays closed");
    }
});

test("the last ships going down on the leg boundary still close their Grand Commission", () => {
  const { s, saves } = fleetWithSaves("open_waters", [0, 0], 4);
  startFleetCommissions(s, "room:shared", 1);
  assert(
    deliverCommission(s, "c1", "L1C1", "Hemp", 1, 1).ok,
    "one Hemp delivered",
  );
  fund(s, 12); // Too little to rescue either ship. Hemp refunds 4 per unit.
  const plan = planFleetSettlement(s, 4, saves, new Map());
  assert(plan !== null, "settled");
  assertSame(
    [s.outcome, s.leg, plan.verdict.assessment],
    ["lost_at_sea", 1, null],
    "no Assessment or rejoin",
  );
  assertSame(
    [s.commissions[0].expired, plan.verdict.commissionRefunds, s.treasury],
    [true, { c1: 4 }, 8],
    "one refund after both layups",
  );
  const restored = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
  const replay = planFleetSettlement(restored, 4, saves, new Map());
  assertSame([replay?.events, restored.treasury], [[], 8], "no second debit");
  const save = saves.get("c1")!;
  withFleetVerdict(finishSettlement, replay?.verdict, "c1")(save, []);
  assertSame(
    [save.outcome, save.money],
    ["bankrupt", 4],
    "refund goes into the final purse",
  );
});

test("a terminal settlement never promises another leg to ships laid up in it", () => {
  for (const [round, other, ending] of [
    [2, 0, "lost_at_sea"],
    [6, 100, "impounded"],
  ] as const) {
    const { s, saves } = fleetWithSaves("monsoon", [0, other], round);
    const plan = planFleetSettlement(s, round, saves, new Map());
    assertSame(s.outcome, ending, "terminal result");
    assertSame(
      plan?.events.flatMap((e) => (e.kind === "laid_up" ? [e.rejoinLeg] : [])),
      other ? [null] : [null, null],
      "no promised return",
    );
  }
});

test("a captain with no Rescue left, or too little in the Treasury, is laid up; every ship laid up loses the fleet", () => {
  const { s, saves } = fleetWithSaves("open_waters", [0, 100]);
  fund(s, 100);
  planFleetSettlement(s, 2, saves, new Map());
  const second = planFleetSettlement(s, 3, saves, new Map());
  assertSame(
    second?.verdict.laidUp,
    ["c1"],
    "Open Waters allows one Rescue per captain each leg",
  );
  const poor = fleetWithSaves("monsoon", [0, 0]);
  const plan = planFleetSettlement(poor.s, 2, poor.saves, new Map());
  assertSame(
    [plan?.verdict.laidUp, plan?.verdict.outcome],
    [["c1", "c2"], "lost_at_sea"],
    "an empty Treasury lays up both, and the fleet is lost",
  );
});

test("on a leg's last round, Rescues are paid before the Tribute", () => {
  const { s, saves } = fleetWithSaves("open_waters", [5, 100], 4);
  fund(s, 140);
  const plan = planFleetSettlement(s, 4, saves, new Map());
  assertSame(
    plan?.verdict.rescues,
    { c1: 13 },
    "the short captain is rescued first",
  );
  assertSame(
    plan?.verdict.assessment?.result,
    "pardoned",
    "leaving 127 Gold, short of the 140 Gold Tribute",
  );
});

test("a captain laid up on a leg's last round rejoins at the next leg with 30 Gold", () => {
  const { s, saves } = fleetWithSaves("monsoon", [100, 0]);
  fund(s, 22 + 180);
  assertSame(
    planFleetSettlement(s, 2, saves, new Map())?.verdict.rescues,
    { c2: 22 },
    "Monsoon's one Rescue is spent in round 2",
  );
  const plan = planFleetSettlement(s, 6, saves, new Map());
  assertSame(
    plan?.verdict.laidUp,
    ["c2"],
    "short again with no Rescue left: laid up",
  );
  assertSame(
    plan?.verdict.assessment?.result,
    "passed",
    "the Tribute is still paid in full",
  );
  assert(
    plan?.events.some(
      (e) => e.kind === "rejoined" && e.userId === "c2" && e.gold === 30,
    ) === true,
    "and the ship rejoins at the next leg with 30 Gold",
  );
  assertSame(
    [s.leg, s.captains[1].status],
    [2, "sailing"],
    "the fleet sails on in leg 2 with both ships",
  );
});

test("rescue Gold reaches the captain before their own bills, and a rejoining ship returns at the Shipyard", () => {
  const save = captainSave("RG", "me");
  alignFleetAssessments(save, "RG");
  save.currentRound = 2;
  save.phase = 3;
  save.money = 5;
  save.pirateAttackResolved = true;
  const rescue: FleetAdvance = {
    round: 2,
    assessment: null,
    rescues: { me: 13 },
    laidUp: [],
    outcome: null,
  };
  settleWith(rescue)(save, []);
  assertSame(
    [save.gameOver, save.money, String(save.phase)],
    [false, 0, "4"],
    "rescued: bills paid in full, on to the Shipyard",
  );

  const laid = captainSave("RG", "me2");
  alignFleetAssessments(laid, "RG");
  laid.currentRound = 4;
  laid.phase = 3;
  laid.money = 0;
  laid.pirateAttackResolved = true;
  finishSettlement(laid, []);
  assertSame(
    [laid.gameOver, laid.outcome],
    [true, "bankrupt"],
    "a laid up ship goes down through the engine's own bankruptcy",
  );
  const settled: FleetAdvance[] = [
    {
      round: 4,
      assessment: { leg: 1, final: false, result: "passed" },
      rescues: {},
      laidUp: ["me2"],
      outcome: null,
    },
  ];
  applyFleetRejoin(laid, 4, 30, settled);
  assertSame(
    [
      laid.gameOver,
      laid.outcome,
      laid.currentRound,
      String(laid.phase),
      laid.money,
    ],
    [false, null, 4, "4", 30],
    "back at the Shipyard with 30 Gold",
  );
  assertSame(
    laid.assessments[0].result,
    "passed",
    "the missed Assessment takes the fleet's result",
  );
  assertSame(
    laid.assessments[1].result,
    undefined,
    "the coming leg's Assessment is left open",
  );
  assertSame(
    laid.burdens.includes("under_watch"),
    false,
    "a passed leg leaves no Under Watch",
  );
  const pardoned = captainSave("RG", "me3");
  alignFleetAssessments(pardoned, "RG");
  pardoned.currentRound = 4;
  pardoned.gameOver = true;
  pardoned.outcome = "bankrupt";
  pardoned.curios = ["imperial_writ"];
  pardoned.burdens = ["owed_favor"];
  // As in play: the verdict step settled the card before the bills sank it.
  pardoned.assessments[0].result = "failed";
  applyFleetRejoin(pardoned, 4, 30, [
    { ...settled[0], assessment: { leg: 1, final: false, result: "pardoned" } },
  ]);
  assertSame(
    pardoned.burdens,
    ["under_watch"],
    "a pardoned leg puts the rejoining ship Under Watch like every other, with Owed a Favor lifted",
  );
  assert(
    pardoned.curiosSpent.includes("imperial_writ"),
    "and the Writ spent, as the end of that Assessment spends it",
  );
});

test("a laid up captain is told when their ship rejoins, in both languages", () => {
  assertSame(
    laidUpNoticeText(2, 30, "en"),
    "Your ship is laid up. It rejoins the fleet at leg 2 with 30 Gold, keeping its modules and curios.",
    "English",
  );
  assert(
    !/[A-Za-z]/.test(laidUpNoticeText(2, 30, "zh")) &&
      !/[A-Za-z]/.test(laidUpNoticeText(null, 30, "zh")),
    "Chinese carries no English",
  );
  assertSame(
    laidUpNoticeText(null, 30, "en"),
    "Your ship is laid up for the rest of the voyage.",
    "the final leg",
  );
});

suite("Formation 编队");

const FORM_SEED = "test-room:fleet:V1:R2";

// A Formation as the server builds one, with wide counted from its ports.
function formed(
  round: number,
  ports: Record<string, string>,
  seed = FORM_SEED,
): FleetFormation {
  return {
    round,
    seed,
    ports,
    rendezvous: false,
    wide: new Set(Object.values(ports)).size >= FORMATION_WIDE_PORTS,
  };
}

test("the server plans the round's Formation from reported courses, falling back on stored saves", () => {
  const s = fleet("open_waters", 3);
  const fallback = captainSave("FY", "c3");
  fallback.currentRound = 2;
  fallback.phase = "chart";
  fallback.route = [{ round: 2, port: "Ningbo Port" }];
  const plan = planFleetFormation(
    s,
    2,
    new Map([
      ["c1", "Quanzhou Port"],
      ["c2", "Quanzhou Port"],
      ["c3", "not a port"],
    ]),
    new Map([["c3", fallback]]),
    FORM_SEED,
  );
  assert(plan !== null, "a Formation is planned");
  assertSame(
    plan!.formation,
    formed(2, {
      c1: "Quanzhou Port",
      c2: "Quanzhou Port",
      c3: "Ningbo Port",
    }),
    "each sailing captain's port: the reported one, or else their stored course",
  );
  assertSame(
    plan!.events,
    [
      {
        kind: "sail_together",
        userIds: ["c1", "c2"],
        port: "Quanzhou Port",
      },
    ],
    "the captains at one port sail together",
  );
  assertSame(
    savedCourse(fallback, 2),
    "Ningbo Port",
    "a stored save's course is read",
  );
  assertSame(savedCourse(fallback, 3), null, "a round it never sailed");
  assertSame(isChartPort("Atlantis"), false, "an unknown port is refused");
  assertSame(isChartPort("Quanzhou Port"), true, "a chart port is accepted");
  assertSame(
    fleetFormationSeed("R", 3, 5),
    "R:fleet:V3:R5",
    "the seed names the harbor, voyage and round",
  );
});

test("a saved Set Sail vote supersedes a stale course report only for its own chart", () => {
  const s = fleet("open_waters");
  const save = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
    seedBase: "Harbor:c2",
  });
  beginVoyage(
    save,
    { seedBase: save.seedBase, chartSeedBase: "Harbor:shared" },
    [],
  );
  save.portOfCall = "Hangzhou Port";
  save.route = [{ round: 1, port: save.portOfCall }];
  const reports = new Map([
    ["c1", "Dengzhou Port"],
    ["c2", "Dengzhou Port"],
  ]);
  const plan = () =>
    planFleetFormation(s, 1, reports, new Map([["c2", save]]), FORM_SEED)!
      .formation;
  assertSame(
    plan().ports.c2,
    "Dengzhou Port",
    "a live report supersedes an uncommitted save",
  );
  save.pendingReady = { round: 1, phase: "chart" };
  const committed = plan();
  assertSame(
    committed.ports,
    { c1: "Dengzhou Port", c2: "Hangzhou Port" },
    "the last report was lost",
  );
  applyFleetFormation(save, committed, "c2");
  assertSame(
    sailingTogether(save),
    null,
    "a ship sailing alone keeps its full market",
  );
  assertSame(
    save.formation?.raidSeed,
    `${FORM_SEED}:Hangzhou Port`,
    "the raid follows the saved course",
  );
  save.pendingReady = { round: 1, phase: "5" };
  assertSame(
    plan().ports.c2,
    "Dengzhou Port",
    "another phase cannot lock a course",
  );
  save.pendingReady = { round: 2, phase: "chart" };
  assertSame(
    plan().ports.c2,
    "Dengzhou Port",
    "another round cannot lock a course",
  );
});

test("a wide spread and a Rendezvous are told apart, and a fleet with nothing to plan plans nothing", () => {
  const s = fleet("open_waters", 3);
  const wide = planFleetFormation(
    s,
    2,
    new Map([
      ["c1", "Quanzhou Port"],
      ["c2", "Ningbo Port"],
      ["c3", "Hangzhou Port"],
    ]),
    new Map(),
    FORM_SEED,
  );
  assertSame(wide?.formation.wide, true, "three ports is wide");
  assertSame(
    wide?.events.map((e) => e.kind),
    ["spread_wide"],
    "the wide spread is announced",
  );
  assertSame(
    wide?.events[0].kind === "spread_wide" ? wide.events[0].ports : -1,
    3,
    "with the count of ports",
  );

  const meet = planFleetFormation(
    s,
    4,
    new Map([
      ["c1", "Quanzhou Port"],
      ["c2", "Quanzhou Port"],
      ["c3", "Quanzhou Port"],
    ]),
    new Map(),
    FORM_SEED,
  );
  assertSame(meet?.formation.rendezvous, true, "a leg's last round meets");
  assertSame(
    meet?.events,
    [{ kind: "rendezvous", port: "Quanzhou Port", ships: 3 }],
    "the whole fleet is told where it meets",
  );

  const laidUp = fleet("open_waters", 3);
  rescueCaptain(laidUp, "c2", 999);
  const left = planFleetFormation(
    laidUp,
    2,
    new Map([
      ["c1", "Quanzhou Port"],
      ["c2", "Quanzhou Port"],
      ["c3", "Quanzhou Port"],
    ]),
    new Map(),
    FORM_SEED,
  );
  assertSame(
    Object.keys(left?.formation.ports ?? {}),
    ["c1", "c3"],
    "a laid up captain has no ship at sea",
  );

  assertSame(
    planFleetFormation(s, 2, new Map(), new Map(), FORM_SEED),
    null,
    "no course and no save plans nothing",
  );
  s.outcome = "impounded";
  assertSame(
    planFleetFormation(
      s,
      2,
      new Map([["c1", "Quanzhou Port"]]),
      new Map(),
      FORM_SEED,
    ),
    null,
    "a finished voyage plans nothing",
  );
});

test("the Formation hook is set for this round only, and the engine reads a convoy", () => {
  const s = captainSave("FH", "a");
  s.currentRound = 2;
  s.phase = 5;
  const f = formed(2, { a: "Quanzhou Port", b: "Quanzhou Port" });
  assertSame(applyFleetFormation(s, f, "a"), true, "the hook is set");
  assertSame(
    s.formation,
    {
      epoch: s.voyageEpoch,
      round: 2,
      ships: 2,
      raidSeed: `${FORM_SEED}:Quanzhou Port`,
      wide: false,
    },
    "with this voyage's epoch, the port's ship count and its shared seed",
  );
  assert(sailingTogether(s) !== null, "two ships read as a convoy");
  assertSame(
    applyFleetFormation(s, { ...f, round: 3 }, "a"),
    false,
    "another round is ignored",
  );
  assertSame(
    applyFleetFormation(s, f, "stranger"),
    false,
    "a captain the Formation leaves out sails alone",
  );
  s.formation = { ...s.formation!, ships: 1 };
  assertSame(sailingTogether(s), null, "one ship at the port is alone");
  s.formation = { ...s.formation!, epoch: s.voyageEpoch + 1 };
  assertSame(sailingTogether(s), null, "an old voyage's hook is ignored");

  s.currentRound = 2;
  s.formation = {
    epoch: s.voyageEpoch,
    round: 1,
    ships: 1,
    raidSeed: "x",
    wide: true,
  };
  assertSame(
    fleetSpreadWide(s),
    true,
    "last round's wide spread is read this round",
  );
  s.currentRound = 3;
  assertSame(fleetSpreadWide(s), false, "but only by the round right after it");
  s.formation = undefined;
  assertSame(fleetSpreadWide(s), false, "and never without the hook");
});

test("a missed Formation is applied when the fleet state arrives, and no Formation leaves the transition untouched", () => {
  const s = captainSave("FM", "a");
  s.currentRound = 2;
  s.phase = 5;
  const f = formed(2, { a: "Quanzhou Port", b: "Quanzhou Port" });
  assertSame(fleetFormationMissing(s, f, "a"), true, "the advance was missed");
  assertSame(
    fleetFormationMissing(s, f, "stranger"),
    false,
    "a captain the Formation leaves out has nothing to apply",
  );
  s.phase = "chart";
  assertSame(fleetFormationMissing(s, f, "a"), false, "still on the Sea Chart");
  s.phase = 5;
  const transition = (g: GameState, logs: LogLine[]) => {
    g.money += 5;
    logs.push({ key: "pirates.clear" });
  };
  assert(
    withFleetFormation(transition, undefined, "a") === transition,
    "no Formation, the transition itself",
  );
  const before = s.money;
  const logs: LogLine[] = [];
  withFleetFormation(transition, f, "a")(s, logs);
  assertSame(s.money, before + 5, "the transition still runs");
  assertSame(logs, [{ key: "pirates.clear" }], "and keeps its log");
  assertSame(
    fleetFormationMissing(s, f, "a"),
    false,
    "the hook is set when it catches up",
  );
  assertSame(s.formation?.ships, 2, "with the convoy");
});

test("a phase advance carries the round's Formation into the transition that follows it", () => {
  const s = captainSave("FA", "a");
  s.currentRound = 2;
  const f = formed(2, { a: "Quanzhou Port", b: "Quanzhou Port" });
  rememberFleetFormation("FA", f);
  const sail = (g: GameState) => {
    g.phase = 5;
  };
  withFleetAdvance(sail, "FA", "chart", 2, "a")(s, []);
  assertSame(s.formation?.ships, 2, "the hook is set after the transition");

  rememberFleetFormation("FA", null);
  const other = captainSave("FA", "b");
  other.currentRound = 3;
  withFleetAdvance(sail, "FA", "chart", 3, "b")(other, []);
  assertSame(
    other.formation,
    undefined,
    "a Formation for another round is not applied",
  );
  assertSame(
    withFleetAdvance(sail, "FA", "5", 3, "b"),
    sail,
    "an advance with no Fleet decision leaves the transition itself",
  );

  rememberFleetAdvance("FA", {
    fleetFormation: JSON.parse(JSON.stringify(f)),
  });
  const next = captainSave("FA", "a");
  next.currentRound = 2;
  withFleetAdvance(sail, "FA", "chart", 2, "a")(next, []);
  assertSame(
    next.formation?.ships,
    2,
    "a Formation that arrives with the advance is applied",
  );
});

test("ships at one port share one raid roll at lower odds, never below the floor", () => {
  const s = captainSave("FR", "a");
  const base = pirateChanceFor("open_waters", 2, s.maxRounds);
  s.currentRound = 2;
  s.phase = 3;
  applyFleetFormation(
    s,
    formed(2, { a: "Quanzhou Port", b: "Quanzhou Port" }),
    "a",
  );
  assertSame(
    raidChance(s),
    Math.max(FORMATION_RAID_FLOOR, base - FORMATION_RAID_CUT),
    "ten points lower for the second ship",
  );

  const three = captainSave("FR", "b");
  three.currentRound = 2;
  three.phase = 3;
  applyFleetFormation(
    three,
    formed(2, {
      a: "Quanzhou Port",
      b: "Quanzhou Port",
      c: "Quanzhou Port",
    }),
    "a",
  );
  assertSame(
    raidChance(three),
    FORMATION_RAID_FLOOR,
    "twenty points lower is brought up to the 5% floor",
  );

  const first = captainSave("FSH", "a");
  const second = captainSave("FSH", "b");
  for (const [save, userId] of [
    [first, "a"],
    [second, "b"],
  ] as const) {
    save.currentRound = 2;
    save.phase = 3;
    save.money = 100;
    applyFleetFormation(
      save,
      formed(2, { a: "Quanzhou Port", b: "Quanzhou Port" }),
      userId,
    );
  }
  const chance = raidChance(first);
  const hop = createRng(`${FORM_SEED}:Quanzhou Port:raid`)();
  resolvePirateAttack(first, []);
  assertSame(
    first.money === 0,
    hop < chance,
    "the convoy's one draw decides it",
  );
  resolvePirateAttack(second, []);
  assertSame(
    second.money,
    first.money,
    "every ship at the port draws the same number",
  );
});

test("ships at one port have one fewer cargo lot, and a wide spread adds a chart card", () => {
  const lone = captainSave("FL", "a");
  lone.currentRound = 2;
  startPhase1(lone, { seedBase: lone.seedBase }, []);

  const together = captainSave("FL", "a");
  together.currentRound = 2;
  applyFleetFormation(
    together,
    formed(2, { a: "Quanzhou Port", b: "Quanzhou Port" }),
    "a",
  );
  startPhase1(together, { seedBase: together.seedBase }, []);
  assertSame(
    lone.resourceCards.length - together.resourceCards.length,
    1,
    "one lot fewer for sailing together",
  );

  const charted = captainSave("FW", "a");
  charted.currentRound = 2;
  charted.chart = {
    leg: 1,
    rounds: [1, 2],
    columns: [
      [{ port: "Quanzhou Port", leads: ["Ningbo Port"] }],
      [
        { port: "Ningbo Port", leads: [] },
        { port: "Hangzhou Port", leads: [] },
        { port: "Xiamen Port", leads: [] },
      ],
    ],
    traits: {},
  };
  charted.route = [{ round: 1, port: "Quanzhou Port" }];
  assertSame(
    chartOptions(charted).map((c) => c.port),
    ["Ningbo Port"],
    "the chart's own leads",
  );
  charted.formation = {
    epoch: charted.voyageEpoch,
    round: 1,
    ships: 1,
    raidSeed: "x",
    wide: true,
  };
  assertSame(
    chartOptions(charted).map((c) => c.port),
    ["Ningbo Port", "Hangzhou Port"],
    "one extra card after a wide spread, placed last",
  );
});

test("a wide fleet can still share a quay and must meet at the assessor next round", () => {
  const seedBase = "mixed-fleet-5:shared";
  const save = createInitialGameState(0, 1, 1, "open_waters", {
    mode: "horizon",
    seedBase,
  });
  save.currentRound = 3;
  const ports = ensureChart(save)!.columns[2].map((c) => c.port);
  assertSame(ports.length, 3, "three ports before the Rendezvous");
  const s = fleet("open_waters", 4);
  const courses = new Map([
    ["c1", ports[0]],
    ["c2", ports[0]],
    ["c3", ports[1]],
    ["c4", ports[2]],
  ]);
  const { formation, events } = planFleetFormation(
    s,
    3,
    courses,
    new Map(),
    seedBase,
  )!;
  const lots = ["c1", "c4"].map((id) => {
    const game = structuredClone(save);
    game.portOfCall = courses.get(id)!;
    applyFleetFormation(game, formation, id);
    startPhase1(game, { seedBase }, []);
    game.currentRound = 4;
    assertSame(
      chartOptions(game).length,
      1,
      "only the assessor, even after a wide spread",
    );
    return game.resourceCards.length;
  });
  assertSame(lots, [5, 6], "the shared quay loses one lot");
  const wide = events.find((e) => e.kind === "spread_wide")!;
  const lone = formationView(formation.ports, "c4", false)!;
  const pair = formationView(formation.ports, "c1", false)!;
  for (const locale of ["en", "zh"] as const) {
    const log = fleetEventText(wide, locale, () => "");
    const dock = formationText(lone, () => "", locale);
    const convoy = formationText(
      pair,
      () => (locale === "zh" ? "林" : "Lin"),
      locale,
    );
    assert(!/full markets|各自货源充足/.test(log), log);
    for (const text of [log, dock, convoy])
      assert(text.includes(locale === "zh" ? "最多" : "up to one"), text);
  }
});

test("a stored Formation reads back, and malformed ones read as nothing", () => {
  const f = formed(2, {
    a: "Quanzhou Port",
    b: "Ningbo Port",
    c: "Hangzhou Port",
  });
  assertSame(
    normalizeFleetFormation(JSON.parse(JSON.stringify(f))),
    f,
    "round trip",
  );
  const broken = (patch: Record<string, unknown>) =>
    normalizeFleetFormation({ ...JSON.parse(JSON.stringify(f)), ...patch });
  assertSame(broken({ round: 0 }), null, "a round below one");
  assertSame(broken({ round: 1.5 }), null, "a fraction of a round");
  assertSame(broken({ seed: 7 }), null, "no seed");
  assertSame(
    broken({ ports: { a: "Atlantis" } }),
    null,
    "a port no chart holds",
  );
  assertSame(broken({ ports: [] }), null, "a list instead of ports");
  assertSame(normalizeFleetFormation(null), null, "nothing at all");
});

test("the Formation line reads in both languages, and a captain sees their own place in it", () => {
  const ports = {
    a: "Quanzhou Port",
    b: "Quanzhou Port",
    c: "Ningbo Port",
  };
  const together = formationView(ports, "a", false);
  assertSame(
    together,
    {
      kind: "together",
      port: "Quanzhou Port",
      mates: ["b"],
      wide: false,
    },
    "two ships at one port",
  );
  assertSame(
    formationView(ports, "c", false)?.kind,
    "spread",
    "one ship alone",
  );
  assertSame(
    formationView(ports, "stranger", false),
    null,
    "a captain with no course",
  );
  const names = (id: string) => (id === "b" ? "Captain Lin" : "Captain He");
  const en = formationText(together!, names, "en");
  assert(
    en.includes("Sail Together") && en.includes("Captain Lin"),
    "English names the fleetmate",
  );
  const zh = formationText(together!, () => "林舟", "zh");
  assert(
    !/[A-Za-z]/.test(zh) && zh.includes("结伴同行"),
    "Chinese has no English",
  );
  const meet = formationView(
    { a: "Quanzhou Port", b: "Quanzhou Port" },
    "a",
    true,
  );
  assertSame(meet?.kind, "rendezvous", "a Rendezvous");
  assert(
    formationText(meet!, names, "en").includes("Rendezvous"),
    "the Rendezvous line names it",
  );
});

test("the last sailing ship neither spreads out nor meets a convoy", () => {
  const s = fleet("open_waters");
  s.captains[1].status = "laid_up";
  const courses = new Map([["c1", "Quanzhou Port"]]);
  for (const round of [3, 4]) {
    const { formation, events } = planFleetFormation(
      s,
      round,
      courses,
      new Map(),
      "sole-ship",
    )!;
    assertSame(events, [], "no group event in the shared ledger");
    assertSame(
      formationView(formation.ports, "c1", formation.rendezvous),
      null,
      "no group badge or tooltip for a lone captain",
    );
  }
});

suite("Roles and Fleet Orders");

// A fleet of the given roles, in order: null leaves that captain without one.
function roled(...roles: (FleetRoleId | null)[]): FleetState {
  const claims: Record<string, FleetRoleId> = {};
  roles.forEach((role, i) => {
    if (role) claims[`c${i + 1}`] = role;
  });
  const made = createFleetState(
    "open_waters",
    roles.map((_, i) => ({ userId: `c${i + 1}`, name: `Captain ${i + 1}` })),
    claims,
  );
  assert(made.ok, "a roled fleet is created");
  return made.value;
}

test("roles are unique and valid, claimed before the voyage and released by claiming nothing", () => {
  assertSame(
    normalizeFleetRoleMap({
      a: "flagship",
      b: "flagship",
      c: "scout",
      d: "admiral",
      e: 5,
    }),
    { a: "flagship", c: "scout" },
    "the first claim of a role wins; a role that does not exist drops",
  );
  assertSame(
    normalizeFleetRoster({ version: 0, roles: { a: "scout" } }),
    { version: 0, roles: { a: "scout" }, ensign: 0 },
    "a roster reads back",
  );
  assertSame(
    normalizeFleetRoster({ version: 0 }),
    { version: 0, roles: {}, ensign: 0 },
    "a roster with no claims reads as empty",
  );
  assertSame(
    normalizeFleetRoster({ version: 1, roles: { a: "scout" } }),
    null,
    "a sailed fleet state is not a roster",
  );
  const roster = normalizeFleetRoster({
    version: 0,
    roles: { a: "flagship" },
  })!;
  assertSame(
    claimFleetRole(roster, "b", "flagship"),
    "role_taken",
    "a held role is refused",
  );
  assertSame(roster.roles, { a: "flagship" }, "and the roster does not change");
  assertSame(
    claimFleetRole(roster, "b", "scout"),
    null,
    "a free role is claimed",
  );
  assertSame(roster.roles, { a: "flagship", b: "scout" }, "the roster grows");
  assertSame(
    claimFleetRole(roster, "a", "scout"),
    "role_taken",
    "no captain takes another's role",
  );
  assertSame(
    claimFleetRole(roster, "a", "warship"),
    null,
    "a captain moves to a free role",
  );
  assertSame(
    roster.roles,
    { a: "warship", b: "scout" },
    "the old one is replaced",
  );
  assertSame(
    claimFleetRole(roster, "a", null),
    null,
    "releasing is always allowed",
  );
  assertSame(roster.roles, { b: "scout" }, "the claim is gone");
});

test("the claimed roles are read onto the voyage's captains, members only", () => {
  const made = createFleetState(
    "open_waters",
    [
      { userId: "a", name: "A" },
      { userId: "b", name: "B" },
      { userId: "c", name: "C" },
    ],
    { a: "scout", b: "scout", ghost: "warship" },
  );
  assert(made.ok, "the fleet is created");
  assertSame(
    made.value.captains.map((c) => c.role),
    ["scout", null, null],
    "one Scout, never two, and never a captain outside the harbor",
  );
  const plain = fleet("open_waters", 2);
  assertSame(
    [plain.orders, plain.redSails],
    [[], 0],
    "a new voyage has no orders and its Red Sails are down",
  );
  assertSame(
    fleetRoleEffects(plain, "c1", 1)?.role,
    null,
    "a captain with no claim holds no role",
  );
});

test("a Fleet Order is given once per captain per leg, only by a sailing role", () => {
  const s = roled("merchantman", "warship", null);
  assertSame(
    placeFleetOrder(s, "c1", 2),
    {
      ok: true,
      value: {
        leg: 1,
        round: 2,
        userId: "c1",
        role: "merchantman",
        order: "open_market",
      },
    },
    "the Merchantman opens the market",
  );
  assertSame(
    placeFleetOrder(s, "c1", 2),
    { ok: false, reason: "order_used" },
    "once per leg",
  );
  assertSame(
    placeFleetOrder(s, "c3", 2),
    { ok: false, reason: "no_role" },
    "no role, no order",
  );
  assertSame(
    placeFleetOrder(s, "stranger", 2),
    { ok: false, reason: "unknown_captain" },
    "an unknown captain",
  );
  assertSame(
    placeFleetOrder(s, "c2", 0),
    { ok: false, reason: "invalid_round" },
    "a round below one",
  );
  beginNextLeg(s);
  assertSame(
    placeFleetOrder(s, "c1", 4),
    { ok: false, reason: "invalid_round" },
    "a stale request cannot consume the next leg's order",
  );
  assert(placeFleetOrder(s, "c1", 5).ok, "a new leg allows a new order");
  s.captains[1].status = "laid_up";
  assertSame(
    placeFleetOrder(s, "c2", 5),
    { ok: false, reason: "captain_laid_up" },
    "a laid up Warship gives nothing",
  );
  s.outcome = "triumph";
  assertSame(
    placeFleetOrder(s, "c1", 5),
    { ok: false, reason: "voyage_over" },
    "nothing after the voyage ends",
  );
});

test("Sound the Shoals cannot spend a Scout's order on the fixed Assessment port", () => {
  for (const [difficulty, rounds] of Object.entries({
    fair_winds: [4, 8],
    open_waters: [4, 8, 12],
    monsoon: [6, 12, 16],
  })) {
    for (const [i, round] of rounds.entries()) {
      const s = roled("scout", "merchantman");
      s.difficulty = difficulty as FleetState["difficulty"];
      s.leg = i + 1;
      assert(deskAt(s, round - 1, "chart").canOrder, "prior column can reroll");
      const desk = deskAt(s, round, "chart");
      const before = JSON.stringify(s);
      const result = placeFleetOrder(s, "c1", round);
      assert(!result.ok, "the assessor's port cannot be rerolled");
      assert(
        !desk.canOrder && result.reason === desk.orderBlock,
        "desk explains why",
      );
      assertSame(JSON.stringify(s), before, "no charge for a fixed port");
      assert(placeFleetOrder(s, "c2", round).ok, "other orders are available");
    }
  }
});

test("all 668 optional role assignments preserve their recipients and expiry on reload", () => {
  let cases = 0;
  function visit(roles: (FleetRoleId | null)[]) {
    if (roles.length < 4) {
      for (const role of [null, ...FLEET_ROLE_IDS])
        if (!role || !roles.includes(role)) visit([...roles, role]);
    }
    if (roles.length < 2) return;
    cases++;
    const s = roled(...roles);
    s.treasury = 50;
    s.redSails = 5;
    for (const [i, role] of roles.entries()) {
      const id = s.captains[i].userId;
      const result = placeFleetOrder(s, id, 1, "c1");
      assertSame(result.ok, !!role, "only assigned captains can issue orders");
      if (role) assert(!placeFleetOrder(s, id, 2, "c1").ok, "once per leg");
    }
    const saved = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
    assertSame(
      saved.redSails,
      roles.includes("warship") ? 1 : 5,
      "one broadside",
    );
    assertSame(saved.orders, s.orders, "every order survived");
    for (const [i, role] of roles.entries()) {
      for (const round of [1, 2]) {
        assertSame(
          fleetRoleEffects(saved, s.captains[i].userId, round),
          {
            round,
            role,
            extraCargoLots: role === "merchantman" ? (round === 1 ? 4 : 1) : 0,
            freeReroll: roles.includes("flagship") && round === 1,
            escortScale: role === "warship" ? 0.5 : 1,
            shoalsRound: role === "scout" && round === 1 ? 1 : null,
            openStores:
              (roles.includes("quartermaster") && i === 0 && round === 1) ||
              undefined,
          },
          "passive and order effects after reload",
        );
      }
    }
  }
  visit([]);
  assertSame(cases, 668, "every ordered roster of two, three or four");
});

test("a stale order cannot steal the real order's slot on reload", () => {
  const state = roled("merchantman", "flagship");
  assert(placeFleetOrder(state, "c1", 2).ok, "open the market");
  const market = state.orders[0];
  const damaged = {
    ...state,
    orders: [
      { ...market, role: "flagship", order: "signal_flags" },
      { ...market, round: 5 }, // Open Waters leg one ends in round four.
      market,
    ],
  };
  assertSame(
    normalizeFleetState(damaged)?.orders,
    [market],
    "restore only the valid order",
  );
});

test("laid-up Roles pause until the next leg, and only members still aboard recover", () => {
  for (const role of FLEET_ROLE_IDS) {
    for (const difficulty of TIERS) {
      for (const departed of [true, false]) {
        const s = roled(role, null);
        s.difficulty = difficulty;
        s.redSails = 5;
        s.treasury = 40;
        assert(placeFleetOrder(s, "c1", 1, "c2").ok, role);
        if (departed) layUpCaptain(s, "c1");
        else s.captains[0].status = "laid_up";
        const saved = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
        const down = fleetRoleEffects(saved, "c1", 1)!;
        assertSame(
          [
            down.extraCargoLots,
            down.escortScale,
            down.freeReroll,
            down.shoalsRound,
          ],
          [0, 1, false, null],
          `${role} has no active effect on a laid-up ship`,
        );
        assertSame(
          fleetRoleEffects(saved, "c2", 1)?.freeReroll,
          role === "flagship",
          "an issued Signal Flags stays with the other ship",
        );
        beginNextLeg(saved);
        const round = difficulty === "monsoon" ? 7 : 5;
        saved.redSails = 4;
        assertSame(saved.captains[0].role, role, "claim retained");
        assertSame(fleetHasSailingRole(saved, role), !departed, "only aboard");
        assertSame(
          placeFleetOrder(saved, "c1", round, "c2").ok,
          !departed,
          "only a returning ship gets a fresh order",
        );
      }
    }
  }
});

test("a Merchantman's market keeps its order and convoy penalty across either restore sequence", () => {
  const s = roled("merchantman", "flagship");
  assert(placeFleetOrder(s, "c1", 1).ok, "open market");
  assert(placeFleetOrder(s, "c2", 1).ok, "signal flags");
  s.formation = formationAt(1, { c1: "Ningbo Port", c2: "Ningbo Port" });
  const plain = captainSave("convoy", "c1");
  startPhase1(plain, { seedBase: plain.seedBase }, []);
  for (const roleFirst of [true, false]) {
    const restored = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
    const save = captainSave("convoy", "c1");
    const effects = fleetRoleEffects(restored, "c1", 1)!;
    if (roleFirst) applyFleetRoleEffects(save, effects);
    applyFleetFormation(save, restored.formation!, "c1");
    if (!roleFirst) applyFleetRoleEffects(save, effects);
    assert(!fleetRoleNeeded(save, effects), "no replay needed");
    assert(fleetFreeBoonReroll(save), "formation preserved the flags");
    startPhase1(save, { seedBase: save.seedBase }, []);
    assertSame(
      save.resourceCards.length,
      plain.resourceCards.length + 3,
      "+1, +3, -1",
    );
  }
});

test("Broadside lowers the Red Sails and never below none", () => {
  const s = roled("flagship", "warship");
  s.redSails = 10;
  assert(placeFleetOrder(s, "c2", 2).ok, "the Warship fires");
  assertSame(s.redSails, 10 - FLEET_BROADSIDE_CUT, "four sails down");
  const low = roled("flagship", "warship");
  low.redSails = 3;
  assert(placeFleetOrder(low, "c2", 2).ok, "a broadside with three sails up");
  assertSame(low.redSails, 0, "never below none");
});

test("a Warship saves its order in calm seas and reports only the actual fall", () => {
  const s = roled("warship", "scout");
  const desk = deskAt(s, 1, "chart");
  const before = JSON.stringify(s);
  assertSame(
    [desk.canOrder, desk.orderBlock],
    [false, "red_sails_calm"],
    "nothing to lower",
  );
  assertSame(
    placeFleetOrder(s, "c1", 1),
    { ok: false, reason: "red_sails_calm" },
    "same refusal",
  );
  assertSame(JSON.stringify(s), before, "no order is lost");
  s.redSails = 2;
  const shot = placeFleetOrder(s, "c1", 2);
  assert(shot.ok, "the order is available once the sails rise");
  const restored = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
  const event: FleetEvent = {
    kind: "order_used",
    ...restored.orders[0],
  };
  assertSame(
    [event.round, event.redSailsCut],
    [2, 2],
    "the original round and exact fall survive",
  );
  assert(
    fleetEventText(event, "en", String).includes("Round 2"),
    "English round",
  );
  assert(
    fleetEventText(event, "zh", String).includes("第 2 回合"),
    "Chinese round",
  );
  assert(
    fleetEventText(event, "en", String).includes("fall by 2"),
    "English actual fall",
  );
  assert(
    fleetEventText(event, "zh", String).includes("降低 2 级"),
    "Chinese actual fall",
  );
});

test("only this leg's Warship can consume a hunt or provide cover, including after reload", () => {
  const s = roled("warship", "scout");
  beginNextLeg(s);
  s.treasury = 15;
  s.redSails = 4;
  const before = JSON.stringify(s);
  for (const round of [4, 9]) {
    assertSame(
      huntRedSails(s, "c1", round),
      { ok: false, reason: "invalid_round" },
      "wrong leg",
    );
    assertSame(
      JSON.stringify(s),
      before,
      "never debit a stale or premature hunt",
    );
  }
  s.formation = formationAt(5, { c1: "Ningbo Port", c2: "Ningbo Port" });
  s.covered = { round: 5, port: "Ningbo Port", userId: "c2" };
  s.hunts = [
    { leg: 2, round: 5, userId: "c2" },
    { leg: 1, round: 5, userId: "c1" },
    { leg: 3, round: 9, userId: "c1" },
  ];
  const restored = normalizeFleetState(s)!;
  assertSame(
    [restored.hunts, restored.covered],
    [[], null],
    "stale claims discarded",
  );
  assert(huntRedSails(restored, "c1", 5).ok, "real hunt available");
  assertSame(
    [restored.treasury, restored.redSails],
    [0, 2],
    "exact cost and effect",
  );
});

test("Open the Stores names a sailing captain and needs a Treasury that can pay", () => {
  const s = roled("quartermaster", null);
  s.treasury = 1;
  assertSame(
    placeFleetOrder(s, "c1", 2),
    { ok: false, reason: "invalid_target" },
    "no target named",
  );
  s.treasury = 0;
  assertSame(
    placeFleetOrder(s, "c1", 2, "c2"),
    { ok: false, reason: "not_enough_treasury" },
    "the rule also checks the Treasury without a caller's preview",
  );
  assertSame(
    placeFleetOrder(s, "c1", 2, "c2", false),
    { ok: false, reason: "not_enough_treasury" },
    "an empty Treasury",
  );
  s.treasury = 1;
  s.captains[1].status = "laid_up";
  assertSame(
    placeFleetOrder(s, "c1", 2, "c2", true),
    { ok: false, reason: "invalid_target" },
    "a laid up target",
  );
  s.captains[1].status = "sailing";
  assertSame(
    placeFleetOrder(s, "c1", 2, "c2", true),
    {
      ok: true,
      value: {
        leg: 1,
        round: 2,
        userId: "c1",
        role: "quartermaster",
        order: "open_stores",
        targetUserId: "c2",
      },
    },
    "the Quartermaster opens the stores",
  );
});

test("the Quartermaster quarters a Rescue's cost and earns a share at the leg's end", () => {
  const s = roled("quartermaster", null);
  assertSame(
    rescueCost(s, 15),
    15 - Math.floor(15 / 4),
    "a quarter off, rounded down",
  );
  assertSame(rescueCost(s, 3), 3, "under four Gold there is nothing to waive");
  fund(s, 50);
  assertSame(
    rescueCaptain(s, "c2", 15),
    {
      ok: true,
      value: [
        { kind: "rescued", userId: "c2", amount: 15, cost: 12, treasury: 38 },
      ],
    },
    "the captain receives the shortfall; the Treasury pays three quarters",
  );
  const laid = roled("quartermaster", null);
  laid.captains[0].status = "laid_up";
  assertSame(rescueCost(laid, 15), 15, "a laid up Quartermaster saves nothing");
  assertSame(
    fleetHasSailingRole(laid, "quartermaster"),
    false,
    "and holds no sailing role",
  );

  const plain = fleet("open_waters", 2);
  fund(plain, 80);
  assertSame(beginNextLeg(plain), [], "no Quartermaster, no interest");
  assertSame(plain.treasury, 80, "the Treasury is untouched");
  const q = roled("quartermaster", null);
  fund(q, 80);
  assertSame(
    beginNextLeg(q),
    [
      {
        kind: "treasury_interest",
        amount: Math.floor(80 * FLEET_QUARTERMASTER_INTEREST_SHARE),
        treasury: 80 + Math.floor(80 * FLEET_QUARTERMASTER_INTEREST_SHARE),
      },
    ],
    "the Quartermaster's ledgers earn their share",
  );
  const empty = roled("quartermaster", null);
  assertSame(
    beginNextLeg(empty),
    [],
    "an empty Treasury earns nothing and says nothing",
  );
});

test("the round's roles and orders become each captain's effects, and stay with their leg", () => {
  const s = roled("merchantman", "scout", "flagship");
  assert(placeFleetOrder(s, "c1", 3).ok, "Open the Market");
  assert(placeFleetOrder(s, "c2", 3).ok, "Sound the Shoals");
  assert(placeFleetOrder(s, "c3", 3).ok, "Signal Flags");
  assertSame(
    fleetRoleEffects(s, "c1", 3),
    {
      round: 3,
      role: "merchantman",
      extraCargoLots: FLEET_MERCHANT_LOT + FLEET_MARKET_ORDER_LOTS,
      freeReroll: true,
      escortScale: 1,
      shoalsRound: null,
    },
    "the Merchantman's own lot and its order, plus the fleet's flags",
  );
  assertSame(
    fleetRoleEffects(s, "c2", 3),
    {
      round: 3,
      role: "scout",
      extraCargoLots: 0,
      freeReroll: true,
      escortScale: 1,
      shoalsRound: 3,
    },
    "the Scout's shoals, on the round they were given",
  );
  assertSame(
    fleetRoleEffects(s, "c3", 3)?.freeReroll,
    true,
    "Signal Flags reach every captain",
  );
  assertSame(
    fleetRoleEffects(s, "stranger", 3),
    null,
    "a captain outside the fleet has nothing",
  );

  const w = roled("warship", null);
  assertSame(
    fleetRoleEffects(w, "c1", 1)?.escortScale,
    FLEET_WARSHIP_ESCORT_SCALE,
    "the Warship halves its escorts",
  );

  beginNextLeg(s);
  assertSame(
    fleetRoleEffects(s, "c1", 3),
    {
      round: 3,
      role: "merchantman",
      extraCargoLots: FLEET_MERCHANT_LOT,
      freeReroll: false,
      escortScale: 1,
      shoalsRound: null,
    },
    "the always on role stays; the leg's orders do not",
  );
});

test("the effects are written onto the save as the round's hook, and the engine reads them", () => {
  const save = captainSave("FX", "a");
  save.currentRound = 2;
  save.phase = "chart";
  const effects: FleetRoleEffects = {
    round: 2,
    role: "merchantman",
    extraCargoLots: FLEET_MERCHANT_LOT + FLEET_MARKET_ORDER_LOTS,
    freeReroll: true,
    escortScale: FLEET_WARSHIP_ESCORT_SCALE,
    shoalsRound: null,
  };
  assertSame(
    fleetRoleNeeded(save, effects),
    true,
    "the save has not heard of the round",
  );
  applyFleetRoleEffects(save, effects);
  assertSame(
    save.fleetRole,
    {
      epoch: save.voyageEpoch,
      round: 2,
      extraCargoLots: FLEET_MERCHANT_LOT + FLEET_MARKET_ORDER_LOTS,
      freeReroll: true,
      escortScale: FLEET_WARSHIP_ESCORT_SCALE,
      appliedOrders: [],
    },
    "the hook carries the round's numbers",
  );
  assertSame(
    fleetRoleNeeded(save, effects),
    false,
    "and the save is caught up",
  );
  const hook = save.fleetRole;
  applyFleetRoleEffects(save, effects);
  assert(save.fleetRole === hook, "applying it again changes nothing");
  assertSame(
    [
      fleetExtraCargoLots(save),
      fleetFreeBoonReroll(save),
      fleetEscortScale(save),
    ],
    [4, true, 0.5],
    "the engine readers",
  );
  save.currentRound = 3;
  assertSame(
    [
      fleetExtraCargoLots(save),
      fleetFreeBoonReroll(save),
      fleetEscortScale(save),
    ],
    [0, false, 1],
    "another round reads nothing without a new hook",
  );
  save.currentRound = 2;
  save.voyageEpoch += 1;
  assertSame(fleetExtraCargoLots(save), 0, "an old voyage's hook is ignored");
  save.voyageEpoch -= 1;
  assertSame(fleetRoleHook(save)?.round, 2, "this voyage's hook is read");
  const stale = captainSave("FY", "a");
  stale.currentRound = 2;
  stale.fleetRole = {
    epoch: stale.voyageEpoch,
    round: 2,
    extraCargoLots: -3,
    freeReroll: false,
    escortScale: 1,
    appliedOrders: [],
  };
  assertSame(fleetExtraCargoLots(stale), 0, "a negative lot reads as none");
  stale.fleetRole = undefined;
  assertSame(fleetRoleHook(stale), null, "no hook, nothing");
});

test("a reconnect applies a simultaneous Blockade before Sound the Shoals", () => {
  const seedBase = "shoals0";
  const chartSeedBase = "shoals0:shared";
  const save = createInitialGameState(0, 21, 0, "open_waters", {
    mode: "horizon",
    seedBase,
  });
  beginVoyage(save, { seedBase, chartSeedBase }, []);
  save.currentRound = 2;
  save.route = [{ round: 1, port: "Hangzhou Port" }];
  const state = roled("scout", null);
  state.redSails = 7;
  state.blockade = { round: 2, port: "Ningbo Port" };
  assert(placeFleetOrder(state, "c1", 2).ok, "Scout issued order");
  const apply = pendingFleetEffects(save, state, "c1");
  assert(apply !== null, "snapshot needs applying");
  const later = { ...save, currentRound: 3 };
  const restarted = { ...save, voyageEpoch: 1 };
  apply(later);
  apply(restarted);
  assert(!later.fleetRole && !restarted.fleetRole, "late snapshot is ignored");
  apply(save);
  assertSame(
    save.fleetShoals?.from,
    "Quanzhou Port",
    "reroll only an open port",
  );
  assertSame(
    save.chart!.columns[1][1].port,
    "Ningbo Port",
    "blockade stays put",
  );
  assertSame(
    pendingFleetEffects(save, state, "c1"),
    null,
    "no repeat on reload",
  );
  save.portOfCall = "Ningbo Port";
  pendingFleetEffects(save, state, "c1")?.(save);
  assertSame(save.portOfCall, null, "a delayed closed course is cleared");
});

test("Sound the Shoals rerolls one chart card, connects it, and never runs twice", () => {
  const save = captainSave("FS", "a");
  save.currentRound = 2;
  save.phase = "chart";
  save.portOfCall = null;
  save.route = [{ round: 1, port: "Quanzhou Port" }];
  save.chart = {
    leg: 1,
    rounds: [1, 2],
    columns: [
      [
        {
          port: "Quanzhou Port",
          leads: ["Ningbo Port", "Hangzhou Port", "Xiamen Port"],
        },
      ],
      [
        { port: "Ningbo Port", leads: [] },
        { port: "Hangzhou Port", leads: [] },
        { port: "Xiamen Port", leads: [] },
      ],
    ],
    traits: {},
  };
  const pristine = JSON.parse(JSON.stringify(save.chart));
  const effects: FleetRoleEffects = {
    round: 2,
    role: "scout",
    extraCargoLots: 0,
    freeReroll: false,
    escortScale: 1,
    shoalsRound: 2,
  };
  assertSame(
    fleetRoleNeeded(save, effects),
    true,
    "the order is waiting for the chart",
  );
  applyFleetRoleEffects(save, effects);
  const column = save.chart.columns[1];
  assertSame(column[0].port, "Ningbo Port", "the assessor's card stays");
  assertSame(column[2].port !== "Xiamen Port", true, "the last card moves");
  assertSame(
    ["Guangzhou Port", "Yangzhou Port", "Wenzhou Port"].includes(
      column[2].port,
    ),
    true,
    "to a port the round can still offer",
  );
  assertSame(
    save.chart.columns[0][0].leads,
    ["Ningbo Port", "Hangzhou Port", column[2].port],
    "the previous column leads to it",
  );
  assertSame(
    save.fleetRole?.appliedOrders,
    [shoalsOrderKey(2)],
    "the order is marked as spent",
  );
  const moved = column[2].port;
  applyFleetRoleEffects(save, effects);
  assertSame(column[2].port, moved, "a reload cannot reroll it again");

  const anchored = captainSave("FSA", "a");
  anchored.currentRound = 2;
  anchored.phase = "chart";
  anchored.portOfCall = "Xiamen Port";
  anchored.route = [
    { round: 1, port: "Quanzhou Port" },
    { round: 2, port: "Xiamen Port" },
  ];
  const anchoredChart = JSON.parse(JSON.stringify(pristine));
  anchored.chart = anchoredChart;
  applyFleetRoleEffects(anchored, effects);
  assertSame(
    anchoredChart.columns[1][2].port,
    "Xiamen Port",
    "the port the captain is standing on is never rerolled",
  );
  assertSame(
    anchoredChart.columns[1][1].port !== "Hangzhou Port",
    true,
    "the card before it moves instead",
  );

  const noChart = captainSave("FSN", "a");
  noChart.currentRound = 2;
  noChart.chart = null;
  applyFleetRoleEffects(noChart, effects);
  assertSame(
    noChart.fleetRole?.appliedOrders,
    [],
    "nothing is spent before the chart exists",
  );
});

test("Sound the Shoals never deals a Mirage without its Tiding, or a port that leads back to itself", () => {
  let moved = 0;
  for (let n = 0; n < 1500; n++) {
    const save = createInitialGameState(
      0,
      20,
      1,
      (["fair_winds", "open_waters", "monsoon"] as const)[n % 3],
      { mode: "horizon", seedBase: `shoals:${n}` },
    );
    beginVoyage(save, { seedBase: `shoals:${n}` }, []);
    const chart = save.chart!;
    const before = new Set(chart.columns[0].map((c) => c.port));
    applyFleetRoleEffects(save, {
      round: 1,
      role: "scout",
      extraCargoLots: 0,
      freeReroll: false,
      escortScale: 1,
      shoalsRound: 1,
    });
    const card = chart.columns[0].find((c) => !before.has(c.port));
    if (!card) continue;
    moved++;
    assert(
      chart.traits[card.port] !== "mirage" || !!card.tiding,
      `voyage ${n}: ${card.port} promises a Tiding it does not have`,
    );
    assert(
      !card.leads.includes(card.port),
      `voyage ${n}: ${card.port} leads back to itself`,
    );
  }
  assert(moved > 1400, `only ${moved} cards moved`);
});

test("a Scout in a narrow channel rerolls the other reachable card to avoid a self-loop", () => {
  const save = captainSave("roles", "0", "fair_winds");
  save.currentRound = 2;
  save.route = [{ round: 1, port: "Ningbo Port" }];
  const chart = save.chart!;
  const oldOptions = chartOptions(save).map((c) => c.port);
  const next = chart.columns[2].map((c) => c.port);
  assertSame(oldOptions, ["Guangzhou Port", "Yangzhou Port"], "narrow route");
  const s = roled("scout", "merchantman");
  assert(placeFleetOrder(s, "c1", 2).ok, "order given");
  applyFleetRoleEffects(save, fleetRoleEffects(s, "c1", 2)!);
  const changed = chartOptions(save).filter(
    (c) => !oldOptions.includes(c.port),
  );
  assertSame(changed.length, 1, "one new reachable port");
  const [card] = changed;
  assert(!next.includes(card.port), "no port repeats next round");
  assert(
    !card.leads.includes(card.port),
    "the new card cannot lead back to itself",
  );
  assert(
    chart.traits[card.port] !== "mirage" || !!card.tiding,
    "Mirage keeps a Tiding",
  );
});

test("a Scout cannot reroll a locked course or bypass a Blockade by moving the closed card", () => {
  const s = roled("scout", null);
  const save = captainSave("roles", "0", "fair_winds");
  save.currentRound = 2;
  save.route = [
    { round: 1, port: "Ningbo Port" },
    { round: 2, port: "Guangzhou Port" },
  ];
  save.portOfCall = "Guangzhou Port";
  const desk = () => fleetDesk(s, save, "c1", { phase: "chart", round: 2 });
  assert(desk().canOrder, "an alternative is still open");
  save.templeUsedRound = 2;
  assert(!desk().canOrder, "a Temple decision locks the course");
  save.templeUsedRound = null;
  s.blockade = { round: 2, port: "Yangzhou Port" };
  applyFleetRedSailsEffects(save, fleetRedSailsEffects(s, "c1", 2)!);
  assertSame(
    chartOptions(save).map((c) => c.port),
    ["Guangzhou Port"],
    "only the chosen card remains",
  );
  assert(!desk().canOrder && desk().orderBlock !== null, "nothing to reroll");
  const before = JSON.stringify(save.chart);
  applyFleetRoleEffects(save, {
    ...fleetRoleEffects(s, "c1", 2)!,
    shoalsRound: 2,
  });
  assertSame(
    JSON.stringify(save.chart),
    before,
    "a late order cannot open a blocked path",
  );
});

test("Scout draws across all legs preserve chart routes or decline an exhausted pool", () => {
  let draws = 0;
  let exhausted = 0;
  for (const difficulty of TIERS) {
    for (let n = 0; n < 64; n++) {
      const seedBase = `roles:${n}`;
      const save = createInitialGameState(0, 20, n % 5, difficulty, {
        mode: "horizon",
        seedBase,
      });
      beginVoyage(save, { seedBase }, []);
      const fleet = roled("scout", null);
      fleet.difficulty = difficulty;
      for (let round = 1; round <= save.assessments.at(-1)!.round; round++) {
        save.currentRound = round;
        const chart = ensureChart(save)!;
        const offset = round - chart.rounds[0];
        const next = chart.columns[offset + 1];
        if (!next) {
          save.route.push({ round, port: chart.columns[offset][0].port });
          continue;
        }
        fleet.leg = chart.leg;
        const prior = chart.columns[offset - 1] ?? [
          { port: save.route.at(-1)?.port },
        ];
        for (const { port } of prior) {
          const game = {
            ...save,
            chart: structuredClone(chart),
            route: port ? [{ port, round: round - 1 }] : [],
          };
          const original = chartOptions(game).map((c) => c.port);
          const desk = fleetDesk(fleet, game, "c1", { round, phase: "chart" });
          if (!desk.canOrder) {
            exhausted++;
            assertSame(
              desk.orderBlock,
              "no_port_to_reroll",
              "unavailable draw explained",
            );
            continue;
          }
          draws++;
          applyFleetRoleEffects(game, {
            ...fleetRoleEffects(fleet, "c1", round)!,
            shoalsRound: round,
          });
          const added = chartOptions(game).filter(
            (c) => !original.includes(c.port),
          );
          assertSame(added.length, 1, "one new reachable stop");
          const [card] = added;
          assert(
            card.port !== port && !next.some((c) => c.port === card.port),
            "no repeat",
          );
          assert(
            chart.traits[card.port] !== "mirage" || !!card.tiding,
            "story at the Mirage",
          );
          if (offset === 0 && chart.leg > 1) {
            const opened = chartNewPortsForLeg(chart.leg);
            assert(
              game.chart.columns[0].some((c) => opened.includes(c.port)),
              "new waters remain",
            );
          }
        }
      }
    }
  }
  assert(
    draws > 3500 && exhausted > 0,
    "both normal and exhausted pools reached",
  );
});

test("the Merchantman's lot and Open the Market add cargo lots at the quay", () => {
  const lone = captainSave("FM", "a");
  lone.currentRound = 2;
  startPhase1(lone, { seedBase: lone.seedBase }, []);
  const merchant = captainSave("FM", "a");
  merchant.currentRound = 2;
  merchant.fleetRole = {
    epoch: merchant.voyageEpoch,
    round: 2,
    extraCargoLots: FLEET_MERCHANT_LOT + FLEET_MARKET_ORDER_LOTS,
    freeReroll: false,
    escortScale: 1,
    appliedOrders: [],
  };
  startPhase1(merchant, { seedBase: merchant.seedBase }, []);
  assertSame(
    merchant.resourceCards.length - lone.resourceCards.length,
    FLEET_MERCHANT_LOT + FLEET_MARKET_ORDER_LOTS,
    "four more lots on the quay",
  );
});

test("the Warship halves the price of an escort", () => {
  const save = captainSave("FW", "a");
  save.money = 1000;
  const normal = escortCost(save);
  assertSame(normal, 120, "Open Waters charges twelve percent");
  save.fleetRole = {
    epoch: save.voyageEpoch,
    round: save.currentRound,
    extraCargoLots: 0,
    freeReroll: false,
    escortScale: FLEET_WARSHIP_ESCORT_SCALE,
    appliedOrders: [],
  };
  assertSame(
    escortCost(save),
    normal / 2,
    "the Warship's escort is half price",
  );
});

test("Signal Flags frees the round's boon reroll without spending the Free Trader's own", () => {
  const save = captainSave("FB", "a");
  save.origin = "free_trader";
  save.assessments[save.currentRound - 1].edict = "grain_inspector";
  save.originRerollLeg = horizonLegFor(save.difficulty, save.currentRound);
  startBoonDrafting(save, []);
  assertSame(
    boonRerollCost(save),
    10,
    "a spent Free Trader reroll costs 10 Gold",
  );
  save.fleetRole = {
    epoch: save.voyageEpoch,
    round: save.currentRound,
    extraCargoLots: 0,
    freeReroll: true,
    escortScale: 1,
    appliedOrders: [],
  };
  assertSame(boonRerollCost(save), 0, "Signal Flags makes it free");
  const gold = save.money;
  const spent = save.originRerollLeg;
  const logs: LogLine[] = [];
  swapBoonChoices(save, logs);
  assertSame(save.money, gold, "nothing leaves the purse");
  assertSame(
    save.originRerollLeg,
    spent,
    "the Free Trader's own free reroll is not spent by the fleet's",
  );
  assertSame(save.boonSwapUsed, true, "the swap is used");
  assert(
    english(logs).some((line) => line.includes("Signal Flags")),
    "the log credits the Flagship's order",
  );
});

test("every role holds one order, and every order is explained in both languages", () => {
  assertSame(
    FLEET_ORDER_IDS,
    ["signal_flags", "open_market", "broadside", "sound_shoals", "open_stores"],
    "the complete set of Fleet Orders",
  );
  assertSame(
    [...new Set(Object.values(FLEET_ROLE_ORDER))].sort(),
    [...FLEET_ORDER_IDS].sort(),
    "each role has a different order and every order belongs to a role",
  );
  for (const order of FLEET_ORDER_IDS) {
    const help = FLEET_ORDER_HELP[order];
    assert(help.en.length > 0 && help.zh.length > 0, `${order} is explained`);
    assert(!/[A-Za-z]/.test(help.zh), `${order} Chinese has no English`);
  }
  const events: FleetEvent[] = [
    {
      kind: "order_used",
      userId: "c1",
      role: "flagship",
      order: "signal_flags",
    },
    {
      kind: "order_used",
      userId: "c2",
      role: "quartermaster",
      order: "open_stores",
      targetUserId: "c3",
    },
    { kind: "wages_paid", userId: "c3", amount: 8, treasury: 12 },
    { kind: "treasury_interest", amount: 5, treasury: 55 },
  ];
  for (const e of events) {
    const en = fleetEventText(e, "en", (id) =>
      id === "c3" ? "Captain Lin" : "Captain Wu",
    );
    const zh = fleetEventText(e, "zh", (id) => (id === "c3" ? "林舟" : "吴帆"));
    assert(en.length > 0 && /[A-Za-z]/.test(en), `${e.kind} has English text`);
    assert(!/[A-Za-z]/.test(zh), `${e.kind} Chinese has no English: ${zh}`);
  }
});

test("the Quartermaster's share buys a rescued captain's full shortfall from a smaller purse", () => {
  const { s, saves } = fleetWithSaves("open_waters", [0, 100]);
  s.captains[0].role = "quartermaster";
  fund(s, 40);
  const plan = planFleetSettlement(s, 2, saves, new Map([["c1", 18]]));
  assert(plan !== null, "the fleet acted");
  assertSame(plan.verdict.rescues, { c1: 18 }, "the captain is saved in full");
  assertSame(
    [plan.verdict.credits, s.treasury],
    [undefined, 40 - 14],
    "the Treasury paid three quarters of the 18 Gold",
  );
});

test("Open the Stores pays the target's wages from the Treasury before Rescues", () => {
  const { s, saves } = fleetWithSaves("open_waters", [100, 100]);
  const target = saves.get("c2")!;
  target.phase = "worker_mgmt";
  hireWorker(target, "weaver", []);
  target.phase = 3;
  target.money = 0;
  s.captains[0].role = "quartermaster";
  fund(s, 50);
  const record = placeFleetOrder(s, "c1", 2, "c2", true);
  assert(record.ok, "the Quartermaster opens the stores");
  const bills = settlementBills(target);
  const plan = planFleetSettlement(s, 2, saves, new Map([["c2", bills]]));
  assert(plan !== null, "the fleet acted");
  assertSame(plan.verdict.credits, { c2: 8 }, "the Weaver's wage is paid");
  assertSame(
    plan.verdict.rescues,
    { c2: bills - 8 },
    "the credit lowers the shortfall the Treasury must rescue",
  );
  const cost = bills - 8 - Math.floor((bills - 8) / 4);
  assertSame(
    s.treasury,
    50 - 8 - cost,
    "the wages and the quartered Rescue leave the Treasury",
  );
  assertSame(
    plan.events.filter((e) => e.kind === "wages_paid"),
    [{ kind: "wages_paid", userId: "c2", amount: 8, treasury: 42 }],
    "and the log says so",
  );

  const broke = fleetWithSaves("open_waters", [100, 100]);
  const unfunded = broke.saves.get("c2")!;
  unfunded.phase = "worker_mgmt";
  hireWorker(unfunded, "weaver", []);
  unfunded.phase = 3;
  broke.s.captains[0].role = "quartermaster";
  fund(broke.s, 20);
  assert(placeFleetOrder(broke.s, "c1", 2, "c2", true).ok, "opened");
  broke.s.redSails = 1;
  assert(
    bountyRedSails(broke.s, "c2").ok,
    "a later bounty emptied the Treasury",
  );
  assertSame(
    planFleetSettlement(broke.s, 2, broke.saves, new Map()),
    null,
    "an empty Treasury pays nothing, and nothing else is owed",
  );
});

suite("Red Sails 赤帆");

// A Formation for tests that do not need the server's plan.
function formationAt(
  round: number,
  ports: Record<string, string>,
): FleetFormation {
  return {
    round,
    seed: "seed",
    ports,
    rendezvous: false,
    wide: new Set(Object.values(ports)).size >= FORMATION_WIDE_PORTS,
  };
}

test("the Red Sails stages come from one table, and every stage has its help", () => {
  assertSame(
    [0, 2, 3, 5, 6, 8, 9, 12].map((level) => redSailsStageId(level)),
    [
      "quiet",
      "quiet",
      "sighted",
      "sighted",
      "blockade",
      "blockade",
      "lord",
      "lord",
    ],
    "stage by level",
  );
  assertSame(redSailsStage(10), RED_SAILS_STAGES[3], "the Lord's row");
  assertSame(redSailsStage(7), RED_SAILS_STAGES[2], "the Blockade's row");
  for (const id of ["quiet", "sighted", "blockade", "lord"] as const) {
    assert(RED_SAILS_STAGE_HELP[id].en.length > 0, `${id} has English`);
    assert(
      !/[A-Za-z]/.test(RED_SAILS_STAGE_HELP[id].zh),
      `${id} Chinese has no English`,
    );
  }
});

test("the Red Sails rise for the round, for a wide fleet and for ships at Pirate Waters", () => {
  const s = fleet("open_waters");
  const lone = formationAt(2, {
    c1: "Quanzhou Port",
    c2: "Guangzhou Port",
  });
  assertSame(
    raiseRedSails(s, 2, lone, 0, "hero:shared", 1),
    [{ kind: "red_sails_rise", amount: 1, level: 1 }],
    "one for the round",
  );
  assertSame(s.redSails, 1, "one level");
  assertSame(
    raiseRedSails(s, 2, lone, 0, "hero:shared", 1),
    [],
    "the same round never raises twice",
  );
  const wide = formationAt(3, {
    c1: "Quanzhou Port",
    c2: "Guangzhou Port",
  });
  wide.wide = true;
  assertSame(
    raiseRedSails(s, 3, wide, 2, "hero:shared", 1),
    [{ kind: "red_sails_rise", amount: 4, level: 5 }],
    "the round, the wide spread and two ships at Pirate Waters",
  );
  s.redSails = fleetTier("open_waters").redSailsCap;
  const atCap = raiseRedSails(s, 4, null, 0, "hero:shared", 1);
  assertSame(
    s.redSails,
    fleetTier("open_waters").redSailsCap,
    "never above the cap",
  );
  assert(
    !atCap.some((e) => e.kind === "red_sails_rise"),
    "nothing rises at the cap",
  );
});

test("a Blockade closes one chart port on the next round, never the assessor's", () => {
  const s = fleet("open_waters");
  s.redSails = RED_SAILS_BLOCKADE_FROM - 1;
  const events = raiseRedSails(
    s,
    2,
    formationAt(2, { c1: "Quanzhou Port" }),
    0,
    "hero:shared",
    7,
  );
  assertSame(s.redSails, RED_SAILS_BLOCKADE_FROM, "at the Blockade stage");
  const blockade = events.find((e) => e.kind === "red_sails_blockade");
  assert(blockade?.kind === "red_sails_blockade", "the blockade is announced");
  if (blockade?.kind !== "red_sails_blockade") return;
  assertSame(
    s.blockade,
    { round: 3, port: blockade.port },
    "closes next round",
  );
  assert(
    fleetEventText(blockade, "en", () => "").includes("round 3"),
    "the log names the affected round",
  );
  assert(
    fleetEventText(blockade, "zh", () => "").includes("第 3 回合"),
    "海图封锁下回合才生效",
  );
  assertSame(
    blockade.port,
    blockadePortFor("open_waters", 3, "hero:shared", 7),
    "the same draw again",
  );
  const leg = horizonLegFor("open_waters", 3);
  assertSame(
    blockade.port,
    blockadePortFor("open_waters", 3, "hero:shared", 7),
    "deterministic",
  );
  assert(
    blockade.port !== assessorPortForLeg("hero:shared", 7, leg),
    "never the assessor's port",
  );
  assert(
    chartPortsForLeg(leg).includes(blockade.port),
    "a port of the next leg's chart",
  );
  lowerRedSails(s, 1, "bounty");
  assertSame(s.blockade, null, "below the stage, no port stays closed");
  const last = fleet("open_waters");
  last.redSails = 7;
  raiseRedSails(last, 12, null, 0, "hero:shared", 1);
  assertSame(last.blockade, null, "no chart after the final round");
});

test("a Blockade hits a real shared chart card and leaves Rendezvous open", () => {
  for (const difficulty of TIERS) {
    for (let epoch = 0; epoch < 12; epoch++) {
      const seedBase = "blockade:shared";
      const save = createInitialGameState(0, 21, epoch, difficulty, {
        mode: "horizon",
        seedBase,
      });
      const s = fleet(difficulty);
      s.ensign = 8;
      s.redSails = 9;
      for (let round = 2; round <= save.maxRounds; round++) {
        save.currentRound = round;
        const chart = ensureChart(save)!;
        const cards = chart.columns[chart.rounds.indexOf(round)];
        const assessor = chart.columns.at(-1)![0].port;
        const events = raiseRedSails(s, round - 1, null, 0, seedBase, epoch);
        const event = events.find((e) => e.kind === "red_sails_blockade");
        const location = `${difficulty} epoch ${epoch} round ${round}`;
        if (cards.length === 1) {
          assert(
            !event && !s.blockade,
            `no false closure during Rendezvous at ${location}`,
          );
          continue;
        }
        assert(
          event?.kind === "red_sails_blockade",
          `a closure at ${location}`,
        );
        assert(
          cards.some((c) => c.port === event.port),
          `${event.port} absent at ${location}`,
        );
        assert(event.port !== assessor, `no assessor at ${location}`);
        applyFleetRedSailsEffects(save, fleetRedSailsEffects(s, "c1", round)!);
        assertSame(
          chartOptions(save).length,
          cards.length - 1,
          `one card closed at ${location}`,
        );
      }
      raiseRedSails(s, save.maxRounds, null, 0, seedBase, epoch);
      assertSame(s.blockade, null, "the voyage keeps no old blockade");
    }
  }
});

test("convoys combine Pirate Waters, Divine Wind, Seamanship, Red Sky and Warship cover", () => {
  const ports = ["Quanzhou Port", "Hakata Port", "Ningbo Port"];
  for (const size of [2, 3, 4]) {
    const crew = fleet("open_waters", size).captains;
    const saves = new Map(
      crew.map(({ userId }) => {
        const save = captainSave("ports", userId);
        save.currentRound = 10;
        const chart = ensureChart(save)!;
        chart.traits = {
          [ports[0]]: "pirate_waters",
          [ports[1]]: "divine_wind",
        };
        return [userId, save] as const;
      }),
    );
    for (let route = 0; route < 3 ** size; route++) {
      const courses = new Map(
        crew.map(
          ({ userId }, i) =>
            [userId, ports[Math.floor(route / 3 ** i) % 3]] as const,
        ),
      );
      const choices = [...courses.values()];
      const waters = choices.filter((p) => p === ports[0]).length;
      const wide = new Set(choices).size === 3;
      for (const ensign of [0, 5])
        for (const deep of [false, true]) {
          const s = fleet("open_waters", size);
          s.leg = 3;
          s.ensign = ensign;
          s.captains[0].role = "warship";
          if (deep) s.talents = ["seamanship_1", "seamanship_2"];
          const plan = planFleetFormation(s, 10, courses, saves, FORM_SEED)!;
          s.formation = plan.formation;
          const level = 1 + Number(wide) + waters;
          raiseRedSails(
            s,
            10,
            s.formation,
            pirateWatersShips(s.formation.ports, saves),
            "ports",
            0,
          );
          assertSame(
            s.redSails,
            level,
            "rise per occupied Pirate Waters port and wide spread",
          );
          for (const cover of [false, true]) {
            if (cover)
              assert(
                reportEscortCover(s, "c1", 10, choices[0]).ok,
                "Warship hires",
              );
            for (const [id, save] of saves) {
              const port = courses.get(id)!;
              save.portOfCall = port;
              applyFleetFormation(save, s.formation, id);
              applyFleetTalentEffects(save, fleetTalentEffects(s, id, 10)!);
              applyFleetRedSailsEffects(save, fleetRedSailsEffects(s, id, 10)!);
              const safe =
                level < (ensign ? 2 : 3) ||
                port === ports[1] ||
                (cover && port === choices[0]);
              const mates = choices.filter((p) => p === port).length - 1;
              const risk =
                (port === ports[0] ? 40 : 30) - mates * (deep ? 15 : 10);
              assertClose(
                raidChance(save),
                safe ? 0 : Math.max(5, risk) / 100,
                1e-9,
                `size ${size}, route ${route}, ensign ${ensign}, deep ${deep}, cover ${cover}, ${id}`,
              );
            }
          }
        }
    }
  }
});

test("only a sailing captain may spend the Treasury on a bounty", () => {
  const s = fleet("open_waters");
  s.treasury = 40;
  s.redSails = 5;
  layUpCaptain(s, "c1");
  const before = structuredClone(s);
  assertSame(
    bountyRedSails(s, "c1"),
    { ok: false, reason: "captain_laid_up" },
    "ship laid up",
  );
  assertSame(
    bountyRedSails(s, "ghost"),
    { ok: false, reason: "unknown_captain" },
    "nonmember",
  );
  assertSame(s, before, "refusal leaves Gold and threat intact");
});

test("each ship at a Pirate Waters port counts once", () => {
  const a = captainSave("PW", "a");
  const b = captainSave("PW", "b");
  const chart = a.chart;
  assert(chart !== null, "a chart");
  if (!chart) return;
  const port = chart.columns[0][0].port;
  chart.traits[port] = "pirate_waters";
  const chartB = b.chart;
  assert(chartB !== null, "a second chart");
  if (!chartB) return;
  chartB.traits[port] = "pirate_waters";
  const ports = { a: port, b: "Goryeo Port" };
  const saves = new Map<string, GameState | null>([
    ["a", a],
    ["b", b],
    ["x", null],
  ]);
  assertSame(pirateWatersShips(ports, saves), 1, "one ship in pirate waters");
  assertSame(pirateWatersShips({ a: port, b: port }, saves), 2, "both there");
  assertSame(
    pirateWatersShips({ c: port }, saves),
    0,
    "a captain with no save",
  );
});

test("the round's Red Sails effects reach the engine through one guarded hook", () => {
  const s = fleet("open_waters");
  s.redSails = 2;
  s.formation = formationAt(5, {
    c1: "Quanzhou Port",
    c2: "Guangzhou Port",
  });
  const calm = fleetRedSailsEffects(s, "c1", 5);
  assert(calm !== null, "a captain in the fleet");
  if (!calm) return;
  assertSame(calm.raids, false, "below Sails Sighted, no raids");
  const save = captainSave("RE", "c1");
  save.currentRound = 5;
  save.phase = "chart";
  assert(fleetRedSailsNeeded(save, calm), "the save lacks the hook");
  applyFleetRedSailsEffects(save, calm);
  assertSame(fleetRaidsAllowed(save), false, "quiet seas stop the roll");
  assertSame(raidChance(save), 0, "no pirate roll at Quiet Seas");
  assertSame(fleetRedSailsNeeded(save, calm), false, "nothing left to write");
  const hook = save.redSails;
  applyFleetRedSailsEffects(save, calm);
  assertSame(save.redSails, hook, "the same hook object is kept");
  s.redSails = RED_SAILS_RAID_FROM;
  const sighted = fleetRedSailsEffects(s, "c1", 5);
  assert(sighted !== null && sighted.raids, "Sails Sighted allows raids");
  if (!sighted) return;
  applyFleetRedSailsEffects(save, sighted);
  assert(fleetRaidsAllowed(save), "raids allowed");
  assert(raidChance(save) > 0, "the tier's odds apply");
  assertSame(fleetClosedPort(save), null, "no port is closed");
  assertSame(fleetEscortCoversPort(save), false, "no escort covers it");
});

test("a Blockade's closed port leaves the chart and clears a course set for it", () => {
  const s = fleet("open_waters");
  s.redSails = 7;
  const save = captainSave("RC", "c1");
  const chart = save.chart;
  assert(chart !== null, "a chart");
  if (!chart) return;
  save.phase = "chart";
  const round = save.currentRound;
  const closed = chart.columns[0][0].port;
  s.formation = formationAt(round, { c1: closed });
  s.blockade = { round, port: closed };
  const effects = fleetRedSailsEffects(s, "c1", round);
  assert(effects !== null, "effects");
  if (!effects) return;
  assertSame(effects.closedPort, closed, "the closed port for the round");
  save.portOfCall = closed;
  save.route = [{ round, port: closed }];
  applyFleetRedSailsEffects(save, effects);
  assertSame(fleetClosedPort(save), closed, "the engine reads it");
  assertSame(save.portOfCall, null, "the course is cleared");
  assertSame(save.route, [], "and its route entry");
  assert(
    !chartOptions(save).some((c) => c.port === closed),
    "the closed port is not offered",
  );
});

test("the Warship's hunt costs 15 Gold once a round; a bounty costs 10 Gold a captain", () => {
  const s = roled("warship", null);
  fund(s, RED_SAILS_HUNT_COST + 5);
  s.redSails = 5;
  const hunt = huntRedSails(s, "c1", 2);
  assert(hunt.ok, "the hunt is accepted");
  assertSame(
    [s.redSails, s.treasury],
    [5 - RED_SAILS_HUNT_CUT, 5],
    "two levels, 15 Gold",
  );
  assertSame(
    hunt.ok ? hunt.value.kind : null,
    "red_sails_fall",
    "a fall is reported",
  );
  assertSame(
    huntRedSails(s, "c1", 2),
    { ok: false, reason: "hunt_used" },
    "once a round",
  );
  assertSame(
    huntRedSails(s, "c2", 2),
    { ok: false, reason: "not_warship" },
    "only the Warship",
  );
  assertSame(
    huntRedSails(s, "c1", 3),
    { ok: false, reason: "not_enough_treasury" },
    "the Treasury must pay",
  );
  s.treasury = 100;
  s.redSails = 0;
  assertSame(
    huntRedSails(s, "c1", 3),
    { ok: false, reason: "red_sails_calm" },
    "nothing to hunt",
  );
  const bounty = fleet("open_waters");
  fund(bounty, 25);
  bounty.redSails = 4;
  const paid = bountyRedSails(bounty, "c1");
  assert(paid.ok, "a bounty is accepted");
  assertSame(
    [bounty.redSails, bounty.treasury],
    [4 - RED_SAILS_BOUNTY_CUT, 25 - RED_SAILS_BOUNTY_PER_CAPTAIN * 2],
    "one level, 20 Gold",
  );
  assertSame(
    bountyRedSails(bounty, "c1"),
    { ok: false, reason: "not_enough_treasury" },
    "10 Gold a captain each time",
  );
});

test("a fleetmate at the Warship's port is told to wait while it may still hire", () => {
  const s = roled("warship", null);
  const near = (id: string) => fleetRedSailsEffects(s, id, 4)?.escortNear;
  s.formation = formationAt(4, { c1: "Quanzhou Port", c2: "Quanzhou Port" });
  assertSame([near("c1"), near("c2")], [false, true], "only the fleetmate");
  s.captains[0].status = "laid_up";
  assertSame(near("c2"), false, "a laid up Warship will not hire");
  s.captains[0].status = "sailing";
  assert(reportEscortCover(s, "c1", 4, "Quanzhou Port").ok, "it hires");
  const covered = fleetRedSailsEffects(s, "c2", 4);
  assertSame(
    [covered?.escortNear, covered?.escortCover],
    [false, true],
    "then the ship is covered, with nothing left to wait for",
  );
  s.formation = formationAt(4, { c1: "Quanzhou Port", c2: "Goryeo Port" });
  s.covered = null;
  assertSame(near("c2"), false, "another port hears nothing");
});

test("the Warship's escort covers its own port for the round, and no other", () => {
  const s = roled("warship", null);
  s.formation = formationAt(4, {
    c1: "Quanzhou Port",
    c2: "Goryeo Port",
  });
  assertSame(
    reportEscortCover(s, "c1", 4, "Goryeo Port"),
    { ok: false, reason: "invalid_target" },
    "not the Warship's own port",
  );
  assertSame(
    reportEscortCover(s, "c2", 4, "Goryeo Port"),
    { ok: false, reason: "not_warship" },
    "only the Warship reports",
  );
  const report = reportEscortCover(s, "c1", 4, "Quanzhou Port");
  assert(report.ok, "the report is accepted");
  assertSame(
    report.ok ? report.value : null,
    { kind: "escort_cover", userId: "c1", port: "Quanzhou Port" },
    "the cover is announced",
  );
  assertSame(
    reportEscortCover(s, "c1", 4, "Quanzhou Port"),
    { ok: true, value: null },
    "reconnecting does not announce or record the same escort twice",
  );
  assertSame(
    fleetRedSailsEffects(s, "c1", 4)?.escortCover,
    true,
    "the Warship's port is covered",
  );
  assertSame(
    fleetRedSailsEffects(s, "c2", 4)?.escortCover,
    false,
    "the other port is not",
  );
  const save = captainSave("EC", "c1");
  save.currentRound = 4;
  const effects = fleetRedSailsEffects(s, "c1", 4);
  assert(effects !== null, "effects");
  if (!effects) return;
  applyFleetRedSailsEffects(save, effects);
  assertSame(raidChance(save), 0, "covered ships face no pirate roll");
  s.captains[0].status = "laid_up";
  assertSame(
    fleetRedSailsEffects(s, "c1", 4)?.escortCover,
    false,
    "a laid up ship covers nothing",
  );
});

test("the Lord of the Red Sails takes half the richest purse, unless a Warship shares its port", () => {
  const s = roled("warship", null);
  s.redSails = RED_SAILS_LORD_FROM;
  s.formation = formationAt(6, {
    c1: "Quanzhou Port",
    c2: "Goryeo Port",
  });
  const saveA = captainSave("LD", "c1");
  saveA.money = 40;
  const saveB = captainSave("LD", "c2");
  saveB.money = 100;
  const saves = new Map<string, GameState | null>([
    ["c1", saveA],
    ["c2", saveB],
  ]);
  const struck = resolveRedSailsLord(s, 6, saves);
  assert(struck !== null, "he strikes");
  assertSame(
    struck?.thefts,
    [{ userId: "c2", amount: Math.floor(100 * RED_SAILS_LORD_SHARE) }],
    "half the richest purse",
  );
  assertSame(s.redSails, RED_SAILS_LORD_FROM, "the level stays while he sails");
  const guarded = roled("warship", null);
  guarded.redSails = RED_SAILS_LORD_FROM;
  guarded.formation = formationAt(6, {
    c1: "Quanzhou Port",
    c2: "Quanzhou Port",
  });
  const guard = resolveRedSailsLord(guarded, 6, saves);
  assertSame(guard?.thefts, [], "no theft");
  assertSame(
    guarded.redSails,
    RED_SAILS_LORD_FROM - RED_SAILS_LORD_CUT,
    "driven off, three levels down",
  );
  assertSame(guard?.events[0]?.kind, "red_sails_lord", "one line");
});

test("the Lord rounds down after bills, taking at least 1 Gold only from a nonempty purse", () => {
  const s = roled(null, null);
  s.redSails = RED_SAILS_LORD_FROM;
  const saves = new Map([["c1", captainSave("LD", "c1")]]);
  for (const [balance, expected] of [
    [0, 0],
    [1, 1],
    [3, 1],
    [5, 2],
  ]) {
    const strike = resolveRedSailsLord(s, 6, saves, new Map([["c1", balance]]));
    assertSame(
      strike?.thefts[0]?.amount ?? 0,
      expected,
      `${balance} Gold after bills`,
    );
  }
});

test("the Lord strikes in the fleet settlement, and the theft rides with the verdict", () => {
  const { s, saves } = fleetWithSaves("open_waters", [100, 40]);
  s.redSails = RED_SAILS_LORD_FROM;
  s.formation = formationAt(2, {
    c1: "Quanzhou Port",
    c2: "Goryeo Port",
  });
  const plan = planFleetSettlement(s, 2, saves, new Map());
  assert(plan !== null, "the fleet acted");
  if (!plan) return;
  assertSame(
    plan.verdict.thefts,
    [{ userId: "c1", amount: 41 }],
    "half of the 82 Gold the richer purse holds after 18 Gold of maintenance",
  );
  assert(
    plan.events.some((e) => e.kind === "red_sails_lord" && e.amount === 41),
    "the log says so",
  );
  const save = captainSave("TH", "me");
  save.money = 80;
  applyFleetTheft(save, plan.verdict, "me");
  assertSame(save.money, 80, "another captain is untouched");
  applyFleetTheft(save, plan.verdict, "c1");
  assertSame(save.money, 39, "the struck captain loses the share");
  const poor = captainSave("TH", "me");
  poor.money = 20;
  applyFleetTheft(
    poor,
    { ...plan.verdict, theft: { userId: "c1", amount: 500 } },
    "c1",
  );
  assertSame(poor.money, 0, "never below zero");
});

test("the Lord leaves half of what a captain has once the bills are paid, and judges the richest by it", () => {
  for (const purse of [19, 20, 36, 60, 100, 333]) {
    const { s, saves } = fleetWithSaves("open_waters", [purse, 18]);
    s.redSails = RED_SAILS_LORD_FROM;
    s.formation = formationAt(2, { c1: "Quanzhou Port", c2: "Goryeo Port" });
    const plan = planFleetSettlement(s, 2, saves, new Map());
    assert(plan !== null, "the fleet acted");
    const save = saves.get("c1")!;
    withFleetVerdict(
      (g, l) => finishSettlement(g, l),
      plan.verdict,
      "c1",
    )(save, []);
    const kept = purse - 18;
    assertSame(
      save.money,
      kept - Math.max(1, Math.floor(kept / 2)),
      `a purse of ${purse} loses half of the ${kept} it ends the round with`,
    );
  }
  // The larger purse with the larger payroll is not the richest ship.
  const { s, saves } = fleetWithSaves("open_waters", [100, 90]);
  const crew = saves.get("c1")!;
  for (let i = 0; i < 6; i++)
    crew.workers.weaver.push({
      task: null,
      producedCount: 0,
      isSkilled: false,
    });
  s.redSails = RED_SAILS_LORD_FROM;
  const plan = planFleetSettlement(s, 2, saves, new Map());
  assertSame(
    plan?.verdict.thefts,
    [{ userId: "c2", amount: 36 }],
    "the ship with the most left after its bills",
  );
});

test("a Rescue covers a purse already in debt, so the captain it pays for sails on", () => {
  for (const purse of [-20, -1, 0, 5]) {
    const { s, saves } = fleetWithSaves("open_waters", [purse, 100]);
    fund(s, 100);
    const save = saves.get("c1")!;
    assertSame(settlementShortfall(save), 18 - purse, "the debt counts");
    const plan = planFleetSettlement(
      s,
      2,
      saves,
      new Map([["c1", settlementShortfall(save)]]),
    );
    assert(plan !== null, "the fleet acted");
    assertSame(plan.verdict.rescues, { c1: 18 - purse }, "paid in full");
    withFleetVerdict(
      (g, l) => finishSettlement(g, l),
      plan.verdict,
      "c1",
    )(save, []);
    assertSame(
      [save.money, save.phase, save.gameOver],
      [0, 4, false],
      `a purse of ${purse} pays its bills and sails on`,
    );
  }
});

test("Sound the Shoals always changes a port the captain can choose, when there is one to change", () => {
  let tried = 0;
  for (const difficulty of TIERS)
    for (let n = 0; n < 120; n++) {
      const save = captainSave(`SH${n}`, "a", difficulty);
      const first = chartOptions(save);
      save.route = [{ round: 1, port: first[n % first.length].port }];
      save.portOfCall = null;
      save.currentRound = 2;
      const before = chartOptions(save).map((c) => c.port);
      applyFleetRoleEffects(save, {
        round: 2,
        role: "scout",
        extraCargoLots: 0,
        freeReroll: false,
        escortScale: 1,
        shoalsRound: 2,
      });
      const after = chartOptions(save).map((c) => c.port);
      tried += 1;
      assertSame(after.length, before.length, "as many ports to choose from");
      assertSame(
        after.filter((p) => !before.includes(p)).length,
        1,
        `${difficulty} ${n}: exactly one offered port is new`,
      );
    }
  assert(tried === 360, "every chart was tried");
});

test("rewards that are exactly whole are never a coin or a point short", () => {
  const s = roled(null, null, null);
  s.talents = ["commerce_1", "commerce_2"];
  // 600 base value times 1.3 times 1.15 is exactly 897.
  const price = commissionBasePrice("Hemp");
  const units = 600 / price;
  assert(Number.isInteger(units), "a whole count of Hemp worth 600");
  assertSame(
    commissionReward(s, {
      id: "L1C1",
      leg: 1,
      items: [{ item: "Hemp", line: "loom", units }],
      deliveries: {},
      completed: false,
      expired: false,
    }),
    897,
    "the commission",
  );
  // 18 Reputation on Open Waters under Ensign IV is exactly 31.5.
  assertSame(
    renownPayout(18, 1.25 * ensignRenownMultiplier(4)),
    32,
    "the Renown",
  );
  assertSame(renownPayout(-5, 1.25), 0, "never below nothing");
});

test("the Red Sails fall by three at a leg's end, and a Broadside lifts a Blockade", () => {
  const s = fleet("open_waters");
  s.redSails = 5;
  s.blockade = { round: 3, port: "Quanzhou Port" };
  const events = beginNextLeg(s);
  assertSame(
    events.filter((e) => e.kind === "red_sails_fall"),
    [
      {
        kind: "red_sails_fall",
        amount: RED_SAILS_LEG_DROP,
        level: 2,
        cause: "leg_end",
      },
    ],
    "three at the leg's end",
  );
  assertSame(
    [s.redSails, s.blockade, s.leg],
    [2, null, 2],
    "a new leg, no blockade",
  );
  const order = roled("warship", null);
  order.redSails = RED_SAILS_BLOCKADE_FROM;
  order.blockade = { round: 3, port: "Quanzhou Port" };
  const given = placeFleetOrder(order, "c1", 2);
  assert(given.ok, "the Broadside is given");
  assertSame(
    [order.redSails, order.blockade],
    [RED_SAILS_BLOCKADE_FROM - FLEET_BROADSIDE_CUT, null],
    "four levels, blockade lifted",
  );
});

test("a stored Red Sails row round trips, and malformed entries are dropped", () => {
  const s = roled("warship", null);
  s.redSails = 7;
  s.redSailsRound = 4;
  s.blockade = { round: 5, port: "Quanzhou Port" };
  s.hunts = [{ leg: 1, round: 4, userId: "c1" }];
  s.covered = { round: 4, userId: "c1", port: "Ningbo Port" };
  const raw = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
  assertSame(normalizeFleetState(raw), s, "it round trips");
  raw.blockade = { round: 5, port: "Not a Port" };
  (raw.hunts as unknown[]).push(
    { leg: 1, round: 4, userId: "c1" },
    { leg: 1, round: 4, userId: "c2" },
    { leg: 9, round: 4, userId: "c1" },
  );
  raw.covered = { round: 4, userId: "ghost", port: "Goryeo Port" };
  raw.redSailsRound = -1;
  const damaged = normalizeFleetState(raw);
  assertSame(damaged?.blockade, null, "a port no chart holds closes nothing");
  assertSame(
    damaged?.hunts,
    [{ leg: 1, round: 4, userId: "c1" }],
    "one hunt a round",
  );
  assertSame(damaged?.covered, null, "a cover by a stranger is dropped");
  assertSame(damaged?.redSailsRound, 0, "a negative round reads as none");
});

test("every Red Sails event reads in both languages", () => {
  const name = (id: string) => (id === "c1" ? "甲" : "乙");
  const events: FleetEvent[] = [
    { kind: "red_sails_rise", amount: 2, level: 5 },
    { kind: "red_sails_fall", amount: 3, level: 2, cause: "leg_end" },
    { kind: "red_sails_fall", amount: 2, level: 0, cause: "hunt" },
    { kind: "red_sails_fall", amount: 1, level: 0, cause: "bounty" },
    { kind: "red_sails_blockade", port: "Quanzhou Port" },
    { kind: "red_sails_lord", userId: "c1", amount: 40, level: 9 },
    { kind: "red_sails_lord", userId: "c1", amount: 0, level: 6 },
    { kind: "escort_cover", userId: "c2", port: "Goryeo Port" },
  ];
  for (const event of events) {
    assert(
      fleetEventText(event, "en", name).length > 0,
      `${event.kind} has English`,
    );
    assert(
      !/[A-Za-z]/.test(fleetEventText(event, "zh", name)),
      `${event.kind} Chinese has no English`,
    );
  }
});

suite("Grand Commissions 大宗订单");

test("each leg opens its trade lines, and every good has a base value", () => {
  assertSame(commissionLinesForLeg(1), ["loom"], "leg 1 opens the Loom");
  assertSame(commissionLinesForLeg(2), ["loom", "kiln"], "leg 2 adds the Kiln");
  assertSame(
    commissionLinesForLeg(3),
    ["loom", "kiln", "southern_seas"],
    "leg 3 adds the Southern Seas",
  );
  assertSame(
    commissionLinesForLeg(5),
    ["loom", "kiln", "southern_seas"],
    "later legs keep all three",
  );
  const ids = new Set(TRADE_LINES.map((l) => l.id));
  for (const line of COMMISSION_LINES) {
    assert(ids.has(line), `${line} is one of the game's trade lines`);
    const goods = COMMISSION_LINE_GOODS[line];
    assert(goods.length >= 2, `${line} sells more than one good`);
    for (const item of goods) {
      const range = COMMODITIES[item]?.basePrice ?? PRODUCT_PRICES[item];
      assert(range !== undefined, `${item} has a market range`);
      assertSame(
        ITEM_NAMES_ZH[item] !== undefined,
        true,
        `${item} has a Chinese name`,
      );
      assertSame(
        commissionBasePrice(item),
        Math.floor((range[0] + range[1]) / 2),
        `${item}'s base value is the middle of its range`,
      );
    }
  }
  assertSame(commissionBasePrice("Brocade"), 80, "Brocade reads 80");
  assertSame(
    commissionBasePrice("Unobtainium"),
    0,
    "an unknown good is worth nothing",
  );
});

test("commissions are drawn from the room seed, three units per captain", () => {
  for (const d of TIERS) {
    const made = makeFleetCommissions(d, 1, 3, "room:shared", 7);
    assertSame(
      made.length,
      fleetTier(d).commissionsPerLeg,
      `${d} offers its own number each leg`,
    );
    for (const c of made) {
      assertSame(c.leg, 1, "the leg is named");
      assert(/^L1C\d+$/.test(c.id), "its id names the leg");
      const total = c.items.reduce((sum, g) => sum + g.units, 0);
      assertSame(
        total,
        COMMISSION_UNITS_PER_CAPTAIN * 3,
        "three units per captain",
      );
      assert(c.items.length >= 2 && c.items.length <= 3, "two or three goods");
      assertSame(
        new Set(c.items.map((g) => g.item)).size,
        c.items.length,
        "distinct goods",
      );
      for (const g of c.items) {
        assert(
          commissionLinesForLeg(1).includes(g.line),
          "only a line the leg has opened",
        );
        assert(
          COMMISSION_LINE_GOODS[g.line].includes(g.item),
          "the line's own good",
        );
        assert(g.units >= 1, "at least one unit");
      }
      assertSame([c.completed, c.expired], [false, false], "it starts open");
      assertSame(c.deliveries, {}, "with nothing delivered");
    }
    assertSame(
      makeFleetCommissions(d, 1, 3, "room:shared", 7),
      made,
      "the same seed gives the same commissions",
    );
  }
  const leg3 = makeFleetCommissions("monsoon", 3, 2, "room:shared", 7);
  for (const c of leg3)
    for (const g of c.items)
      assert(
        commissionLinesForLeg(3).includes(g.line),
        "leg 3 may draw on all three lines",
      );
});

test("a leg's commissions are offered once, and the next leg brings its own", () => {
  const s = fleet("open_waters");
  const first = startFleetCommissions(s, "room:shared", 3);
  const perLeg = fleetTier("open_waters").commissionsPerLeg;
  assertSame(first.length, perLeg, "they are announced");
  assertSame(s.commissions.length, perLeg, "and stored");
  for (const e of first)
    assertSame(e.kind, "commission_new", "as new commissions");
  assertSame(
    startFleetCommissions(s, "room:shared", 3),
    [],
    "a second call adds nothing",
  );
  assertSame(s.commissions.length, perLeg, "and duplicates nothing");
  assertSame(s.honor, 0, "no Fleet Honor yet");
  beginNextLeg(s);
  const second = startFleetCommissions(s, "room:shared", 3);
  assertSame(second.length, perLeg, "leg 2 offers its own");
  assertSame(
    s.commissions.map((c) => c.leg),
    [1, 2],
    "one leg follows another",
  );
});

test("deliveries are capped by the hold, complete the commission, and pay the Treasury", () => {
  const s = fleet("fair_winds", 2);
  startFleetCommissions(s, "room:shared", 1);
  const c = s.commissions[0];
  for (let i = 0; i < c.items.length - 1; i += 1) {
    const g = c.items[i];
    const result = deliverCommission(s, "c1", c.id, g.item, g.units, g.units);
    assert(result.ok, `${g.item} is delivered`);
  }
  const last = c.items[c.items.length - 1];
  const part = deliverCommission(s, "c1", c.id, last.item, 1, 1);
  assert(part.ok, "part of the last good is delivered");
  assertSame(
    [commissionRemaining(c, last.item), c.completed],
    [last.units - 1, false],
    "one unit still wanted",
  );
  const rest = deliverCommission(
    s,
    "c1",
    c.id,
    last.item,
    last.units - 1,
    last.units - 1,
  );
  assert(rest.ok && rest.value.completed, "the last units complete it");
  const value = c.items.reduce(
    (sum, g) => sum + g.units * commissionBasePrice(g.item),
    0,
  );
  assertSame(
    s.treasury,
    Math.floor(value * COMMISSION_REWARD_SCALE),
    "the Treasury receives the reward",
  );
  assertSame(s.honor, COMMISSION_HONOR, "and the fleet one Fleet Honor");
  assertSame(
    c.items.map((g) => commissionDelivered(c, g.item)),
    c.items.map((g) => g.units),
    "every good is fully delivered",
  );
  assertSame(Object.keys(c.deliveries), ["c1"], "all of it by one captain");
  assertSame(
    rest.value.events.map((e) => e.kind),
    ["commission_delivered", "commission_completed"],
    "both events travel with the answer",
  );
  assertSame(
    deliverCommission(s, "c1", c.id, last.item, 1, 1),
    { ok: false, reason: "commission_closed" },
    "a closed commission takes nothing more",
  );

  const other = fleet("fair_winds", 2);
  startFleetCommissions(other, "room:shared", 1);
  const oc = other.commissions[0];
  const g = oc.items[0];
  assertSame(
    deliverCommission(other, "c1", "L9C9", g.item, 1, 1),
    { ok: false, reason: "unknown_commission" },
    "an unknown commission is refused",
  );
  assertSame(
    deliverCommission(other, "c1", oc.id, g.item, 0, 1),
    { ok: false, reason: "invalid_amount" },
    "zero units are refused",
  );
  assertSame(
    deliverCommission(other, "c1", oc.id, g.item, g.units + 1, 99),
    { ok: false, reason: "invalid_amount" },
    "more than was asked is refused",
  );
  assertSame(
    deliverCommission(other, "c1", oc.id, g.item, 1, 0),
    { ok: false, reason: "not_enough_goods" },
    "an empty hold is refused",
  );
  assertSame(
    deliverCommission(other, "ghost", oc.id, g.item, 1, 1),
    { ok: false, reason: "unknown_captain" },
    "a stranger is refused",
  );
  other.captains[0].status = "laid_up";
  assertSame(
    deliverCommission(other, "c1", oc.id, g.item, 1, 1),
    { ok: false, reason: "captain_laid_up" },
    "a laid up ship is refused",
  );
  other.captains[0].status = "sailing";
  other.outcome = "impounded";
  assertSame(
    deliverCommission(other, "c1", oc.id, g.item, 1, 1),
    { ok: false, reason: "voyage_over" },
    "an ended voyage is refused",
  );
});

test("a sailing Merchantman adds a tenth to a commission's reward", () => {
  const s = fleet("fair_winds", 2);
  startFleetCommissions(s, "room:shared", 1);
  const c = s.commissions[0];
  const value = c.items.reduce(
    (sum, g) => sum + g.units * commissionBasePrice(g.item),
    0,
  );
  assertSame(
    commissionReward(s, c),
    Math.floor(value * COMMISSION_REWARD_SCALE),
    "the plain reward",
  );
  s.captains[1].role = "merchantman";
  assertSame(
    commissionReward(s, c),
    Math.floor(
      value * COMMISSION_REWARD_SCALE * (1 + COMMISSION_MERCHANT_BONUS),
    ),
    "a sailing Merchantman adds a tenth",
  );
  s.captains[1].status = "laid_up";
  assertSame(
    commissionReward(s, c),
    Math.floor(value * COMMISSION_REWARD_SCALE),
    "a laid up Merchantman does not",
  );
});

test("Merchantman and Commerce II stack on the base value, rounded once at completion", () => {
  const items = new Set<string>();
  for (const size of [2, 3, 4])
    for (let epoch = 0; epoch < 20; epoch++) {
      for (const merchant of [false, true])
        for (const trade of [false, true]) {
          const s = fleet("monsoon", size);
          s.leg = 3;
          if (merchant) s.captains[0].role = "merchantman";
          if (trade) s.talents = ["commerce_1", "commerce_2"];
          startFleetCommissions(s, "market:shared", epoch);
          for (const c of s.commissions) {
            let base = 0;
            for (const { item, units } of c.items) {
              items.add(item);
              const [low, high] =
                COMMODITIES[item]?.basePrice ?? PRODUCT_PRICES[item];
              base += Math.floor((low + high) / 2) * units;
            }
            const reward = Math.floor(
              (base * 130 * (merchant ? 110 : 100) * (trade ? 115 : 100)) /
                1_000_000,
            );
            const before = s.treasury;
            const honor = s.honor;
            assertSame(commissionReward(s, c), reward, "exact preview");
            for (const { item, units } of c.items)
              for (let i = 0; i < units; i++) {
                const id = s.captains[i % size].userId;
                assert(
                  deliverCommission(s, id, c.id, item, 1, 1).ok,
                  "individual share",
                );
              }
            assertSame(
              [s.treasury - before, s.honor - honor],
              [reward, 1],
              "single payment and Honor",
            );
            assert(
              !deliverCommission(s, "c2", c.id, c.items[0].item, 1, 1).ok,
              "competing delivery loses",
            );
            assertSame(
              [s.treasury - before, s.honor - honor],
              [reward, 1],
              "unchanged after race",
            );
          }
        }
    }
  assertSame(items.size, 14, "all fourteen commission goods exercised");
});

test("an unfinished commission expires at the leg's end and refunds delivered goods", () => {
  const s = fleet("fair_winds", 2);
  startFleetCommissions(s, "room:shared", 1);
  const c = s.commissions[0];
  const g = c.items[0];
  const delivered = deliverCommission(s, "c1", c.id, g.item, 2, 2);
  assert(delivered.ok, "two units are delivered");
  const owed = 2 * commissionBasePrice(g.item);
  s.treasury = owed + 5;
  const expired = expireFleetCommissions(s, 1);
  assertSame(c.expired, true, "the commission expires");
  assertSame(
    expired.refunds,
    { c1: owed },
    "the delivering captain is refunded",
  );
  assertSame(s.treasury, 5, "the Treasury pays it back");
  assertSame(expired.events.length, 1, "one event");
  const event = expired.events[0];
  assertSame(event.kind, "commission_expired", "the expiry event");
  if (event.kind === "commission_expired")
    assertSame(event.refunds, { c1: owed }, "the event names the refunds");
  assertSame(
    expireFleetCommissions(s, 1),
    { events: [], refunds: {} },
    "a closed commission expires once",
  );

  const poor = fleet("fair_winds", 2);
  startFleetCommissions(poor, "room:shared", 1);
  const pc = poor.commissions[0];
  const paid = deliverCommission(poor, "c1", pc.id, pc.items[0].item, 1, 1);
  assert(paid.ok, "one unit is delivered");
  poor.treasury = 1;
  assertSame(
    expireFleetCommissions(poor, 1).refunds,
    { c1: 1 },
    "the refund never exceeds what the Treasury holds",
  );
  assertSame(poor.treasury, 0, "the Treasury is emptied");
});

test("an empty Treasury explains unpaid commission refunds in either language", () => {
  for (const gold of [0, 1]) {
    const s = fleet("fair_winds");
    startFleetCommissions(s, "low-funds", 1);
    const c = s.commissions[0];
    const { item } = c.items[0];
    for (const id of ["c1", "c2"])
      assert(deliverCommission(s, id, c.id, item, 1, 1).ok, "both delivered");
    s.treasury = gold;
    const expired = expireFleetCommissions(s, 1);
    const event = expired.events[0];
    const name = (id: string) => (id === "c1" ? "甲" : "乙");
    for (const locale of ["en", "zh"] as const) {
      const line = fleetEventText(event, locale, name);
      assert(
        line.includes(`乙 ${commissionBasePrice(item)}`),
        `the second captain's shortfall in ${line}`,
      );
      assert(
        line.includes(`甲 ${commissionBasePrice(item) - gold}`),
        `the first captain's shortfall in ${line}`,
      );
    }
    assertSame(
      expired.refunds,
      gold ? { c1: 1 } : {},
      "only paid Gold reaches the save",
    );
  }
});

test("commission refunds stay with the crew when a contributor has left permanently", () => {
  const s = fleet("open_waters", 3);
  startFleetCommissions(s, "crew", 1);
  const c = s.commissions[0];
  const { item } = c.items[0];
  for (const id of ["c1", "c2"])
    assert(deliverCommission(s, id, c.id, item, 1, 1).ok, "both deliver");
  layUpCaptain(s, "c1");
  s.captains[1].status = "laid_up";
  const base = commissionBasePrice(item);
  s.treasury = base * 2;
  const expired = expireFleetCommissions(s, 1);
  assertSame(
    [expired.refunds, s.treasury],
    [{ c2: base }, base],
    "only the ship that can rejoin receives Gold",
  );
});

test("stored shared deliveries cannot exceed the target across two contributors", () => {
  const s = audienceState(2);
  startFleetCommissions(s, "overlap", 0);
  const commission = s.commissions[0];
  const audience = s.audience!;
  for (const [target, good] of [
    [commission, commission.items[0]],
    [audience, audience.levy[0]],
  ] as const) {
    target.deliveries = {
      c1: { [good.item]: good.units },
      c2: { [good.item]: 1 },
    };
  }
  assertSame(
    normalizeFleetCommission(commission, 3),
    null,
    "commission exceeds requested quantity",
  );
  assertSame(
    normalizeFleetAudience(audience, 3, s.captains),
    null,
    "Levy exceeds requested quantity",
  );
});

test("a commission that expires at a leg's end rides the verdict to the captain's save", () => {
  const { s, saves } = fleetWithSaves("open_waters", [100, 100], 4);
  startFleetCommissions(s, "room:shared", 1);
  const c = s.commissions[0];
  const g = c.items[0];
  const delivered = deliverCommission(s, "c1", c.id, g.item, 2, 2);
  assert(delivered.ok, "two units are delivered");
  const owed = 2 * commissionBasePrice(g.item);
  fund(s, 500);
  const plan = planFleetSettlement(s, 4, saves, new Map());
  assert(plan !== null, "the fleet acted");
  assertSame(
    plan?.verdict.commissionRefunds,
    { c1: owed },
    "the refund rides the verdict",
  );
  assert(
    plan?.events.some((e) => e.kind === "commission_expired") === true,
    "the log carries the expiry",
  );
  assertSame(s.leg, 2, "the fleet sails on to leg 2");
  const save = saves.get("c1")!;
  save.money = 100;
  withFleetVerdict(finishSettlement, plan.verdict, "c1")(save, []);
  assertSame(
    save.assessments[0].result,
    "passed",
    "the fleet settled the Assessment",
  );
  assertSame(
    save.money,
    100 - 18 + owed,
    "the captain's purse receives the refund after maintenance",
  );
});

test("Fleet Honor is earned by passing an Assessment, but not by the final one", () => {
  const s = fleet("open_waters", 2);
  fund(s, 140);
  const events = settleFleetTribute(s);
  assertSame(s.honor, FLEET_HONOR_PER_ASSESSMENT, "a pass earns two Honor");
  const paid = events.find((e) => e.kind === "tribute_paid");
  assert(
    paid?.kind === "tribute_paid" && paid.honor === FLEET_HONOR_PER_ASSESSMENT,
    "the event carries the new total",
  );
  const final = fleet("open_waters", 2);
  final.leg = fleetTier("open_waters").legs.length;
  final.treasury = 10_000;
  const end = settleFleetTribute(final);
  assert(
    end.some((e) => e.kind === "triumph"),
    "the final Tribute wins the voyage",
  );
  assertSame(final.honor, 0, "the final Assessment earns no Honor");
});

test("stored commissions are read defensively", () => {
  const s = fleet("fair_winds", 2);
  startFleetCommissions(s, "room:shared", 1);
  const c = s.commissions[0];
  const delivered = deliverCommission(s, "c1", c.id, c.items[0].item, 1, 1);
  assert(delivered.ok, "one unit is delivered");
  s.honor = 3;
  const raw = JSON.parse(JSON.stringify(s));
  assertSame(normalizeFleetState(raw), s, "it round trips");
  raw.honor = -2;
  assertSame(
    normalizeFleetState(raw)?.honor,
    0,
    "a negative Honor reads as none",
  );
  raw.honor = 3;
  const impossible = JSON.parse(JSON.stringify(s));
  impossible.commissions[0].items[0].item = "Unobtainium";
  assertSame(
    normalizeFleetState(impossible)?.commissions,
    [],
    "a commission asking impossible goods is dropped",
  );
  const stranger = JSON.parse(JSON.stringify(s));
  stranger.commissions[0].deliveries.ghost = {
    [stranger.commissions[0].items[0].item]: 1,
  };
  assertSame(
    normalizeFleetState(stranger)?.commissions,
    [],
    "a delivery by a stranger is dropped",
  );
  const duplicate = JSON.parse(JSON.stringify(s));
  duplicate.commissions.push(duplicate.commissions[0]);
  assertSame(
    normalizeFleetState(duplicate)?.commissions.length,
    1,
    "the same commission is kept once",
  );
  const lying = JSON.parse(JSON.stringify(s));
  lying.commissions[0].completed = true;
  assertSame(
    normalizeFleetState(lying)?.commissions,
    [],
    "a commission marked complete without the goods is dropped",
  );
  assertSame(
    normalizeFleetCommission(lying.commissions[0], 3),
    null,
    "and directly",
  );
  assertSame(
    normalizeFleetCommission({ ...c, id: "first" }, 3),
    null,
    "an id that names no leg is dropped",
  );
});

test("every Grand Commission event reads in both languages", () => {
  const name = (id: string) => (id === "c1" ? "甲" : "乙");
  const events: FleetEvent[] = [
    {
      kind: "commission_new",
      commissionId: "L1C1",
      items: [
        { item: "Brocade", units: 4 },
        { item: "Silk", units: 2 },
      ],
    },
    {
      kind: "commission_delivered",
      commissionId: "L1C1",
      userId: "c1",
      item: "Brocade",
      units: 2,
      delivered: 2,
      wanted: 4,
    },
    {
      kind: "commission_completed",
      commissionId: "L1C1",
      reward: 200,
      treasury: 300,
      honor: 2,
    },
    {
      kind: "commission_expired",
      commissionId: "L1C1",
      refunds: { c1: 80, c2: 40 },
      treasury: 50,
    },
    {
      kind: "commission_expired",
      commissionId: "L2C1",
      refunds: {},
      treasury: 50,
    },
  ];
  for (const event of events) {
    const en = fleetEventText(event, "en", name);
    const zh = fleetEventText(event, "zh", name);
    assert(en.length > 0, `${event.kind} has English`);
    assert(!/[A-Za-z]/.test(zh), `${event.kind} Chinese has no English: ${zh}`);
  }
  assertSame(
    fleetCommissionName("L1C1", "zh"),
    "第1航段第1份订单",
    "Chinese names the commission without Latin letters",
  );
  assertSame(
    fleetCommissionName("L1C1", "en"),
    "Leg 1, Commission 1",
    "English names it in words rather than showing its id",
  );
  assertSame(
    fleetItemName("Brocade", "zh"),
    ITEM_NAMES_ZH.Brocade,
    "the game's own good name",
  );
});

test("a confirmed delivery leaves the captain's hold, and the server reads the stored hold", () => {
  const save = captainSave("RD", "me");
  save.inventory.Brocade = 3;
  const raw = JSON.stringify(save);
  assertSame(savedItemCount(raw, "Brocade"), 3, "the stored hold");
  assertSame(savedItemCount(raw, "Bronze Mirror"), 0, "a good not held");
  assertSame(savedItemCount(null, "Brocade"), null, "no save");
  assertSame(
    savedItemCount("{bad json", "Brocade"),
    null,
    "an unreadable save",
  );
  assertSame(applyFleetDelivery(save, "Brocade", 2), 2, "takes two");
  assertSame(save.inventory.Brocade, 1, "the hold falls by them");
  assertSame(
    applyFleetDelivery(save, "Brocade", 5),
    1,
    "a hold that has shrunk is emptied, not overdrawn",
  );
  assertSame(
    applyFleetDelivery(save, "Brocade", 0),
    0,
    "nonsense takes nothing",
  );
});

suite("Fleet Talents 船队天赋");

// The round's Talent effects, with only the named fields changed.
function talentFx(
  round: number,
  over: Partial<FleetTalentEffects> = {},
): FleetTalentEffects {
  return {
    round,
    extraCargoLots: 0,
    vatScale: 1,
    formationCut: 0,
    freightFloor: 0,
    raidWard: false,
    edictScale: 1,
    ...over,
  };
}

test("the twelve Talents come from three branches, four steps each at 1 to 4 Honor", () => {
  assertSame(FLEET_TALENT_IDS.length, 12, "twelve Talents");
  assertSame(FLEET_TALENT_COSTS, [1, 2, 3, 4], "the branch costs");
  assertSame(
    [...FLEET_TALENT_BRANCH_IDS],
    ["commerce", "seamanship", "diplomacy"],
    "three branches",
  );
  for (const branch of FLEET_TALENT_BRANCH_IDS) {
    const info = FLEET_TALENT_BRANCHES[branch];
    assertSame(
      info.talents.length,
      FLEET_TALENT_MAX_LEVEL,
      `${branch} has four steps`,
    );
    info.talents.forEach((entry, i) => {
      const id = talentId(branch, i + 1);
      assert(FLEET_TALENT_IDS.includes(id), `${id} is a Talent`);
      assertSame(talentName(id), entry, `${id} reads its own name`);
      assertSame(talentCost(id), FLEET_TALENT_COSTS[i], `${id}'s cost`);
      assertSame(
        Array.from(entry.zh).length,
        4,
        `${entry.zh} is four characters`,
      );
      assert(!/[A-Za-z]/.test(entry.zh), `${entry.zh} has no English`);
    });
  }
  assertSame(
    [talentBranch("seamanship_3"), talentLevel("seamanship_3")],
    ["seamanship", 3],
    "an id names its branch and step",
  );
  assertSame(
    [
      isFleetTalentId("commerce_1"),
      isFleetTalentId("commerce_5"),
      isFleetTalentId(7),
      isFleetTalentId(null),
    ],
    [true, false, false, false],
    "only a known id is a Talent",
  );
  assertSame(
    [
      talentPurchasable([], "commerce_1"),
      talentPurchasable([], "commerce_2"),
      talentPurchasable(["commerce_1"], "commerce_2"),
      talentPurchasable(["commerce_1"], "commerce_1"),
    ],
    [true, false, true, false],
    "a branch is bought in order",
  );
  assertSame(
    [
      hasFleetTalent([], "commerce_1"),
      hasFleetTalent(["commerce_1"], "commerce_1"),
    ],
    [false, true],
    "whether a Talent is held",
  );
});

test("a Talent is bought only from its first step, and only with Honor to pay", () => {
  const s = fleet("open_waters", 2);
  assertSame(
    buyFleetTalent(s, "commerce_2"),
    { ok: false, reason: "talent_locked" },
    "a later step waits for the first",
  );
  assertSame(
    buyFleetTalent(s, "commerce_1"),
    { ok: false, reason: "not_enough_honor" },
    "no Honor, no Talent",
  );
  s.honor = 2;
  const first = buyFleetTalent(s, "commerce_1");
  assert(first.ok, "the first step is bought");
  assertSame(
    first.ok ? first.value : null,
    { kind: "talent_purchased", talent: "commerce_1", cost: 1, honor: 1 },
    "the purchase event names the cost and the Honor left",
  );
  assertSame([s.honor, s.talents], [1, ["commerce_1"]], "the Honor is spent");
  assertSame(
    buyFleetTalent(s, "commerce_1"),
    { ok: false, reason: "talent_owned" },
    "a bought Talent is not bought twice",
  );
  assertSame(
    buyFleetTalent(s, "commerce_2"),
    { ok: false, reason: "not_enough_honor" },
    "the second step costs two",
  );
  s.honor = 5;
  const second = buyFleetTalent(s, "commerce_2");
  assert(second.ok, "the second step is bought");
  assertSame(
    [s.honor, s.talents],
    [3, ["commerce_1", "commerce_2"]],
    "two steps held",
  );
  assertSame(
    availableTalents(s.talents),
    ["commerce_3", "seamanship_1", "diplomacy_1"],
    "each branch offers its next step",
  );
  assertSame(
    nextTalentFor(s.talents, "commerce"),
    "commerce_3",
    "the next step",
  );
  assertSame(
    nextTalentFor([...FLEET_TALENT_IDS], "commerce"),
    null,
    "a finished branch offers nothing",
  );
  s.honor = 9;
  assert(buyFleetTalent(s, "commerce_3").ok, "the third step");
  assert(buyFleetTalent(s, "commerce_4").ok, "the capstone");
  assertSame(
    nextTalentFor(s.talents, "commerce"),
    null,
    "commerce is complete",
  );
  const ended = fleet("open_waters", 2);
  ended.honor = 9;
  ended.outcome = "completed";
  assertSame(
    buyFleetTalent(ended, "commerce_1"),
    { ok: false, reason: "unknown_talent" },
    "an ended voyage buys nothing",
  );
});

test("Council availability counts remaining ballots, including one currently open", () => {
  for (const difficulty of TIERS) {
    const s = fleet(difficulty);
    const total = difficulty === "fair_winds" ? 1 : 2;
    assertSame(fleetCouncilsLeft(s), total, "no ballot on leg one");
    for (let i = 0; i < total; i++) {
      beginNextLeg(s);
      assertSame(fleetCouncilsLeft(s), total - i, "current Council counts");
      resolveFleetCouncil(s, null);
      assertSame(
        fleetCouncilsLeft(s),
        total - i - 1,
        "an abstention also consumes a Council",
      );
    }
  }
});

test("every Council and Tiding ballot, host and optional Flagship for two to four captains", () => {
  const branches = ["commerce_1", "seamanship_1", "diplomacy_1"] as const;
  const answers = ["a", "b"] as const;
  for (const size of [2, 3, 4]) {
    const s = fleet("open_waters", size);
    for (const host of s.captains)
      for (const flagship of [null, ...s.captains]) {
        for (const captain of s.captains)
          captain.role = captain === flagship ? "flagship" : null;
        const check = <T extends string>(
          options: readonly T[],
          choose: (votes: Record<string, T>) => string | null,
        ) => {
          const radix = options.length + 1; // abstention
          for (let ballot = 0; ballot < radix ** size; ballot++) {
            const picks = s.captains.map(
              (_, i) => options[Math.floor(ballot / radix ** i) % radix],
            );
            // Rank by count, Flagship, host and first position. Each higher
            // priority outweighs every lower priority combined.
            const score = (option: string) =>
              100 * picks.filter((v) => v === option).length +
              20 *
                Number(
                  flagship !== null &&
                    picks[s.captains.indexOf(flagship)] === option,
                ) +
              10 * Number(picks[s.captains.indexOf(host)] === option) -
              picks.findIndex((v) => v === option);
            const expected =
              [...options]
                .filter((o) => picks.includes(o))
                .sort((a, b) => score(b) - score(a))[0] ?? null;
            const votes = Object.fromEntries(
              s.captains.flatMap(({ userId }, i) =>
                picks[i] ? [[userId, picks[i]]] : [],
              ),
            );
            const winner = choose(votes);
            assertSame(
              winner,
              expected,
              `${size} captains, ballot ${ballot}, host ${host.userId}, Flagship ${flagship?.userId}`,
            );
          }
        };
        check(branches, (votes) =>
          councilWinner(votes, s.captains, host.userId, [], 1),
        );
        check(answers, (votes) => tidingWinner(votes, s.captains, host.userId));
      }
  }
});

test("the Council's majority buys, and the Flagship, host or earliest captain breaks a tie", () => {
  const s = fleet("open_waters", 3);
  assertSame(
    councilWinner(
      { c1: "commerce_1", c2: "commerce_1", c3: "seamanship_1" },
      s.captains,
      null,
      [],
      9,
    ),
    "commerce_1",
    "the majority wins",
  );
  assertSame(
    councilWinner(
      { c1: "commerce_1", c2: "seamanship_1" },
      s.captains,
      null,
      [],
      9,
    ),
    "commerce_1",
    "a tie with no Flagship or host vote goes to the earliest captain",
  );
  s.captains[1].role = "flagship";
  assertSame(
    councilWinner(
      { c1: "commerce_1", c2: "seamanship_1" },
      s.captains,
      null,
      [],
      9,
    ),
    "seamanship_1",
    "the Flagship breaks the tie",
  );
  s.captains[1].role = null;
  assertSame(
    councilWinner(
      { c1: "commerce_1", c2: "seamanship_1" },
      s.captains,
      "c2",
      [],
      9,
    ),
    "seamanship_1",
    "then the host",
  );
  assertSame(
    councilWinner(
      { c1: "commerce_1", c2: "seamanship_1" },
      s.captains,
      "c3",
      [],
      9,
    ),
    "commerce_1",
    "a host who did not vote leaves it to the earliest captain",
  );
  assertSame(
    councilWinner({ c1: "commerce_2" }, s.captains, null, [], 9),
    null,
    "a vote for a locked step buys nothing",
  );
  assertSame(
    councilWinner(
      { c1: "commerce_1", c2: "commerce_2" },
      s.captains,
      null,
      [],
      9,
    ),
    "commerce_1",
    "and is ignored in the tally",
  );
  assertSame(
    councilWinner({ ghost: "commerce_1" }, s.captains, null, [], 9),
    null,
    "a stranger's vote does not count",
  );
  assertSame(
    councilWinner({}, s.captains, null, [], 9),
    null,
    "no votes, nothing",
  );

  const r = fleet("open_waters", 2);
  r.honor = 5;
  r.leg = 2;
  r.councilLeg = 2;
  r.votes = { c1: "commerce_1", c2: "commerce_1" };
  assertSame(
    resolveFleetCouncil(r, null),
    [{ kind: "talent_purchased", talent: "commerce_1", cost: 1, honor: 4 }],
    "the Council buys the winner and reports it",
  );
  assertSame(
    [r.councilLeg, r.votes, r.talents, r.honor],
    [0, {}, ["commerce_1"], 4],
    "the ballot clears and the Honor is spent",
  );
  assertSame(resolveFleetCouncil(r, null), [], "the ballot buys once");
  // Two captains ask for a step the fleet cannot pay for, one for a step it
  // can. The ballot is not wasted on the first.
  r.leg = 3;
  r.councilLeg = 3;
  r.honor = 1;
  r.votes = { c1: "commerce_2", c2: "seamanship_1" };
  assertSame(
    resolveFleetCouncil(r, "c1"),
    [{ kind: "talent_purchased", talent: "seamanship_1", cost: 1, honor: 0 }],
    "a Talent beyond the fleet's Honor never spoils the vote",
  );
  const ended = fleet("open_waters", 2);
  ended.outcome = "completed";
  ended.councilLeg = 2;
  ended.votes = { c1: "commerce_1" };
  assertSame(
    resolveFleetCouncil(ended, null),
    [],
    "an ended voyage buys nothing",
  );
  assertSame([ended.councilLeg, ended.votes], [0, {}], "and clears the ballot");
});

test("votes are cast by sailing captains on the next step, and reset with the leg", () => {
  const s = fleet("open_waters", 2);
  assertSame(
    voteForTalent(s, "ghost", "commerce_1"),
    { ok: false, reason: "unknown_captain" },
    "a stranger cannot vote",
  );
  s.captains[1].status = "laid_up";
  assertSame(
    voteForTalent(s, "c2", "commerce_1"),
    { ok: false, reason: "captain_laid_up" },
    "a laid up ship cannot vote",
  );
  s.captains[1].status = "sailing";
  assertSame(
    voteForTalent(s, "c1", "commerce_2"),
    { ok: false, reason: "unknown_talent" },
    "a locked step cannot be voted for",
  );
  s.honor = 0;
  assertSame(
    voteForTalent(s, "c1", "commerce_1"),
    { ok: false, reason: "not_enough_honor" },
    "nor one the fleet cannot pay for",
  );
  s.honor = 1;
  assertSame(
    voteForTalent(s, "c1", "commerce_1"),
    { ok: true, value: "commerce_1" },
    "a vote is recorded",
  );
  assertSame(s.votes, { c1: "commerce_1" }, "one vote each");
  s.talents = ["commerce_1"];
  s.honor = 5;
  assertSame(
    voteForTalent(s, "c1", "commerce_1"),
    { ok: false, reason: "unknown_talent" },
    "a bought step is no longer on the ballot",
  );
  assertSame(
    voteForTalent(s, "c1", "commerce_2"),
    { ok: true, value: "commerce_2" },
    "a captain may change their vote",
  );
  s.outcome = "completed";
  assertSame(
    voteForTalent(s, "c2", "commerce_1"),
    { ok: false, reason: "voyage_over" },
    "an ended voyage takes no votes",
  );

  const t = fleet("open_waters", 2);
  t.honor = 1;
  assert(voteForTalent(t, "c1", "commerce_1").ok, "a first vote");
  beginNextLeg(t);
  assertSame(
    [t.leg, t.councilLeg, t.votes],
    [2, 2, {}],
    "a new leg opens a fresh Council",
  );
});

test("the Council sits on the opening round of every leg after the first", () => {
  assertSame(
    [1, 2, 3].map((leg) => fleetLegStartRound("open_waters", leg)),
    [1, 5, 9],
    "Open Waters opens its legs on rounds 1, 5 and 9",
  );
  assertSame(
    [1, 2, 3].map((leg) => fleetLegStartRound("monsoon", leg)),
    [1, 7, 13],
    "Monsoon on its own rounds",
  );
});

test("the shared state Talents change rewards, interest, Pardons and the demand", () => {
  const s = fleet("fair_winds", 2);
  startFleetCommissions(s, "room:shared", 1);
  const c = s.commissions[0];
  const value = c.items.reduce(
    (sum, g) => sum + g.units * commissionBasePrice(g.item),
    0,
  );
  assertSame(
    commissionReward(s, c),
    Math.floor(value * COMMISSION_REWARD_SCALE),
    "the plain commission reward",
  );
  s.talents = ["commerce_2"];
  assertSame(
    commissionReward(s, c),
    Math.floor(
      value * COMMISSION_REWARD_SCALE * (1 + FLEET_TALENT_COMMISSION_SCALE),
    ),
    "Commerce II adds fifteen percent",
  );

  const w = fleet("open_waters", 2);
  w.treasury = 100;
  w.talents = ["commerce_4"];
  assertSame(
    beginNextLeg(w).filter((e) => e.kind === "treasury_interest"),
    [
      {
        kind: "treasury_interest",
        amount: 10,
        treasury: 110,
        source: "wealth",
      },
    ],
    "Wealth Pours In earns a tenth at the leg's end",
  );
  const q = fleet("open_waters", 2);
  q.treasury = 100;
  q.talents = ["commerce_4"];
  q.captains[0].role = "quartermaster";
  assertSame(
    beginNextLeg(q).filter((e) => e.kind === "treasury_interest"),
    [
      { kind: "treasury_interest", amount: 10, treasury: 110 },
      {
        kind: "treasury_interest",
        amount: 11,
        treasury: 121,
        source: "wealth",
      },
    ],
    "the Quartermaster's share and Wealth Pours In stack",
  );

  const p = fleet("open_waters", 2);
  assertSame(pardonsLeft(p), 1, "Open Waters allows one Pardon");
  p.talents = ["diplomacy_3"];
  assertSame(
    pardonsLeft(p),
    1 + FLEET_TALENT_EXTRA_PARDON,
    "A Lenient Hand adds one",
  );
  p.pardonsUsed = 2;
  assertSame(pardonsLeft(p), 0, "and no more than that");
  const m = fleet("monsoon", 2);
  m.talents = ["diplomacy_3"];
  assertSame(pardonsLeft(m), 1, "Monsoon's one becomes two");
  const fw = fleet("fair_winds", 2);
  fw.talents = ["diplomacy_3"];
  assertSame(pardonsLeft(fw), "unlimited", "Fair Winds stays unlimited");

  const d = fleet("open_waters", 2);
  assertSame(fleetTributeDue(d, [70, 70]), 140, "the plain demand");
  d.talents = ["diplomacy_4"];
  assertSame(
    fleetTributeDue(d, [70, 70]),
    Math.ceil(140 * FLEET_TALENT_TRIBUTE_SCALE),
    "Held in Esteem lowers it fifteen percent",
  );
  d.arrears = 20;
  assertSame(
    fleetTributeDue(d, [70, 70]),
    119 + 20,
    "the arrears a Pardon carried are left as they were",
  );
  assertSame(
    fleetTributeDue(d),
    119 + 20,
    "the fallback demand reads the same",
  );
});

test("the engine Talents reach the save through one guarded hook, and nowhere else", () => {
  const s = fleet("open_waters", 2);
  s.talents = [...FLEET_TALENT_IDS];
  const fx = fleetTalentEffects(s, "c1", 5);
  assertSame(
    fx,
    {
      round: 5,
      extraCargoLots: FLEET_TALENT_EXTRA_LOTS,
      vatScale: FLEET_TALENT_VAT_SCALE,
      formationCut: FLEET_TALENT_FORMATION_CUT,
      freightFloor: FLEET_TALENT_FREIGHT_FLOOR,
      raidWard: true,
      edictScale: FLEET_TALENT_EDICT_SCALE,
    },
    "every engine Talent, and the ward on a leg's first round",
  );
  assertSame(fleetTalentEffects(s, "ghost", 5), null, "a stranger has nothing");
  assertSame(
    fleetTalentEffects(s, "c1", 6)?.raidWard,
    false,
    "the ward is a leg's first round only",
  );
  assertSame(
    fleetTalentEffects(s, "c1", 4)?.raidWard,
    false,
    "an Assessment round is not the leg's first",
  );

  const save = captainSave("FT", "c1");
  save.currentRound = 5;
  save.phase = "chart";
  assertSame(fleetTalentNeeded(save, fx!), true, "the save lacks the hook");
  applyFleetTalentEffects(save, fx!);
  assertSame(
    save.fleetTalents,
    {
      epoch: save.voyageEpoch,
      round: 5,
      extraCargoLots: FLEET_TALENT_EXTRA_LOTS,
      vatScale: FLEET_TALENT_VAT_SCALE,
      formationCut: FLEET_TALENT_FORMATION_CUT,
      freightFloor: FLEET_TALENT_FREIGHT_FLOOR,
      raidWard: true,
      edictScale: FLEET_TALENT_EDICT_SCALE,
    },
    "the hook carries the round's numbers",
  );
  assertSame(fleetTalentNeeded(save, fx!), false, "and the save is caught up");
  const hook = save.fleetTalents;
  applyFleetTalentEffects(save, fx!);
  assert(save.fleetTalents === hook, "applying it again changes nothing");
  assertSame(
    [
      fleetExtraCargoLots(save),
      fleetVatScale(save),
      fleetFormationCut(save),
      fleetFreightFloor(save),
      fleetRaidWard(save),
      fleetEdictScale(save),
    ],
    [1, 0.5, 0.15, 3, true, 0.5],
    "the engine readers",
  );
  save.currentRound = 6;
  assertSame(
    [
      fleetExtraCargoLots(save),
      fleetVatScale(save),
      fleetFormationCut(save),
      fleetFreightFloor(save),
      fleetRaidWard(save),
      fleetEdictScale(save),
    ],
    [0, 1, null, 0, false, 1],
    "another round reads nothing without a new hook",
  );
  save.currentRound = 5;
  save.voyageEpoch += 1;
  assertSame(fleetTalentHook(save), null, "an old voyage's hook is ignored");
  assertSame(fleetVatScale(save), 1, "and reads as no Talent");

  const roleSave = captainSave("FU", "a");
  roleSave.currentRound = 2;
  roleSave.phase = "chart";
  roleSave.fleetRole = {
    epoch: roleSave.voyageEpoch,
    round: 2,
    extraCargoLots: 2,
    freeReroll: false,
    escortScale: 1,
    appliedOrders: [],
  };
  applyFleetTalentEffects(roleSave, talentFx(2, { extraCargoLots: 1 }));
  assertSame(
    fleetExtraCargoLots(roleSave),
    3,
    "the role's lots and the Talent's stack",
  );

  const classic = createInitialGameState();
  applyFleetTalentEffects(classic, talentFx(2, { vatScale: 0.5 }));
  assertSame(
    classic.fleetTalents,
    undefined,
    "a Classic voyage is never touched",
  );
  assertSame(
    fleetTalentNeeded(classic, talentFx(2)),
    false,
    "and needs nothing",
  );
});

test("the engine reads the Talents in VAT, freight, convoys and edicts", () => {
  const save = captainSave("FP", "a");
  save.currentRound = 2;
  save.phase = 2;
  assertSame(calcVAT(save, "Sachet", 152), 5, "the plain VAT");
  assertSame(minFreight(save), 5, "the plain floor");
  assertSame(calcTransportCost(save, 1), 5, "one lot pays the floor");
  assertSame(
    explainTransportCost(save, 1).steps.at(-1)?.label,
    "Minimum freight",
    "the plain floor's label",
  );
  applyFleetTalentEffects(
    save,
    talentFx(2, {
      vatScale: FLEET_TALENT_VAT_SCALE,
      freightFloor: FLEET_TALENT_FREIGHT_FLOOR,
    }),
  );
  assertSame(calcVAT(save, "Sachet", 152), 2, "Half the Duty halves the VAT");
  assertSame(minFreight(save), 3, "Ride the Wind lowers the floor to 3");
  assertSame(calcTransportCost(save, 1), 3, "one lot pays 3");
  assertSame(
    explainTransportCost(save, 1).steps.at(-1)?.label,
    "Minimum freight (Ride the Wind Talent)",
    "and says which Talent did it",
  );
  save.curios = ["tide_table"];
  assertSame(minFreight(save), 3, "the Tide Table's floor is never raised");

  const raidSave = captainSave("FR", "a");
  raidSave.currentRound = 5;
  raidSave.phase = "chart";
  raidSave.formation = {
    epoch: raidSave.voyageEpoch,
    round: 5,
    ships: 2,
    raidSeed: "seed",
    wide: false,
  };
  assertSame(
    Number(raidChance(raidSave).toFixed(6)),
    0.12,
    "two ships cut ten points",
  );
  applyFleetTalentEffects(
    raidSave,
    talentFx(5, { formationCut: FLEET_TALENT_FORMATION_CUT }),
  );
  assertSame(
    Number(raidChance(raidSave).toFixed(6)),
    0.07,
    "A Thousand Sails cuts fifteen",
  );

  const wardSave = captainSave("FW", "a");
  wardSave.currentRound = 5;
  wardSave.phase = "chart";
  applyFleetTalentEffects(wardSave, talentFx(5, { raidWard: true }));
  assertSame(
    raidChance(wardSave),
    0,
    "the first raid of the leg is driven off",
  );
  wardSave.currentRound = 6;
  applyFleetTalentEffects(wardSave, talentFx(6));
  assertSame(
    Number(raidChance(wardSave).toFixed(6)),
    0.22,
    "later rounds roll as usual",
  );

  const edictSave = captainSave("FE", "a");
  const a = edictSave.assessments.find((x) => x.round === 4);
  assert(a !== undefined, "the first Assessment exists");
  if (!a) return;
  edictSave.currentRound = 4;
  edictSave.phase = 2;
  // The Grain Inspector holds back market lots only, so it leaves freight and
  // VAT alone: a neutral baseline for the two priced edicts below.
  a.edict = "grain_inspector";
  const freight = calcTransportCost(edictSave, 10);
  assertSame(freight, 20, "ten lots of plain freight");
  a.edict = "salt_commissioner";
  assertSame(
    calcTransportCost(edictSave, 10),
    40,
    "the Salt Commissioner doubles it",
  );
  applyFleetTalentEffects(
    edictSave,
    talentFx(4, { edictScale: FLEET_TALENT_EDICT_SCALE }),
  );
  assertSame(
    calcTransportCost(edictSave, 10),
    Math.floor(40 * 0.75),
    "Friends Everywhere halves the rise",
  );
  a.edict = "customs_censor";
  assertSame(
    calcVAT(edictSave, "Sachet", 152),
    7,
    "the Customs Censor's rise is halved",
  );
  edictSave.fleetTalents = undefined;
  assertSame(
    calcVAT(edictSave, "Sachet", 152),
    10,
    "and doubles in full without it",
  );
});

test("With the Current keeps a leg's first round quiet, and counts it risen", () => {
  const s = fleet("open_waters", 2);
  s.talents = ["seamanship_1"];
  assertSame(
    raiseRedSails(s, 5, null, 0, "hero:shared", 1),
    [],
    "the opening round of leg 2 raises nothing",
  );
  assertSame(s.redSails, 0, "the Red Sails stay where they were");
  assertSame(
    raiseRedSails(s, 5, null, 0, "hero:shared", 1),
    [],
    "and the round still counts once",
  );
  const plain = fleet("open_waters", 2);
  assertSame(
    raiseRedSails(plain, 5, null, 0, "hero:shared", 1),
    [{ kind: "red_sails_rise", amount: 1, level: 1 }],
    "without the Talent they rise as usual",
  );
  assertSame(
    raiseRedSails(s, 6, null, 0, "hero:shared", 1),
    [{ kind: "red_sails_rise", amount: 1, level: 1 }],
    "the rest of the leg is not quiet",
  );
});

test("stored Talents and ballots are read defensively", () => {
  const s = fleet("open_waters", 2);
  s.leg = 2;
  s.councilLeg = 2;
  s.honor = 6;
  s.talents = ["commerce_1", "commerce_2"];
  s.votes = { c1: "seamanship_1", c2: "commerce_3" };
  const raw = JSON.parse(JSON.stringify(s));
  assertSame(normalizeFleetState(raw), s, "it round trips");
  assertSame(
    normalizeFleetTalents(["commerce_2"]),
    [],
    "a step without the ones below is dropped",
  );
  assertSame(
    normalizeFleetTalents(["commerce_1", "commerce_3"]),
    ["commerce_1"],
    "a skipped step is dropped",
  );
  assertSame(
    normalizeFleetTalents(["commerce_1", "commerce_1"]),
    ["commerce_1"],
    "a duplicate is kept once",
  );
  assertSame(
    normalizeFleetTalents(["seamanship_4", "diplomacy_2", 7]),
    [],
    "damaged entries are dropped",
  );
  assertSame(normalizeFleetTalents(null), [], "no list, no Talents");
  assertSame(
    normalizeFleetTalents(["commerce_1", "commerce_2", "diplomacy_1"]),
    ["commerce_1", "commerce_2", "diplomacy_1"],
    "a sound list reads back",
  );
  assertSame(
    normalizeFleetVotes(
      {
        c1: "seamanship_1",
        c2: "commerce_3",
        ghost: "seamanship_1",
        c3: "junk",
      },
      s.captains,
      s.talents,
    ),
    { c1: "seamanship_1", c2: "commerce_3" },
    "only members, and only the next step",
  );
  const stale = JSON.parse(JSON.stringify(s));
  stale.councilLeg = 1;
  assertSame(
    normalizeFleetState(stale)?.votes,
    {},
    "an earlier leg's ballot is dropped",
  );
  const owned = JSON.parse(JSON.stringify(s));
  owned.votes = { c1: "commerce_1" };
  assertSame(
    normalizeFleetState(owned)?.votes,
    {},
    "a vote for a bought step is dropped",
  );
});

test("the Council and its Talents read in both languages", () => {
  const name = (id: string) => id;
  const bought = fleetEventText(
    { kind: "talent_purchased", talent: "commerce_1", cost: 1, honor: 4 },
    "en",
    name,
  );
  assert(bought.includes("Plentiful Goods"), "the purchase names the Talent");
  const boughtZh = fleetEventText(
    { kind: "talent_purchased", talent: "commerce_1", cost: 1, honor: 4 },
    "zh",
    name,
  );
  assert(boughtZh.includes("货源充足"), "the Chinese names it too");
  assert(!/[A-Za-z]/.test(boughtZh), "with no English left");
  const quarter = fleetEventText(
    { kind: "treasury_interest", amount: 10, treasury: 110 },
    "en",
    name,
  );
  const wealth = fleetEventText(
    { kind: "treasury_interest", amount: 10, treasury: 110, source: "wealth" },
    "en",
    name,
  );
  assert(quarter !== wealth, "the two ledgers are told apart");
  assert(wealth.includes("Wealth Pours In"), "the Wealth is named");
  const wealthZh = fleetEventText(
    { kind: "treasury_interest", amount: 10, treasury: 110, source: "wealth" },
    "zh",
    name,
  );
  assert(!/[A-Za-z]/.test(wealthZh), "the Wealth line has no English");
  for (const id of FLEET_TALENT_IDS) {
    const help = FLEET_TALENT_HELP[id];
    assert(help.en.length > 0, `${id} has English help`);
    assert(!/[A-Za-z]/.test(help.zh), `${id} Chinese help has no English`);
  }
  assertSame(
    fleetText(FLEET_UI.talents, "zh"),
    "船队天赋",
    "the Talents' name",
  );
  assertSame(FLEET_TERMS.council.zh, "船队会议", "the Council's name");
  assert(
    FLEET_GUIDE.some(
      (section) => section.title.en === "Fleet Talents and the Council",
    ),
    "the guide has its Talents section",
  );
});

suite("Fleet Tidings 船队见闻");

function tidingState(
  id: FleetTiding["id"],
  roll = 0.1,
  captains = 2,
): FleetState {
  const s = fleet("open_waters", captains);
  s.tiding = { leg: 1, id, roll, votes: {}, choice: null, volunteer: null };
  return s;
}

test("a missed chart result fetches the Council and Tiding snapshot once", () => {
  const receipt = { fleetFormation: formationAt(5, { c1: "Ningbo Port" }) };
  assert(fleetStateNeeded(false, [], receipt, 4), "snapshot is behind");
  assert(!fleetStateNeeded(false, [], receipt, 5), "snapshot matches");
  assert(!fleetStateNeeded(false, [], receipt, 6), "ignore a stale receipt");
});

function councilText(state: FleetState, locale: "en" | "zh", phase = "chart") {
  return renderToStaticMarkup(
    createElement(CouncilPage, {
      state,
      desk: deskAt(state, 1, phase),
      myUserId: "c1",
      locale,
      onVote() {},
      onVoteTiding() {},
      onVolunteerTiding() {},
    }),
  ).replace(/<[^>]+>/g, " ");
}

test("a Tiding only reports abstention after the ballot closes", () => {
  const state = tidingState("harbor_fair");
  for (const locale of ["en", "zh"] as const) {
    const before = councilText(state, locale, "4");
    assert(before.includes(FLEET_UI.tidingWinner[locale]), "show the rule");
    assert(!before.includes(FLEET_UI.tidingNoAnswer[locale]), "still pending");
  }
  resolveFleetTiding(state, null);
  for (const locale of ["en", "zh"] as const) {
    const after = councilText(state, locale);
    assert(
      after.includes(FLEET_UI.tidingNoAnswer[locale]),
      "closed even if the chart lags",
    );
  }
});

test("Tiding rolls use strict thresholds and Diplomacy reveals their exact odds", () => {
  for (const [id, choice, chance, win, miss] of [
    ["merchant_tale", "a", 0.75, 12, 0],
    ["harvest_fleet", "a", 0.7, 15, 5],
    ["distant_letter", "b", 0.75, 12, 3],
  ] as const) {
    const odds = `${chance * 100}%`;
    for (const roll of [
      chance - Number.EPSILON,
      chance,
      chance + Number.EPSILON,
    ]) {
      const state = tidingState(id, roll);
      for (const locale of ["en", "zh"] as const) {
        assert(
          !councilText(state, locale).includes(odds),
          "odds initially hidden",
        );
        state.talents = ["diplomacy_1"];
        assert(
          councilText(state, locale).includes(odds),
          "Diplomacy reveals exact odds",
        );
        state.talents = [];
      }
      assert(voteForTiding(state, "c1", choice).ok, "cast the deciding vote");
      resolveFleetTiding(state, null);
      const expected = roll < chance ? win : miss;
      assertSame(state.treasury, expected, `${id} at ${roll}`);
      const saved = normalizeFleetState(structuredClone(state))!;
      resolveFleetTiding(saved, null);
      assertSame(saved.treasury, expected, "reload cannot pay twice");
    }
  }
});

test("Tiding previews and results respect the Red Sails minimum", () => {
  const state = tidingState("gathering_storm");
  state.redSails = 1;
  const check = () => {
    for (const locale of ["en", "zh"] as const) {
      const text = councilText(state, locale);
      const label = locale === "zh" ? "赤帆" : "Red Sails";
      assert(
        text.includes(`-1 ${label}`) && !text.includes(`-2 ${label}`),
        text,
      );
    }
  };
  check();
  assert(voteForTiding(state, "c1", "b").ok, "Scout before the storm");
  resolveFleetTiding(state, null);
  state.redSails = 5;
  check();
});

test("six tidings sail on Open Waters and Monsoon, and every name is four characters", () => {
  assertSame(FLEET_TIDING_IDS.length, 6, "six tidings");
  for (const id of FLEET_TIDING_IDS) {
    const def = FLEET_TIDINGS[id];
    assertSame(
      Array.from(def.name.zh).length,
      4,
      `${def.name.zh} is four characters`,
    );
    assert(!/[A-Za-z]/.test(def.name.zh), `${def.name.zh} has no English`);
    assert(
      def.story.en.trim().length > 0 && def.story.zh.trim().length > 0,
      `${id} has a story in both languages`,
    );
    assert(
      !/[A-Za-z]/.test(def.story.zh),
      `${id} Chinese story has no English`,
    );
    for (const optionId of ["a", "b"] as const) {
      const option = def.options[optionId];
      const { name } = option;
      assertSame(
        Array.from(name.zh).length,
        4,
        `${name.zh} is four characters`,
      );
      assert(!/[A-Za-z]/.test(name.zh), `${name.zh} has no English`);
      assert(
        option.help.en.trim().length > 0 && option.help.zh.trim().length > 0,
        `${id}.${optionId} has help in both languages`,
      );
      assert(
        !/[A-Za-z]/.test(option.help.zh),
        `${id}.${optionId} Chinese help has no English`,
      );
      if (option.odds)
        assert(
          option.odds.chance > 0 && option.odds.chance < 1,
          `${id}.${optionId} has real odds`,
        );
    }
  }
  assertSame(
    [
      isFleetTidingOptionId("a"),
      isFleetTidingOptionId("b"),
      isFleetTidingOptionId("c"),
      isFleetTidingOptionId(null),
    ],
    [true, true, false, false],
    "only a and b are answers",
  );
  assertSame(
    [
      tidingAsksVolunteer("gathering_storm"),
      tidingAsksVolunteer("harbor_fair"),
      tidingAsksVolunteer("kind_welcome"),
      tidingAsksVolunteer("merchant_tale"),
    ],
    [true, true, true, false],
    "the answers that ask for a volunteer",
  );
});

test("a tiding is drawn from the room seed once per leg, and only where tidings sail", () => {
  assertSame(
    makeFleetTiding("fair_winds", 1, "room:shared", 1),
    null,
    "Fair Winds has no tidings",
  );
  const a = makeFleetTiding("open_waters", 1, "room:shared", 1);
  const b = makeFleetTiding("open_waters", 1, "room:shared", 1);
  assert(a !== null && b !== null, "Open Waters draws one");
  assertSame(a, b, "the same seed draws the same tiding");
  assert(a!.roll >= 0 && a!.roll < 1, "the roll is a real roll");
  assertSame(
    [a!.votes, a!.choice, a!.volunteer],
    [{}, null, null],
    "a fresh tiding is unanswered",
  );
  const s = fleet("open_waters", 2);
  const first = startFleetTidings(s, "room:shared", 1);
  assertSame(
    first.map((e) => e.kind),
    ["tiding_new"],
    "the leg's tiding is announced",
  );
  assertSame(s.tiding?.leg, 1, "and stored with its leg");
  assertSame(
    startFleetTidings(s, "room:shared", 1),
    [],
    "a second call draws nothing",
  );
  const fw = fleet("fair_winds", 2);
  assertSame(
    startFleetTidings(fw, "room:shared", 1),
    [],
    "Fair Winds draws none",
  );
  const made = makeFleetTiding("monsoon", 3, "room:shared", 2);
  assert(made !== null && made.leg === 3, "Monsoon draws one on its last leg");
});

test("sailing captains answer the tiding, and may change their answer until it is counted", () => {
  const s = fleet("open_waters", 2);
  assertSame(
    voteForTiding(s, "c1", "a"),
    { ok: false, reason: "no_tiding" },
    "no tiding, no answer",
  );
  startFleetTidings(s, "room:shared", 1);
  assertSame(
    voteForTiding(s, "ghost", "a"),
    { ok: false, reason: "unknown_captain" },
    "a stranger cannot answer",
  );
  s.captains[1].status = "laid_up";
  assertSame(
    voteForTiding(s, "c2", "b"),
    { ok: false, reason: "captain_laid_up" },
    "a laid up ship cannot answer",
  );
  s.captains[1].status = "sailing";
  assertSame(
    voteForTiding(s, "c1", "a"),
    { ok: true, value: "a" },
    "an answer is recorded",
  );
  assertSame(s.tiding?.votes, { c1: "a" }, "one answer each");
  assertSame(
    voteForTiding(s, "c1", "b"),
    { ok: true, value: "b" },
    "a captain may change their answer",
  );
  assertSame(
    voteForTiding(s, "c2", "c" as never),
    { ok: false, reason: "unknown_tiding" },
    "a nonsense answer is refused",
  );
  if (!s.tiding) return;
  s.tiding.choice = "a";
  assertSame(
    voteForTiding(s, "c2", "a"),
    { ok: false, reason: "tiding_closed" },
    "a counted ballot takes no more answers",
  );
  s.outcome = "completed";
  assertSame(
    voteForTiding(s, "c2", "a"),
    { ok: false, reason: "voyage_over" },
    "an ended voyage takes no answers",
  );
});

test("the first ship to volunteer keeps the place, on an answer that asks for one", () => {
  const s = fleet("open_waters", 2);
  startFleetTidings(s, "room:shared", 1);
  if (!s.tiding) return;
  s.tiding.id = "merchant_tale";
  assertSame(
    volunteerForTiding(s, "c1"),
    { ok: false, reason: "no_volunteer" },
    "this answer asks for no volunteer",
  );
  s.tiding.id = "gathering_storm";
  assertSame(
    volunteerForTiding(s, "c1"),
    { ok: true, value: "c1" },
    "a ship claims the place",
  );
  assertSame(
    volunteerForTiding(s, "c2"),
    { ok: false, reason: "volunteer_taken" },
    "the first claim stands",
  );
  assertSame(
    volunteerForTiding(s, "c1"),
    { ok: true, value: "c1" },
    "the same ship may claim again",
  );
  assertSame(s.tiding.volunteer, "c1", "and is remembered");
  s.captains[0].status = "laid_up";
  assertSame(
    volunteerForTiding(s, "c1"),
    { ok: false, reason: "captain_laid_up" },
    "a laid up ship cannot volunteer",
  );
});

test("the majority answers, and the Flagship, host or earliest captain breaks a tie", () => {
  const s = fleet("open_waters", 3);
  const votes = { c1: "a", c2: "b" } as const;
  assertSame(
    tidingWinner(votes, s.captains, null),
    "a",
    "a tie goes to the earliest captain",
  );
  s.captains[1].role = "flagship";
  assertSame(
    tidingWinner(votes, s.captains, null),
    "b",
    "the Flagship breaks the tie",
  );
  s.captains[1].role = null;
  assertSame(tidingWinner(votes, s.captains, "c2"), "b", "then the host");
  assertSame(
    tidingWinner({ c1: "a", c2: "a", c3: "b" }, s.captains, null),
    "a",
    "the majority wins",
  );
  assertSame(
    tidingWinner({ ghost: "a" }, s.captains, null),
    null,
    "a stranger's answer does not count",
  );
  assertSame(tidingWinner({}, s.captains, null), null, "no answers, no choice");
});

test("a departing Flagship releases both votes and its volunteer claim before Set Sail", () => {
  const s = tidingState("gathering_storm", 0.1, 3);
  beginNextLeg(s);
  s.tiding!.leg = s.leg;
  s.honor = 1;
  s.captains[0].role = "flagship";
  assert(voteForTalent(s, "c1", "seamanship_1").ok, "Flagship votes");
  assert(voteForTalent(s, "c2", "commerce_1").ok, "Merchant votes");
  assert(voteForTiding(s, "c1", "a").ok, "Flagship answers");
  assert(voteForTiding(s, "c2", "b").ok, "Merchant answers");
  assert(volunteerForTiding(s, "c1").ok, "Flagship claims");
  const oldBallot = structuredClone(s);
  layUpCaptain(s, "c1");
  assertSame(
    [s.votes, s.tiding!.votes, s.tiding!.volunteer],
    [{ c2: "commerce_1" }, { c2: "b" }, null],
    "the live ballot releases every claim",
  );
  // An older save may still contain the departed votes.
  const restored = normalizeFleetState({ ...oldBallot, captains: s.captains })!;
  assert(volunteerForTiding(restored, "c3").ok, "a new volunteer after reload");
  resolveFleetCouncil(restored, "c1");
  resolveFleetTiding(restored, "c1");
  assertSame(
    [
      restored.talents,
      restored.honor,
      restored.tiding!.choice,
      restored.tiding!.volunteer,
    ],
    [["commerce_1"], 0, "b", "c3"],
    "only the sailing votes counted",
  );
});

test("an unanswered Tiding releases its volunteer and closes as the room leaves the chart", () => {
  const s = tidingState("harbor_fair");
  assert(volunteerForTiding(s, "c1").ok, "volunteer before the vote");
  resolveFleetTiding(s, null);
  const desk = deskAt(s, 1, "1");
  assertSame(
    [desk.tidingRound, desk.tidingOpen, s.tiding!.volunteer, s.treasury],
    [false, false, null, 0],
    "no ballot, no volunteer, no payment",
  );
  const restored = normalizeFleetState(structuredClone(s))!;
  const closed = { ok: false, reason: "tiding_closed" } as const;
  assertSame(
    voteForTiding(restored, "c1", "a"),
    closed,
    "abstention stays final after reload",
  );
  assertSame(volunteerForTiding(restored, "c1"), closed, "late claims fail");
  assertSame(
    deskAt(restored, 1, "chart").tidingOpen,
    false,
    "a delayed chart cannot reopen it",
  );
  assertSame(
    resolveFleetTiding(restored, null),
    [],
    "a repeated advance pays no reward",
  );
});

test("the settled Fleet Tiding shows the real cut even after the next rise and a reload", () => {
  for (const level of [0, 1, 2, 3]) {
    const s = tidingState("gathering_storm");
    s.redSails = level;
    assert(voteForTiding(s, "c1", "b").ok, "send a ship ahead");
    resolveFleetTiding(s, null);
    raiseRedSails(s, 1, null, 1, "room:shared", 0);
    const restored = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
    assertSame(
      tidingOutcome(restored.tiding!)?.effect.redSails,
      Math.min(level, 2),
      `a level ${level} threat cannot fall past zero`,
    );
  }
});

test("the counted answer pays its effect once and clears the ballot", () => {
  const s = tidingState("merchant_tale");
  if (!s.tiding) return;
  s.tiding.votes = { c1: "a", c2: "a" };
  assertSame(
    resolveFleetTiding(s, null),
    [
      {
        kind: "tiding_chosen",
        tiding: "merchant_tale",
        option: "a",
        succeeded: true,
        gold: 12,
      },
    ],
    "the answer pays the Treasury",
  );
  assertSame(
    [s.treasury, s.tiding?.choice, s.tiding?.votes],
    [12, "a", {}],
    "and is remembered",
  );
  assertSame(resolveFleetTiding(s, null), [], "the ballot counts once");

  const lost = tidingState("merchant_tale", 0.9);
  if (!lost.tiding) return;
  lost.tiding.votes = { c1: "b", c2: "b" };
  assertSame(
    resolveFleetTiding(lost, null),
    [
      {
        kind: "tiding_chosen",
        tiding: "merchant_tale",
        option: "b",
        succeeded: null,
        honor: 1,
      },
    ],
    "a certain answer always lands",
  );
  assertSame(lost.honor, 1, "the Honor is paid once");

  const fail = tidingState("merchant_tale", 0.9);
  if (!fail.tiding) return;
  fail.tiding.votes = { c1: "a", c2: "a" };
  assertSame(
    resolveFleetTiding(fail, null),
    [
      {
        kind: "tiding_chosen",
        tiding: "merchant_tale",
        option: "a",
        succeeded: false,
      },
    ],
    "a failed gamble pays nothing",
  );
  assertSame(fail.treasury, 0, "and the Treasury stays as it was");

  const quiet = tidingState("harvest_fleet");
  assertSame(
    resolveFleetTiding(quiet, null),
    [],
    "no answers, nothing happens",
  );
  assertSame(quiet.tiding?.choice, null, "the tiding stays unanswered");
});

test("a volunteer's answer falls the Red Sails, and the volunteer is named", () => {
  const s = tidingState("gathering_storm");
  s.redSails = 5;
  if (!s.tiding) return;
  s.tiding.votes = { c1: "b", c2: "b" };
  assert(volunteerForTiding(s, "c1").ok, "a ship claims the place");
  assertSame(
    resolveFleetTiding(s, null),
    [
      {
        kind: "tiding_chosen",
        tiding: "gathering_storm",
        option: "b",
        succeeded: null,
        volunteer: "c1",
        redSails: 2,
      },
      { kind: "red_sails_fall", amount: 2, level: 3, cause: "tiding" },
    ],
    "the volunteer sits out the port and the Red Sails fall",
  );
  assertSame([s.redSails, s.tiding?.volunteer], [3, "c1"], "both are stored");

  const fallback = tidingState("gathering_storm");
  fallback.redSails = 2;
  if (!fallback.tiding) return;
  fallback.tiding.votes = { c1: "b", c2: "b" };
  fallback.captains[1].role = "flagship";
  assertSame(
    resolveFleetTiding(fallback, "c1")[0],
    {
      kind: "tiding_chosen",
      tiding: "gathering_storm",
      option: "b",
      succeeded: null,
      volunteer: "c2",
      redSails: 2,
    },
    "with no claim the Flagship is named",
  );
  assertSame(fallback.tiding?.volunteer, "c2", "and recorded");
  for (const locale of ["en", "zh"] as const) {
    const result = councilText(fallback, locale);
    assert(
      result.includes(FLEET_UI.tidingSkipped[locale]) &&
        result.includes(fallback.captains[1].name),
      "the result identifies the assigned captain and skipped phase",
    );
  }

  const ended = tidingState("gathering_storm");
  ended.outcome = "completed";
  if (!ended.tiding) return;
  ended.tiding.votes = { c1: "a" };
  assertSame(
    resolveFleetTiding(ended, null),
    [],
    "an ended voyage answers nothing",
  );
  assertSame(ended.tiding?.votes, {}, "and clears the ballot");
});

test("the Tiding skips Market Day even with a Merchantman, Open Market and Plentiful Goods", () => {
  const s = roled("merchantman", null);
  s.leg = 2;
  s.talents = ["commerce_1"];
  s.tiding = { ...tidingState("harbor_fair").tiding!, leg: 2 };
  assert(placeFleetOrder(s, "c1", 5).ok, "Open Market");
  assert(volunteerForTiding(s, "c1").ok, "the Merchantman volunteers");
  assert(voteForTiding(s, "c2", "a").ok, "send a ship");
  resolveFleetTiding(s, null);
  for (const userId of ["c1", "c2"]) {
    const game = captainSave("fair", userId);
    game.currentRound = 5;
    game.phase = "chart";
    const chart = ensureChart(game)!;
    game.portOfCall = chart.columns[0][0].port;
    chart.traits[game.portOfCall] = "market_day";
    pendingFleetEffects(game, s, userId)?.(game);
    const volunteer = userId === "c1";
    assertSame(fleetExtraCargoLots(game), volunteer ? 5 : 1, "lot bonuses");
    const logs: LogLine[] = [];
    startPhase1(game, { seedBase: game.seedBase }, logs);
    assertSame(game.resourceCards.length, volunteer ? 0 : 11, "actual lots");
    assertSame(
      logs.some((l) => l.key === "market.marketDay"),
      !volunteer,
      "only the ship with a market sees the extra lots in its ledger",
    );
  }
});

test("the volunteer's skipped Port Purchase reaches one save through the hook", () => {
  const s = tidingState("gathering_storm");
  if (!s.tiding) return;
  s.tiding.votes = { c1: "b", c2: "b" };
  assert(volunteerForTiding(s, "c1").ok, "a ship claims the place");
  resolveFleetTiding(s, null);
  const fx = fleetTidingEffects(s, "c1", 1);
  assertSame(fx, { round: 1, skipPurchase: true }, "the volunteer's round");
  assertSame(
    fleetTidingEffects(s, "c2", 1),
    null,
    "another ship is not called on",
  );
  assertSame(fleetTidingEffects(s, "c1", 2), null, "only the opening round");
  assertSame(fleetTidingEffects(s, "ghost", 1), null, "a stranger has nothing");

  const save = captainSave("FV", "c1");
  save.currentRound = 1;
  save.phase = "chart";
  assertSame(fleetTidingsHook(save), null, "the save starts without the hook");
  assertSame(fleetTidingNeeded(save, fx!), true, "and lacks the tiding");
  applyFleetTidingEffects(save, fx!);
  assertSame(
    save.fleetTidings,
    { epoch: save.voyageEpoch, round: 1, skipPurchase: true },
    "the hook carries the round",
  );
  assertSame(fleetTidingsHook(save)?.skipPurchase, true, "the hook reads");
  assertSame(
    fleetSkipPurchase(save),
    true,
    "and the market skips the purchase",
  );
  assertSame(fleetTidingNeeded(save, fx!), false, "the save is caught up");
  const hook = save.fleetTidings;
  applyFleetTidingEffects(save, fx!);
  assert(save.fleetTidings === hook, "applying it again changes nothing");
  save.currentRound = 2;
  assertSame(fleetTidingsHook(save), null, "another round reads nothing");
  assertSame(fleetSkipPurchase(save), false, "and buys as usual");
  save.currentRound = 1;
  save.voyageEpoch += 1;
  assertSame(fleetTidingsHook(save), null, "an old voyage's hook is ignored");

  const market = captainSave("FW", "c1");
  market.currentRound = 1;
  market.phase = "chart";
  applyFleetTidingEffects(market, { round: 1, skipPurchase: true });
  startPhase1(market, { seedBase: market.seedBase }, []);
  assertSame(market.resourceCards.length, 0, "the volunteer sits out the quay");
  const logs: LogLine[] = [];
  completePhase1(market, logs);
  assert(
    english(logs).some((line) =>
      line.includes("volunteered for the fleet's Tiding"),
    ),
    "and the log says why",
  );
  const plain = captainSave("FX", "c1");
  plain.currentRound = 1;
  plain.phase = "chart";
  startPhase1(plain, { seedBase: plain.seedBase }, []);
  assert(
    plain.resourceCards.length > 0,
    "a ship without the hook buys as usual",
  );

  const classic = createInitialGameState();
  applyFleetTidingEffects(classic, { round: 1, skipPurchase: true });
  assertSame(
    classic.fleetTidings,
    undefined,
    "a Classic voyage is never touched",
  );
  assertSame(fleetTidingsHook(classic), null, "and reads no tiding");
  assertSame(fleetSkipPurchase(classic), false, "and buys as usual");
  assertSame(
    fleetTidingNeeded(classic, { round: 1, skipPurchase: true }),
    false,
    "and needs nothing",
  );
});

suite("Imperial Audience 进宫面圣");

function audienceState(captains = 3): FleetState {
  const s = fleet("monsoon", captains);
  s.leg = 3;
  const events = startFleetAudience(s, "room:shared", 1);
  assertSame(
    events.map((e) => e.kind),
    ["audience_new"],
    "the Audience is called",
  );
  assert(s.audience !== null, "and stored");
  return s;
}

test("the Audience is called on Monsoon's last leg, for two goods and a Feat", () => {
  assertSame(
    makeFleetAudience("open_waters", 3, 2, "room:shared", 1),
    null,
    "Open Waters has no Audience",
  );
  assertSame(
    makeFleetAudience("monsoon", 2, 2, "room:shared", 1),
    null,
    "only the last leg",
  );
  const a = makeFleetAudience("monsoon", 3, 3, "room:shared", 1);
  assert(a !== null, "Monsoon's last leg draws one");
  assertSame(a!.levy.length, AUDIENCE_LEVY_GOODS, "two goods");
  assertSame(
    new Set(a!.levy.map((g) => g.item)).size,
    AUDIENCE_LEVY_GOODS,
    "and they are distinct",
  );
  assertSame(
    a!.levy.map((g) => g.units),
    [AUDIENCE_LEVY_PER_CAPTAIN * 3, AUDIENCE_LEVY_PER_CAPTAIN * 3],
    "one unit per captain of each",
  );
  assertSame(a!.feat, AUDIENCE_FEAT_PER_CAPTAIN * 3, "twenty Gold per captain");
  assertSame(
    makeFleetAudience("monsoon", 3, 3, "room:shared", 1),
    a,
    "the same seed draws the same Audience",
  );
  for (const g of a!.levy)
    assert(
      commissionLinesForLeg(3).some((line) =>
        COMMISSION_LINE_GOODS[line].includes(g.item),
      ),
      `${g.item} comes from an open line`,
    );

  const s = audienceState(3);
  assertSame(
    startFleetAudience(s, "room:shared", 1),
    [],
    "the Audience is called once",
  );
  const early = fleet("monsoon", 2);
  assertSame(
    startFleetAudience(early, "room:shared", 1),
    [],
    "leg 1 calls nothing",
  );
  assertSame(early.audience, null, "and stores nothing");
  const fw = fleet("fair_winds", 2);
  assertSame(
    startFleetAudience(fw, "room:shared", 1),
    [],
    "Fair Winds calls nothing",
  );
});

test("the Levy is delivered during Trade Transactions, from each captain's own hold", () => {
  const s = audienceState(2);
  const audience = s.audience!;
  const [first, second] = audience.levy;
  assertSame(
    deliverLevy(s, "ghost", first.item, 1, 5),
    { ok: false, reason: "unknown_captain" },
    "a stranger delivers nothing",
  );
  s.captains[1].status = "laid_up";
  assertSame(
    deliverLevy(s, "c2", first.item, 1, 5),
    { ok: false, reason: "captain_laid_up" },
    "a laid up ship delivers nothing",
  );
  s.captains[1].status = "sailing";
  assertSame(
    deliverLevy(s, "c1", "Unobtainium", 1, 5),
    { ok: false, reason: "levy_done" },
    "a good the Levy does not ask for",
  );
  assertSame(
    deliverLevy(s, "c1", first.item, 3, 5),
    { ok: false, reason: "invalid_amount" },
    "more than the Levy still wants",
  );
  assertSame(
    deliverLevy(s, "c1", first.item, 2, 1),
    { ok: false, reason: "not_enough_goods" },
    "more than the hold carries",
  );
  const one = deliverLevy(s, "c1", first.item, 1, 5);
  assert(one.ok, "a first delivery");
  assertSame(
    one.ok ? one.value.events : null,
    [
      {
        kind: "levy_delivered",
        userId: "c1",
        item: first.item,
        units: 1,
        delivered: 1,
        wanted: first.units,
      },
    ],
    "the delivery is recorded",
  );
  assertSame(
    [
      audienceLevyDelivered(audience, first.item),
      audienceLevyRemaining(audience, first.item),
    ],
    [1, first.units - 1],
    "delivered and wanted are counted",
  );
  const rest = deliverLevy(s, "c2", first.item, first.units - 1, 5);
  assert(rest.ok, "the rest of the first good");
  assertSame(
    rest.ok ? rest.value.events.map((e) => e.kind) : null,
    ["levy_delivered"],
    "the second good is still owed",
  );
  assertSame(audienceLevyDone(audience), false, "so the Levy is not done");
  assertSame(
    deliverLevy(s, "c1", first.item, 1, 5),
    { ok: false, reason: "levy_done" },
    "a finished good takes no more",
  );
  const done = deliverLevy(s, "c1", second.item, second.units, 5);
  assert(done.ok, "the second good is delivered");
  assertSame(
    done.ok ? done.value.events.map((e) => e.kind) : null,
    ["levy_delivered", "levy_complete"],
    "and the Levy completes",
  );
  assertSame(
    [audienceLevyDone(audience), audienceLevyDelivered(audience, second.item)],
    [true, second.units],
    "the whole Levy is in",
  );
});

test("the Audience Feat meter reserves the Tribute and freezes before expired commission refunds", () => {
  const s = audienceState(2);
  s.treasury = 720;
  assertSame(
    audienceFeatBalance(s, 720),
    0,
    "exact Tribute leaves nothing toward the Feat",
  );
  s.treasury += 39;
  assertSame(audienceFeatBalance(s, 720), 39, "one Gold short");
  s.treasury++;
  for (const g of s.audience!.levy)
    assert(deliverLevy(s, "c1", g.item, 2, 2).ok, "levy paid");
  startFleetCommissions(s, "audience:shared", 1);
  const c = s.commissions[0];
  assert(
    deliverCommission(s, "c1", c.id, c.items[0].item, 1, 1).ok,
    "part commission",
  );
  const plan = planFleetSettlement(s, 16, new Map(), new Map())!;
  rememberFleetEvents(s, plan.events);
  assert(
    s.treasury < 40 && s.outcome === "triumph",
    "the refund follows the Feat",
  );
  assertSame(
    audienceFeatBalance(s, 720),
    40,
    "the settled Feat still explains the triumph",
  );
});

test("Imperial Audience results agree across the fleet, verdict and captain's ledger", () => {
  for (const size of [2, 3, 4]) {
    const due = 360 * size;
    for (const treasury of [
      due - 1,
      due,
      due + 20 * size - 1,
      due + 20 * size,
    ]) {
      for (const delivered of [0, 1, 2]) {
        const s = audienceState(size);
        s.treasury = treasury;
        for (const g of s.audience!.levy.slice(0, delivered))
          assert(
            deliverLevy(s, "c1", g.item, size, size).ok,
            "deliver a Levy good",
          );
        const save = captainSave("audience", "c1", "monsoon");
        alignFleetAssessments(save, "audience");
        atSettlement(save, 3, 100);
        const plan = planFleetSettlement(
          s,
          16,
          new Map([["c1", save]]),
          new Map(),
        )!;
        const passed = delivered === 2 && treasury >= due + size * 20;
        const expected = passed ? "passed" : "failed";
        const location = `${size} captains, ${treasury} Gold, ${delivered} Levy goods`;
        assertSame(
          [
            s.outcome,
            s.audience!.passed,
            plan.verdict.assessment!.result,
            s.treasury,
          ],
          [
            passed ? "triumph" : "impounded",
            passed,
            expected,
            treasury < due ? treasury : treasury - due,
          ],
          location,
        );
        const read = normalizeFleetState(JSON.parse(JSON.stringify(s)))!;
        const logs: LogLine[] = [];
        withFleetVerdict(finishSettlement, read.settled[0], "c1")(save, logs);
        assertSame(
          [
            save.assessments[2].result,
            logs.some((line) => line.key === "assessment.commends"),
          ],
          [expected, passed],
          `client after reload, ${location}`,
        );
      }
    }
  }
});

test("the Audience passes only when the Levy is complete and the Feat still stands", () => {
  const passed = audienceState(2);
  const audience = passed.audience!;
  for (const g of audience.levy) {
    assert(
      deliverLevy(passed, "c1", g.item, g.units, 9).ok,
      "deliver the Levy",
    );
  }
  passed.treasury = audience.feat + 30;
  assertSame(
    evaluateFleetAudience(passed),
    [
      {
        kind: "audience_passed",
        feat: audience.feat,
        treasury: audience.feat + 30,
      },
    ],
    "all three parts pass",
  );
  assertSame(
    [passed.outcome, audience.passed],
    ["triumph", true],
    "and the fleet earns its triumph",
  );
  assertSame(evaluateFleetAudience(passed), [], "the Audience is judged once");

  const poor = audienceState(2);
  const poorAudience = poor.audience!;
  for (const g of poorAudience.levy) {
    assert(deliverLevy(poor, "c1", g.item, g.units, 9).ok, "deliver the Levy");
  }
  poor.treasury = poorAudience.feat - 1;
  assertSame(
    evaluateFleetAudience(poor),
    [
      {
        kind: "audience_failed",
        levy: true,
        feat: false,
        featWanted: poorAudience.feat,
        treasury: poorAudience.feat - 1,
      },
    ],
    "a short Feat fails the Audience",
  );
  assertSame(
    [poor.outcome, poorAudience.passed],
    ["impounded", false],
    "and the fleet is impounded",
  );

  const short = audienceState(2);
  const shortAudience = short.audience!;
  short.treasury = shortAudience.feat + 50;
  assertSame(
    evaluateFleetAudience(short).map((e) => e.kind),
    ["audience_failed"],
    "an unfinished Levy fails the Audience",
  );
  assertSame(
    short.outcome === "impounded" && shortAudience.passed === false,
    true,
    "even with the Feat in hand",
  );

  const plain = fleet("monsoon", 2);
  plain.leg = 3;
  assertSame(
    evaluateFleetAudience(plain),
    [{ kind: "triumph" }],
    "without an Audience the final test is a plain triumph",
  );
  assertSame(plain.outcome, "triumph", "and the voyage ends in triumph");
});

test("a stored tiding and Audience are read defensively", () => {
  const s = audienceState(2);
  s.tiding = {
    leg: 2,
    id: "kind_welcome",
    roll: 0.3,
    votes: { c1: "a" },
    choice: null,
    volunteer: "c1",
  };
  const raw = JSON.parse(JSON.stringify(s));
  assertSame(normalizeFleetState(raw), s, "it round trips");
  assertSame(
    normalizeFleetTiding({ leg: 1, id: "junk", roll: 0.5 }, 3, s.captains),
    null,
    "an unknown tiding is dropped",
  );
  assertSame(
    normalizeFleetTiding(
      { leg: 9, id: "merchant_tale", roll: 0.5 },
      3,
      s.captains,
    ),
    null,
    "a tiding past the last leg is dropped",
  );
  const badVotes = normalizeFleetTiding(
    {
      leg: 1,
      id: "merchant_tale",
      roll: 0.5,
      votes: { c1: "a", c2: "z", ghost: "a" },
      choice: "b",
      volunteer: "ghost",
    },
    3,
    s.captains,
  );
  assertSame(
    badVotes,
    {
      leg: 1,
      id: "merchant_tale",
      roll: 0.5,
      votes: { c1: "a" },
      choice: "b",
      volunteer: null,
    },
    "only members and real answers survive",
  );
  const audience = s.audience!;
  assertSame(
    normalizeFleetAudience(
      {
        ...audience,
        levy: [...audience.levy, audience.levy[0]],
      },
      3,
      s.captains,
    ),
    null,
    "a repeated good is refused",
  );
  assertSame(
    normalizeFleetAudience(
      {
        ...audience,
        levy: [{ item: "Unobtainium", units: 1 }],
      },
      3,
      s.captains,
    ),
    null,
    "an impossible good is refused",
  );
  const stray = normalizeFleetAudience(
    {
      ...audience,
      deliveries: {
        c1: { [audience.levy[0].item]: 1 },
        ghost: { [audience.levy[0].item]: 1 },
      },
    },
    3,
    s.captains,
  );
  assertSame(
    stray?.deliveries,
    { c1: { [audience.levy[0].item]: 1 } },
    "a stranger's delivery is dropped",
  );
  assertSame(
    normalizeFleetAudience({ ...audience, feat: -1 }, 3, s.captains),
    null,
    "a negative Feat is refused",
  );
  assertSame(
    normalizeFleetAudience(null, 3, s.captains),
    null,
    "no row, no Audience",
  );
});

test("the Tidings and the Audience read in both languages", () => {
  const name = (id: string) => id;
  const fresh = fleetEventText(
    { kind: "tiding_new", tiding: "merchant_tale", leg: 2 },
    "en",
    name,
  );
  assert(fresh.includes("A Merchant's Tale"), "the tiding is named");
  const freshZh = fleetEventText(
    { kind: "tiding_new", tiding: "merchant_tale", leg: 2 },
    "zh",
    name,
  );
  assert(freshZh.includes("商旅传闻"), "the Chinese names it too");
  assert(!/[A-Za-z]/.test(freshZh), "with no English left");
  const chosen = fleetEventText(
    {
      kind: "tiding_chosen",
      tiding: "gathering_storm",
      option: "b",
      succeeded: null,
      volunteer: "c1",
      redSails: 2,
    },
    "en",
    name,
  );
  assert(chosen.includes("c1"), "the log names the volunteer");
  const chosenZh = fleetEventText(
    {
      kind: "tiding_chosen",
      tiding: "gathering_storm",
      option: "b",
      succeeded: false,
      volunteer: "c1",
      redSails: 2,
    },
    "zh",
    () => "船长",
  );
  assert(!/[A-Za-z]/.test(chosenZh), "the Chinese answer has no English");
  const audience = fleetEventText(
    {
      kind: "audience_new",
      items: [
        { item: "Silk", units: 2 },
        { item: "Tea", units: 2 },
      ],
      feat: 40,
    },
    "en",
    name,
  );
  assert(audience.includes("40 Gold"), "the Feat is named");
  const audienceZh = fleetEventText(
    {
      kind: "audience_new",
      items: [
        { item: "Silk", units: 2 },
        { item: "Tea", units: 2 },
      ],
      feat: 40,
    },
    "zh",
    name,
  );
  assert(!/[A-Za-z]/.test(audienceZh), "the Chinese Audience has no English");
  const failed = fleetEventText(
    {
      kind: "audience_failed",
      levy: false,
      feat: false,
      featWanted: 40,
      treasury: 10,
    },
    "zh",
    name,
  );
  assert(!/[A-Za-z]/.test(failed), "the Chinese failure has no English");
  assert(
    FLEET_GUIDE.some(
      (section) =>
        section.title.en === "Fleet Tidings and the Imperial Audience",
    ),
    "the guide has its Tidings and Audience section",
  );
  assertSame(
    fleetText(FLEET_UI.tidings, "zh"),
    "船队见闻",
    "the Tidings' name",
  );
  assertSame(
    fleetText(FLEET_UI.audience, "zh"),
    "进宫面圣",
    "the Audience's name",
  );
});

suite("Fleet Ensigns 船旗 and Merits");

// A fleet formed under one Ensign, for the rules that read it from the
// shared state.
function ensigned(
  level: number,
  captains = 2,
  roles?: Record<string, FleetRoleId>,
): FleetState {
  const made = createFleetState(
    "open_waters",
    Array.from({ length: captains }, (_, i) => ({
      userId: `c${i + 1}`,
      name: `Captain ${i + 1}`,
    })),
    roles,
    level,
  );
  assert(made.ok, "a fleet under an Ensign is created");
  return made.value;
}

test("the eight Ensigns are numbered, named and ruled, and the catalogue is complete", () => {
  assertSame(FLEET_ENSIGNS.length, 8, "eight Ensigns");
  assertSame(MAX_FLEET_ENSIGN, 8, "the cap is VIII");
  assertSame(Object.keys(FLEET_ENSIGN_RULES).length, 8, "eight rules");
  const numerals = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
  FLEET_ENSIGNS.forEach((ensign, i) => {
    assertSame(ensign.level, i + 1, `Ensign ${i + 1} is numbered ${i + 1}`);
    assert(
      Array.from(ensign.zh).length === 4,
      `${ensign.zh} is four characters`,
    );
    assertSame(
      fleetEnsignName(ensign.level),
      ensign,
      "the catalogue lookup finds it",
    );
    assert(fleetEnsignRule(ensign.level) !== null, "every Ensign has a rule");
    assertSame(fleetEnsignRoman(ensign.level), numerals[i], "its numeral");
  });
  assertSame(fleetEnsignName(0), null, "no Ensign at 0");
  assertSame(fleetEnsignRule(0), null, "no rule at 0");
  assertSame(fleetEnsignRoman(0), "0", "nothing to number");
});

test("only whole Ensign levels from 0 to VIII are accepted", () => {
  assertSame(normalizeFleetEnsign(-2), 0, "below 0 reads as none");
  assertSame(normalizeFleetEnsign(2.9), 2, "fractions floor");
  assertSame(normalizeFleetEnsign(9), 8, "above VIII reads as VIII");
  assertSame(normalizeFleetEnsign("3"), 0, "a string is not a level");
  assertSame(normalizeFleetEnsign(Number.NaN), 0, "NaN is not a level");
  for (let level = 0; level <= 8; level += 1)
    assert(isFleetEnsignLevel(level), `${level} is a level`);
  assert(!isFleetEnsignLevel(9), "IX is not");
  assert(!isFleetEnsignLevel(1.5), "a fraction is not");
  assert(!isFleetEnsignLevel("1"), "a string is not");
});

test("each Ensign's rule switches on at its level and stacks above it", () => {
  assertSame(ensignRedSailsStart(0), 0, "a calm start");
  assertSame(
    ensignRedSailsStart(1),
    2,
    "Rising Gale: the Red Sails start at 2",
  );
  assertSame(ensignDemandScale(1), 1, "Pressing Decree not yet");
  assertSame(ensignDemandScale(2), 1.15, "Pressing Decree: 15 percent higher");
  assertSame(ensignPardonTotal(2, 1), 1, "no Pardon lost yet");
  assertSame(ensignPardonTotal(3, 1), 0, "Scarce Mercy takes the only Pardon");
  assertSame(ensignPardonTotal(3, "unlimited"), 2, "Fair Winds gets 2");
  assertSame(
    ensignPardonTotal(2, "unlimited"),
    "unlimited",
    "Fair Winds stays unlimited below III",
  );
  assertSame(ensignNoTreasuryInterest(3), false, "interest still earned");
  assertSame(ensignNoTreasuryInterest(4), true, "Empty Coffers");
  assertSame(ensignRescueScale(3), 1, "Rescues as usual below IV");
  assertSame(ensignRescueScale(4), 1.2, "Rescues cost 20 percent more");
  assertSame(ensignStageShift(4), 0, "stages as usual");
  assertSame(ensignStageShift(5), 1, "Red Sky: every stage one level earlier");
  assertSame(ensignStartingGoldPenalty(5), 0, "a full purse");
  assertSame(ensignStartingGoldPenalty(6), 20, "Thin Purses: 20 less");
  assertSame(ensignHonorPenalty(6), 0, "full Honor");
  assertSame(ensignHonorPenalty(7), 1, "Dimmed Honor");
  assertSame(ensignRedSailsCap(7, 6), 6, "the tier's cap below VIII");
  assertSame(ensignRedSailsCap(8, 6), 10, "Wrath raises the cap to 10");
  assertSame(ensignLordStrikes(7), 1, "one strike below VIII");
  assertSame(ensignLordStrikes(8), 2, "the Lord strikes twice under VIII");
  assertSame(ensignRenownMultiplier(0), 1, "no bonus");
  assertClose(
    ensignRenownMultiplier(8),
    1.8,
    1e-9,
    "VIII pays 80 percent more",
  );
});

test("a fleet under an Ensign starts with the rule already in force", () => {
  const plain = ensigned(0);
  const rising = ensigned(1);
  assertSame(rising.redSails, 2, "Rising Gale starts the Red Sails at 2");
  assertSame(rising.ensign, 1, "the level is stored");
  const pressed = ensigned(2);
  assertSame(pressed.ensign, 2, "Pressing Decree is stored");
  pressed.arrears = 7;
  assertSame(fleetTributeDue(plain, [41, 60]), 101, "ordinary shares");
  assertSame(
    fleetTributeDue(pressed, [41, 60]),
    124,
    "ceil(101 × 1.15) + 7 arrears",
  );
  const card = FLEET_ENSIGN_RULES[2];
  assert(
    card.en.includes("Tribute") && card.zh.includes("贡金"),
    "Ensign II identifies Tribute",
  );
});

test("Scarce Mercy and Dimmed Honor reach the fleet's own rules", () => {
  const scarce = ensigned(3);
  assertSame(
    pardonsLeft(scarce),
    ensignPardonTotal(3, fleetTier("open_waters").pardons),
    "the Pardon allowance is one lower",
  );
  const plain = ensigned(0);
  fund(plain, 1000);
  settleFleetTribute(plain);
  assertSame(
    plain.honor,
    FLEET_HONOR_PER_ASSESSMENT,
    "a pass earns 2 Fleet Honor",
  );
  const dimmed = ensigned(7);
  fund(dimmed, 1000);
  settleFleetTribute(dimmed);
  assertSame(
    dimmed.honor,
    FLEET_HONOR_PER_ASSESSMENT - 1,
    "Dimmed Honor takes one off an intermediate pass",
  );
  for (const fleet of [plain, dimmed]) {
    fleet.leg = fleetTier("open_waters").legs.length;
    const before = fleet.honor;
    const final = settleFleetTribute(fleet);
    assertSame(
      final[0]?.kind,
      "tribute_paid",
      "the fleet paid the final Tribute",
    );
    assertSame(
      fleet.honor,
      before,
      "no Honor from the final pass under either Ensign",
    );
  }
  const card = FLEET_ENSIGN_RULES[7];
  assert(
    card.en.includes("before the final") && card.zh.includes("最终考核前"),
    "Ensign VII excludes the final",
  );
});

test("Thin Purses takes 20 Gold once per voyage through the save hook", () => {
  const state = ensigned(6);
  const effects = fleetEnsignEffects(state, "c1");
  assertSame(
    effects,
    { startPenalty: 20 },
    "the penalty is read from the fleet",
  );
  assertSame(
    fleetEnsignEffects(state, "stranger"),
    null,
    "a stranger pays nothing",
  );
  assertSame(
    fleetEnsignEffects(ensigned(5), "c1"),
    null,
    "Thin Purses is off below VI",
  );
  assert(effects !== null, "c1 pays");
  const save = captainSave("EN", "c1");
  save.money = 100;
  assert(fleetEnsignNeeded(save, effects), "the hook is not written yet");
  applyFleetEnsignEffects(save, effects);
  assertSame(save.money, 80, "20 Gold lighter");
  assertSame(
    save.fleetEnsign,
    { epoch: save.voyageEpoch, startPenalty: 20 },
    "the hook is written",
  );
  applyFleetEnsignEffects(save, effects);
  assertSame(save.money, 80, "applied once");
  assert(!fleetEnsignNeeded(save, effects), "nothing left to do");
  save.voyageEpoch += 1;
  assert(fleetEnsignNeeded(save, effects), "a new voyage takes it again");
  const classic = captainSave("EN", "c1");
  classic.mode = "classic";
  classic.money = 100;
  applyFleetEnsignEffects(classic, effects);
  assertSame(classic.money, 100, "a classic save ignores the hook");
});

test("a Fleet Triumph advances the Ensign ladder on its own tier", () => {
  const fresh = parseStatsByDifficulty(null);
  assertSame(
    highestFleetEnsignFor(fresh, "open_waters"),
    0,
    "nothing recorded",
  );
  assertSame(
    fleetEnsignsUnlockedFor(fresh, "open_waters"),
    1,
    "Ensign I is always open",
  );
  const won = recordVoyageInStats(fresh, "open_waters", {
    crowned: false,
    reputation: 100,
    mode: "horizon",
    seal: 0,
    completed: true,
    fleetEnsign: 3,
    fleetTriumph: true,
  });
  assertSame(
    highestFleetEnsignFor(won, "open_waters"),
    3,
    "Ensign III recorded",
  );
  assertSame(fleetEnsignsUnlockedFor(won, "open_waters"), 4, "Ensign IV opens");
  assertSame(
    highestFleetEnsignFor(won, "monsoon_season"),
    0,
    "another tier is untouched",
  );
  const lost = recordVoyageInStats(won, "open_waters", {
    crowned: false,
    reputation: 100,
    mode: "horizon",
    seal: 0,
    completed: true,
    fleetEnsign: 5,
  });
  assertSame(
    highestFleetEnsignFor(lost, "open_waters"),
    3,
    "no triumph, no advance",
  );
  const classic = recordVoyageInStats(fresh, "open_waters", {
    crowned: false,
    reputation: 100,
    mode: "classic",
    fleetEnsign: 5,
    fleetTriumph: true,
  });
  assertSame(
    highestFleetEnsignFor(classic, "open_waters"),
    0,
    "a classic record never advances it",
  );
  const parsed = parseStatsByDifficulty(
    JSON.stringify({
      "horizon:open_waters": {
        crowns: 0,
        bestScore: 0,
        highestSeal: 0,
        highestFleetEnsign: 12,
      },
    }),
  );
  assertSame(
    parsed["horizon:open_waters"]?.highestFleetEnsign,
    8,
    "a damaged level is clamped",
  );
});

test("Wrath of the Red Sails lets the Lord strike twice, and a guard still drives him off", () => {
  const made = createFleetState(
    "open_waters",
    [
      { userId: "c1", name: "Captain 1" },
      { userId: "c2", name: "Captain 2" },
      { userId: "c3", name: "Captain 3" },
    ],
    undefined,
    8,
  );
  assert(made.ok, "a fleet under Wrath is created");
  const s = made.value;
  s.redSails = RED_SAILS_LORD_FROM;
  s.formation = formationAt(6, {
    c1: "Quanzhou Port",
    c2: "Goryeo Port",
    c3: "Malacca Port",
  });
  const saves = new Map<string, GameState | null>([
    ["c1", captainSave("WR", "c1")],
    ["c2", captainSave("WR", "c2")],
    ["c3", captainSave("WR", "c3")],
  ]);
  const purse = (id: string, money: number) => {
    const save = saves.get(id);
    assert(save instanceof Object, `${id} has a save`);
    save.money = money;
  };
  purse("c1", 100);
  purse("c2", 60);
  purse("c3", 30);
  const struck = resolveRedSailsLord(s, 6, saves);
  assert(struck !== null, "he strikes");
  assertSame(struck.thefts.length, 2, "two strikes under VIII");
  assertSame(
    struck.thefts[0],
    { userId: "c1", amount: Math.floor(100 * RED_SAILS_LORD_SHARE) },
    "the richest first",
  );
  assertSame(
    struck.thefts[1],
    { userId: "c2", amount: Math.floor(60 * RED_SAILS_LORD_SHARE) },
    "then the next richest",
  );
  assertSame(struck.events.length, 2, "a line for each strike");
  const alone = resolveRedSailsLord(
    s,
    6,
    saves,
    new Map([
      ["c2", 0],
      ["c3", 0],
    ]),
  );
  assertSame(
    alone?.thefts,
    [{ userId: "c1", amount: 50 }],
    "one purse cannot be hit twice",
  );

  const guarded = createFleetState(
    "open_waters",
    [
      { userId: "c1", name: "Captain 1" },
      { userId: "c2", name: "Captain 2" },
      { userId: "c3", name: "Captain 3" },
    ],
    { c1: "warship" },
    8,
  );
  assert(guarded.ok, "a guarded fleet is created");
  guarded.value.redSails = RED_SAILS_LORD_FROM;
  guarded.value.formation = formationAt(6, {
    c1: "Quanzhou Port",
    c2: "Quanzhou Port",
    c3: "Goryeo Port",
  });
  const driven = resolveRedSailsLord(guarded.value, 6, saves);
  assert(driven !== null, "he appears");
  assertSame(driven.thefts, [], "the guard stops the whole appearance");
  assertSame(driven.events.length, 1, "one line for the guard");
  const card = FLEET_ENSIGN_RULES[8];
  assert(
    card.en.includes("up to two ships") &&
      card.en.includes("Warship") &&
      card.zh.includes("最多") &&
      card.zh.includes("战船"),
    "Ensign VIII names a target limit and the Warship's defense",
  );
  assert(
    guarded.value.lordWards.includes("c1"),
    "the guard is remembered for the merit",
  );
});

test("the Fleet's five merits are read from the voyage's state", () => {
  const s = fleet("open_waters", 3);
  s.captains[0].deposited = 100;
  s.captains[1].deposited = 30;
  s.captains[2].deposited = 30;
  s.commissions.push({
    id: "L1C1",
    leg: 1,
    items: [{ item: "Hemp", line: "loom", units: 9 }],
    deliveries: { c1: { Hemp: 6 }, c2: { Hemp: 2 } },
    completed: false,
    expired: false,
  });
  s.lordWards = ["c2"];
  s.captains[2].lifeline = true;
  // Before the voyage ends the two ranking merits are not judged yet.
  assertSame(fleetMeritsFor(s, "c1"), [], "nothing ranked before the end");
  s.outcome = "triumph";
  assertSame(
    fleetMeritsFor(s, "c1"),
    ["one_boat", "pillar_of_the_coffers", "four_seas_trader"],
    "the triumph, the deepest deposit and the most goods",
  );
  assertSame(
    fleetMeritsFor(s, "c2"),
    ["one_boat", "red_sails_struck"],
    "a guard's merit, and the triumph every captain shares",
  );
  assertSame(
    fleetMeritsFor(s, "c3"),
    ["one_boat", "lifeline"],
    "a deposit that paid a Rescue",
  );
  assertSame(fleetMeritsFor(s, "stranger"), [], "strangers earn nothing");
  assertSame(fleetDeliveredBy(s, "c1"), 6, "units delivered by c1");
});

test("a stored fleet keeps its Ensign and its guards, and drops a stranger", () => {
  const s = ensigned(5);
  s.captains[0].lifeline = true;
  s.lordWards = ["c1", "ghost", "c1"];
  const roundTrip = normalizeFleetState(JSON.parse(JSON.stringify(s)));
  assert(roundTrip !== null, "the row reads");
  assertSame(roundTrip.ensign, 5, "the Ensign is kept");
  assertSame(
    roundTrip.lordWards,
    ["c1"],
    "guards outside the fleet and repeats drop",
  );
  assertSame(roundTrip.captains[0].lifeline, true, "who paid a Rescue is kept");
  const damaged = { ...JSON.parse(JSON.stringify(s)), ensign: "5" };
  assertSame(
    normalizeFleetState(damaged)?.ensign,
    0,
    "a damaged level reads as none",
  );
});

test("the Almanac carries a page for every named part of Fleet", () => {
  const byGroup = (id: string) =>
    FLEET_ALMANAC_PAGES.filter((page) => page.group === id);
  assertSame(
    byGroup("roles").length,
    FLEET_ROLE_IDS.length,
    "a page for every role",
  );
  assertSame(
    byGroup("talents").length,
    FLEET_TALENT_IDS.length,
    "a page for every Talent",
  );
  assertSame(
    byGroup("tidings").length,
    FLEET_TIDING_IDS.length,
    "a page for every Fleet Tiding",
  );
  assertSame(byGroup("ensigns").length, 8, "a page for every Ensign");
  assertSame(
    byGroup("merits").length,
    FLEET_MERIT_IDS.length,
    "a page for every Fleet merit",
  );
  assertSame(
    new Set(FLEET_ALMANAC_PAGES.map((page) => page.key)).size,
    FLEET_ALMANAC_PAGES.length,
    "keys are unique",
  );
  assertSame(FLEET_ALMANAC_GROUPS.length, 5, "five groups");
  for (const page of FLEET_ALMANAC_PAGES) {
    assert(
      page.name.en.length > 0 && page.name.zh.length > 0,
      `${page.key} is named in both tongues`,
    );
    assert(
      page.summary.en.length > 0 && page.summary.zh.length > 0,
      `${page.key} is explained in both tongues`,
    );
  }
  assertSame(
    FLEET_TRIUMPH_REPUTATION,
    25,
    "a Fleet Triumph adds 25 Reputation",
  );
});

test("a captain who leaves the harbor is laid up for good", () => {
  const s = fleet("open_waters", 3);
  assertSame(
    layUpCaptain(s, "c2"),
    [{ kind: "laid_up", userId: "c2", rejoinLeg: null }],
    "the leaving ship sits out the rest of the voyage",
  );
  assertSame(
    [s.captains[1].status, s.captainsAtLegStart],
    ["laid_up", 3],
    "the fleet keeps its size and its fixed demand",
  );
  assertSame(layUpCaptain(s, "c2"), [], "only once");
  assertSame(layUpCaptain(s, "stranger"), [], "only a captain of this fleet");
  const last = fleet("open_waters", 2);
  last.leg = fleetTier("open_waters").legs.length;
  assertSame(
    layUpCaptain(last, "c1")[0],
    { kind: "laid_up", userId: "c1", rejoinLeg: null },
    "on the final leg, the ship sits out the rest of the voyage",
  );
  const empty = fleet("open_waters", 2);
  assertSame(
    [
      layUpCaptain(empty, "c1"),
      layUpCaptain(empty, "c2").at(-1)?.kind,
      empty.outcome,
    ],
    [
      [{ kind: "laid_up", userId: "c1", rejoinLeg: null }],
      "lost_at_sea",
      "lost_at_sea",
    ],
    "every ship laid up loses the fleet",
  );
  const over = fleet("open_waters", 2);
  over.outcome = "triumph";
  assertSame(layUpCaptain(over, "c1"), [], "an ended voyage takes no one else");
});

test("a departed ship owes this leg's share, then is counted no more", () => {
  const s = fleet("monsoon", 4);
  s.treasury = 5000;
  // c1 is laid up by its bills and still aboard; c2 is laid up, then leaves;
  // c3 leaves while sailing.
  s.captains[0].status = "laid_up";
  s.captains[1].status = "laid_up";
  assertSame(
    layUpCaptain(s, "c2"),
    [{ kind: "laid_up", userId: "c2", rejoinLeg: null }],
    "the fleet is told a laid up ship will not be back after all",
  );
  layUpCaptain(s, "c3");
  assertSame(
    [captainsThisLeg(s).length, fleetTributeDue(s)],
    [4, 4 * 90],
    "leg 1 still asks for four shares",
  );
  const kept = normalizeFleetState(JSON.parse(JSON.stringify(s)));
  assertSame(
    kept?.captains.map((c) => c.departedLeg),
    [null, 1, 1, null],
    "and a reload remembers who left",
  );
  for (const [leg, share] of [
    [2, 210],
    [3, 360],
  ]) {
    const rejoined = beginNextLeg(s).flatMap((e) =>
      e.kind === "rejoined" ? [e.userId] : [],
    );
    assertSame(rejoined, leg === 2 ? ["c1"] : [], "only c1 comes back");
    assertSame(
      s.captains.map((c) => c.status),
      ["sailing", "laid_up", "laid_up", "sailing"],
      "the departed ships stay laid up",
    );
    assertSame(fleetTributeDue(s), 2 * share, "two shares are owed");
    startFleetCommissions(s, "room", 0);
    assertSame(
      s.commissions
        .filter((c) => c.leg === leg)
        .map((c) => c.items.reduce((n, g) => n + g.units, 0)),
      [6, 6],
      "commissions ask three units from each of two captains",
    );
  }
  startFleetAudience(s, "room", 0);
  assertSame(s.audience?.feat, 2 * AUDIENCE_FEAT_PER_CAPTAIN, "the Feat");
  s.redSails = 4;
  const before = s.treasury;
  bountyRedSails(s, "c1");
  assertSame(before - s.treasury, 20, "a bounty costs 10 Gold for each of two");
});

test("the Fleet log is stored with the voyage, capped and read defensively", () => {
  const s = fleet("open_waters", 2);
  const events = Array.from({ length: FLEET_LOG_LIMIT + 5 }, (_, i) => ({
    kind: "deposit" as const,
    userId: "c1",
    amount: i + 1,
    treasury: i + 1,
  }));
  rememberFleetEvents(s, events);
  assertSame(s.log.length, FLEET_LOG_LIMIT, "the log keeps its cap");
  const first = s.log[0];
  assertSame(
    [first.kind === "deposit" ? first.amount : 0, s.log.at(-1)?.kind],
    [6, "deposit"],
    "the oldest five drop, the newest stay",
  );
  const read = normalizeFleetState(JSON.parse(JSON.stringify(s)));
  assertSame(
    read?.log.length,
    FLEET_LOG_LIMIT,
    "the log survives a save and load",
  );
  const damaged = {
    ...JSON.parse(JSON.stringify(s)),
    log: [
      events[0],
      { kind: "not_a_fleet_event" },
      null,
      "line",
      { kind: "deposit" },
      { kind: "tiding_new", tiding: "unknown", leg: 1 },
      { kind: "order_used", role: "scout", userId: "c1", order: "broadside" },
      { kind: "commission_new", commissionId: "L1C1", items: [null] },
      { kind: "talent_purchased", talent: "commerce_5", cost: 5, honor: 1 },
      { kind: "red_sails_blockade", port: "Missing Port" },
      {
        kind: "commission_expired",
        commissionId: "L1C1",
        treasury: 9,
        refunds: null,
      },
    ],
  };
  assertSame(
    normalizeFleetState(damaged)?.log,
    [events[0]],
    "an unreadable line is dropped",
  );
  const older = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
  delete older.log;
  assertSame(
    normalizeFleetState(older)?.log,
    [],
    "a row written before the log has none",
  );
});

suite("Fleet screens");

test("Fleet log quantities use the same nouns in offers, deliveries and Levies", () => {
  const fleetState = fleet("open_waters");
  for (const [item, one, many] of [
    ["Pearls", "Pearl", "Pearls"],
    ["Spices", "Spice", "Spices"],
    ["Bronze Mirror", "Bronze Mirror", "Bronze Mirrors"],
    ["Sachet", "Sachet", "Sachets"],
    ["Pearl String", "Pearl String", "Pearl Strings"],
    ["Silk", "Silk", "Silk"],
  ]) {
    for (const units of [1, 2]) {
      const items = [{ item, units }];
      const delivery = {
        item,
        units,
        userId: "c1",
        delivered: units,
        wanted: 2,
      };
      const commissionId = "L1C1";
      const log: FleetEvent[] = [
        { kind: "commission_new", commissionId, items },
        { kind: "commission_delivered", commissionId, ...delivery },
        { kind: "audience_new", items, feat: 40 },
        { kind: "levy_delivered", ...delivery },
      ];
      const saved = normalizeFleetState({ ...fleetState, log })!;
      assertSame(saved.log, log, "all four log entries survive reload");
      for (const e of saved.log) {
        const en = fleetEventText(e, "en", () => "Lin");
        const zh = fleetEventText(e, "zh", () => "林");
        assert(
          new RegExp(`\\b${units} ${units === 1 ? one : many}\\b`).test(en),
          en,
        );
        assert(zh.includes(ITEM_NAMES_ZH[item]) && !/[a-z]/i.test(zh), zh);
      }
    }
  }
  for (const locale of ["en", "zh"] as const) {
    const invalid = locale === "zh" ? "Unknown" : "未知";
    const labels = [
      fleetCaptainName(fleetState, invalid, locale),
      fleetPortName(invalid, locale),
      fleetItemName(invalid, locale),
      fleetCommissionName(invalid, locale),
      fleetRefusalText("constructor", locale),
    ];
    assert(
      labels.every((l) => !!l && !l.includes(invalid)),
      labels.join(", "),
    );
  }
});

test("every screen line has both languages, and no Chinese line carries English", () => {
  const lines = [
    ...[
      FLEET_UI,
      FLEET_ROLE_PASSIVE,
      FLEET_ORDER_HELP,
      FLEET_TALENT_HELP,
      RED_SAILS_STAGE_HELP,
      FLEET_ENSIGN_RULES,
    ].flatMap((dict) =>
      Object.entries(dict).map(([key, value]) => ({ key, ...value })),
    ),
    ...FLEET_ALMANAC_PAGES.flatMap((page) => [
      { key: page.key, ...page.name },
      { key: page.key, ...page.summary },
    ]),
    ...FLEET_GUIDE.flatMap((s) => [
      { key: `guide title ${s.title.en}`, ...s.title },
      { key: `guide body ${s.title.en}`, ...s.body },
    ]),
  ];
  for (const line of lines) {
    assert(
      line.en.trim().length > 0 && line.zh.trim().length > 0,
      `${line.key} has both languages`,
    );
    assert(
      !/\p{Script=Han}/u.test(line.en),
      `${line.key} contains Chinese in English`,
    );
    assert(
      !/[A-Za-z]/.test(line.zh),
      `${line.key} Chinese has no English: ${line.zh}`,
    );
  }
  assertSame(
    captainCountText(1, "en"),
    "A fleet sails with two to four captains. This harbor has 1 captain.",
    "one captain, singular",
  );
  assert(
    captainCountText(5, "en").endsWith("has 5 captains."),
    "five captains, plural",
  );
  assert(
    !/[A-Za-z]/.test(captainCountText(5, "zh")),
    "the Chinese count has no English",
  );
  for (const d of TIERS) {
    const policy = fleetTier(d).rescues;
    assert(
      rescuePolicyText(policy, "en").length > 0,
      `${d} Rescue rule has English`,
    );
    assert(
      !/[A-Za-z]/.test(rescuePolicyText(policy, "zh")),
      `${d} Rescue rule Chinese has no English`,
    );
  }
  assertSame(
    [fleetColon("en"), fleetColon("zh")],
    [": ", "："],
    "a colon for each language",
  );
});

test("every refusal the rules or the server can send reads in both languages", () => {
  const coreCodes = [
    "too_few_captains",
    "too_many_captains",
    "duplicate_captain",
    "unknown_captain",
    "captain_laid_up",
    "invalid_amount",
    "not_enough_gold",
    "voyage_over",
    "not_host",
    "already_started",
    "not_horizon",
    "solo_voyage",
    "daily_voyage",
    "invalid_round",
    "role_taken",
    "no_role",
    "order_used",
    "fixed_assessment_port",
    "no_port_to_reroll",
    "invalid_target",
    "not_enough_treasury",
    "not_on_chart",
    "invalid_role",
    "not_warship",
    "escort_not_hired",
    "hunt_used",
    "red_sails_calm",
    "unknown_commission",
    "commission_closed",
    "not_enough_goods",
    "not_trading",
    "unknown_talent",
    "talent_owned",
    "talent_locked",
    "not_enough_honor",
    "no_council",
    "no_tiding",
    "tiding_closed",
    "unknown_tiding",
    "no_volunteer",
    "volunteer_taken",
    "no_audience",
    "levy_done",
  ];
  const server = readFileSync(
    join("src", "server", "realtime", "fleet.ts"),
    "utf8",
  );
  const serverCodes = [
    ...server.matchAll(/refuse\(roomId, "([a-z_]+)"\)/g),
  ].map((m) => m[1]);
  assert(serverCodes.length > 0, "the server's own refusal codes are found");
  for (const code of new Set([...coreCodes, ...serverCodes])) {
    assert(
      fleetRefusalText(code, "en") !== fleetRefusalText("", "en"),
      `${code} has text`,
    );
    assert(
      !/[A-Za-z]/.test(fleetRefusalText(code, "zh")),
      `${code} Chinese has no English`,
    );
  }
});

test("the guide names each tier by its name in the game", () => {
  const pardons = FLEET_GUIDE.find((s) => s.title.en === "Pardons");
  assert(pardons !== undefined, "the Pardons section exists");
  for (const d of TIERS) {
    assert(
      pardons.body.en.includes(DIFFICULTIES[d].name),
      `English names ${DIFFICULTIES[d].name}`,
    );
    assert(
      pardons.body.zh.includes(DIFFICULTIES[d].nameZh ?? "?"),
      `Chinese names ${DIFFICULTIES[d].nameZh}`,
    );
  }
});

test("a confirmed deposit leaves the captain's purse, never below zero", () => {
  const save = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
  });
  save.money = 50;
  assertSame(applyFleetDeposit(save, 30), 30, "takes the deposit");
  assertSame(save.money, 20, "the purse falls by it");
  assertSame(
    applyFleetDeposit(save, 30),
    20,
    "a purse that has shrunk is emptied, not overdrawn",
  );
  assertSame(save.money, 0, "never below zero");
  assertSame(
    [applyFleetDeposit(save, 0), applyFleetDeposit(save, 2.5)],
    [0, 0],
    "nonsense takes nothing",
  );
});

suite("The captain's desk, what the Fleet window offers");

// What captain c1 may do, with these goods aboard, at this step of a round.
function deskAt(
  state: FleetState,
  round: number,
  phase: string,
  inventory: Record<string, number> = {},
  userId = "c1",
): FleetDesk {
  return fleetDesk(
    state,
    { currentRound: round, phase: 1, inventory } as Parameters<
      typeof fleetDesk
    >[1],
    userId,
    { round, phase },
  );
}

test("the Fleet dock offers a return only while the next leg can still open", () => {
  const s = fleet("open_waters");
  rescueCaptain(s, "c1", 18);
  assertSame(deskAt(s, 2, "3").rejoinLeg, 2, "temporary layup");
  rescueCaptain(s, "c2", 18);
  assertSame(deskAt(s, 2, "3").rejoinLeg, null, "no leg two after Lost at Sea");
});

test("a page waits for a captain only while they can act on it", () => {
  const s = roled("warship", "quartermaster", null);
  s.redSails = 2;
  s.tiding = null;
  assertSame(deskAt(s, 1, "chart").waiting, ["orders"], "an order to give");
  assertSame(deskAt(s, 1, "2").waiting, [], "orders wait for the Sea Chart");
  assertSame(
    deskAt(s, 1, "chart", {}, "c3").waiting,
    [],
    "a captain without a role has none to give",
  );
  assertSame(
    deskAt(s, 1, "chart", {}, "stranger").waiting,
    [],
    "nor has anyone outside the fleet",
  );
  const given = placeFleetOrder(s, "c1", 1);
  assert(given.ok, "the order is given");
  const after = deskAt(s, 1, "chart");
  assertSame([after.waiting, after.orderUsed], [[], true], "and is done with");
});

test("the Council waits first, for a ballot this captain has not cast", () => {
  const s = roled("warship", null);
  s.redSails = 2;
  s.leg = 2;
  s.councilLeg = 2;
  s.honor = 1;
  s.tiding = null;
  const round = fleetLegStartRound(s.difficulty, 2);
  assertSame(
    deskAt(s, round, "chart").waiting,
    ["council", "orders"],
    "a Talent to vote for, before the order",
  );
  assertSame(
    deskAt(s, round + 1, "chart").waiting,
    ["orders"],
    "the ballot is gone a round later",
  );
  s.votes = { c1: "commerce_1" };
  assertSame(deskAt(s, round, "chart").waiting, ["orders"], "the vote is cast");
  assert(deskAt(s, round, "chart").councilOpen, "and can still be changed");
  s.votes = {};
  s.honor = 0;
  assertSame(
    deskAt(s, round, "chart").waiting,
    ["orders"],
    "no Talent the fleet can pay for, nothing to wait for",
  );
});

test("a Tiding waits until this captain has answered it", () => {
  const s = tidingState("harvest_fleet");
  assertSame(deskAt(s, 1, "chart").waiting, ["council"], "an answer is due");
  assertSame(deskAt(s, 2, "chart").tidingOpen, false, "only as the leg opens");
  s.tiding!.votes = { c1: "a" };
  const voted = deskAt(s, 1, "chart");
  assertSame([voted.waiting, voted.tidingOpen], [[], true], "answered once");
  s.tiding!.choice = "a";
  assertSame(deskAt(s, 1, "chart").tidingOpen, false, "closed once counted");
});

test("Trade waits only for goods this captain has aboard", () => {
  const s = fleet("open_waters", 2);
  startFleetCommissions(s, "room:shared", 1);
  const good = s.commissions[0].items[0];
  assertSame(deskAt(s, 1, "2").waiting, [], "an empty hold has nothing to do");
  assertSame(
    deskAt(s, 1, "2", { [good.item]: 1 }).waiting,
    ["trade"],
    "one unit is enough",
  );
  assertSame(
    deskAt(s, 1, "chart", { [good.item]: 1 }).waiting,
    [],
    "but only in Trade Transaction",
  );
  s.commissions[0].deliveries = { c2: { [good.item]: good.units } };
  s.commissions.length = 1;
  assertSame(
    deskAt(s, 1, "2", { [good.item]: 1 }).waiting,
    [],
    "and not once all of it is delivered",
  );

  const a = audienceState();
  a.commissions = [];
  const levy = a.audience!.levy[0];
  const round = fleetLegStartRound(a.difficulty, 3);
  assertSame(
    deskAt(a, round, "2", { [levy.item]: 1 }).waiting,
    ["trade"],
    "the Levy counts as well",
  );
});

test("a laid up captain and a finished voyage are offered nothing", () => {
  const offers = (d: FleetDesk) => [
    d.waiting,
    d.canOrder,
    d.canHunt,
    d.canBounty,
    d.canDeliver,
    d.councilOpen,
    d.tidingOpen,
    d.orderBlock ?? d.huntBlock ?? d.bountyBlock,
  ];
  const nothing = [[], false, false, false, false, false, false, null];
  for (const phase of ["chart", "2"]) {
    const laid = roled("warship", null);
    laid.redSails = 5;
    laid.treasury = 500;
    laid.captains[0].status = "laid_up";
    assertSame(offers(deskAt(laid, 1, phase)), nothing, `laid up, ${phase}`);
    const over = roled("warship", null);
    over.redSails = 5;
    over.treasury = 500;
    over.outcome = "triumph";
    assertSame(offers(deskAt(over, 1, phase)), nothing, `over, ${phase}`);
  }
});

test("on the Sea Chart the desk and the rules agree about every order, hunt and bounty", () => {
  let offered = 0;
  let refused = 0;
  for (const role of ["warship", "quartermaster", "scout", null] as const)
    for (const treasury of [0, 14, 15, 19, 20, 500])
      for (const redSails of [0, 1, 7])
        for (const hunted of [false, true])
          for (const ordered of [false, true]) {
            const make = () => {
              const s = roled(role, null);
              s.treasury = treasury;
              s.redSails = redSails;
              if (hunted) s.hunts.push({ leg: 1, round: 1, userId: "c1" });
              if (ordered && role)
                s.orders.push({
                  leg: 1,
                  round: 1,
                  userId: "c1",
                  role,
                  order: FLEET_ROLE_ORDER[role],
                });
              return s;
            };
            const desk = deskAt(make(), 1, "chart");
            const asked = make();
            const rules = [
              [
                "order",
                desk.canOrder,
                desk.orderBlock,
                placeFleetOrder(asked, "c1", 1, "c1", asked.treasury > 0),
              ],
              [
                "hunt",
                desk.canHunt,
                desk.huntBlock,
                huntRedSails(make(), "c1", 1),
              ],
              [
                "bounty",
                desk.canBounty,
                desk.bountyBlock,
                bountyRedSails(make(), "c1"),
              ],
            ] as const;
            const at = JSON.stringify({
              role,
              treasury,
              redSails,
              hunted,
              ordered,
            });
            for (const [name, can, block, result] of rules) {
              assertSame(can, result.ok, `${name} at ${at}`);
              if (result.ok) offered++;
              else refused++;
              if (block)
                assertSame(
                  result.ok ? null : result.reason,
                  block,
                  `${name} says why at ${at}`,
                );
            }
          }
  assert(offered > 100 && refused > 100, "both answers were met many times");
});

suite("Isolation");

test("only Fleet modules and their named, guarded entry points import Fleet", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(name)) files.push(path);
    }
  };
  walk("src");
  files.push("server.ts");
  // Fleet's own files: any fleet folder, and any module named fleet.
  const isFleetFile = (f: string) => /(^|[\\/])fleet([\\/]|\.tsx?$)/.test(f);
  // Static, bare and dynamic imports of anything named fleet: from "…/fleet",
  // import "…/fleet", import("…/fleet") and require("…/fleet").
  const importsFleet =
    /(from\s*|import\s*\(?\s*|require\s*\(\s*)["'][^"']*\/fleet(\/[^"']*)?["']/;
  const entryPoints = [
    {
      file: join("src", "app", "api", "game", "state", "route.ts"),
      from: "@/lib/game/fleet/charter",
      names: ["fleetFlagOn", "fleetRoomRefusal"],
      uses: [
        [/fleetFlagOn\(/g, 1],
        [/fleetRoomRefusal\(/g, 1],
        [/fleetLaunch\(/g, 1],
      ] as [RegExp, number][],
    },
    {
      file: join("src", "server", "realtime.ts"),
      from: "./realtime/fleet",
      names: ["fleetDeparture", "fleetLaunch", "registerFleetHandlers"],
      uses: [
        [/registerFleetHandlers\(/g, 1],
        [/fleetDeparture\(/g, 1],
        [/fleetLaunch\(/g, 1],
      ] as [RegExp, number][],
    },
    {
      file: join("src", "server", "realtime", "phases.ts"),
      from: "./fleet",
      names: ["clearFleetReports", "fleetAdvance", "fleetLaunch"],
      uses: [
        [/clearFleetReports\(/g, 1],
        [/fleetAdvance\(/g, 1],
        [/fleetLaunch\(/g, 1],
      ] as [RegExp, number][],
    },
    // Quick Start excludes a current Fleet charter both when looking
    // for a room and when taking the seat inside the transaction.
    {
      file: join("src", "server", "quickStartQueue.ts"),
      from: "../lib/game/fleet/charter",
      names: ["fleetFlagOn"],
      uses: [[/fleetFlagOn\(/g, 1]] as [RegExp, number][],
    },
    {
      file: join("src", "lib", "rooms.ts"),
      from: "./game/fleet/charter",
      names: ["fleetFlagOn"],
      uses: [[/fleetFlagOn\(/g, 1]] as [RegExp, number][],
    },
    {
      file: join("src", "components", "portmasters", "GameRoom.tsx"),
      from: "./fleet/FleetLayer",
      names: ["FleetLayer"],
      uses: [[/<FleetLayer\b/g, 1]] as [RegExp, number][],
    },
    {
      file: join("src", "lib", "usePhaseSync.ts"),
      from: "@/lib/game/fleet",
      names: [
        "FleetAdvanceFields",
        "alignFleetAssessments",
        "applyFleetEnsignEffects",
        "rememberFleetAdvance",
        "withFleetAdvance",
      ],
      uses: [
        [/alignFleetAssessments\(/g, 1],
        [/applyFleetEnsignEffects\(/g, 1],
        [/withFleetAdvance\(/g, 1],
        [/rememberFleetAdvance\(/g, 1],
      ] as [RegExp, number][],
    },
    {
      file: join("src", "components", "portmasters", "AlmanacBook.tsx"),
      from: "@/lib/game/fleet/almanac",
      names: [
        "FLEET_ALMANAC_GROUPS",
        "FLEET_ALMANAC_PAGES",
        "FleetAlmanacPage",
      ],
      uses: [[/<FleetPageCard\b/g, 1]] as [RegExp, number][],
    },
    {
      file: join("src", "server", "realtime", "conclusion.ts"),
      from: "../../lib/game/fleet",
      names: [
        "FLEET_TRIUMPH_REPUTATION",
        "ensignRenownMultiplier",
        "fleetFlagOn",
        "fleetMeritsFor",
        "fleetRoomRefusal",
        "normalizeFleetState",
      ],
      uses: [
        [/ensignRenownMultiplier\(/g, 1],
        [/fleetFlagOn\(/g, 1],
        [/fleetMeritsFor\(/g, 1],
        [/fleetRoomRefusal\(/g, 1],
      ] as [RegExp, number][],
    },
  ];
  const importers = files.filter(
    (f) => !isFleetFile(f) && importsFleet.test(readFileSync(f, "utf8")),
  );
  assertSame(
    importers.sort(),
    entryPoints.map((e) => e.file).sort(),
    "the only existing files that import Fleet are its entry points",
  );
  for (const entry of entryPoints) {
    const text = readFileSync(entry.file, "utf8");
    const from = entry.from.replace(/[./@]/g, (c) => "\\" + c);
    const named = text.match(
      new RegExp(`import\\s*\\{([^}]*)\\}\\s*from\\s*["']${from}["']`),
    );
    const imported = (named?.[1] ?? "")
      .split(",")
      .map((n) => n.trim().replace(/^type\s+/, ""))
      .filter(Boolean)
      .sort();
    assertSame(
      imported,
      entry.names,
      `${entry.file} imports only its Fleet names`,
    );
    for (const [use, times] of entry.uses)
      assertSame(
        (text.match(use) ?? []).length,
        times,
        `${entry.file} uses ${use.source} ${times} time(s)`,
      );
  }
});

const ok = summary();
process.exit(ok ? 0 : 1);

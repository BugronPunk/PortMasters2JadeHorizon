// =====================================================================
// [FLEET 01] The fleet's shared state and its core rules
// (docs/FLEET_PLAN.md, section 5): the Fleet Treasury, the Fleet Tribute,
// Pardons, Rescue and Laid Up.
//
// The fleet state is shared by every captain and will be held by the server
// (FLEET 02). Each captain's own save stays a genuine Horizon voyage and is
// never read or written here. Every rule validates, updates the fleet state,
// and returns structured events (./events). Gold that moves between a
// captain's purse and the Treasury is reported in those events for the
// caller to apply to that captain's own save.
// =====================================================================
import {
  horizonAssessmentRounds,
  normalizeDifficulty,
  type Difficulty,
} from "../difficulty";
import { UNDER_WATCH_SCALE } from "../engine/horizon";
import type { FleetAdvance } from "./assessment";
import { normalizeFleetAudience, type FleetAudience } from "./audience";
import {
  deliverToCommission,
  normalizeFleetCommission,
  type CommissionDelivery,
  type FleetCommission,
} from "./commissions";
import {
  ensignDemandScale,
  ensignHonorPenalty,
  ensignNoTreasuryInterest,
  ensignPardonTotal,
  ensignRedSailsStart,
  ensignRescueScale,
  ensignStageShift,
  normalizeFleetEnsign,
} from "./ensigns";
import { isFleetEventKind, type FleetEvent } from "./events";
import {
  isChartPort,
  normalizeFleetFormation,
  type FleetFormation,
} from "./formation";
import type { FleetOutcome, FleetRoleId } from "./names";
import {
  lowerRedSails,
  RED_SAILS_BLOCKADE_FROM,
  RED_SAILS_BOUNTY_CUT,
  RED_SAILS_BOUNTY_PER_CAPTAIN,
  RED_SAILS_HUNT_COST,
  RED_SAILS_HUNT_CUT,
  RED_SAILS_LEG_DROP,
  type FleetBlockade,
} from "./redsails";
import {
  FLEET_BROADSIDE_CUT,
  FLEET_QUARTERMASTER_INTEREST_SHARE,
  FLEET_ROLE_ORDER,
  isFleetRole,
  isFleetOrder,
  normalizeFleetRoleMap,
  type FleetOrderRecord,
  type FleetRoleMap,
} from "./roles";
import {
  availableTalents,
  FLEET_TALENT_EXTRA_PARDON,
  FLEET_TALENT_TRIBUTE_SCALE,
  FLEET_TALENT_TREASURY_SHARE,
  hasFleetTalent,
  normalizeFleetTalents,
  normalizeFleetVotes,
  type FleetTalentId,
} from "./talents";
import { normalizeFleetTiding, type FleetTiding } from "./tidings";
import {
  FLEET_MAX_CAPTAINS,
  FLEET_MIN_CAPTAINS,
  LAID_UP_RETURN_GOLD,
  fleetTier,
} from "./tiers";

type FleetCaptain = {
  userId: string;
  name: string;
  status: "sailing" | "laid_up";
  // [FLEET 06] The role this captain claimed before the voyage, or null. A
  // role never changes once the voyage has begun.
  role: FleetRoleId | null;
  deposited: number;
  rescuesThisLeg: number;
  rescuesThisVoyage: number;
  // [FLEET 11] True once this captain's deposits helped pay a fleetmate's
  // Rescue, which is what the Lifeline merit remembers.
  lifeline: boolean;
  // [FLEET 12] The leg this captain left the harbor in, or null while they
  // are aboard. Their ship stays laid up for good. It still owes its share of
  // that leg's Tribute, which is fixed as the leg opens, and none after it.
  departedLeg: number | null;
};

export type FleetState = {
  version: 1;
  difficulty: Difficulty;
  leg: number;
  // Captains in the fleet when this leg began. The demand is fixed by it, so
  // a captain who leaves mid leg never lowers what the fleet owes.
  captainsAtLegStart: number;
  treasury: number;
  // A Tribute pardoned on an earlier leg, due again at the next Assessment.
  arrears: number;
  // Set by a Pardon: the next Tribute is raised by Under Watch, exactly as a
  // captain's own Under Watch raises a Horizon demand.
  underWatch: boolean;
  pardonsUsed: number;
  captains: FleetCaptain[];
  outcome: FleetOutcome | null;
  // [FLEET 04] Every shared Assessment settled so far, in order. Sent with
  // the fleet state, so a captain who missed the phase advance that carried
  // a verdict can still apply the same one when they catch up.
  settled: FleetAdvance[];
  // [FLEET 05] The latest round's Formation, so a captain who missed the
  // advance out of the Sea Chart can still set it, and the Fleet dock can
  // show who sails with whom. Null until the fleet first sets sail.
  formation: FleetFormation | null;
  // [FLEET 06] Every Fleet Order given so far, in order. Each captain sees
  // the same list and applies the same effects to their own save.
  orders: FleetOrderRecord[];
  // [FLEET 07] How far the Red Sails have risen. Kept here from FLEET 06 so
  // a Broadside has something to lower; the rises themselves arrive with the
  // Red Sails.
  redSails: number;
  // [FLEET 07] The round the Red Sails were last raised, so a repeated
  // advance out of the Sea Chart can never raise them twice.
  redSailsRound: number;
  // The port a Blockade closes on the round it names, and nothing outside it.
  blockade: FleetBlockade | null;
  // The Warship's hunts, once per round, so a repeated request cannot pay
  // twice for one round's cut.
  hunts: FleetHunt[];
  // The port a Warship's escort covers this round, so every ship at that
  // port is safe from raids.
  covered: FleetCover | null;
  // [FLEET 08] The fleet's Fleet Honor, earned by passing Assessments and
  // completing Grand Commissions, and spent at the Fleet Council (FLEET 09).
  honor: number;
  // [FLEET 08] Every Grand Commission this voyage was offered, newest leg
  // last, so the Fleet dialog can show what is open and what has passed.
  commissions: FleetCommission[];
  // [FLEET 09] The Fleet Talents bought so far, in order. The Fleet Council
  // votes during the opening round of a leg, and the majority buys the next
  // step of one branch.
  talents: FleetTalentId[];
  // [FLEET 09] The current Council's ballot, by captain, and the leg whose
  // Council it is (0 between Councils). Cleared as the ballot is counted.
  votes: Record<string, FleetTalentId>;
  councilLeg: number;
  // [FLEET 10] This leg's Fleet Tiding, with its ballot, the answer chosen
  // and the volunteer it names. Null on Fair Winds, which has no Tidings.
  tiding: FleetTiding | null;
  // [FLEET 10] The Imperial Audience, on Monsoon Season's final leg: the
  // goods the Levy asks for, what has been delivered, and the Gold the
  // Treasury must still hold after the Tribute. Null on every other leg.
  audience: FleetAudience | null;
  // [FLEET 11] The Ensign the host set before the voyage, 0 for none. Fixed
  // for the voyage, like the roles, and every rule below reads it through
  // the getters in ./ensigns rather than by its number.
  ensign: number;
  // [FLEET 11] Captains who drove the Lord of the Red Sails off with a
  // Warship's guard, for the Red Sails Struck merit.
  lordWards: string[];
  // [FLEET 12] The fleet's recent events, oldest first and capped, so the
  // Fleet log survives a reload rather than only the session that saw them.
  log: FleetEvent[];
};

// How many events the stored log keeps. Enough to read the last leg back,
// small enough that the state stays a light row to send with every reply.
export const FLEET_LOG_LIMIT = 40;

// Appends the events one action produced to the fleet's stored log, oldest
// first, dropping the oldest once the cap is reached.
export function rememberFleetEvents(
  state: FleetState,
  events: readonly FleetEvent[],
): void {
  if (events.length === 0) return;
  const kept = Array.isArray(state.log) ? state.log : [];
  state.log = [...kept, ...events].slice(-FLEET_LOG_LIMIT);
}

// [FLEET 07] One hunt: the leg and round it was called in, and by whom.
type FleetHunt = { leg: number; round: number; userId: string };

// [FLEET 07] A Warship's escort cover for one round and one port.
type FleetCover = { round: number; userId: string; port: string };

type FleetRefusal =
  | "too_few_captains"
  | "too_many_captains"
  | "duplicate_captain"
  | "unknown_captain"
  | "captain_laid_up"
  | "invalid_amount"
  | "invalid_round"
  | "not_enough_gold"
  | "voyage_over"
  // [FLEET 06] Roles and Fleet Orders.
  | "role_taken"
  | "no_role"
  | "order_used"
  | "invalid_target"
  | "not_enough_treasury"
  | "not_on_chart"
  // [FLEET 07] The Red Sails.
  | "not_warship"
  | "hunt_used"
  | "red_sails_calm"
  // [FLEET 08] Grand Commissions.
  | "unknown_commission"
  | "commission_closed"
  | "not_enough_goods"
  // [FLEET 09] Fleet Talents and the Fleet Council.
  | "unknown_talent"
  | "talent_owned"
  | "talent_locked"
  | "not_enough_honor"
  | "no_council";

// [FLEET 08] Fleet Honor earned each time the fleet passes an Assessment
// before the voyage's last.
export const FLEET_HONOR_PER_ASSESSMENT = 2;

// [FLEET 11] What a Fleet Triumph adds to every captain's Reputation for the
// voyage's Renown. Read by the conclusion, not by the fleet's own rules.
export const FLEET_TRIUMPH_REPUTATION = 25;

type FleetResult<T> =
  { ok: true; value: T } | { ok: false; reason: FleetRefusal };

const ok = <T>(value: T): FleetResult<T> => ({ ok: true, value });
const refuse = <T>(reason: FleetRefusal): FleetResult<T> => ({
  ok: false,
  reason,
});

// [FLEET 06] The roles the harbor claimed before the voyage, if any. Only
// roles the roster knows, and never the same role twice; a claim from a
// captain who is no longer in the harbor simply drops.
function fleetRolesFor(
  captains: readonly { userId: string }[],
  roles: FleetRoleMap | undefined,
): FleetRoleMap {
  const wanted = normalizeFleetRoleMap(roles);
  const members = new Set(captains.map((c) => c.userId));
  const out: FleetRoleMap = {};
  for (const [userId, role] of Object.entries(wanted))
    if (members.has(userId)) out[userId] = role;
  return out;
}

export function createFleetState(
  difficulty: unknown,
  captains: readonly { userId: string; name: string }[],
  roles?: FleetRoleMap,
  ensign?: number,
): FleetResult<FleetState> {
  if (captains.length < FLEET_MIN_CAPTAINS) return refuse("too_few_captains");
  if (captains.length > FLEET_MAX_CAPTAINS) return refuse("too_many_captains");
  if (new Set(captains.map((c) => c.userId)).size !== captains.length)
    return refuse("duplicate_captain");
  const claimed = fleetRolesFor(captains, roles);
  const level = normalizeFleetEnsign(ensign);
  return ok({
    version: 1,
    difficulty: fleetTier(difficulty).difficulty,
    leg: 1,
    captainsAtLegStart: captains.length,
    treasury: 0,
    arrears: 0,
    underWatch: false,
    pardonsUsed: 0,
    captains: captains.map((c) => ({
      userId: c.userId,
      name: c.name,
      status: "sailing",
      role: claimed[c.userId] ?? null,
      deposited: 0,
      rescuesThisLeg: 0,
      rescuesThisVoyage: 0,
      lifeline: false,
      departedLeg: null,
    })),
    outcome: null,
    settled: [],
    formation: null,
    orders: [],
    // [FLEET 11] Rising Gale starts the voyage with the Red Sails already
    // at 2, which is the level where pirates first sail.
    redSails: ensignRedSailsStart(level),
    redSailsRound: 0,
    blockade: null,
    hunts: [],
    covered: null,
    honor: 0,
    commissions: [],
    talents: [],
    votes: {},
    councilLeg: 0,
    tiding: null,
    audience: null,
    ensign: level,
    lordWards: [],
    log: [],
  });
}

export function isFinalLeg(state: FleetState): boolean {
  return state.leg >= fleetTier(state.difficulty).legs.length;
}

export function pardonsLeft(state: FleetState): number | "unlimited" {
  // [FLEET 11] Scarce Mercy takes one Pardon off every tier, and turns Fair
  // Winds' unlimited allowance into two.
  const total = ensignPardonTotal(
    state.ensign,
    fleetTier(state.difficulty).pardons,
  );
  if (total === "unlimited") return "unlimited";
  // [FLEET 09] The Diplomacy III Talent grants one more Pardon.
  const withTalent =
    total +
    (hasFleetTalent(state.talents, "diplomacy_3")
      ? FLEET_TALENT_EXTRA_PARDON
      : 0);
  return Math.max(0, withTalent - state.pardonsUsed);
}

// What the fleet owes at this leg's Assessment, plus anything carried from a
// pardoned one.
//
// [FLEET 04] With shares, it is every captain's own share added together:
// each share is that captain's Tribute as their own Assessment card shows it
// (see fleetShare in ./assessment), so an Imperial Clerk, an Imperial Writ,
// Owed a Favor, a Jade Seal and the Under Watch a Pardon leaves all count
// exactly as they would in a Horizon Voyage. Without shares (no save to read
// yet), it is the per captain Tribute times the fleet at the leg's start,
// raised by the fleet's own Under Watch, rounded up to whole Gold after the
// float noise is cleared, the same way a Horizon demand is.
// [FLEET 09] Held in Esteem lowers the leg's demand by 15 percent, never the
// arrears a Pardon already carried: those are owed as they were set, and a
// Talent bought after the fact must not quietly write them down.
function talentLoweredTribute(state: FleetState, amount: number): number {
  if (!hasFleetTalent(state.talents, "diplomacy_4")) return amount;
  return Math.ceil(Number((amount * FLEET_TALENT_TRIBUTE_SCALE).toFixed(9)));
}

// [FLEET 11] Pressing Decree raises the leg's demand by fifteen percent,
// before Held in Esteem lowers it again. Arrears are never scaled: a sum
// carried by a Pardon is owed exactly as it was set.
function ensignRaisedTribute(state: FleetState, amount: number): number {
  const scale = ensignDemandScale(state.ensign);
  if (scale === 1) return amount;
  return Math.ceil(Number((amount * scale).toFixed(9)));
}

export function fleetTributeDue(
  state: FleetState,
  shares?: readonly number[],
): number {
  if (shares && shares.length > 0)
    return (
      talentLoweredTribute(
        state,
        ensignRaisedTribute(
          state,
          shares.reduce((sum, s) => sum + s, 0),
        ),
      ) + state.arrears
    );
  const tier = fleetTier(state.difficulty);
  const base =
    (tier.tributePerCaptain[state.leg - 1] ?? 0) * state.captainsAtLegStart;
  const scaled = state.underWatch
    ? Math.ceil(Number((base * UNDER_WATCH_SCALE).toFixed(9)))
    : base;
  return (
    talentLoweredTribute(state, ensignRaisedTribute(state, scaled)) +
    state.arrears
  );
}

// [FLEET 04] One captain's share when their save cannot be read: the per
// captain Tribute for the leg, raised by the fleet's own Under Watch.
export function fleetFallbackShare(state: FleetState): number {
  const base =
    fleetTier(state.difficulty).tributePerCaptain[state.leg - 1] ?? 0;
  return state.underWatch
    ? Math.ceil(Number((base * UNDER_WATCH_SCALE).toFixed(9)))
    : base;
}

// [FLEET 04] The round the given leg's Assessment falls on.
export function fleetLegRound(difficulty: unknown, leg: number): number | null {
  return horizonAssessmentRounds(difficulty)[leg - 1] ?? null;
}

// [FLEET 04] The leg whose Assessment falls on this round, and whether it is
// the voyage's last, from the same table that schedules Horizon Assessments;
// null on every other round.
export function fleetLegForRound(
  difficulty: unknown,
  round: number,
): { leg: number; final: boolean } | null {
  const rounds = horizonAssessmentRounds(difficulty);
  const i = rounds.indexOf(round);
  return i < 0 ? null : { leg: i + 1, final: i === rounds.length - 1 };
}

function captainOf(state: FleetState, userId: string) {
  return state.captains.find((c) => c.userId === userId);
}

// [FLEET 06] Whether a captain sailing the voyage holds a role, which is
// what keeps its always on effect working. A role whose ship is laid up
// stops working with it, and starts again when the ship rejoins.
export function fleetHasSailingRole(
  state: FleetState,
  role: FleetRoleId,
): boolean {
  return state.captains.some((c) => c.role === role && c.status === "sailing");
}

// [FLEET 06] Gives one Fleet Order, once per captain per leg. The order is
// recorded in the fleet state, where every captain's client reads it; the
// Broadside is the one order whose effect is on the fleet itself, so it is
// lowered here, once. The server validates the Sea Chart phase before
// calling this, and the Treasury's ability to pay before an Open the Stores.
export function placeFleetOrder(
  state: FleetState,
  userId: string,
  round: number,
  targetUserId?: string,
  // Open the Stores is refused when the Treasury cannot pay at all. The
  // server passes what it can see; the rules stay pure.
  canPayStores = true,
): FleetResult<FleetOrderRecord> {
  if (state.outcome) return refuse("voyage_over");
  const captain = captainOf(state, userId);
  if (!captain) return refuse("unknown_captain");
  if (captain.status === "laid_up") return refuse("captain_laid_up");
  if (!captain.role) return refuse("no_role");
  if (!Number.isInteger(round) || round < 1) return refuse("invalid_round");
  if (state.orders.some((o) => o.leg === state.leg && o.userId === userId))
    return refuse("order_used");
  const order = FLEET_ROLE_ORDER[captain.role];
  const record: FleetOrderRecord = {
    leg: state.leg,
    round,
    userId,
    role: captain.role,
    order,
  };
  if (order === "open_stores") {
    if (!canPayStores) return refuse("not_enough_treasury");
    const target = targetUserId ? captainOf(state, targetUserId) : undefined;
    if (!target || target.status !== "sailing") return refuse("invalid_target");
    record.targetUserId = target.userId;
  }
  if (order === "broadside") {
    state.redSails = Math.max(0, state.redSails - FLEET_BROADSIDE_CUT);
    // [FLEET 11] Red Sky holds the Blockade one level lower too.
    if (
      state.redSails + ensignStageShift(state.ensign) <
      RED_SAILS_BLOCKADE_FROM
    )
      state.blockade = null;
  }
  state.orders.push(record);
  return ok(record);
}

// [FLEET 07] The Warship's hunt: once per round, 15 Gold from the Treasury,
// and the Red Sails fall by 2. The server validates the Sea Chart phase and
// the caller records the order just given, as it does for a Broadside.
export function huntRedSails(
  state: FleetState,
  userId: string,
  round: number,
): FleetResult<FleetEvent> {
  if (state.outcome) return refuse("voyage_over");
  const captain = captainOf(state, userId);
  if (!captain) return refuse("unknown_captain");
  if (captain.status === "laid_up") return refuse("captain_laid_up");
  if (captain.role !== "warship") return refuse("not_warship");
  if (!Number.isInteger(round) || round < 1) return refuse("invalid_round");
  if (state.redSails <= 0) return refuse("red_sails_calm");
  if (state.hunts.some((h) => h.leg === state.leg && h.round === round))
    return refuse("hunt_used");
  if (state.treasury < RED_SAILS_HUNT_COST)
    return refuse("not_enough_treasury");
  state.treasury -= RED_SAILS_HUNT_COST;
  state.hunts.push({ leg: state.leg, round, userId });
  const [event] = lowerRedSails(state, RED_SAILS_HUNT_CUT, "hunt");
  return ok(event);
}

// [FLEET 07] A bounty any captain may pay: 10 Gold per captain in the fleet
// from the Treasury, and the Red Sails fall by 1. Repeatable while the
// Treasury can pay.
export function bountyRedSails(state: FleetState): FleetResult<FleetEvent> {
  if (state.outcome) return refuse("voyage_over");
  if (state.redSails <= 0) return refuse("red_sails_calm");
  const cost = RED_SAILS_BOUNTY_PER_CAPTAIN * state.captainsAtLegStart;
  if (state.treasury < cost) return refuse("not_enough_treasury");
  state.treasury -= cost;
  const [event] = lowerRedSails(state, RED_SAILS_BOUNTY_CUT, "bounty");
  return ok(event);
}

// [FLEET 07] The Warship reports the escort it hired this round, covering
// its own port: every ship that ended the round there is safe from raids.
// The port must be the one the round's Formation holds for the Warship, so a
// doctored client cannot cover a port no ship of the fleet is at.
export function reportEscortCover(
  state: FleetState,
  userId: string,
  round: number,
  port: string,
): FleetResult<FleetEvent> {
  if (state.outcome) return refuse("voyage_over");
  const captain = captainOf(state, userId);
  if (!captain) return refuse("unknown_captain");
  if (captain.status === "laid_up") return refuse("captain_laid_up");
  if (captain.role !== "warship") return refuse("not_warship");
  if (!Number.isInteger(round) || round < 1) return refuse("invalid_round");
  if (!isChartPort(port)) return refuse("not_on_chart");
  if (
    !state.formation ||
    state.formation.round !== round ||
    state.formation.ports[userId] !== port
  )
    return refuse("invalid_target");
  state.covered = { round, userId, port };
  return ok({ kind: "escort_cover", userId, port });
}

// [FLEET 09] Records one captain's Council vote. The server checks the room
// is on the Sea Chart on the leg's opening round; the rules here check the
// captain and that the Talent is one their branch can buy next.
export function voteForTalent(
  state: FleetState,
  userId: string,
  talent: FleetTalentId,
): FleetResult<FleetTalentId> {
  if (state.outcome) return refuse("voyage_over");
  const captain = captainOf(state, userId);
  if (!captain) return refuse("unknown_captain");
  if (captain.status !== "sailing") return refuse("captain_laid_up");
  if (!availableTalents(state.talents).includes(talent))
    return refuse("unknown_talent");
  state.votes[userId] = talent;
  return ok(talent);
}

// [FLEET 08] Delivers goods to this leg's open Grand Commission. The server
// checks the room is in Trade Transaction and passes the units the captain's
// stored save holds, so a doctored client cannot deliver goods it does not
// have. The delivering client then takes the goods from its own save.
export function deliverCommission(
  state: FleetState,
  userId: string,
  commissionId: string,
  item: string,
  units: number,
  held: number,
): FleetResult<CommissionDelivery> {
  if (state.outcome) return refuse("voyage_over");
  const commission = state.commissions.find(
    (c) => c.id === commissionId && c.leg === state.leg,
  );
  if (!commission) return refuse("unknown_commission");
  return deliverToCommission(state, commission, userId, item, units, held);
}

// What the Treasury pays to rescue a captain: the shortfall, less the
// Quartermaster's quarter. Whole Gold, rounded up so the captain still
// receives the whole shortfall and the waived part is the Treasury's saving.
export function rescueCost(state: FleetState, shortfall: number): number {
  const waived = fleetHasSailingRole(state, "quartermaster")
    ? shortfall - Math.floor(shortfall / 4)
    : shortfall;
  // [FLEET 11] Empty Coffers makes every Rescue twenty percent dearer,
  // after the Quartermaster's quarter off.
  const scale = ensignRescueScale(state.ensign);
  if (scale === 1) return waived;
  return Math.ceil(Number((waived * scale).toFixed(9)));
}

// Moves Gold from a captain's purse into the Treasury. The caller takes the
// amount from that captain's own save when this succeeds.
export function depositToTreasury(
  state: FleetState,
  userId: string,
  amount: number,
  purse: number,
): FleetResult<FleetEvent> {
  if (state.outcome) return refuse("voyage_over");
  const captain = captainOf(state, userId);
  if (!captain) return refuse("unknown_captain");
  if (captain.status === "laid_up") return refuse("captain_laid_up");
  if (!Number.isInteger(amount) || amount <= 0) return refuse("invalid_amount");
  if (amount > purse) return refuse("not_enough_gold");
  state.treasury += amount;
  captain.deposited += amount;
  return ok({ kind: "deposit", userId, amount, treasury: state.treasury });
}

// Settles this leg's Fleet Tribute from the Treasury. As with a Horizon
// Tribute, it is paid in full or not at all. Short on any leg but the last,
// a Pardon carries the whole sum to the next Assessment under Under Watch;
// with no Pardon left the fleet is impounded. Short on the final leg, the
// voyage ends: without commendation on Fair Winds, impounded everywhere
// else. Scarce Mercy lowers Fair Winds' Pardon allowance without changing
// that ending, so the test reads the tier's own policy, not pardonsLeft.
export function settleFleetTribute(
  state: FleetState,
  shares?: readonly number[],
): FleetEvent[] {
  if (state.outcome) return [];
  const due = fleetTributeDue(state, shares);
  if (state.treasury >= due) {
    state.treasury -= due;
    state.arrears = 0;
    state.underWatch = false;
    // [FLEET 08] Passing an Assessment earns the fleet two Fleet Honor for
    // the Fleet Council. The final Assessment ends the voyage, so it earns
    // none. [FLEET 11] Dimmed Honor takes one off every pass.
    const honor = isFinalLeg(state)
      ? 0
      : Math.max(
          0,
          FLEET_HONOR_PER_ASSESSMENT - ensignHonorPenalty(state.ensign),
        );
    if (honor > 0) state.honor += honor;
    const events: FleetEvent[] = [
      {
        kind: "tribute_paid",
        amount: due,
        treasury: state.treasury,
        ...(honor > 0 ? { honor: state.honor } : {}),
      },
    ];
    if (isFinalLeg(state)) {
      // [FLEET 10] On Monsoon Season the Imperial Audience decides the
      // voyage. The caller evaluates the Levy and the Feat once this Tribute
      // is paid, and only then sets the outcome, so a plain triumph here
      // would end the voyage before the Audience could be heard.
      if (fleetTier(state.difficulty).finalTest !== "imperial_audience") {
        state.outcome = "triumph";
        events.push({ kind: "triumph" });
      }
    }
    return events;
  }
  const treasury = state.treasury;
  if (isFinalLeg(state)) {
    if (fleetTier(state.difficulty).pardons === "unlimited") {
      state.outcome = "completed";
      return [{ kind: "voyage_complete", due, treasury }];
    }
    state.outcome = "impounded";
    return [{ kind: "impounded", due, treasury }];
  }
  const left = pardonsLeft(state);
  if (left === "unlimited" || left > 0) {
    if (left !== "unlimited") state.pardonsUsed += 1;
    state.arrears = due;
    state.underWatch = true;
    return [
      { kind: "pardon_used", due, treasury, pardonsLeft: pardonsLeft(state) },
    ];
  }
  state.outcome = "impounded";
  return [{ kind: "impounded", due, treasury }];
}

export function rescueAvailable(state: FleetState, userId: string): boolean {
  const captain = captainOf(state, userId);
  if (state.outcome || !captain || captain.status !== "sailing") return false;
  const policy = fleetTier(state.difficulty).rescues;
  if (policy.per === "unlimited") return true;
  const used =
    policy.per === "leg" ? captain.rescuesThisLeg : captain.rescuesThisVoyage;
  return used < policy.count;
}

// A captain who cannot pay a bill. The Treasury covers the shortfall when a
// Rescue is left and it holds enough; otherwise the captain is laid up until
// the next leg, or for the rest of the voyage on the final one. If that
// leaves every ship laid up at once, the fleet is lost at sea.
export function rescueCaptain(
  state: FleetState,
  userId: string,
  shortfall: number,
): FleetResult<FleetEvent[]> {
  if (state.outcome) return refuse("voyage_over");
  const captain = captainOf(state, userId);
  if (!captain) return refuse("unknown_captain");
  if (captain.status === "laid_up") return refuse("captain_laid_up");
  if (!Number.isInteger(shortfall) || shortfall <= 0)
    return refuse("invalid_amount");
  const cost = rescueCost(state, shortfall);
  if (rescueAvailable(state, userId) && state.treasury >= cost) {
    state.treasury -= cost;
    captain.rescuesThisLeg += 1;
    captain.rescuesThisVoyage += 1;
    // [FLEET 11] Every other captain who has put Gold into the Treasury
    // paid for this Rescue, and the Lifeline merit remembers it.
    for (const other of state.captains)
      if (other.userId !== userId && other.deposited > 0) other.lifeline = true;
    return ok([
      {
        kind: "rescued",
        userId,
        amount: shortfall,
        cost,
        treasury: state.treasury,
      },
    ]);
  }
  captain.status = "laid_up";
  const events: FleetEvent[] = [
    {
      kind: "laid_up",
      userId,
      rejoinLeg: isFinalLeg(state) ? null : state.leg + 1,
    },
  ];
  if (state.captains.every((c) => c.status === "laid_up")) {
    state.outcome = "lost_at_sea";
    events.push({ kind: "lost_at_sea" });
  }
  return ok(events);
}

// [FLEET 12] A captain who leaves the harbor mid voyage goes on autopilot
// as a laid up ship rather than vanishing from the fleet. A started harbor
// never takes them back, so the ship stays laid up for the rest of the voyage.
// The leg's demand is already fixed and still counts them; from the next leg
// on the fleet is one ship smaller.
export function layUpCaptain(state: FleetState, userId: string): FleetEvent[] {
  if (state.outcome) return [];
  const captain = captainOf(state, userId);
  if (!captain || captain.departedLeg !== null) return [];
  captain.status = "laid_up";
  captain.departedLeg = state.leg;
  // Said again of a ship that was already laid up, because the fleet had been
  // told it would be back.
  const events: FleetEvent[] = [{ kind: "laid_up", userId, rejoinLeg: null }];
  if (state.captains.every((c) => c.status === "laid_up")) {
    state.outcome = "lost_at_sea";
    events.push({ kind: "lost_at_sea" });
  }
  return events;
}

// [FLEET 12] The captains whose shares make up this leg's demand: everyone
// aboard as it opened, which leaves out any who left in an earlier leg.
export function captainsThisLeg(state: FleetState): FleetCaptain[] {
  return state.captains.filter(
    (c) => c.departedLeg === null || c.departedLeg >= state.leg,
  );
}

// Opens the next leg: laid up captains still aboard rejoin with LAID_UP_RETURN_GOLD (the
// caller adds it to their own saves), each captain's Rescues for the leg are
// restored, and the fleet's size for the new demand is fixed.
export function beginNextLeg(state: FleetState): FleetEvent[] {
  if (state.outcome || isFinalLeg(state)) return [];
  // [FLEET 11] Empty Coffers stops both ledgers: the Treasury earns no
  // interest from the Quartermaster or from Wealth Pours In.
  const noInterest = ensignNoTreasuryInterest(state.ensign);
  // [FLEET 06] The Quartermaster's ledgers earn their share while the ship
  // is still sailing at the leg's end, before a rejoining ship has come back.
  const interest =
    !noInterest && fleetHasSailingRole(state, "quartermaster")
      ? Math.floor(state.treasury * FLEET_QUARTERMASTER_INTEREST_SHARE)
      : 0;
  // [FLEET 09] Wealth Pours In earns its tenth too, on top of the
  // Quartermaster's, each on what the Treasury holds when its ledger runs,
  // so the two together earn a fifth and a bit more.
  const wealth =
    !noInterest && hasFleetTalent(state.talents, "commerce_4")
      ? Math.floor((state.treasury + interest) * FLEET_TALENT_TREASURY_SHARE)
      : 0;
  state.leg += 1;
  const events: FleetEvent[] = [];
  for (const captain of state.captains) {
    captain.rescuesThisLeg = 0;
    if (captain.status === "laid_up" && captain.departedLeg === null) {
      captain.status = "sailing";
      events.push({
        kind: "rejoined",
        userId: captain.userId,
        gold: LAID_UP_RETURN_GOLD,
      });
    }
  }
  state.captainsAtLegStart = captainsThisLeg(state).length;
  if (interest > 0) {
    state.treasury += interest;
    events.push({
      kind: "treasury_interest",
      amount: interest,
      treasury: state.treasury,
    });
  }
  if (wealth > 0) {
    state.treasury += wealth;
    events.push({
      kind: "treasury_interest",
      amount: wealth,
      treasury: state.treasury,
      source: "wealth",
    });
  }
  // [FLEET 09] The new leg opens with a Fleet Council, so the ballot starts
  // empty and waits for the Sea Chart.
  state.councilLeg = state.leg;
  state.votes = {};
  // [FLEET 07] A new leg's waters are quieter: the Red Sails fall by three.
  events.push(...lowerRedSails(state, RED_SAILS_LEG_DROP, "leg_end"));
  return events;
}

const OUTCOMES: readonly FleetOutcome[] = [
  "triumph",
  "completed",
  "impounded",
  "lost_at_sea",
];
const count = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null;

// Reads a stored fleet state defensively. Anything malformed yields null,
// so a damaged row can never put impossible numbers in front of the fleet.
export function normalizeFleetState(raw: unknown): FleetState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1) return null;
  const difficulty = normalizeDifficulty(r.difficulty);
  const legs = fleetTier(difficulty).legs.length;
  const leg = count(r.leg);
  const captainsAtLegStart = count(r.captainsAtLegStart);
  const treasury = count(r.treasury);
  const arrears = count(r.arrears);
  const pardonsUsed = count(r.pardonsUsed);
  if (
    leg === null ||
    leg < 1 ||
    leg > legs ||
    captainsAtLegStart === null ||
    treasury === null ||
    arrears === null ||
    pardonsUsed === null ||
    !Array.isArray(r.captains)
  )
    return null;
  const captains: FleetCaptain[] = [];
  // [FLEET 06] A row from before roles has none, and a damaged one never
  // puts the same role on two ships: the first claim wins, the rest read as
  // no role. Roles themselves are fixed for the voyage.
  const rolesUsed = new Set<FleetRoleId>();
  for (const c of r.captains as unknown[]) {
    if (!c || typeof c !== "object") return null;
    const x = c as Record<string, unknown>;
    const deposited = count(x.deposited);
    const rescuesThisLeg = count(x.rescuesThisLeg);
    const rescuesThisVoyage = count(x.rescuesThisVoyage);
    if (
      typeof x.userId !== "string" ||
      typeof x.name !== "string" ||
      (x.status !== "sailing" && x.status !== "laid_up") ||
      deposited === null ||
      rescuesThisLeg === null ||
      rescuesThisVoyage === null
    )
      return null;
    let role: FleetRoleId | null = null;
    if (isFleetRole(x.role) && !rolesUsed.has(x.role)) {
      role = x.role;
      rolesUsed.add(role);
    }
    captains.push({
      userId: x.userId,
      name: x.name,
      status: x.status,
      role,
      deposited,
      rescuesThisLeg,
      rescuesThisVoyage,
      lifeline: x.lifeline === true,
      // A row from before departures were kept has none.
      departedLeg: count(x.departedLeg) || null,
    });
  }
  if (
    captains.length < FLEET_MIN_CAPTAINS ||
    captains.length > FLEET_MAX_CAPTAINS ||
    new Set(captains.map((c) => c.userId)).size !== captains.length
  )
    return null;
  const outcome =
    r.outcome === null
      ? null
      : (OUTCOMES.find((o) => o === r.outcome) ?? undefined);
  if (outcome === undefined) return null;
  const talents = normalizeFleetTalents(r.talents);
  const councilLeg = count(r.councilLeg) ?? 0;
  return {
    version: 1,
    difficulty,
    leg,
    captainsAtLegStart,
    treasury,
    arrears,
    underWatch: r.underWatch === true,
    pardonsUsed,
    captains,
    outcome,
    settled: normalizeSettled(r.settled, captains),
    formation: normalizeFleetFormation(r.formation),
    orders: normalizeOrders(r.orders, captains, legs),
    redSails: count(r.redSails) ?? 0,
    redSailsRound: count(r.redSailsRound) ?? 0,
    blockade: normalizeBlockade(r.blockade, difficulty),
    hunts: normalizeHunts(r.hunts, captains, legs),
    covered: normalizeCover(r.covered, captains),
    honor: count(r.honor) ?? 0,
    commissions: normalizeCommissions(
      r.commissions,
      captains,
      difficulty,
      legs,
    ),
    talents,
    // A ballot only counts for the leg it was cast on, so votes left over
    // from an earlier Council can never buy a Talent later.
    votes:
      councilLeg === leg ? normalizeFleetVotes(r.votes, captains, talents) : {},
    councilLeg,
    // [FLEET 10] A tiding and an Audience carry the leg they belong to, and
    // every reader checks that leg, so a row left over from an earlier leg
    // can never be resolved or delivered to again.
    tiding: normalizeFleetTiding(r.tiding, legs, captains),
    audience: normalizeFleetAudience(r.audience, legs, captains),
    // [FLEET 11] A row written before the Ensigns has none, and a damaged
    // one can only name a level the picker offers. The Lord's wards keep
    // only captains of this fleet, once each.
    ensign: normalizeFleetEnsign(r.ensign),
    lordWards: normalizeLordWards(r.lordWards, captains),
    log: normalizeFleetLog(r.log),
  };
}

// [FLEET 12] A stored log keeps only entries that name a kind the fleet's
// rules know, so a damaged row can never put an unreadable line in front of
// a captain. A row written before the log has none.
function normalizeFleetLog(raw: unknown): FleetEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: FleetEvent[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const kind = (entry as { kind?: unknown }).kind;
    if (!isFleetEventKind(kind)) continue;
    out.push(entry as FleetEvent);
  }
  return out.slice(-FLEET_LOG_LIMIT);
}

// [FLEET 11] The captains who drove the Lord off, from a stored row: each
// must be a member of this fleet, and each counts once.
function normalizeLordWards(
  raw: unknown,
  captains: readonly FleetCaptain[],
): string[] {
  if (!Array.isArray(raw)) return [];
  const members = new Set(captains.map((c) => c.userId));
  const out: string[] = [];
  for (const v of raw)
    if (typeof v === "string" && members.has(v) && !out.includes(v))
      out.push(v);
  return out;
}

// [FLEET 08] Commissions from a stored row. A row from before commissions
// has none. Every entry must be one the rules could have written: a known
// line's own good, whole units, deliveries only by captains of this fleet
// and only up to what was asked. Malformed entries are dropped, and a
// second commission with the same id on the same leg is ignored, so a
// damaged row can never pay the same commission twice.
function normalizeCommissions(
  raw: unknown,
  captains: readonly FleetCaptain[],
  difficulty: Difficulty,
  legs: number,
): FleetCommission[] {
  if (!Array.isArray(raw)) return [];
  const members = new Set(captains.map((c) => c.userId));
  const perLeg = fleetTier(difficulty).commissionsPerLeg;
  const perLegCount = new Map<number, number>();
  const seen = new Set<string>();
  const out: FleetCommission[] = [];
  for (const v of raw) {
    const commission = normalizeFleetCommission(v, legs);
    if (!commission) continue;
    const key = `${commission.leg}:${commission.id}`;
    if (seen.has(key)) continue;
    let foreign = false;
    for (const userId of Object.keys(commission.deliveries))
      if (!members.has(userId)) foreign = true;
    if (foreign) continue;
    const count = perLegCount.get(commission.leg) ?? 0;
    if (count >= perLeg) continue;
    perLegCount.set(commission.leg, count + 1);
    seen.add(key);
    out.push(commission);
  }
  return out;
}

// [FLEET 07] A Blockade from a stored row: a round inside the voyage and a
// port any chart can hold, or null. A row from before the Red Sails has none.
function normalizeBlockade(
  raw: unknown,
  difficulty: Difficulty,
): FleetBlockade | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  const round = count(x.round);
  if (round === null || round < 1 || !isChartPort(x.port)) return null;
  const lastRound = horizonAssessmentRounds(difficulty).at(-1) ?? 0;
  if (round > lastRound) return null;
  return { round, port: x.port };
}

// [FLEET 07] Hunts from a stored row. A malformed entry is dropped, and a
// second hunt in one round is ignored, so a damaged row cannot cut twice.
function normalizeHunts(
  raw: unknown,
  captains: readonly FleetCaptain[],
  legs: number,
): FleetHunt[] {
  if (!Array.isArray(raw)) return [];
  const members = new Set(captains.map((c) => c.userId));
  const seen = new Set<string>();
  const out: FleetHunt[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const x = v as Record<string, unknown>;
    const leg = count(x.leg);
    const round = count(x.round);
    if (
      leg === null ||
      leg < 1 ||
      leg > legs ||
      round === null ||
      round < 1 ||
      typeof x.userId !== "string" ||
      !members.has(x.userId)
    )
      continue;
    const key = `${leg}:${round}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ leg, round, userId: x.userId });
  }
  return out;
}

// [FLEET 07] A Warship's escort cover from a stored row: a captain of this
// fleet, a round inside the voyage and a port any chart can hold.
function normalizeCover(
  raw: unknown,
  captains: readonly FleetCaptain[],
): FleetCover | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  const round = count(x.round);
  if (
    round === null ||
    round < 1 ||
    typeof x.userId !== "string" ||
    !captains.some((c) => c.userId === x.userId) ||
    !isChartPort(x.port)
  )
    return null;
  return { round, userId: x.userId, port: x.port };
}

// [FLEET 06] Orders from a stored row. A row from before orders has none.
// Each entry must be one a rule could have written: a known role and its own
// order, a captain of this fleet, a round inside the voyage, and a target
// that is a captain. Malformed entries are dropped, and a captain's second
// order in one leg is ignored, so a damaged row cannot give one twice.
function normalizeOrders(
  raw: unknown,
  captains: readonly FleetCaptain[],
  legs: number,
): FleetOrderRecord[] {
  if (!Array.isArray(raw)) return [];
  const byUser = new Map(captains.map((c) => [c.userId, c]));
  const seen = new Set<string>();
  const out: FleetOrderRecord[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const x = v as Record<string, unknown>;
    const leg = count(x.leg);
    const round = count(x.round);
    if (
      leg === null ||
      leg < 1 ||
      leg > legs ||
      round === null ||
      round < 1 ||
      typeof x.userId !== "string" ||
      !byUser.has(x.userId) ||
      !isFleetRole(x.role) ||
      !isFleetOrder(x.order) ||
      FLEET_ROLE_ORDER[x.role] !== x.order
    )
      continue;
    const key = `${leg}:${x.userId}`;
    if (seen.has(key)) continue;
    const record: FleetOrderRecord = {
      leg,
      round,
      userId: x.userId,
      role: x.role,
      order: x.order,
    };
    if (x.order === "open_stores") {
      if (typeof x.targetUserId !== "string" || !byUser.has(x.targetUserId))
        continue;
      record.targetUserId = x.targetUserId;
    }
    seen.add(key);
    out.push(record);
  }
  return out;
}

const RESULTS = ["passed", "pardoned", "failed"] as const;

// Settled verdicts from a stored row. Malformed entries are dropped; a row
// from before FLEET 04 has none.
function normalizeSettled(
  raw: unknown,
  captains: readonly FleetCaptain[],
): FleetAdvance[] {
  if (!Array.isArray(raw)) return [];
  const out: FleetAdvance[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const x = v as Record<string, unknown>;
    const round = count(x.round);
    const outcome =
      x.outcome === null ? null : OUTCOMES.find((o) => o === x.outcome);
    const assessment = normalizeLegVerdict(x.assessment);
    const rescues = normalizeRescues(x.rescues);
    const credits =
      x.credits === undefined ? undefined : normalizeRescues(x.credits);
    const commissionRefunds =
      x.commissionRefunds === undefined
        ? undefined
        : normalizeRescues(x.commissionRefunds);
    const laidUp = Array.isArray(x.laidUp)
      ? x.laidUp.filter((id): id is string => typeof id === "string")
      : null;
    const theft =
      x.theft === undefined ? undefined : normalizeTheft(x.theft, captains);
    const thefts =
      x.thefts === undefined ? undefined : normalizeThefts(x.thefts, captains);
    if (
      round === null ||
      outcome === undefined ||
      assessment === undefined ||
      rescues === null ||
      credits === null ||
      commissionRefunds === null ||
      theft === null ||
      thefts === null ||
      laidUp === null
    )
      continue;
    out.push({
      round,
      assessment,
      rescues,
      laidUp,
      outcome,
      ...(credits ? { credits } : {}),
      ...(commissionRefunds ? { commissionRefunds } : {}),
      ...(theft ? { theft } : {}),
      ...(thefts && thefts.length ? { thefts } : {}),
    });
  }
  return out;
}

// A leg's verdict: null when the round settled no Assessment, undefined when
// malformed.
function normalizeLegVerdict(
  raw: unknown,
): FleetAdvance["assessment"] | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== "object") return undefined;
  const x = raw as Record<string, unknown>;
  const leg = count(x.leg);
  const result = RESULTS.find((r) => r === x.result);
  if (leg === null || typeof x.final !== "boolean" || !result) return undefined;
  return { leg, final: x.final, result };
}

// [FLEET 11] Every strike the Lord made in one round, from a stored
// verdict: each a captain of this fleet and a positive amount, at most one
// per captain. A malformed entry drops the whole list, so a damaged row
// can never cost a captain Gold twice.
function normalizeThefts(
  raw: unknown,
  captains: readonly FleetCaptain[],
): { userId: string; amount: number }[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const seen = new Set<string>();
  const out: { userId: string; amount: number }[] = [];
  for (const v of raw) {
    const theft = normalizeTheft(v, captains);
    if (!theft || seen.has(theft.userId)) return null;
    seen.add(theft.userId);
    out.push(theft);
  }
  return out;
}

// [FLEET 07] A Lord's theft from a stored verdict: a captain of this fleet
// and a positive amount, or undefined when malformed.
function normalizeTheft(
  raw: unknown,
  captains: readonly FleetCaptain[],
): { userId: string; amount: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  const amount = count(x.amount);
  if (
    amount === null ||
    amount <= 0 ||
    typeof x.userId !== "string" ||
    !captains.some((c) => c.userId === x.userId)
  )
    return null;
  return { userId: x.userId, amount };
}

function normalizeRescues(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, number> = {};
  for (const [id, amount] of Object.entries(raw)) {
    const gold = count(amount);
    if (gold === null) return null;
    out[id] = gold;
  }
  return out;
}

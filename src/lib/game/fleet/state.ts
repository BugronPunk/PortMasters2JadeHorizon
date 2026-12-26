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
import { isFleetEvent, type FleetEvent } from "./events";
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
  fleetOrderBlock,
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
  talentCost,
  type FleetTalentId,
} from "./talents";
import { count, sailingCaptain, storedLeg } from "./shared";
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
  // The role this captain claimed before the voyage, or null. A
  // role never changes once the voyage has begun.
  role: FleetRoleId | null;
  deposited: number;
  rescuesThisLeg: number;
  rescuesThisVoyage: number;
  // True once this captain's deposits helped pay a fleetmate's
  // Rescue, which is what the Lifeline merit remembers.
  lifeline: boolean;
  // The leg this captain left the harbor in, or null while they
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
  settled: FleetAdvance[];
  formation: FleetFormation | null;
  orders: FleetOrderRecord[];
  redSails: number;
  redSailsRound: number;
  blockade: FleetBlockade | null;
  hunts: FleetHunt[];
  covered: FleetCover | null;
  honor: number;
  commissions: FleetCommission[];
  talents: FleetTalentId[];
  votes: Record<string, FleetTalentId>;
  councilLeg: number;
  tiding: FleetTiding | null;
  audience: FleetAudience | null;
  ensign: number;
  lordWards: string[];
  log: FleetEvent[];
};

export const FLEET_LOG_LIMIT = 40;

export function rememberFleetEvents(
  state: FleetState,
  events: readonly FleetEvent[],
): void {
  if (events.length === 0) return;
  const kept = Array.isArray(state.log) ? state.log : [];
  state.log = [...kept, ...events].slice(-FLEET_LOG_LIMIT);
}

type FleetHunt = { leg: number; round: number; userId: string };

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
  // Roles and Fleet Orders.
  | "role_taken"
  | "no_role"
  | "order_used"
  | "fixed_assessment_port"
  | "no_port_to_reroll"
  | "invalid_target"
  | "not_enough_treasury"
  | "not_on_chart"
  // The Red Sails.
  | "not_warship"
  | "hunt_used"
  | "red_sails_calm"
  // Grand Commissions.
  | "unknown_commission"
  | "commission_closed"
  | "not_enough_goods"
  // Fleet Talents and the Fleet Council.
  | "unknown_talent"
  | "talent_owned"
  | "talent_locked"
  | "not_enough_honor"
  | "no_council";

export const FLEET_HONOR_PER_ASSESSMENT = 2;

// What a Fleet Triumph adds to every captain's Reputation for the
// voyage's Renown. Read by the conclusion, not by the fleet's own rules.
export const FLEET_TRIUMPH_REPUTATION = 25;

type FleetResult<T> =
  { ok: true; value: T } | { ok: false; reason: FleetRefusal };

const ok = <T>(value: T): FleetResult<T> => ({ ok: true, value });
const refuse = <T>(reason: FleetRefusal): FleetResult<T> => ({
  ok: false,
  reason,
});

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
  // Scarce Mercy takes one Pardon off every tier, and turns Fair
  // Winds' unlimited allowance into two.
  const total = ensignPardonTotal(
    state.ensign,
    fleetTier(state.difficulty).pardons,
  );
  if (total === "unlimited") return "unlimited";
  // The Diplomacy III Talent grants one more Pardon.
  const withTalent =
    total +
    (hasFleetTalent(state.talents, "diplomacy_3")
      ? FLEET_TALENT_EXTRA_PARDON
      : 0);
  return Math.max(0, withTalent - state.pardonsUsed);
}

function talentLoweredTribute(state: FleetState, amount: number): number {
  if (!hasFleetTalent(state.talents, "diplomacy_4")) return amount;
  return Math.ceil(Number((amount * FLEET_TALENT_TRIBUTE_SCALE).toFixed(9)));
}

// Pressing Decree raises the leg's demand by fifteen percent,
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

export function fleetFallbackShare(state: FleetState): number {
  const base =
    fleetTier(state.difficulty).tributePerCaptain[state.leg - 1] ?? 0;
  return state.underWatch
    ? Math.ceil(Number((base * UNDER_WATCH_SCALE).toFixed(9)))
    : base;
}

export function fleetLegRound(difficulty: unknown, leg: number): number | null {
  return horizonAssessmentRounds(difficulty)[leg - 1] ?? null;
}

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

export function fleetHasSailingRole(
  state: FleetState,
  role: FleetRoleId,
): boolean {
  return state.captains.some((c) => c.role === role && c.status === "sailing");
}

function orderRoundInLeg(difficulty: Difficulty, leg: number, round: number) {
  const ends = horizonAssessmentRounds(difficulty);
  return (
    Number.isInteger(round) &&
    round > (ends[leg - 2] ?? 0) &&
    round <= ends[leg - 1]
  );
}

export function placeFleetOrder(
  state: FleetState,
  userId: string,
  round: number,
  targetUserId?: string,
  // Open the Stores is refused when the Treasury cannot pay at all. The
  // server passes what it can see; the rules stay pure.
  canPayStores = state.treasury > 0,
  canReroll = true,
): FleetResult<FleetOrderRecord> {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  const captain = found.value;
  if (!captain.role) return refuse("no_role");
  if (!orderRoundInLeg(state.difficulty, state.leg, round))
    return refuse("invalid_round");
  if (state.orders.some((o) => o.leg === state.leg && o.userId === userId))
    return refuse("order_used");
  const order = FLEET_ROLE_ORDER[captain.role];
  const block = fleetOrderBlock(order, state, round, canPayStores, canReroll);
  if (block) return refuse(block);
  const record: FleetOrderRecord = {
    leg: state.leg,
    round,
    userId,
    role: captain.role,
    order,
  };
  if (order === "open_stores") {
    const target = targetUserId ? captainOf(state, targetUserId) : undefined;
    if (!target || target.status !== "sailing") return refuse("invalid_target");
    record.targetUserId = target.userId;
  }
  if (order === "broadside") {
    record.redSailsCut = Math.min(state.redSails, FLEET_BROADSIDE_CUT);
    state.redSails -= record.redSailsCut;
    // Red Sky holds the Blockade one level lower too.
    if (
      state.redSails + ensignStageShift(state.ensign) <
      RED_SAILS_BLOCKADE_FROM
    )
      state.blockade = null;
  }
  state.orders.push(record);
  return ok(record);
}

export function huntRedSails(
  state: FleetState,
  userId: string,
  round: number,
): FleetResult<FleetEvent> {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  const captain = found.value;
  if (captain.role !== "warship") return refuse("not_warship");
  if (!orderRoundInLeg(state.difficulty, state.leg, round))
    return refuse("invalid_round");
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

export function bountyRedSails(
  state: FleetState,
  userId: string,
): FleetResult<FleetEvent> {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  if (state.redSails <= 0) return refuse("red_sails_calm");
  const cost = RED_SAILS_BOUNTY_PER_CAPTAIN * state.captainsAtLegStart;
  if (state.treasury < cost) return refuse("not_enough_treasury");
  state.treasury -= cost;
  const [event] = lowerRedSails(state, RED_SAILS_BOUNTY_CUT, "bounty");
  return ok(event);
}

export function reportEscortCover(
  state: FleetState,
  userId: string,
  round: number,
  port: string,
): FleetResult<FleetEvent | null> {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  const captain = found.value;
  if (captain.role !== "warship") return refuse("not_warship");
  if (!Number.isInteger(round) || round < 1) return refuse("invalid_round");
  if (!isChartPort(port)) return refuse("not_on_chart");
  if (
    !state.formation ||
    state.formation.round !== round ||
    state.formation.ports[userId] !== port
  )
    return refuse("invalid_target");
  // A reconnect reports the same paid escort again. The port is already
  // covered, so there is no second event to store or broadcast.
  if (
    state.covered?.round === round &&
    state.covered.userId === userId &&
    state.covered.port === port
  )
    return ok(null);
  state.covered = { round, userId, port };
  return ok({ kind: "escort_cover", userId, port });
}

export function voteForTalent(
  state: FleetState,
  userId: string,
  talent: FleetTalentId,
): FleetResult<FleetTalentId> {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  if (!availableTalents(state.talents).includes(talent))
    return refuse("unknown_talent");
  // The Council sits before anything else can add Honor, so a vote for a
  // Talent the fleet cannot pay for could only waste the whole ballot.
  if (state.honor < talentCost(talent)) return refuse("not_enough_honor");
  state.votes[userId] = talent;
  return ok(talent);
}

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
  // Empty Coffers makes every Rescue twenty percent dearer,
  // after the Quartermaster's quarter off.
  const scale = ensignRescueScale(state.ensign);
  if (scale === 1) return waived;
  return Math.ceil(Number((waived * scale).toFixed(9)));
}

export function depositToTreasury(
  state: FleetState,
  userId: string,
  amount: number,
  purse: number,
): FleetResult<FleetEvent> {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  const captain = found.value;
  if (!Number.isInteger(amount) || amount <= 0) return refuse("invalid_amount");
  if (amount > purse) return refuse("not_enough_gold");
  state.treasury += amount;
  captain.deposited += amount;
  return ok({ kind: "deposit", userId, amount, treasury: state.treasury });
}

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
    // Passing an Assessment earns the fleet two Fleet Honor for
    // the Fleet Council. The final Assessment ends the voyage, so it earns
    // none. Dimmed Honor takes one off every pass.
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
      // On Monsoon Season the Imperial Audience decides the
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

export function rescueCaptain(
  state: FleetState,
  userId: string,
  shortfall: number,
): FleetResult<FleetEvent[]> {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  const captain = found.value;
  if (!Number.isInteger(shortfall) || shortfall <= 0)
    return refuse("invalid_amount");
  const cost = rescueCost(state, shortfall);
  if (rescueAvailable(state, userId) && state.treasury >= cost) {
    state.treasury -= cost;
    captain.rescuesThisLeg += 1;
    captain.rescuesThisVoyage += 1;
    // Every other captain who has put Gold into the Treasury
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

export function layUpCaptain(state: FleetState, userId: string): FleetEvent[] {
  if (state.outcome) return [];
  const captain = captainOf(state, userId);
  if (!captain || captain.departedLeg !== null) return [];
  captain.status = "laid_up";
  captain.departedLeg = state.leg;
  // Release live ballots and the volunteer spot, preserving settled history.
  delete state.votes[userId];
  if (state.tiding && state.tiding.choice === null) {
    delete state.tiding.votes[userId];
    if (state.tiding.volunteer === userId) state.tiding.volunteer = null;
  }
  // Said again of a ship that was already laid up, because the fleet had been
  // told it would be back.
  const events: FleetEvent[] = [{ kind: "laid_up", userId, rejoinLeg: null }];
  if (state.captains.every((c) => c.status === "laid_up")) {
    state.outcome = "lost_at_sea";
    events.push({ kind: "lost_at_sea" });
  }
  return events;
}

// The captains whose shares make up this leg's demand: everyone
// aboard as it opened, which leaves out any who left in an earlier leg.
export function captainsThisLeg(state: FleetState): FleetCaptain[] {
  return state.captains.filter(
    (c) => c.departedLeg === null || c.departedLeg >= state.leg,
  );
}

export function beginNextLeg(state: FleetState): FleetEvent[] {
  if (state.outcome || isFinalLeg(state)) return [];
  // Empty Coffers stops both ledgers: the Treasury earns no
  // interest from the Quartermaster or from Wealth Pours In.
  const noInterest = ensignNoTreasuryInterest(state.ensign);
  // The Quartermaster's ledgers earn their share while the ship
  // is still sailing at the leg's end, before a rejoining ship has come back.
  const interest =
    !noInterest && fleetHasSailingRole(state, "quartermaster")
      ? Math.floor(state.treasury * FLEET_QUARTERMASTER_INTEREST_SHARE)
      : 0;
  // Wealth Pours In earns its tenth too, on top of the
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
  // The new leg opens with a Fleet Council, so the ballot starts
  // empty and waits for the Sea Chart.
  state.councilLeg = state.leg;
  state.votes = {};
  // A new leg's waters are quieter: the Red Sails fall by three.
  events.push(...lowerRedSails(state, RED_SAILS_LEG_DROP, "leg_end"));
  return events;
}

const OUTCOMES: readonly FleetOutcome[] = [
  "triumph",
  "completed",
  "impounded",
  "lost_at_sea",
];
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
  // A row from before roles has none, and a damaged one never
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
  const sailing = captains.filter((c) => c.status === "sailing");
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
    orders: normalizeOrders(r.orders, captains, difficulty, leg),
    redSails: count(r.redSails) ?? 0,
    redSailsRound: count(r.redSailsRound) ?? 0,
    blockade: normalizeBlockade(r.blockade, difficulty),
    hunts: normalizeHunts(r.hunts, captains, difficulty, leg),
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
      councilLeg === leg ? normalizeFleetVotes(r.votes, sailing, talents) : {},
    councilLeg,
    // A tiding and an Audience carry the leg they belong to, and
    // every reader checks that leg, so a row left over from an earlier leg
    // can never be resolved or delivered to again.
    tiding: normalizeFleetTiding(r.tiding, legs, captains),
    audience: normalizeFleetAudience(r.audience, legs, captains),
    // A row written before the Ensigns has none, and a damaged
    // one can only name a level the picker offers. The Lord's wards keep
    // only captains of this fleet, once each.
    ensign: normalizeFleetEnsign(r.ensign),
    lordWards: normalizeLordWards(r.lordWards, captains),
    log: normalizeFleetLog(r.log),
  };
}

function normalizeFleetLog(raw: unknown): FleetEvent[] {
  return Array.isArray(raw)
    ? raw.filter(isFleetEvent).slice(-FLEET_LOG_LIMIT)
    : [];
}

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

function normalizeHunts(
  raw: unknown,
  captains: readonly FleetCaptain[],
  difficulty: Difficulty,
  currentLeg: number,
): FleetHunt[] {
  if (!Array.isArray(raw)) return [];
  const warship = captains.find((c) => c.role === "warship");
  if (!warship) return [];
  const seen = new Set<string>();
  const out: FleetHunt[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const x = v as Record<string, unknown>;
    const leg = storedLeg(x.leg, currentLeg);
    const round = count(x.round);
    if (
      leg === null ||
      round === null ||
      !orderRoundInLeg(difficulty, leg, round) ||
      x.userId !== warship.userId
    )
      continue;
    const key = `${leg}:${round}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ leg, round, userId: x.userId });
  }
  return out;
}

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
    !captains.some((c) => c.userId === x.userId && c.role === "warship") ||
    !isChartPort(x.port)
  )
    return null;
  return { round, userId: x.userId, port: x.port };
}

function normalizeOrders(
  raw: unknown,
  captains: readonly FleetCaptain[],
  difficulty: Difficulty,
  currentLeg: number,
): FleetOrderRecord[] {
  if (!Array.isArray(raw)) return [];
  const byUser = new Map(captains.map((c) => [c.userId, c]));
  const seen = new Set<string>();
  const out: FleetOrderRecord[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const x = v as Record<string, unknown>;
    const leg = storedLeg(x.leg, currentLeg);
    const round = count(x.round);
    if (
      leg === null ||
      round === null ||
      !orderRoundInLeg(difficulty, leg, round) ||
      typeof x.userId !== "string" ||
      !isFleetRole(x.role) ||
      byUser.get(x.userId)?.role !== x.role ||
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
    if (x.order === "broadside") {
      const cut = count(x.redSailsCut);
      if (cut !== null && cut <= FLEET_BROADSIDE_CUT) record.redSailsCut = cut;
    }
    seen.add(key);
    out.push(record);
  }
  return out;
}

const RESULTS = ["passed", "pardoned", "failed"] as const;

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

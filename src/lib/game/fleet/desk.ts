// =====================================================================
// [FLEET 13] The captain's desk: what one captain may do for the fleet at
// this moment, read from the fleet, their own save and where the room
// stands. The Fleet window draws its buttons from it and the Fleet button
// its mark, so the two never disagree. The server has the last word on
// every action; this only decides what is offered.
// =====================================================================
import type { GameState } from "../types";
import { audienceLevyDelivered, type FleetAudience } from "./audience";
import { commissionDelivered, type FleetCommission } from "./commissions";
import { RED_SAILS_BOUNTY_PER_CAPTAIN, RED_SAILS_HUNT_COST } from "./redsails";
import type { FleetRoleId } from "./names";
import { FLEET_ROLE_ORDER, type FleetOrderId } from "./roles";
import type { FleetState } from "./state";
import {
  FLEET_TALENT_BRANCH_IDS,
  fleetLegStartRound,
  nextTalentFor,
  talentCost,
} from "./talents";
import type { FleetTiding } from "./tidings";

// Each kind of fleet business has a page of its own in the Fleet window.
export type FleetDeskPage = "orders" | "trade" | "council";

type FleetDeskBlock = "not_enough_treasury" | "red_sails_calm";

export type FleetDesk = {
  me: FleetState["captains"][number] | null;
  role: FleetRoleId | null;
  order: FleetOrderId | null;
  // Whether the room is on the Sea Chart, where orders, hunts, bounties and
  // both ballots are given, or in Trade Transaction, where goods are.
  onChart: boolean;
  trading: boolean;
  orderUsed: boolean;
  canOrder: boolean;
  huntedThisRound: boolean;
  canHunt: boolean;
  bountyCost: number;
  canBounty: boolean;
  // Why this captain cannot act although it is the moment to: the code of the
  // refusal the server would send, for the window to say it first.
  orderBlock: FleetDeskBlock | null;
  huntBlock: FleetDeskBlock | null;
  bountyBlock: FleetDeskBlock | null;
  canDeliver: boolean;
  openCommissions: FleetCommission[];
  pastCommissions: FleetCommission[];
  audience: FleetAudience | null;
  councilOpen: boolean;
  tiding: FleetTiding | null;
  // Whether this is the round the Tiding is answered in.
  tidingRound: boolean;
  tidingOpen: boolean;
  // The pages with something this captain can do now and has not done yet.
  waiting: FleetDeskPage[];
};

export function fleetDesk(
  state: FleetState,
  game: Pick<GameState, "currentRound" | "phase" | "inventory">,
  userId: string,
  checkpoint: { round: number; phase: string } | null,
): FleetDesk {
  const round = game.currentRound;
  const inPhase = (phase: string) =>
    checkpoint
      ? checkpoint.phase === phase && checkpoint.round === round
      : String(game.phase) === phase;
  const onChart = inPhase("chart");
  const trading = inPhase("2");

  const me = state.captains.find((c) => c.userId === userId) ?? null;
  const able = me?.status === "sailing" && state.outcome === null;
  const role = me?.role ?? null;
  const order = role ? FLEET_ROLE_ORDER[role] : null;
  const orderUsed = state.orders.some(
    (o) => o.leg === state.leg && o.userId === userId,
  );
  const mayOrder = able && onChart && order !== null && !orderUsed;
  // Open the Stores needs something in the Treasury to pay with.
  const orderBlock =
    mayOrder && order === "open_stores" && state.treasury <= 0
      ? "not_enough_treasury"
      : null;
  const canOrder = mayOrder && !orderBlock;

  const blockFor = (cost: number): FleetDeskBlock | null =>
    state.redSails <= 0
      ? "red_sails_calm"
      : state.treasury < cost
        ? "not_enough_treasury"
        : null;

  const huntedThisRound = state.hunts.some(
    (h) => h.leg === state.leg && h.round === round,
  );
  const mayHunt = able && onChart && role === "warship" && !huntedThisRound;
  const huntBlock = mayHunt ? blockFor(RED_SAILS_HUNT_COST) : null;
  const canHunt = mayHunt && !huntBlock;
  const bountyCost = RED_SAILS_BOUNTY_PER_CAPTAIN * state.captainsAtLegStart;
  const mayBounty = able && onChart;
  const bountyBlock = mayBounty ? blockFor(bountyCost) : null;
  const canBounty = mayBounty && !bountyBlock;

  const canDeliver = able && trading;
  const legCommissions = state.commissions.filter((c) => c.leg === state.leg);
  const openCommissions = legCommissions.filter(
    (c) => !c.completed && !c.expired,
  );
  const pastCommissions = legCommissions.filter(
    (c) => c.completed || c.expired,
  );
  const audience =
    state.audience && state.audience.leg === state.leg ? state.audience : null;

  const opening =
    round === fleetLegStartRound(state.difficulty, state.leg) && onChart;
  const councilOpen =
    able && opening && state.leg >= 2 && state.councilLeg === state.leg;
  const tiding =
    state.tiding && state.tiding.leg === state.leg ? state.tiding : null;
  const tidingRound =
    tiding !== null &&
    round === fleetLegStartRound(state.difficulty, state.leg);
  const tidingOpen =
    able && opening && tiding !== null && tiding.choice === null;

  // A good counts as waiting only while this captain holds some of it.
  const holds = (item: string, wanted: number, delivered: number) =>
    delivered < wanted && (game.inventory[item] || 0) > 0;
  const goodsWaiting =
    canDeliver &&
    (openCommissions.some((c) =>
      c.items.some((g) =>
        holds(g.item, g.units, commissionDelivered(c, g.item)),
      ),
    ) ||
      !!audience?.levy.some((g) =>
        holds(g.item, g.units, audienceLevyDelivered(audience, g.item)),
      ));
  const talentWaiting =
    councilOpen &&
    !state.votes[userId] &&
    FLEET_TALENT_BRANCH_IDS.some((branch) => {
      const next = nextTalentFor(state.talents, branch);
      return next !== null && talentCost(next) <= state.honor;
    });
  const tidingWaiting = tidingOpen && !tiding?.votes[userId];

  const waiting: FleetDeskPage[] = [];
  if (talentWaiting || tidingWaiting) waiting.push("council");
  if (goodsWaiting) waiting.push("trade");
  if (canOrder) waiting.push("orders");

  return {
    me,
    role,
    order,
    onChart,
    trading,
    orderUsed,
    canOrder,
    huntedThisRound,
    canHunt,
    bountyCost,
    canBounty,
    orderBlock,
    huntBlock,
    bountyBlock,
    canDeliver,
    openCommissions,
    pastCommissions,
    audience,
    councilOpen,
    tiding,
    tidingRound,
    tidingOpen,
    waiting,
  };
}

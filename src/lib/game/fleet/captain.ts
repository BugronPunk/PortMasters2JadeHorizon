import type { LogLine } from "../logEntry";
import { WORKER_TYPES } from "../constants";
import { hasCurio } from "../engine/core";
import { layUnderWatch, liftAssessmentBurdens } from "../engine/horizon";
import { clearRoundBoards, clearRoundLedger } from "../engine/lifecycle";
import { getHireCost, maintenanceDue } from "../engine/pricing";
import type { GameState } from "../types";
import type { FleetAdvance } from "./assessment";
import { applyFleetFormation, fleetFormationMissing } from "./formation";
import type { FleetState } from "./state";
import {
  applyFleetEnsignEffects,
  fleetEnsignEffects,
  fleetEnsignNeeded,
} from "./ensigns";
import {
  applyFleetRoleEffects,
  fleetRoleEffects,
  fleetRoleNeeded,
} from "./orders";
import {
  applyFleetTalentEffects,
  fleetTalentEffects,
  fleetTalentNeeded,
} from "./talents";
import {
  applyFleetTidingEffects,
  fleetTidingEffects,
  fleetTidingNeeded,
} from "./tidings";
import {
  applyFleetRedSailsEffects,
  fleetRedSailsEffects,
  fleetRedSailsNeeded,
} from "./redsails";

// Apply a snapshot in one save revision. A reconnect may bring a Blockade
// and Sound the Shoals together. Close the port before choosing a reroll.
export function pendingFleetEffects(
  game: GameState,
  fleet: FleetState,
  userId: string,
): ((save: GameState) => void) | null {
  if (game.mode !== "horizon") return null;
  const { currentRound: round, voyageEpoch: epoch } = game;
  const role = fleetRoleEffects(fleet, userId, round);
  if (!role) return null;
  const { formation } = fleet;
  const sails = fleetRedSailsEffects(fleet, userId, round);
  const talent = fleetTalentEffects(fleet, userId, round);
  const tiding = fleetTidingEffects(fleet, userId, round);
  const ensign = fleetEnsignEffects(fleet, userId);
  const missingFormation = fleetFormationMissing(game, formation, userId);
  if (
    !missingFormation &&
    !fleetRoleNeeded(game, role) &&
    !(sails && fleetRedSailsNeeded(game, sails)) &&
    !(talent && fleetTalentNeeded(game, talent)) &&
    !(tiding && fleetTidingNeeded(game, tiding)) &&
    !(ensign && fleetEnsignNeeded(game, ensign))
  )
    return null;

  return (save) => {
    if (save.currentRound !== round || save.voyageEpoch !== epoch) return;
    if (missingFormation && formation)
      applyFleetFormation(save, formation, userId);
    if (sails) applyFleetRedSailsEffects(save, sails);
    applyFleetRoleEffects(save, role);
    if (talent) applyFleetTalentEffects(save, talent);
    if (tiding) applyFleetTidingEffects(save, tiding);
    if (ensign) applyFleetEnsignEffects(save, ensign);
  };
}

export function applyFleetDeposit(state: GameState, amount: number): number {
  if (!Number.isInteger(amount) || amount <= 0) return 0;
  const taken = Math.min(amount, Math.max(0, state.money));
  state.money -= taken;
  return taken;
}

export function applyFleetDelivery(
  state: GameState,
  item: string,
  units: number,
): number {
  if (!Number.isInteger(units) || units <= 0) return 0;
  const have = state.inventory[item] || 0;
  const taken = Math.min(units, Math.max(0, have));
  if (taken > 0) state.inventory[item] = have - taken;
  return taken;
}

export type FleetDebits = NonNullable<GameState["fleetDebits"]>;

// A concurrent action on another tab may have used the same funds. In that
// case the saved transfer is authoritative and the local save must reload.
export function fleetDebitsFit(
  state: GameState,
  receipt: FleetDebits,
): boolean {
  const old = state.fleetDebits;
  if (receipt.gold - (old?.gold ?? 0) > Math.max(0, state.money)) return false;
  return Object.entries(receipt.goods).every(
    ([item, total]) =>
      total - (old?.goods[item] ?? 0) <= (state.inventory[item] ?? 0),
  );
}

// A receipt includes previous deliveries as well as this one, so missing
// several confirmations, reloading or replaying one cannot change the bill.
export function applyFleetDebits(
  state: GameState,
  receipt: FleetDebits,
): boolean {
  const old = state.fleetDebits;
  if (
    receipt.epoch !== state.voyageEpoch ||
    receipt.sequence <= (old?.sequence ?? 0) ||
    !fleetDebitsFit(state, receipt)
  )
    return false;
  applyFleetDeposit(state, receipt.gold - (old?.gold ?? 0));
  state.money += (receipt.refund ?? 0) - (old?.refund ?? 0);
  for (const [item, total] of Object.entries(receipt.goods))
    applyFleetDelivery(state, item, total - (old?.goods[item] ?? 0));
  state.fleetDebits = receipt;
  return true;
}

export function settlementWages(state: GameState): number {
  return WORKER_TYPES.reduce(
    (sum, w) =>
      sum + (state.workers?.[w.id]?.length ?? 0) * getHireCost(state, w.id),
    0,
  );
}

export function settlementBills(state: GameState): number {
  return settlementWages(state) + maintenanceDue(state);
}

export function settlementShortfall(state: GameState): number {
  return Math.max(0, settlementBills(state) - state.money);
}

export function holdsJadeCicada(state: GameState): boolean {
  return hasCurio(state, "jade_cicada");
}

export function applyFleetRejoin(
  state: GameState,
  round: number,
  gold: number,
  settled: readonly FleetAdvance[],
  logs: LogLine[] = [],
  userId?: string,
): void {
  const downRound = state.currentRound;
  if (round < downRound || (round === downRound && state.phase === 4)) return;
  state.gameOver = false;
  state.outcome = null;
  state.currentRound = round;
  state.phase = 4;
  // Replace only what was left at bankruptcy. Repayments and refunds can
  // arrive while the ship sits out. Older saves have no separate balance.
  const atLayup = state.fleetLayupPurse;
  const transfers =
    atLayup !== undefined && Number.isSafeInteger(atLayup)
      ? state.money - atLayup
      : 0;
  state.money = gold + transfers;
  delete state.fleetLayupPurse;
  // The round the ship went down in was never closed, so its ledger, Boon and
  // port would otherwise follow it here, and the coming income tax would be
  // charged on trade from rounds ago out of the rejoining Gold.
  if (round > downRound) {
    clearRoundLedger(state);
    clearRoundBoards(state);
    state.portOfCall = null;
  }
  for (const a of state.assessments) {
    if (a.result || a.round > round) continue;
    const verdict = settled.find((v) => v.round === a.round)?.assessment;
    a.result = verdict?.result === "passed" ? "passed" : "failed";
  }
  const latest = [...settled]
    .reverse()
    .find((v) => v.assessment !== null && v.round <= round);
  if (!latest || latest.round < downRound) return;
  // A laid up ship did not collect the commission refund at Settlement.
  if (userId) state.money += latest.commissionRefunds?.[userId] ?? 0;
  if (hasCurio(state, "imperial_writ")) {
    state.curiosSpent.push("imperial_writ");
    logs.push({ key: "writ.spent" });
  }
  liftAssessmentBurdens(state);
  if (latest.assessment?.result === "pardoned") layUnderWatch(state);
}

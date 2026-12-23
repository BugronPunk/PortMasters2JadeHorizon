// =====================================================================
// [FLEET 03] Fleet's effects on a captain's own save.
//
// The fleet state lives on the server; each captain's purse lives in their
// own Horizon save, which only their own client changes. When the server
// confirms a deposit, the client applies it here, the same way a Convoy
// Venture contribution is applied by contributeToVenture. No ledger line is
// written, so Fleet adds nothing to the log translator Classic and Horizon
// rely on; the deposit appears in the Fleet log instead.
// =====================================================================
import type { LogLine } from "../logEntry";
import { WORKER_TYPES } from "../constants";
import { hasCurio } from "../engine/core";
import { clearRoundBoards, clearRoundLedger } from "../engine/lifecycle";
import { getHireCost, maintenanceDue } from "../engine/pricing";
import type { GameState } from "../types";
import type { FleetAdvance } from "./assessment";

// Takes a confirmed deposit from the purse and returns what was taken. The
// server has already checked the amount against the purse it last saved; if
// the purse has shrunk since, it is emptied rather than pushed below zero.
export function applyFleetDeposit(state: GameState, amount: number): number {
  if (!Number.isInteger(amount) || amount <= 0) return 0;
  const taken = Math.min(amount, Math.max(0, state.money));
  state.money -= taken;
  return taken;
}

// [FLEET 08] Takes goods the server has recorded as delivered to a Grand
// Commission from the captain's hold, and returns what was taken. The server
// has already checked the units against the save it last stored; if the hold
// has shrunk since, it is emptied rather than pushed below zero.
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

// [FLEET 04b] What this round's Settlement will charge in wages, reckoned
// exactly as payWages reckons them. [FLEET 06] Open the Stores pays this part
// of a captain's bills from the Treasury.
export function settlementWages(state: GameState): number {
  return WORKER_TYPES.reduce(
    (sum, w) =>
      sum + (state.workers?.[w.id]?.length ?? 0) * getHireCost(state, w.id),
    0,
  );
}

// [FLEET 04b] What this round's Settlement will charge: every artisan's wage
// and the ship's maintenance, reckoned exactly as payWages and
// payMaintenance reckon them.
export function settlementBills(state: GameState): number {
  return settlementWages(state) + maintenanceDue(state);
}

// [FLEET 04b] How far the purse falls short of those bills; 0 when it covers
// them. A purse a fine or a tax bill left in debt falls short by the debt as
// well, or the Rescue would be spent and the captain still go bankrupt. A
// captain's client reports this while in Settlement, and it is the Gold a
// Rescue would pay.
export function settlementShortfall(state: GameState): number {
  return Math.max(0, settlementBills(state) - state.money);
}

// [FLEET 04b] Whether the captain's own Jade Cicada will see them through a
// bankruptcy first, in which case the fleet does not spend a Rescue on them.
export function holdsJadeCicada(state: GameState): boolean {
  return hasCurio(state, "jade_cicada");
}

// [FLEET 04b] Brings a laid up ship back into the fleet at the Shipyard of
// the round the fleet has reached, with the rejoining Gold. Modules, curios,
// cargo and artisans stay aboard. The Assessments the fleet settled while it
// was laid up take the fleet's own results, so the captain's card moves on to
// the coming leg, and the ship gets what the end of that Assessment gives
// every captain: the Writ spent, Under Watch and Owed a Favor lifted, and
// Under Watch again if the fleet was pardoned.
export function applyFleetRejoin(
  state: GameState,
  round: number,
  gold: number,
  settled: readonly FleetAdvance[],
  logs: LogLine[] = [],
): void {
  const downRound = state.currentRound;
  state.gameOver = false;
  state.outcome = null;
  state.currentRound = round;
  state.phase = 4;
  state.money = gold;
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
  if (hasCurio(state, "imperial_writ")) {
    state.curiosSpent.push("imperial_writ");
    logs.push({ key: "writ.spent" });
  }
  state.burdens = state.burdens.filter(
    (b) => b !== "under_watch" && b !== "owed_favor",
  );
  if (latest.assessment?.result === "pardoned")
    state.burdens.push("under_watch");
}

// =====================================================================
// The handful of primitives the rest of the engine is built on.
//
// These are split out first, and on their own, because almost every other
// engine module calls at least one of them: pricing and orders ask whether
// a module is equipped, and bartering, purchasing and every other transfer
// of goods reads and writes amounts by item name. Leaving them inside any
// one subsystem would make that subsystem an import target for all the
// others for no reason other than history.
// =====================================================================
import {
  BOONS,
  CURIOS,
  TRADE_LINES,
  type EdictId,
  type OriginId,
  type TradeLineId,
} from "../constants";
import { createRng, type Rng } from "../rng";
import type {
  FleetRedSailsHook,
  FleetRoleHook,
  FleetTalentHook,
  FleetTidingsHook,
  FormationHook,
  GameState,
} from "../types";

// [HORIZON 09, 10] A deterministic draw for a system that has no GameContext
// in hand. The seed is the captain's own base, the voyage epoch, and the
// round, followed by a stream name; a distinct stream per decision keeps two
// draws in one round from marching in lockstep. The Daily Voyage and a
// shared chart work because the base itself changes, not because these
// functions know anything about either feature.
export function streamRng(state: GameState, stream: string): Rng {
  return createRng(
    `${state.seedBase}:V${state.voyageEpoch}:R${state.currentRound}:${stream}`,
  );
}

// [FLEET 05] The Formation hook's readers. Only a Fleet Voyage sets
// state.formation (see FormationHook in ../types); everywhere else both
// return the lone ship answer, so their callers behave exactly as before.
//
// The ships sharing this captain's port this round, when there are two or
// more: they draw one raid roll between them, at lower odds, and each has
// one fewer cargo lot.
export function sailingTogether(state: GameState): FormationHook | null {
  const f = state.formation;
  if (!f || f.epoch !== state.voyageEpoch || f.round !== state.currentRound)
    return null;
  return f.ships >= 2 ? f : null;
}

// Whether the fleet stood at three or more ports last round, which shows one
// extra card on this round's chart.
export function fleetSpreadWide(state: GameState): boolean {
  const f = state.formation;
  return (
    !!f &&
    f.wide &&
    f.epoch === state.voyageEpoch &&
    f.round === state.currentRound - 1
  );
}

// Whether this save sails in a Fleet Voyage: only a fleet ever writes these
// hooks, and it writes them again for every voyage.
export function sailsInFleet(state: GameState): boolean {
  return [
    state.formation,
    state.fleetRole,
    state.redSails,
    state.fleetTalents,
  ].some((hook) => hook?.epoch === state.voyageEpoch);
}

// [FLEET 06] The Fleet Role hook's readers. Only a Fleet Voyage sets
// state.fleetRole (see FleetRoleHook in ../types); everywhere else they return
// the same answers a captain with no role gets, so their callers behave
// exactly as before.
export function fleetRoleHook(state: GameState): FleetRoleHook | null {
  const h = state.fleetRole;
  if (!h || h.epoch !== state.voyageEpoch || h.round !== state.currentRound)
    return null;
  return h;
}

// Extra cargo lots at this round's market: the Merchantman's own lot, an
// Open the Market order, and the Commerce I Talent [FLEET 09].
export function fleetExtraCargoLots(state: GameState): number {
  const role = fleetRoleHook(state);
  const talent = fleetTalentHook(state);
  return (
    (role ? Math.max(0, Math.floor(role.extraCargoLots)) : 0) +
    (talent ? Math.max(0, Math.floor(talent.extraCargoLots)) : 0)
  );
}

// Whether this round's boon reroll is free, from a Signal Flags order.
export function fleetFreeBoonReroll(state: GameState): boolean {
  return fleetRoleHook(state)?.freeReroll === true;
}

// The escort cost multiplier from the Warship's role.
export function fleetEscortScale(state: GameState): number {
  return fleetRoleHook(state)?.escortScale ?? 1;
}

// [FLEET 07] The Red Sails hook's readers. Only a Fleet Voyage sets
// state.redSails (see FleetRedSailsHook in ../types); everywhere else they
// keep the answers the engine gave before the Red Sails existed.
function fleetRedSailsHook(state: GameState): FleetRedSailsHook | null {
  const h = state.redSails;
  if (!h || h.epoch !== state.voyageEpoch || h.round !== state.currentRound)
    return null;
  return h;
}

// Whether pirates may roll against this ship this round. True outside a
// Fleet Voyage, and while the Red Sails stand at Sails Sighted or higher.
export function fleetRaidsAllowed(state: GameState): boolean {
  return fleetRedSailsHook(state)?.raids !== false;
}

// The port a Blockade has closed this round, if any. Null outside a Fleet
// Voyage and on every round no Blockade is in force.
export function fleetClosedPort(state: GameState): string | null {
  return fleetRedSailsHook(state)?.closedPort ?? null;
}

// Whether a Warship's hired escort covers this captain's port this round.
export function fleetEscortCoversPort(state: GameState): boolean {
  return fleetRedSailsHook(state)?.escortCover === true;
}

// Whether the fleet's Warship is at this port and may still hire the escort
// that would cover this ship too.
export function fleetEscortNear(state: GameState): boolean {
  return fleetRedSailsHook(state)?.escortNear === true;
}

// [FLEET 09] The Fleet Talents hook's readers. Only a Fleet Voyage sets
// state.fleetTalents (see FleetTalentHook in ../types); everywhere else they
// return the answers the engine gave before the Talents existed.
export function fleetTalentHook(state: GameState): FleetTalentHook | null {
  const h = state.fleetTalents;
  if (!h || h.epoch !== state.voyageEpoch || h.round !== state.currentRound)
    return null;
  return h;
}

// VAT as a multiplier of the usual charge, 1 outside a Fleet Voyage.
export function fleetVatScale(state: GameState): number {
  return fleetTalentHook(state)?.vatScale ?? 1;
}

// A convoy's raid odds cut per extra ship from Seamanship II, or null to
// keep the usual cut.
export function fleetFormationCut(state: GameState): number | null {
  const cut = fleetTalentHook(state)?.formationCut ?? 0;
  return cut > 0 ? cut : null;
}

// The freight floor from Seamanship III, or 0 outside a Fleet Voyage.
export function fleetFreightFloor(state: GameState): number {
  return fleetTalentHook(state)?.freightFloor ?? 0;
}

// Whether Seamanship IV drives this round's raid off.
export function fleetRaidWard(state: GameState): boolean {
  return fleetTalentHook(state)?.raidWard === true;
}

// Edict price effects as a multiplier, 1 outside a Fleet Voyage.
export function fleetEdictScale(state: GameState): number {
  return fleetTalentHook(state)?.edictScale ?? 1;
}

// [FLEET 10] The Fleet Tidings hook's reader. Only a Fleet Voyage sets
// state.fleetTidings, and only on the captain its tiding named as the
// volunteer; everywhere else this is false and Port Purchase opens as usual.
export function fleetTidingsHook(state: GameState): FleetTidingsHook | null {
  const h = state.fleetTidings;
  if (!h || h.epoch !== state.voyageEpoch || h.round !== state.currentRound)
    return null;
  return h;
}

// Whether this ship sits out this round's Port Purchase for the fleet's
// tiding. False outside a Fleet Voyage.
export function fleetSkipPurchase(state: GameState): boolean {
  return fleetTidingsHook(state)?.skipPurchase === true;
}

// Whether the purse covers a price. A price of nothing is always covered,
// even by a purse an income tax bill has pushed below zero, so a free choice
// (a Tiding's free answer, the Pilgrim's rite, a free reroll) is never
// refused for want of Gold.
export function canPay(state: GameState, cost: number): boolean {
  return cost <= 0 || state.money >= cost;
}

// [HORIZON 07] Whether this captain sails as the given origin. Every origin
// rule asks this, so no rule can reach a classic voyage.
export function hasOrigin(state: GameState, id: OriginId): boolean {
  return state.mode === "horizon" && state.origin === id;
}

export function hasModule(state: GameState, id: string): boolean {
  return state.equippedModules.some((m) => m.id === id);
}

// How many modules the ship can carry: one for each level, and one more with
// Luban's Rule aboard [HORIZON 04]. Every screen that counts slots and every
// install reads this. A ship that gives the Rule up keeps what it carries, so
// it can hold more than this until a module is swapped.
export function moduleSlots(state: GameState): number {
  return state.shipLevel + (hasCurio(state, "lubans_rule") ? 1 : 0);
}

// [HORIZON 04] Whether a Jade Curio is aboard and still working. A once per
// voyage curio that has been used up stays on the shelf but no longer counts.
// A classic voyage never holds one, so every curio effect reads false there.
export function hasCurio(state: GameState, id: string): boolean {
  return (
    (state.curios ?? []).includes(id) && !(state.curiosSpent ?? []).includes(id)
  );
}

// [HORIZON 05] Every Trade Line count for this captain. Only a Horizon Voyage
// counts: each equipped module and each curio aboard is one piece for the
// whole voyage, and the boon drafted this round is one piece until the round
// ends, or the round after for the Wind Keeper. A spent curio still sits in the collection and still counts; its own
// effect is what stopped, not its place in the line. A classic voyage always
// reads all zeroes, which is what keeps every line bonus off its prices.
export function lineCounts(state: GameState): Record<TradeLineId, number> {
  const counts = {} as Record<TradeLineId, number>;
  for (const { id } of TRADE_LINES) counts[id] = 0;
  if (state.mode !== "horizon") return counts;
  for (const m of state.equippedModules) {
    if (m.line) counts[m.line] += 1;
  }
  for (const id of state.curios ?? []) {
    const curio = CURIOS.find((c) => c.id === id);
    if (curio?.line) counts[curio.line] += 1;
  }
  for (const id of [state.activeBoonId, state.windBoonId]) {
    const boon = id ? BOONS.find((b) => b.id === id) : undefined;
    if (boon?.line) counts[boon.line] += 1;
  }
  return counts;
}

function tradeLineCount(state: GameState, line: TradeLineId): number {
  return lineCounts(state)[line];
}

// [HORIZON 07] The piece counts a line lights at. Every line lights its
// first bonus at two pieces and its capstone at three, except the Loom for
// the Silk Heiress, who needs one fewer of each. One definition, read by
// lineLit itself and by the badges that show the progress toward it, so the
// card and the charge can never disagree.
export function lineThresholds(
  state: GameState,
  line: TradeLineId,
): { first: 1 | 2; capstone: 2 | 3 } {
  if (hasOrigin(state, "silk_heiress") && line === "loom")
    return { first: 1, capstone: 2 };
  return { first: 2, capstone: 3 };
}

// Whether a line has reached a threshold: its first bonus or its capstone.
// Every pricing and settlement site reads this, so the card badge and the
// charge can never disagree about whether a line is lit.
export function lineLit(
  state: GameState,
  line: TradeLineId,
  pieces: 2 | 3,
): boolean {
  const need = lineThresholds(state, line);
  return (
    tradeLineCount(state, line) >= (pieces === 2 ? need.first : need.capstone)
  );
}

// [HORIZON 03] The edict in force this round: the one carried by the
// Assessment that falls on the current round, or null on every other round
// and on any classic voyage (whose assessments list is always empty). It is
// also always null for the Uncrowned Emperor, whom no Edict binds. Read by
// the functions that price what an edict touches, so a quote and the charge
// it describes can never disagree.
export function activeEdict(state: GameState): EdictId | null {
  if (state.mode !== "horizon" || hasOrigin(state, "uncrowned_emperor"))
    return null;
  const a = (state.assessments ?? []).find(
    (x) => x.round === state.currentRound,
  );
  return a?.edict ?? null;
}

// "Gold" is folded in as just another tradeable item type for bartering, so
// anything that reads or writes an amount by item name goes through these two
// rather than reaching into state.money or state.inventory directly.
export function getOwnedAmount(state: GameState, item: string): number {
  return item === "Gold" ? state.money : state.inventory[item] || 0;
}

// Exported here because the modules split out of engine.ts need it, but
// deliberately NOT reexported from the engine barrel: it was private to
// engine.ts before the split and stays private to the engine from the
// outside, so the public surface is unchanged.
export function addOwnedAmount(state: GameState, item: string, delta: number) {
  if (item === "Gold") state.money += delta;
  else state.inventory[item] = (state.inventory[item] || 0) + delta;
}

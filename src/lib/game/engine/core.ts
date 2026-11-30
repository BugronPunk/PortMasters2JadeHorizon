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
import { BOONS, CURIOS, type EdictId, type TradeLineId } from "../constants";
import { createRng, type Rng } from "../rng";
import type { GameState } from "../types";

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

export function hasModule(state: GameState, id: string): boolean {
  return state.equippedModules.some((m) => m.id === id);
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
// ends. A spent curio still sits in the collection and still counts; its own
// effect is what stopped, not its place in the line. A classic voyage always
// reads all zeroes, which is what keeps every line bonus off its prices.
const TRADE_LINE_IDS: TradeLineId[] = [
  "loom",
  "kiln",
  "freight",
  "broker",
  "southern_seas",
  "crew",
  "ledger",
];

export function lineCounts(state: GameState): Record<TradeLineId, number> {
  const counts = {} as Record<TradeLineId, number>;
  for (const id of TRADE_LINE_IDS) counts[id] = 0;
  if (state.mode !== "horizon") return counts;
  for (const m of state.equippedModules) {
    if (m.line) counts[m.line] += 1;
  }
  for (const id of state.curios ?? []) {
    const curio = CURIOS.find((c) => c.id === id);
    if (curio?.line) counts[curio.line] += 1;
  }
  const boon = state.activeBoonId
    ? BOONS.find((b) => b.id === state.activeBoonId)
    : undefined;
  if (boon?.line) counts[boon.line] += 1;
  return counts;
}

export function tradeLineCount(state: GameState, line: TradeLineId): number {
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
  if (
    state.mode === "horizon" &&
    state.origin === "silk_heiress" &&
    line === "loom"
  )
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
// and on any classic voyage (whose assessments list is always empty). Read by
// the functions that price what an edict touches, so a quote and the charge
// it describes can never disagree.
export function activeEdict(state: GameState): EdictId | null {
  if (state.mode !== "horizon") return null;
  const a = (state.assessments ?? []).find(
    (x) => x.round === state.currentRound,
  );
  return a?.edict ?? null;
}

// "Gold" is folded in as just another tradeable item type for bartering
// (see BARTER_ITEMS in ../constants), so anything that reads or writes an
// amount by item name goes through these two rather than reaching into
// state.money / state.inventory directly.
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

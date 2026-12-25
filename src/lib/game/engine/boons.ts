// =====================================================================
// The two things a captain chooses rather than earns: the Boon drafted at
// the head of every round, and the ship Modules bolted on in the shipyard.
//
// Both are drafts with a once per round reroll, but they are deliberately
// priced differently. A Boon reroll costs Gold, because the pool is the
// only scarce thing about it. A Module reroll is free, because the scarce
// thing there is the equippable slot, not the offer.
//
// The module_swap flow is the subtle part. Picking a module with a slot
// free installs it and drops it from the pool immediately, since the pick
// is final. Picking one with every slot full does neither: it parks the
// choice in _newModule and waits, leaving the pool untouched so that
// backing out with "Back to Draft" still shows every original option.
// Only finalizeModuleSwap, once a slot has actually been given up, takes
// it out of the pool. Reversing those two would duplicate a module or
// lose one. scripts/tests/unit.drafting.ts pins both branches.
//
// draftBoons weights the offer against the captain's own position, which
// is why it reads inventory and roster before picking.
// =====================================================================
import type { LogLine } from "../logEntry";
import {
  BOONS,
  BOONS_TIER0,
  BOONS_TIER1,
  BOONS_TIER2,
  EMERGENCY_LOAN_PURSE,
  MODULES,
  MODULES_TIER0,
  MODULES_TIER1,
  MODULES_TIER2,
  WORKER_TYPES,
  edictById,
  type Boon,
  type Module,
  type TradeLineId,
  type WorkerTypeId,
} from "../constants";
// [HORIZON 09] The Almanac's unlock schedule for modules. A Horizon Voyage
// offers only what the captain's Renown has opened; a classic voyage keeps
// exactly the pool it has always had.
import { moduleUnlockLevel } from "../almanac";
import { horizonLegFor, tierOpensOn, unlockedTierFor } from "../difficulty";
import { sealBoonRerollCost } from "../seals";
import { unlockedBoons, unlockedModules } from "../pools";
import { weightedPick } from "../rng";
import type { GameContext, GameState } from "../types";
import {
  activeEdict,
  canPay,
  fleetFreeBoonReroll,
  hasCurio,
  hasOrigin,
  lineCounts,
  lineThresholds,
  moduleSlots,
  streamRng,
} from "./core";
import { activeChartTrait } from "./horizon";
import { startPhase1 } from "./market";

// The weight every boon carries in this captain's draft right now: its own
// situational weight, times the Horizon line lean. Zero leaves a boon out of
// the draft entirely. draftBoons and boonDraftPool both read this, so the
// draft and the note that explains it can never disagree.
function boonWeights(state: GameState): Map<string, number> {
  const { money } = state;
  const held = (good: string) => state.inventory[good] ?? 0;
  const hired = (type: WorkerTypeId) => (state.workers[type] ?? []).length > 0;
  const weightOf: Record<string, number> = {
    silk_wind: held("Silk") > 2 || hired("master") ? 2.5 : 0.8,
    favorable_tides: 1.5,
    merchant_charm: money > 40 ? 2.0 : 0.5,
    // Weight zero takes the boon out of the draft entirely, so this has to
    // count every artisan type. It used to count only the three founding
    // ones, and a crew of nothing but potters or jewelers was never offered
    // a boon that pays every working artisan.
    artisan_inspiration: WORKER_TYPES.some((w) => hired(w.id)) ? 3.0 : 0.0,
    emergency_loan: money < EMERGENCY_LOAN_PURSE ? 4.0 : 0.2,
    tax_shelter: 1.5,
    hemp_monopoly: held("Hemp") < 5 || hired("weaver") ? 2.0 : 1.0,
    master_apprentice: 1.5,
    // A thin purse has little to lose to a raid, so it is seldom offered one.
    borrowed_arrows: money > 60 ? 1.8 : 0.4,
    borrowed_east_wind: 1.2,
    // Tier 1 unlocks only once the first charter has opened, so a captain
    // who hasn't reached that round yet simply never sees them. Once
    // unlocked, their weights are tuned to the conditions they reward.
    farsight: money < 40 ? 2.5 : 1.2,
    kiln_and_forge_guild:
      held("Copper Ore") > 1 || held("Porcelain Clay") > 1 ? 2.8 : 1.0,
    frontier_tariff_relief:
      hired("sachet_maker") || hired("master") ? 3.0 : 0.8,
    // Like Artisan's Inspiration, it does nothing without the artisans.
    kiln_transmutation:
      hired("potter") || hired("coppersmith")
        ? 3.0
        : held("Porcelain Clay") > 2 || held("Copper Ore") > 2
          ? 1.5
          : 0.4,
    // Tier 2 preferences, same gating contract as tier 1 above.
    exotic_treasures: held("Spices") > 1 || held("Pearls") > 1 ? 3.0 : 1.0,
    deep_sea_escort_pact: money > 60 ? 1.8 : 3.2,
    merchants_converge: 1.6,
    moonlit_auction: 1.6,
  };
  const lean = lineLean(state);
  return new Map(
    unlockedBoons(state, state.currentRound).map((b) => [
      b.id,
      // [HORIZON 07] The Wind Keeper's boon from last round is already
      // blowing, so drafting it again would add nothing.
      b.id === state.windBoonId ? 0 : weightOf[b.id] * lean(b.line),
    ]),
  );
}

// [HORIZON 05] How much a Horizon draft favors a card for the line it belongs
// to: double when the captain is one piece short of lighting that line or its
// capstone, and one otherwise. The counts come from lineThresholds, so the
// Silk Heiress's Loom, which lights one piece sooner, is favored one piece
// sooner as well. A classic voyage always reads one.
function lineLean(state: GameState): (line?: TradeLineId | null) => number {
  if (state.mode !== "horizon") return () => 1;
  const counts = lineCounts(state);
  return (line) => {
    if (!line) return 1;
    const need = lineThresholds(state, line);
    const next = counts[line] + 1;
    return next === need.first || next === need.capstone ? 2 : 1;
  };
}

// [HORIZON 04] How many boons a draft offers: three, or four with the Incense
// Clock aboard.
export function boonDraftSize(state: GameState): number {
  return hasCurio(state, "incense_clock") ? 4 : 3;
}

// A swap must show the captain something new. The previous batch is passed
// in so no option can repeat; the pool is always wider than one batch, so
// this never trims the offer. A normal round's first draft passes nothing.
function draftBoons(
  state: GameState,
  stream: string = "boon",
  previous: readonly string[] = [],
): Boon[] {
  const excluded = new Set(previous);
  const weights = boonWeights(state);
  const available = unlockedBoons(state, state.currentRound)
    .filter((b) => !excluded.has(b.id))
    .map((b) => [b, weights.get(b.id) ?? 0] as [Boon, number])
    .filter(([, w]) => w > 0);
  const picks: Boon[] = [];
  const pool = [...available];
  const rng = streamRng(state, stream);
  for (let i = 0; i < boonDraftSize(state); i++) {
    if (!pool.length) break;
    const chosen = weightedPick(rng, pool);
    picks.push(chosen);
    pool.splice(
      pool.findIndex((x) => x[0].id === chosen.id),
      1,
    );
  }
  return picks;
}

// [HORIZON 07] Each of the Wind Keeper's boons blows for the round after its
// own as well. endRound clears the round's modifiers and then calls this with
// the boon that was active. Every other captain's boon ends with its round,
// and the Ministry of Rites stills this one too.
export function carryWind(state: GameState, boonId: string | null): void {
  if (!hasOrigin(state, "wind_keeper")) return;
  const boon = BOONS.find((b) => b.id === boonId);
  if (!boon || activeEdict(state) === "ministry_of_rites") return;
  state.windBoonId = boon.id;
  state.modifierFlags = boon.modifiers;
}

export function applyBoon(state: GameState, boon: Boon, logs: LogLine[]) {
  // No two boons share a modifier, so a boon still blowing never collides.
  state.modifierFlags = state.windBoonId
    ? { ...state.modifierFlags, ...boon.modifiers }
    : boon.modifiers;
  state.activeBoonId = boon.id;
  if (boon.modifiers.instant_gold) {
    state.money += boon.modifiers.instant_gold;
    logs.push({
      key: "boons.gold",
      params: { gold: boon.modifiers.instant_gold },
    });
  }
}

// The highest level this captain's ship can reach. [HORIZON 07] The Wind
// Keeper sails light and stops at 2.
export function maxShipLevel(state: GameState): 2 | 3 {
  return hasOrigin(state, "wind_keeper") ? 2 : 3;
}

// [HORIZON 02] What the next ship level costs right now. The Shipyard's own
// screen and upgradeShip both read this, so a chart trait or a later origin
// can never make the button quote one figure and charge another.
export function shipUpgradePrice(state: GameState): number {
  if (state.shipLevel >= maxShipLevel(state)) return 0;
  let base = state.shipUpgradeCost[state.shipLevel] + state.shipUpgradePenalty;
  // [HORIZON 07] The Shipwright's Daughter pays 10 Gold less at the yard,
  // never below free.
  if (hasOrigin(state, "shipwrights_daughter")) base = Math.max(0, base - 10);
  const factor = activeChartTrait(state) === "shipyard" ? 0.75 : 1;
  return Math.round(base * factor);
}

export function upgradeShip(state: GameState, logs: LogLine[]) {
  if (state.shipLevel >= maxShipLevel(state)) return;
  const cost = shipUpgradePrice(state);
  if (!canPay(state, cost)) {
    logs.push({ key: "ship.cantUpgrade", params: { gold: cost } });
    return;
  }
  state.money -= cost;
  state.shipLevel++;
  logs.push({ key: "ship.upgraded", params: { level: state.shipLevel } });
  if (activeChartTrait(state) === "shipyard")
    logs.push({ key: "ship.yardTrait" });
}

export function equipModule(
  state: GameState,
  mod: Module,
  swapIdx: number | null,
  logs: LogLine[],
) {
  if (swapIdx !== null) {
    const old = state.equippedModules[swapIdx];
    if (old.id === "bulk_hauler") state.shipUpgradePenalty -= 15;
    if (old.id === "overdrive_engine") state.maintenancePenalty -= 10;
    if (old.id === "brokers_network") state.intelCost = 5;
    state.equippedModules[swapIdx] = mod;
    logs.push({ key: "modules.swapped", params: { from: old.id, to: mod.id } });
  } else {
    if (state.equippedModules.length < moduleSlots(state)) {
      state.equippedModules.push(mod);
      logs.push({ key: "modules.installed", params: { module: mod.id } });
    } else {
      logs.push({ key: "modules.full" });
      return;
    }
  }
  if (mod.id === "bulk_hauler") state.shipUpgradePenalty += 15;
  if (mod.id === "overdrive_engine") state.maintenancePenalty += 10;
  if (mod.id === "brokers_network") state.intelCost = 2;
}

export function startBoonDrafting(state: GameState, logs: LogLine[]) {
  state.phase = 5;
  state.boonSwapUsed = false;
  state.moduleSwapUsed = false;
  state._draftChoices = undefined;
  // [HORIZON 03] The Ministry of Rites forbids boons on its round, so the
  // draft offers nothing and the captain sails on with skipBoon below.
  const forbidden = activeEdict(state) === "ministry_of_rites";
  state.boonChoices = forbidden ? [] : draftBoons(state);
  state.pirateAttackResolved = false;
  state.escortHired = false;
  state.brokerTippedPirates = false;
  // [HORIZON 03] An Assessment round announces its Edict as it opens, so the
  // rule is known before the first purchase it touches.
  const edict = edictById(activeEdict(state));
  if (edict) {
    logs.push({
      key: "boons.assessmentHeader",
      params: { round: state.currentRound },
    });
    logs.push({ key: "boons.edict", params: { edict: edict.id } });
  }
  if (state.windBoonId)
    logs.push({
      key: "boons.stillBlowing",
      params: { boon: state.windBoonId },
    });
  logs.push({ key: "boons.compass" });
  logs.push({ key: forbidden ? "boons.forbiddenNotice" : "boons.choose" });
}

// [HORIZON 03] Leaves the boon draft with no boon, the only way out of it on
// a Ministry of Rites round, when there is nothing to choose.
export function skipBoon(state: GameState, ctx: GameContext, logs: LogLine[]) {
  if (state.phase !== 5) return;
  logs.push({ key: "boons.noneByOrder" });
  state.boonChoices = [];
  if (!state.windBoonId) state.modifierFlags = {};
  state.activeBoonId = null;
  startPhase1(state, ctx, logs);
}

// Rerolls the current boon pool for 10 Gold, once per round. The fee (and
// the cap) exist so a captain can correct for genuinely bad luck without
// being able to free reroll until the pool happens to contain whatever
// they want, see the matching swapModuleChoices below for the free
// equivalent on the module side, where the scarcity is the equippable
// slots rather than a gold sink.
// [HORIZON 07] The Free Trader's first reroll in each leg costs nothing.
// The leg is stored rather than a boolean so the free reroll returns with
// the next leg without any reset hook to remember.
export function boonRerollCost(state: GameState): number {
  // [FLEET 06] Signal Flags: this round's reroll costs nothing. It is read
  // before a seal's price, because the order's own promise is free.
  if (fleetFreeBoonReroll(state)) return 0;
  // [HORIZON 08] A Costly Whim sets the price to 20 Gold. It applies to every
  // reroll, including the Free Trader's first of a leg, because a seal is
  // meant to be felt on every reroll of a sealed voyage (the origin's own rule
  // says as much: free unless a Jade Seal sets a price).
  const sealedCost = sealBoonRerollCost(state.seal);
  if (sealedCost > 0) return sealedCost;
  if (
    hasOrigin(state, "free_trader") &&
    state.originRerollLeg !==
      horizonLegFor(state.difficulty, state.currentRound)
  )
    return 0;
  return 10;
}

export function swapBoonChoices(state: GameState, logs: LogLine[]) {
  if (activeEdict(state) === "ministry_of_rites") {
    logs.push({ key: "boons.forbidden" });
    return;
  }
  if (state.boonSwapUsed) {
    logs.push({ key: "boons.alreadySwapped" });
    return;
  }
  // [FLEET 06] A free reroll from Signal Flags does not spend the Free
  // Trader's own free reroll for the leg.
  const fleetFree = fleetFreeBoonReroll(state);
  const cost = fleetFree ? 0 : boonRerollCost(state);
  if (!canPay(state, cost)) {
    logs.push({ key: "boons.cantSwap", params: { gold: cost } });
    return;
  }
  state.money -= cost;
  if (fleetFree) {
    logs.push({ key: "boons.swappedBySignal" });
  } else if (cost === 0) {
    state.originRerollLeg = horizonLegFor(state.difficulty, state.currentRound);
    logs.push({ key: "boons.swappedByTrader" });
  } else {
    logs.push({ key: "boons.swapped", params: { gold: cost } });
  }
  state.boonChoices = draftBoons(
    state,
    "boon:swap",
    state.boonChoices.map((b) => b.id),
  );
  state.boonSwapUsed = true;
}

export function selectBoon(
  state: GameState,
  ctx: GameContext,
  boonId: string,
  logs: LogLine[],
) {
  // Only an offered boon can be locked in, and only during the draft itself.
  // A stale or crafted request can neither grant an unchosen boon nor run the
  // draft a second time after the round has already moved on.
  if (state.phase !== 5) return;
  if (!state.boonChoices.some((b) => b.id === boonId)) return;
  const boon = BOONS.find((b) => b.id === boonId);
  if (!boon) return;
  logs.push({ key: "boons.locked", params: { boon: boon.id } });
  applyBoon(state, boon, logs);
  state.boonChoices = [];
  startPhase1(state, ctx, logs);
}

// [HORIZON 02] How many modules a draft offers. The Shipyard trait widens it
// to four for the round. [HORIZON 07] The Shipwright's Daughter sees four
// every round, for the whole voyage.
export function moduleDraftSize(state: GameState): number {
  if (hasOrigin(state, "shipwrights_daughter")) return 4;
  return activeChartTrait(state) === "shipyard" ? 4 : 3;
}

// Every module this captain could be offered right now: unlocked for the
// round, open at their Renown in a Horizon Voyage, and not already
// installed. A draft never offers an installed module.
function draftableModules(state: GameState): Module[] {
  const unlocked = unlockedModules(state, state.currentRound);
  // [HORIZON 09] Renown opens module pages, and a module still behind its
  // page is never offered in a Horizon Voyage. A classic voyage is untouched.
  const open =
    state.mode === "horizon"
      ? unlocked.filter((m) => moduleUnlockLevel(m.id) <= state.renownLevel)
      : unlocked;
  return open.filter(
    (m) => !state.equippedModules.some((eq) => eq.id === m.id),
  );
}

// Draws up to n modules from a pool without repeats.
function drawModules(
  state: GameState,
  rng: () => number,
  pool: readonly Module[],
  n: number,
): Module[] {
  const picks: Module[] = [];
  const copy = [...pool];
  const lean = lineLean(state);
  for (let i = 0; i < n; i++) {
    if (!copy.length) break;
    // A classic draft stays the exact uniform draw it always was, so nothing
    // about it moves.
    if (state.mode !== "horizon") {
      const idx = Math.floor(rng() * copy.length);
      picks.push(copy.splice(idx, 1)[0]);
      continue;
    }
    const weighted = copy.map((m) => [m, lean(m.line)] as [Module, number]);
    const chosen = weightedPick(rng, weighted);
    picks.push(chosen);
    copy.splice(
      copy.findIndex((m) => m.id === chosen.id),
      1,
    );
  }
  return picks;
}

// A draft deals a full batch whenever the pool allows, and never an
// installed module. A swap passes the batch the captain was looking at as
// previous: every module outside that batch is dealt first, and only when
// there are too few of them is the batch topped up from the previous one.
// A small pool, such as a Renown 1 Horizon draft, can therefore keep some
// of the old options, but never in place of a module the captain has not
// yet been shown. swapModuleChoices refuses outright when nothing new is
// left, so the swap is never spent on the same batch.
function rollModuleChoices(
  state: GameState,
  stream: string = "module",
  previous: readonly string[] = [],
): Module[] {
  const pool = draftableModules(state);
  const size = moduleDraftSize(state);
  const excluded = new Set(previous);
  const rng = streamRng(state, stream);
  const picks = drawModules(
    state,
    rng,
    pool.filter((m) => !excluded.has(m.id)),
    size,
  );
  if (picks.length < size) {
    picks.push(
      ...drawModules(
        state,
        rng,
        pool.filter((m) => excluded.has(m.id)),
        size - picks.length,
      ),
    );
  }
  return picks;
}

// ========== What a draft can deal, and why the rest is missing ==========
// Both drafts draw from far fewer items than the Almanac lists: content
// opens tier by tier, a Horizon Voyage holds three founding modules back
// until Renown, an installed module is never offered, and two founding boons
// wait on the captain's situation. The draft screens print these reports so
// a short pool reads as the rule it is, not as a broken swap.

// A content tier this voyage has not opened yet: how many items of the kind
// it holds and the round it opens on, or null when this voyage never opens
// it. leg is the Horizon leg that round begins, and null on a classic voyage.
export type LaterTier = {
  count: number;
  round: number | null;
  leg: number | null;
};

function laterTiers(
  state: GameState,
  tiers: readonly (readonly unknown[])[],
): LaterTier[] {
  const open = unlockedTierFor(state, state.currentRound);
  const out: LaterTier[] = [];
  for (let tier = open + 1; tier < tiers.length; tier++) {
    const round = tierOpensOn(state, tier);
    out.push({
      count: tiers[tier].length,
      round,
      leg:
        round !== null && state.mode === "horizon"
          ? horizonLegFor(state.difficulty, round)
          : null,
    });
  }
  return out;
}

export type BoonDraftPool = {
  // Every boon in the game, and how many this round's draft can deal.
  total: number;
  offerable: number;
  later: LaterTier[];
  // Open, but left out of the draft until an artisan is on the roster.
  waitsForArtisan: Boon | null;
  // Open, but rare while the purse holds EMERGENCY_LOAN_PURSE or more.
  rareLoan: Boon | null;
  // The Wind Keeper's boon from last round, left out while it still blows.
  stillBlowing: Boon | null;
};

export function boonDraftPool(state: GameState): BoonDraftPool {
  const weights = boonWeights(state);
  const open = unlockedBoons(state, state.currentRound);
  const artisan = open.find((b) => b.id === "artisan_inspiration");
  const loan = open.find((b) => b.id === "emergency_loan");
  const wind = open.find((b) => b.id === state.windBoonId) ?? null;
  return {
    total: BOONS.length,
    offerable: open.filter((b) => (weights.get(b.id) ?? 0) > 0).length,
    later: laterTiers(state, [BOONS_TIER0, BOONS_TIER1, BOONS_TIER2]),
    waitsForArtisan:
      artisan && artisan !== wind && (weights.get(artisan.id) ?? 0) === 0
        ? artisan
        : null,
    rareLoan:
      loan && loan !== wind && state.money >= EMERGENCY_LOAN_PURSE
        ? loan
        : null,
    stillBlowing: wind,
  };
}

export type ModuleDraftPool = {
  // Every module in the game, and how many this round's draft can deal.
  total: number;
  offerable: number;
  installed: Module[];
  // Open by tier but still behind the captain's Renown, Horizon only.
  renownLocked: { module: Module; level: number }[];
  later: LaterTier[];
};

export function moduleDraftPool(state: GameState): ModuleDraftPool {
  const installed = state.equippedModules;
  const renownLocked =
    state.mode === "horizon"
      ? unlockedModules(state, state.currentRound)
          .filter(
            (m) =>
              moduleUnlockLevel(m.id) > state.renownLevel &&
              !installed.some((eq) => eq.id === m.id),
          )
          .map((m) => ({ module: m, level: moduleUnlockLevel(m.id) }))
      : [];
  return {
    total: MODULES.length,
    offerable: draftableModules(state).length,
    installed: [...installed],
    renownLocked,
    later: laterTiers(state, [MODULES_TIER0, MODULES_TIER1, MODULES_TIER2]),
  };
}

// How many modules a swap could deal that the captain is not already
// looking at. Zero means a swap has nothing new to offer, so the Shipyard
// leaves its button disabled and the engine refuses the swap.
export function moduleSwapFreshCount(state: GameState): number {
  const shown = new Set((state._draftChoices ?? []).map((m) => m.id));
  return draftableModules(state).filter((m) => !shown.has(m.id)).length;
}

// Only rolls a fresh pool the first time this is called for the round
// (state._draftChoices reset to undefined by startBoonDrafting above).
// Reopening the draft screen afterwards just shows what the round already
// has on offer, so going back to the Shipyard and in again is not a free
// reroll.
export function startModuleDrafting(state: GameState) {
  if (state._draftChoices === undefined) {
    state._draftChoices = rollModuleChoices(state);
  }
  state.phase = "module_draft";
}

// Rerolls the current module pool, once per round, at no cost (unlike the
// boon swap, the scarce resource here is the equippable slots themselves,
// not gold). Available whether or not the pool's already been picked from.
// When every module the captain could draft is already on the table, the
// swap is refused and the allowance kept, and the log says how much of a
// topped up batch is actually new.
export function swapModuleChoices(state: GameState, logs: LogLine[]) {
  if (state.moduleSwapUsed) {
    logs.push({ key: "modules.alreadySwapped" });
    return;
  }
  if (!state._draftChoices?.length) {
    logs.push({ key: "modules.nothingToSwap" });
    return;
  }
  if (moduleSwapFreshCount(state) === 0) {
    logs.push({ key: "modules.noOthers" });
    return;
  }
  const previous = state._draftChoices.map((m) => m.id);
  state._draftChoices = rollModuleChoices(state, "module:swap", previous);
  state.moduleSwapUsed = true;
  const kept = state._draftChoices.filter((m) => previous.includes(m.id));
  if (kept.length === 0) {
    logs.push({ key: "modules.freshBatch" });
  } else {
    logs.push({
      key: "modules.partBatch",
      params: {
        fresh: state._draftChoices.length - kept.length,
        kept: kept.length,
      },
    });
  }
}

export function handleModuleSelect(
  state: GameState,
  idx: number,
  logs: LogLine[],
) {
  const mod = state._draftChoices?.[idx];
  if (!mod) return;
  // This module should never appear in the draft if already installed, but
  // guard anyway so a stale draft state can never push a duplicate install.
  if (state.equippedModules.some((eq) => eq.id === mod.id)) return;
  if (state.equippedModules.length < moduleSlots(state)) {
    equipModule(state, mod, null, logs);
    // Direct installs resolve immediately, so the pick is final: drop it
    // from the pool now. A pick that instead needs a slot freed up (the
    // module_swap branch below) isn't final until finalizeModuleSwap
    // actually confirms a slot, so it leaves the pool untouched, backing
    // out via "Back to Draft" should still show every original choice.
    state._draftChoices = state._draftChoices!.filter((m) => m.id !== mod.id);
    state.phase = 4;
  } else {
    state._newModule = mod;
    state.phase = "module_swap";
  }
}

// The confirmed half of the module_swap flow: a captain picked a drafted
// module while every slot was full and has now chosen which equipped one
// to give up for it. Only here, not at the initial pick above, does the
// chosen draft option actually leave the pool, since backing out with
// "Back to Draft" up to this point should still offer it.
export function finalizeModuleSwap(
  state: GameState,
  slotIdx: number,
  logs: LogLine[],
) {
  const mod = state._newModule;
  if (!mod) return;
  equipModule(state, mod, slotIdx, logs);
  state._draftChoices = (state._draftChoices ?? []).filter(
    (m) => m.id !== mod.id,
  );
  state._newModule = undefined;
  state.phase = 4;
}

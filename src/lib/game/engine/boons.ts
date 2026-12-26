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
  edictById,
  type Boon,
  type Module,
  type TradeLineId,
  type WorkerTypeId,
} from "../constants";
import { horizonLegFor, tierOpensOn, unlockedTierFor } from "../difficulty";
import { sealBoonRerollCost } from "../seals";
import {
  contentRenown,
  eligibleBoons,
  eligibleModules,
  moduleUnlockLevel,
  unlockedBoons,
  unlockedModules,
} from "../pools";
import { weightedPick } from "../rng";
import { refreshModuleCosts, type GameContext, type GameState } from "../types";
import {
  activeEdict,
  canPay,
  fleetEdictScale,
  fleetFreeBoonReroll,
  hasModule,
  hasCurio,
  hasOrigin,
  lineCounts,
  lineThresholds,
  moduleSlots,
  streamRng,
} from "./core";
import { activeChartTrait } from "./horizon";
import { startPhase1 } from "./market";

function boonWeights(state: GameState): [Boon, number][] {
  const { money } = state;
  const held = (good: string) => state.inventory[good] ?? 0;
  const hired = (type: WorkerTypeId) => (state.workers[type] ?? []).length > 0;
  const weightOf: Record<string, number> = {
    silk_wind: held("Silk") > 2 || hired("master") ? 2.5 : 0.8,
    favorable_tides: 1.5,
    merchant_charm: money > 40 ? 2.0 : 0.5,
    artisan_inspiration: 3,
    emergency_loan: money < EMERGENCY_LOAN_PURSE ? 4.0 : 0.2,
    tax_shelter: 1.5,
    hemp_monopoly: held("Hemp") < 5 || hired("weaver") ? 2.0 : 1.0,
    master_apprentice: 1.5,
    borrowed_arrows: money > 60 ? 1.8 : 0.4,
    borrowed_east_wind: 1.2,
    farsight: money < 40 ? 2.5 : 1.2,
    kiln_and_forge_guild:
      held("Copper Ore") > 1 || held("Porcelain Clay") > 1 ? 2.8 : 1.0,
    frontier_tariff_relief:
      hired("sachet_maker") || hired("master") ? 3.0 : 0.8,
    kiln_transmutation:
      hired("potter") || hired("coppersmith")
        ? 3.0
        : held("Porcelain Clay") > 2 || held("Copper Ore") > 2
          ? 1.5
          : 0.4,
    exotic_treasures: held("Spices") > 1 || held("Pearls") > 1 ? 3.0 : 1.0,
    deep_sea_escort_pact: money > 60 ? 1.8 : 3.2,
    merchants_converge: 1.6,
    moonlit_auction: 1.6,
  };
  const lean = lineLean(state);
  return eligibleBoons(state).map((b) => [b, weightOf[b.id] * lean(b.line)]);
}

// A draft doubles the weight of a piece that would light a line or its capstone.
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

export function boonDraftSize(state: GameState): number {
  if (activeEdict(state) === "ministry_of_rites") return 0;
  return hasCurio(state, "incense_clock") ? 4 : 3;
}

function draftBoons(
  state: GameState,
  stream: string = "boon",
  previous: readonly string[] = [],
): Boon[] {
  const excluded = new Set(previous);
  const pool = boonWeights(state).filter(([boon]) => !excluded.has(boon.id));
  const picks: Boon[] = [];
  const rng = streamRng(state, stream);
  const size = boonDraftSize(state);
  for (let i = 0; i < size; i++) {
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

export function restoreBoonDraft(state: GameState): void {
  if (state.phase !== 5 || state.gameOver) return;
  if (!boonDraftSize(state)) state.boonChoices = [];
  else if (!state.boonChoices.length) {
    if (state.boonSwapUsed) {
      // The first draw used the purse before the swap. A lost Free Trader
      // hand cannot tell us which round spent the leg's free swap.
      const fee = boonRerollCost({ ...state, originRerollLeg: 0 });
      const first = draftBoons({ ...state, money: state.money + fee });
      state.boonChoices = draftBoons(
        state,
        "boon:swap",
        first.map((b) => b.id),
      );
    } else state.boonChoices = draftBoons(state);
  }

  const vote = state.pendingReady;
  if (!vote) return;
  const validChoice = state.boonChoices.length
    ? state.boonChoices.some((b) => b.id === vote.boonId)
    : !vote.boonId;
  if (!validChoice || vote.phase !== "5" || vote.round !== state.currentRound)
    delete state.pendingReady;
}

// A carried Boon keeps its modifiers without replaying instant Gold.
export function carryWind(state: GameState, boonId: string | null): void {
  if (!hasOrigin(state, "wind_keeper")) return;
  const boon = BOONS.find((b) => b.id === boonId);
  if (!boon || activeEdict(state) === "ministry_of_rites") return;
  state.windBoonId = boon.id;
  state.modifierFlags = { ...boon.modifiers };
}

export function applyBoon(state: GameState, boon: Boon, logs: LogLine[]) {
  state.modifierFlags = state.windBoonId
    ? { ...state.modifierFlags, ...boon.modifiers }
    : { ...boon.modifiers };
  state.activeBoonId = boon.id;
  if (boon.modifiers.instant_gold) {
    state.money += boon.modifiers.instant_gold;
    logs.push({
      key: "boons.gold",
      params: { gold: boon.modifiers.instant_gold },
    });
  }
}

export function maxShipLevel(state: GameState): 2 | 3 {
  return hasOrigin(state, "wind_keeper") ? 2 : 3;
}

export function shipUpgradePrice(state: GameState): number {
  if (state.shipLevel >= maxShipLevel(state)) return 0;
  let base = state.shipUpgradeCost[state.shipLevel] + state.shipUpgradePenalty;
  if (hasOrigin(state, "shipwrights_daughter")) base = Math.max(0, base - 10);
  const factor = activeChartTrait(state) === "shipyard" ? 0.75 : 1;
  return Math.round(base * factor);
}

export function upgradeShip(state: GameState, logs: LogLine[]) {
  if (state.phase !== 4 || state.gameOver) return;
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
  if (state.gameOver || hasModule(state, mod.id)) return;
  if (swapIdx !== null) {
    const old = state.equippedModules[swapIdx];
    if (!old) return;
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
  refreshModuleCosts(state);
}

export function startBoonDrafting(state: GameState, logs: LogLine[]) {
  state.phase = 5;
  state.boonSwapUsed = false;
  state.moduleSwapUsed = false;
  state._draftChoices = undefined;
  state._draftTaken = undefined;
  state._newModule = undefined;
  const forbidden = boonDraftSize(state) === 0;
  state.boonChoices = forbidden ? [] : draftBoons(state);
  state.pirateAttackResolved = false;
  state.escortHired = false;
  delete state.roundCrossing;
  state.brokerTippedPirates = false;
  const edict = edictById(activeEdict(state));
  if (edict) {
    logs.push({
      key: "boons.assessmentHeader",
      params: { round: state.currentRound },
    });
    logs.push({
      key: fleetEdictScale(state) === 0.5 ? "boons.edictHalved" : "boons.edict",
      params: { edict: edict.id },
    });
  }
  if (state.windBoonId)
    logs.push({
      key: "boons.stillBlowing",
      params: { boon: state.windBoonId },
    });
  logs.push({ key: "boons.compass" });
  logs.push({ key: forbidden ? "boons.forbiddenNotice" : "boons.choose" });
}

export function skipBoon(state: GameState, ctx: GameContext, logs: LogLine[]) {
  if (state.phase !== 5 || state.gameOver) return;
  if (boonDraftSize(state) === 0) state.windBoonId = null;
  else if (state.boonChoices.length > 0) return;
  logs.push({ key: "boons.noneByOrder" });
  state.boonChoices = [];
  if (!state.windBoonId) state.modifierFlags = {};
  state.activeBoonId = null;
  startPhase1(state, ctx, logs);
}

// Signal Flags takes precedence over Jade Seals and preserves the Free Trader's swap.
export function boonRerollCost(state: GameState): number {
  if (fleetFreeBoonReroll(state)) return 0;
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
  if (state.phase !== 5 || state.gameOver) return;
  if (boonDraftSize(state) === 0) {
    logs.push({ key: "boons.forbidden" });
    return;
  }
  if (state.boonSwapUsed) {
    logs.push({ key: "boons.alreadySwapped" });
    return;
  }
  const cost = boonRerollCost(state);
  if (!canPay(state, cost)) {
    logs.push({ key: "boons.cantSwap", params: { gold: cost } });
    return;
  }
  state.money -= cost;
  if (cost === 0 && fleetFreeBoonReroll(state)) {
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
  if (state.phase !== 5 || state.gameOver || boonDraftSize(state) === 0) return;
  if (!state.boonChoices.some((b) => b.id === boonId)) return;
  const boon = eligibleBoons(state).find((b) => b.id === boonId);
  if (!boon) return;
  logs.push({ key: "boons.locked", params: { boon: boon.id } });
  applyBoon(state, boon, logs);
  state.boonChoices = [];
  startPhase1(state, ctx, logs);
}

export function moduleDraftSize(state: GameState): number {
  if (hasOrigin(state, "shipwrights_daughter")) return 4;
  return activeChartTrait(state) === "shipyard" ? 4 : 3;
}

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

// Offer unseen modules first. Reuse old options only to fill a short draft.
function rollModuleChoices(
  state: GameState,
  stream: string = "module",
  previous: readonly string[] = [],
): Module[] {
  const pool = eligibleModules(state);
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

// Null round means this voyage never unlocks the tier.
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
  total: number;
  offerable: number;
  later: LaterTier[];
  waitsForArtisan: Boon | null;
  rareLoan: Boon | null;
  stillBlowing: Boon | null;
};

export function boonDraftPool(state: GameState): BoonDraftPool {
  const open =
    boonDraftSize(state) === 0 ? [] : unlockedBoons(state, state.currentRound);
  const eligible = open.length ? eligibleBoons(state) : [];
  const artisan = open.find((b) => b.id === "artisan_inspiration");
  const loan = open.find((b) => b.id === "emergency_loan");
  const wind = open.find((b) => b.id === state.windBoonId) ?? null;
  return {
    total: BOONS.length,
    offerable: eligible.length,
    later: laterTiers(state, [BOONS_TIER0, BOONS_TIER1, BOONS_TIER2]),
    waitsForArtisan:
      artisan && artisan !== wind && !eligible.includes(artisan)
        ? artisan
        : null,
    rareLoan:
      loan && loan !== wind && state.money >= EMERGENCY_LOAN_PURSE
        ? loan
        : null,
    stillBlowing: wind,
  };
}

type ModuleLock = { module: Module; level: number };

export type ModuleDraftPool = {
  total: number;
  offerable: number;
  installed: Module[];
  renownLocked: ModuleLock[];
  daily: boolean;
  later: (LaterTier & { renownLocked: ModuleLock[] })[];
};

export function moduleDraftPool(state: GameState): ModuleDraftPool {
  const installed = state.equippedModules;
  const tiers = [MODULES_TIER0, MODULES_TIER1, MODULES_TIER2];
  const locks = (modules: Module[]) =>
    state.mode === "horizon"
      ? modules
          .filter(
            (m) =>
              moduleUnlockLevel(m.id) > contentRenown(state) &&
              !installed.some((eq) => eq.id === m.id),
          )
          .map((m) => ({ module: m, level: moduleUnlockLevel(m.id) }))
      : [];
  return {
    total: MODULES.length,
    offerable: eligibleModules(state).length,
    installed: [...installed],
    renownLocked: locks(unlockedModules(state, state.currentRound)),
    daily: Boolean(state.dailyKey),
    later: laterTiers(state, tiers).map((tier) => ({
      ...tier,
      renownLocked: tier.leg === null ? [] : locks(tiers[tier.leg - 1]),
    })),
  };
}

// A fitted module disappears from the table. If replaced again this round,
// it still belongs to the batch the captain saw and cannot count as new.
function shownModuleIds(state: GameState): string[] {
  return [
    ...(state._draftTaken ?? []),
    ...(state._draftChoices ?? []).map((m) => m.id),
  ];
}

export function moduleSwapFreshCount(state: GameState): number {
  const shown = new Set(shownModuleIds(state));
  return eligibleModules(state).filter((m) => !shown.has(m.id)).length;
}

// Reopening the draft must not reroll it.
export function startModuleDrafting(state: GameState) {
  if (state.gameOver) return;
  if (state._draftChoices === undefined) {
    state._draftChoices = rollModuleChoices(state);
  }
  state.phase = "module_draft";
}

export function swapModuleChoices(state: GameState, logs: LogLine[]) {
  if (state.gameOver) return;
  if (state.moduleSwapUsed) {
    logs.push({ key: "modules.alreadySwapped" });
    return;
  }
  if (!state._draftChoices?.length) {
    logs.push({ key: "modules.nothingToSwap" });
    return;
  }
  if (state.phase !== "module_draft") return;
  if (moduleSwapFreshCount(state) === 0) {
    logs.push({ key: "modules.noOthers" });
    return;
  }
  const previous = shownModuleIds(state);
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

function finishModulePick(state: GameState, id: string) {
  state._draftChoices = state._draftChoices!.filter((m) => m.id !== id);
  state._draftTaken = [...(state._draftTaken ?? []), id];
  state._newModule = undefined;
  state.phase = 4;
}

export function handleModuleSelect(
  state: GameState,
  idx: number,
  logs: LogLine[],
) {
  if (state.phase !== "module_draft" || state.gameOver) return;
  const pick = state._draftChoices?.[idx];
  if (!pick) return;
  // A saved draft can outlive its eligibility. Resolve the offered ID
  // against today's pool, which also excludes already fitted modules.
  const mod = eligibleModules(state).find((m) => m.id === pick.id);
  if (!mod || (!moduleSlots(state) && !state.equippedModules.length)) return;
  if (state.equippedModules.length < moduleSlots(state)) {
    equipModule(state, mod, null, logs);
    // A pending replacement stays in the draft until a slot is confirmed.
    finishModulePick(state, mod.id);
  } else {
    state._newModule = mod;
    state.phase = "module_swap";
  }
}

export function finalizeModuleSwap(
  state: GameState,
  slotIdx: number,
  logs: LogLine[],
) {
  if (
    state.phase !== "module_swap" ||
    state.gameOver ||
    !state.equippedModules[slotIdx]
  )
    return;
  const id = state._newModule?.id;
  if (!id || !state._draftChoices?.some((m) => m.id === id)) return;
  const mod = eligibleModules(state).find((m) => m.id === id);
  if (!mod) return;
  equipModule(state, mod, slotIdx, logs);
  finishModulePick(state, mod.id);
}

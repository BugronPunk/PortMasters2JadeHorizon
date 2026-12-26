import {
  BOONS_TIER0,
  BOONS_TIER1,
  BOONS_TIER2,
  MODULES_TIER0,
  MODULES_TIER1,
  MODULES_TIER2,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  PRODUCTS_TIER0,
  PRODUCTS_TIER1,
  PRODUCTS_TIER2,
  RESOURCES_TIER0,
  RESOURCES_TIER1,
  RESOURCES_TIER2,
  RESOURCE_WEIGHTS,
  WORKER_TYPES,
  type Boon,
  type Module,
  type WorkerType,
} from "./constants";
import { unlockedPool, unlockedTierFor } from "./difficulty";
import type { GameState } from "./types";

export function unlockedResources(
  difficulty: unknown,
  roundNo: number,
): string[] {
  return unlockedPool<string>(
    [RESOURCES_TIER0, RESOURCES_TIER1, RESOURCES_TIER2],
    difficulty,
    roundNo,
  );
}

export function unlockedProducts(
  difficulty: unknown,
  roundNo: number,
): string[] {
  return unlockedPool<string>(
    [PRODUCTS_TIER0, PRODUCTS_TIER1, PRODUCTS_TIER2],
    difficulty,
    roundNo,
  );
}

export function unlockedPorts(difficulty: unknown, roundNo: number): string[] {
  return unlockedPool<string>(
    [PORTS_TIER0, PORTS_TIER1, PORTS_TIER2],
    difficulty,
    roundNo,
  );
}

export function unlockedBoons(difficulty: unknown, roundNo: number): Boon[] {
  return unlockedPool<Boon>(
    [BOONS_TIER0, BOONS_TIER1, BOONS_TIER2],
    difficulty,
    roundNo,
  );
}

// A carried Boon cannot be drafted twice. Inspiration needs an artisan
// already aboard at the draft, before this round's hiring opens.
export function eligibleBoons(state: GameState): Boon[] {
  return unlockedBoons(state, state.currentRound).filter(
    (boon) =>
      boon.id !== state.windBoonId &&
      (boon.id !== "artisan_inspiration" ||
        WORKER_TYPES.some((w) => state.workers?.[w.id]?.length)),
  );
}

export function unlockedModules(
  difficulty: unknown,
  roundNo: number,
): Module[] {
  return unlockedPool<Module>(
    [MODULES_TIER0, MODULES_TIER1, MODULES_TIER2],
    difficulty,
    roundNo,
  );
}

export function contentRenown(state: GameState): number {
  return state.dailyKey ? 1 : state.renownLevel;
}

const HELD_BACK_MODULES: Record<string, number> = {
  salvage_crane: 2,
  smugglers_hold: 4,
  tax_evasion: 4,
  mulberry_deck: 8,
  family_quarters: 12,
  watertight_bulkheads: 16,
};

export function moduleUnlockLevel(id: string): number {
  return HELD_BACK_MODULES[id] ?? 1;
}

export function eligibleModules(state: GameState): Module[] {
  const unlocked = unlockedModules(state, state.currentRound);
  const open =
    state.mode === "horizon"
      ? unlocked.filter((m) => moduleUnlockLevel(m.id) <= contentRenown(state))
      : unlocked;
  return open.filter(
    (m) => !state.equippedModules.some((eq) => eq.id === m.id),
  );
}

export function unlockedWorkerTypes(
  difficulty: unknown,
  roundNo: number,
): WorkerType[] {
  const tier = unlockedTierFor(difficulty, roundNo);
  return WORKER_TYPES.filter((w) => w.tier <= tier);
}

// Normalize the relative weights against the goods open this round.
export function unlockedResourceDraw(
  difficulty: unknown,
  roundNo: number,
): { items: string[]; probs: number[] } {
  const items = unlockedResources(difficulty, roundNo);
  const weights = items.map((i) => RESOURCE_WEIGHTS[i] ?? 0);
  const total = weights.reduce((sum, w) => sum + w, 0) || 1;
  return { items, probs: weights.map((w) => w / total) };
}

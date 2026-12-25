// =====================================================================
// Artisans: hiring, dismissal, task assignment, production, and the two
// round end bills (wages, then ship maintenance) that can bankrupt a
// captain who overextended their crew.
//
// The roster is driven off WORKER_TYPES rather than a hardcoded branch per
// artisan, so a charter that opens a new artisan type is hirable, payable
// and assignable without touching this file.
//
// Wages price through getHireCost in ./pricing, which is the single source
// of truth for what an artisan actually costs per round. fireWorker's
// severance does NOT: it reads the raw WAGES table, so with
// the Artisan's Workshop module equipped, hiring and payroll cost more
// while severance does not. That inconsistency predates this split and is
// pinned by a test in scripts/tests/unit.workers.ts so it cannot change
// silently, but it is a balance question rather than a bug to fix here.
// =====================================================================
import type { LogLine } from "../logEntry";
import {
  PRODUCTS_TIER1,
  RECIPES,
  WAGES,
  WORKER_TYPES,
  workerType,
  type WorkerTypeId,
} from "../constants";
import type { GameState } from "../types";
import { canPay, hasCurio, hasModule, lineLit, streamRng } from "./core";
import { activeChartTrait } from "./horizon";
import { getHireCost, maintenanceDue } from "./pricing";

// The goods that come out of a kiln or a forge.
const KILN_GOODS = new Set<string>(PRODUCTS_TIER1);

// [HORIZON 04] The curios that make a new hire arrive already skilled, and
// which artisans each one covers.
const SKILLED_HIRE_CURIOS: Record<string, readonly WorkerTypeId[]> = {
  weavers_thimble: ["weaver", "master"],
  glaziers_seal: ["potter", "coppersmith"],
};

// Why a new hire arrives skilled, or null if they do not. A curio names the
// artisan types it covers; the Guild Hall chart trait covers them all.
function hireSkillSource(
  state: GameState,
  type: string,
): "curio" | "guild_hall" | null {
  const byCurio = Object.entries(SKILLED_HIRE_CURIOS).some(
    ([curio, types]) =>
      hasCurio(state, curio) && types.includes(type as WorkerTypeId),
  );
  if (byCurio) return "curio";
  if (activeChartTrait(state) === "guild_hall") return "guild_hall";
  return null;
}

export function hireWorker(state: GameState, type: string, logs: LogLine[]) {
  const wage = getHireCost(state, type);
  if (!canPay(state, wage)) {
    logs.push({ key: "workers.cantHire" });
    return;
  }
  const list = state.workers[type as WorkerTypeId];
  const def = workerType(type);
  if (!list || !def) return;
  const skill = hireSkillSource(state, type);
  list.push({
    task: null,
    producedCount: 0,
    isSkilled: skill !== null,
  });
  logs.push({ key: "workers.hired", params: { worker: def.id, wage } });
  if (skill === "curio")
    logs.push({ key: "workers.skilledByCurio", params: { worker: def.id } });
  if (skill === "guild_hall")
    logs.push({ key: "workers.skilledByGuild", params: { worker: def.id } });
}

export function fireWorker(
  state: GameState,
  type: string,
  idx: number,
  logs: LogLine[],
) {
  const list = state.workers[type as WorkerTypeId];
  if (!list) return;
  const wage = WAGES[type];
  if (idx < 0 || idx >= list.length) return;
  if (state.money < wage) {
    logs.push({
      key: "workers.cantSever",
      params: { worker: type, gold: wage },
    });
    return;
  }
  state.money -= wage;
  const worker = list.splice(idx, 1)[0];
  logs.push({ key: "workers.dismissed", params: { worker: type, gold: wage } });
  if (worker.task)
    logs.push({ key: "workers.wasMaking", params: { good: worker.task } });
}

export function assignTask(
  state: GameState,
  type: string,
  task: string,
  logs: LogLine[],
) {
  const list = state.workers[type as WorkerTypeId];
  if (!list) return;
  const recipe = RECIPES[task];
  for (const worker of list) {
    if (worker.task === null) {
      let can = true;
      for (const [m, a] of Object.entries(recipe.materials))
        if ((state.inventory[m] || 0) < a) {
          can = false;
          break;
        }
      if (!can) {
        // Names every material the recipe needs against what's actually on
        // hand, flagging the short ones, instead of just naming the good
        // that failed to start. The check right above already knows exactly
        // which material and by how much; throwing that away here left the
        // player to go compare the recipe against their inventory by hand.
        const short = Object.entries(recipe.materials).map(([m, a]) => ({
          type: m,
          have: state.inventory[m] || 0,
          need: a,
        }));
        logs.push({
          key: "workers.shortage",
          params: { good: task, materials: short },
        });
        return;
      }
      for (const [m, a] of Object.entries(recipe.materials))
        state.inventory[m] -= a;
      worker.task = task;
      const used = Object.entries(recipe.materials).map(([m, a]) => ({
        type: m,
        n: a,
      }));
      logs.push({
        key: "workers.assigned",
        params: { good: task, materials: used },
      });
      return;
    }
  }
  logs.push({ key: "workers.allBusy" });
}

export function processProduction(state: GameState, logs: LogLine[]) {
  const bonus = state.modifierFlags.worker_bonus_production || 0;
  // [HORIZON 04] The Foreman's Whistle promotes after the first item.
  const promoteAt = hasCurio(state, "foremans_whistle") ? 1 : 2;
  // Every artisan type, whether or not this tier has unlocked it: a captain
  // can only ever have hired an unlocked one, and an empty list costs nothing.
  const allLists = WORKER_TYPES.map((w) => ({
    list: state.workers[w.id] ?? [],
    id: w.id,
  }));
  const kilnRng = streamRng(state, "kiln");
  for (const { list, id } of allLists) {
    for (const w of list) {
      if (w.task) {
        const base = w.isSkilled ? 2 : 1;
        let amt = base + bonus;
        if (hasModule(state, "artisans_workshop")) amt += 1;
        // [HORIZON 05] The Crew line capstone: every working artisan makes one
        // extra item, the same flat shape as the workshop module above.
        if (lineLit(state, "crew", 3)) amt += 1;
        // Kiln Transmutation: the whole batch, extras and all, may come out
        // double. Every batch has a roll of its own, seeded for the round.
        const doubled =
          KILN_GOODS.has(w.task) &&
          kilnRng() < (state.modifierFlags.kiln_double_chance ?? 0);
        if (doubled) amt *= 2;
        state.inventory[w.task] = (state.inventory[w.task] || 0) + amt;
        w.producedCount = (w.producedCount || 0) + amt;
        // The extra can come from the Artisan's Inspiration boon, the
        // Artisan's Workshop module, or both, so it is labeled by amount
        // rather than credited to a boon that may not be in play.
        if (amt > base)
          logs.push({
            key: "workers.finishedBonus",
            params: {
              worker: id,
              skilled: w.isSkilled,
              good: w.task,
              n: amt,
              bonus: amt - base,
            },
          });
        else if (w.isSkilled)
          logs.push({
            key: "workers.finishedSkilled",
            params: { worker: id, good: w.task },
          });
        else
          logs.push({
            key: "workers.finished",
            params: { worker: id, good: w.task },
          });
        if (doubled)
          logs.push({ key: "workers.transmuted", params: { good: w.task } });
        if (w.producedCount >= promoteAt && !w.isSkilled) {
          w.isSkilled = true;
          logs.push({ key: "workers.promoted", params: { worker: id } });
        }
        w.task = null;
      }
    }
  }
  if (hasModule(state, "mulberry_deck")) {
    const silk = mulberrySilk(state);
    state.inventory["Silk"] = (state.inventory["Silk"] || 0) + silk;
    logs.push({ key: "modules.mulberry", params: { n: silk } });
  }
}

// The Silk a Mulberry Deck spins at Settlement: 1, and 1 more for every 4
// already aboard, up to 3.
export function mulberrySilk(state: GameState): number {
  return Math.min(3, 1 + Math.floor((state.inventory["Silk"] || 0) / 4));
}

// Neither bill writes the bankruptcy line: the settlement caller does, once
// it knows the Jade Cicada is not about to rescue the captain.
export function payWages(
  state: GameState,
  logs: LogLine[],
): true | "bankruptcy" {
  // One pass over the roster rather than a hardcoded line per artisan type, so
  // a charter that brings new artisans is paid for without touching this.
  const bills = WORKER_TYPES.map((w) => {
    const count = (state.workers[w.id] ?? []).length;
    return {
      id: w.id,
      count,
      due: count * getHireCost(state, w.id),
    };
  }).filter((b) => b.due > 0);
  const total = bills.reduce((sum, b) => sum + b.due, 0);
  if (total === 0) return true;
  if (state.money >= total) {
    state.money -= total;
    state.workerWages += total;
    state.roundCosts += total;
    for (const b of bills) {
      logs.push({
        key: "workers.paid",
        params: { worker: b.id, count: b.count, gold: b.due },
      });
    }
    return true;
  }
  logs.push({
    key: "workers.cantPay",
    params: { need: total, have: state.money },
  });
  logs.push({ key: "workers.strike" });
  return "bankruptcy";
}

export function payMaintenance(
  state: GameState,
  logs: LogLine[],
): true | "bankruptcy" {
  const cost = maintenanceDue(state);
  if (state.money >= cost) {
    state.money -= cost;
    state.maintenanceCosts += cost;
    state.roundCosts += cost;
    logs.push({ key: "maintenance.paid", params: { gold: cost } });
    return true;
  }
  if (state.money > 0) {
    const paid = state.money;
    state.money = 0;
    state.maintenanceCosts += paid;
    state.roundCosts += paid;
    logs.push({ key: "maintenance.forced", params: { paid, needed: cost } });
    return "bankruptcy";
  }
  // An empty purse, most often because a raid took every coin this round,
  // has nothing to pay with. Say so, rather than ending the voyage under a
  // maintenance header with no line beneath it.
  logs.push({ key: "maintenance.emptyPurse", params: { gold: cost } });
  return "bankruptcy";
}

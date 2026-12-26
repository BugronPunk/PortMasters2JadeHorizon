// Severance uses one base wage. Payroll uses the modified wage at Settlement.
import type { LogLine } from "../logEntry";
import {
  PRODUCTS_TIER1,
  RECIPES,
  WAGES,
  WORKER_TYPES,
  canCraft,
  workerType,
  type WorkerTypeId,
} from "../constants";
import type { GameState, Worker } from "../types";
import { unlockedTierFor } from "../difficulty";
import { canPay, hasCurio, hasModule, lineLit, streamRng } from "./core";
import { activeChartTrait } from "./horizon";
import { getHireCost, hireQuote, maintenanceDue } from "./pricing";

const KILN_GOODS = new Set<string>(PRODUCTS_TIER1);

const SKILLED_HIRE_CURIOS: Record<string, readonly WorkerTypeId[]> = {
  weavers_thimble: ["weaver", "master"],
  glaziers_seal: ["potter", "coppersmith"],
};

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
  if (state.phase !== "worker_mgmt" || state.gameOver) return;
  const def = workerType(type);
  if (!def || def.tier > unlockedTierFor(state, state.currentRound)) return;
  const wage = hireQuote(state, type);
  if (!canPay(state, wage)) {
    logs.push({ key: "workers.cantHire" });
    return;
  }
  const list = state.workers[def.id];
  if (!list) return;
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
  if (state.phase !== "worker_mgmt" || state.gameOver) return;
  const list = state.workers[type as WorkerTypeId];
  if (!Array.isArray(list) || !Number.isInteger(idx)) return;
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
  if (state.phase !== "worker_mgmt" || state.gameOver || !canCraft(type, task))
    return;
  const list = state.workers[type as WorkerTypeId];
  if (!list) return;
  const worker = list.find((w) => w.task === null);
  if (!worker) {
    logs.push({ key: "workers.allBusy" });
    return;
  }
  const materials = Object.entries(RECIPES[task].materials).map(
    ([type, need]) => ({
      type,
      need,
      have: state.inventory[type] ?? 0,
    }),
  );
  if (materials.some(({ have, need }) => have < need)) {
    logs.push({ key: "workers.shortage", params: { good: task, materials } });
    return;
  }
  for (const { type, need } of materials) state.inventory[type] -= need;
  worker.task = task;
  logs.push({
    key: "workers.assigned",
    params: {
      good: task,
      materials: materials.map(({ type, need }) => ({ type, n: need })),
    },
  });
}

// Pass a trade instead of an artisan to preview the next hire, including
// any skill the Guild Hall or a Curio would give them.
export function batchSize(
  state: GameState,
  worker: Worker | WorkerTypeId,
): number {
  const skilled =
    typeof worker === "string"
      ? hireSkillSource(state, worker) !== null
      : worker.isSkilled;
  let made = skilled ? 2 : 1;
  made += state.modifierFlags.worker_bonus_production || 0;
  if (hasModule(state, "artisans_workshop")) made += 1;
  if (lineLit(state, "crew", 3)) made += 1;
  return made;
}

export function kilnDoubleChance(state: GameState, good: string): number {
  return KILN_GOODS.has(good)
    ? (state.modifierFlags.kiln_double_chance ?? 0)
    : 0;
}

export function processProduction(state: GameState, logs: LogLine[]) {
  // Workers go idle immediately. Keep what they actually made (including
  // doubled batches) for the Settlement ledger through a save and reload.
  const output: Record<string, number> = {};
  state.roundProduction = output;
  const promoteAt = hasCurio(state, "foremans_whistle") ? 1 : 2;
  const kilnRng = streamRng(state, "kiln");
  for (const { id } of WORKER_TYPES) {
    for (const w of state.workers[id] ?? []) {
      if (!w.task) continue;
      const base = w.isSkilled ? 2 : 1;
      let amt = batchSize(state, w);
      // Kiln Transmutation: the whole batch, extras and all, may come out
      // double. Every batch has a roll of its own, seeded for the round.
      const chance = kilnDoubleChance(state, w.task);
      const doubled = chance > 0 && kilnRng() < chance;
      if (doubled) amt *= 2;
      output[w.task] = (output[w.task] ?? 0) + amt;
      state.inventory[w.task] = (state.inventory[w.task] || 0) + amt;
      w.producedCount = (w.producedCount || 0) + amt;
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
  if (hasModule(state, "mulberry_deck")) {
    const silk = mulberrySilk(state);
    output.Silk = silk;
    state.inventory["Silk"] = (state.inventory["Silk"] || 0) + silk;
    logs.push({ key: "modules.mulberry", params: { n: silk } });
  }
}

function mulberrySilk(state: GameState): number {
  return Math.min(3, 1 + Math.floor((state.inventory["Silk"] || 0) / 4));
}

// Neither bill writes the bankruptcy line: the settlement caller does, once
// it knows the Jade Cicada is not about to rescue the captain.
export function payWages(
  state: GameState,
  logs: LogLine[],
): true | "bankruptcy" {
  const bills = WORKER_TYPES.map((w) => {
    const count = (state.workers[w.id] ?? []).length;
    return {
      id: w.id,
      count,
      due: count * getHireCost(state, w.id),
    };
  }).filter((b) => b.due > 0);
  if (bills.length === 0) return true;
  // Open the Stores pays the crew before the captain is billed. A strike
  // leaves that payment in the ledger and the captain's purse untouched.
  const payroll = bills.reduce((sum, b) => sum + b.due, 0);
  const total = Math.max(0, payroll - state.workerWages);
  if (total === 0 || state.money >= total) {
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
  logs.push({ key: "maintenance.emptyPurse", params: { gold: cost } });
  return "bankruptcy";
}

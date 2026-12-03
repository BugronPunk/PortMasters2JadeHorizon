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
import {
  ICONS,
  RECIPES,
  WAGES,
  WORKER_TYPES,
  workerType,
  type WorkerTypeId,
} from "../constants";
import type { GameState } from "../types";
import { hasCurio, hasModule, lineLit } from "./core";
import { activeChartTrait } from "./horizon";
import { getHireCost, maintenanceDue } from "./pricing";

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

export function hireWorker(state: GameState, type: string, logs: string[]) {
  const wage = getHireCost(state, type);
  if (state.money < wage) {
    logs.push("❌ Insufficient funds to hire artisans!");
    return;
  }
  const list = state.workers[type as WorkerTypeId];
  const def = workerType(type);
  if (!list || !def) return;
  const skill = hireSkillSource(state, type);
  list.push({
    task: null,
    progress: 0,
    producedCount: 0,
    isSkilled: skill !== null,
  });
  logs.push(
    `${def.icon} Hired a ${def.label}! Wage: ${wage} Gold / Round (paid at round end)`,
  );
  if (skill === "curio")
    logs.push(`⭐ Your curio's craft shows: the ${def.label} arrives skilled.`);
  if (skill === "guild_hall")
    logs.push(
      `⭐ The Guild Hall's masters show their craft: the ${def.label} arrives skilled.`,
    );
}

export function fireWorker(
  state: GameState,
  type: string,
  idx: number,
  logs: string[],
) {
  const list = state.workers[type as WorkerTypeId];
  if (!list) return;
  const wage = WAGES[type];
  const label = workerType(type)?.label ?? type;
  if (idx < 0 || idx >= list.length) return;
  if (state.money < wage) {
    logs.push(`❌ Insufficient funds for ${label}'s severance: ${wage} Gold`);
    return;
  }
  state.money -= wage;
  const worker = list.splice(idx, 1)[0];
  logs.push(`💔 Dismissed a ${label}. Severance: ${wage} Gold`);
  if (worker.task) logs.push(`  This artisan was making: ${worker.task}`);
}

export function assignTask(
  state: GameState,
  type: string,
  task: string,
  logs: string[],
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
        const short = Object.entries(recipe.materials)
          .map(([m, a]) => {
            const have = state.inventory[m] || 0;
            return `${ICONS[m]}${m} ${have}/${a}${have < a ? " ⚠️" : ""}`;
          })
          .join(" + ");
        logs.push(`❌ Material shortage to produce ${task}! (Have: ${short})`);
        return;
      }
      for (const [m, a] of Object.entries(recipe.materials))
        state.inventory[m] -= a;
      worker.task = task;
      worker.progress = 0;
      const matTxt = Object.entries(recipe.materials)
        .map(([m, a]) => `${ICONS[m]}${m}×${a}`)
        .join(" + ");
      logs.push(`📋 Assigned: Produce ${ICONS[task]}${task} (Req: ${matTxt})`);
      return;
    }
  }
  logs.push("❌ All artisans are already assigned tasks!");
}

export function processProduction(state: GameState, logs: string[]) {
  const bonus = state.modifierFlags.worker_bonus_production || 0;
  // [HORIZON 04] The Foreman's Whistle promotes after the first item.
  const promoteAt = hasCurio(state, "foremans_whistle") ? 1 : 2;
  // Every artisan type, whether or not this tier has unlocked it: a captain
  // can only ever have hired an unlocked one, and an empty list costs nothing.
  const allLists = WORKER_TYPES.map((w) => ({
    list: state.workers[w.id] ?? [],
    name: w.plural.replace(/s$/, ""),
  }));
  for (const { list, name } of allLists) {
    for (const w of list) {
      if (w.task) {
        let base = w.isSkilled ? 2 : 1;
        let amt = base + bonus;
        if (hasModule(state, "artisans_workshop")) amt += 1;
        // [HORIZON 05] The Crew line capstone: every working artisan makes one
        // extra item, the same flat shape as the workshop module above.
        if (lineLit(state, "crew", 3)) amt += 1;
        state.inventory[w.task] = (state.inventory[w.task] || 0) + amt;
        w.producedCount = (w.producedCount || 0) + amt;
        // The extra can come from the Artisan's Inspiration boon, the
        // Artisan's Workshop module, or both, so it is labeled by amount
        // rather than credited to a boon that may not be in play.
        if (amt > base)
          logs.push(
            `✅ ${w.isSkilled ? "Skilled " : ""}${name} finished ${amt}× ${ICONS[w.task]}${w.task}! (+${amt - base} bonus)`,
          );
        else if (w.isSkilled)
          logs.push(
            `✅ Skilled ${name} finished 2× ${ICONS[w.task]}${w.task}!`,
          );
        else logs.push(`✅ ${name} finished ${ICONS[w.task]}${w.task}!`);
        if (w.producedCount >= promoteAt && !w.isSkilled) {
          w.isSkilled = true;
          logs.push(`⭐ ${name} Promotion! Can now produce 2 items per round!`);
        }
        w.task = null;
        w.progress = 0;
      }
    }
  }
}

// `announce` lets the settlement caller hold back the bankruptcy line until
// it knows the Jade Cicada is not about to rescue the captain.
export function payWages(
  state: GameState,
  logs: string[],
  announce = true,
): true | "bankruptcy" {
  // One pass over the roster rather than a hardcoded line per artisan type, so
  // a charter that brings new artisans is paid for without touching this.
  const bills = WORKER_TYPES.map((w) => {
    const count = (state.workers[w.id] ?? []).length;
    return { count, plural: w.plural, due: count * getHireCost(state, w.id) };
  }).filter((b) => b.due > 0);
  const total = bills.reduce((sum, b) => sum + b.due, 0);
  if (total === 0) return true;
  if (state.money >= total) {
    state.money -= total;
    state.workerWages += total;
    state.roundCosts += total;
    for (const b of bills) {
      logs.push(`💰 Paid wages for ${b.count} ${b.plural}: ${b.due} Gold`);
    }
    return true;
  }
  logs.push(
    `⚠️ Insufficient funds! Needed: ${total} Gold, Have: ${state.money} Gold`,
  );
  logs.push("💥 Could not pay wages, artisans strike...");
  if (announce) logs.push("💥 Reputation collapsed, forced bankruptcy!");
  return "bankruptcy";
}

export function payMaintenance(
  state: GameState,
  logs: string[],
  announce = true,
): true | "bankruptcy" {
  const cost = maintenanceDue(state);
  if (state.money >= cost) {
    state.money -= cost;
    state.maintenanceCosts += cost;
    state.roundCosts += cost;
    logs.push(`💸 Paid Ship Maintenance Fee: ${cost} Gold`);
    return true;
  }
  if (state.money > 0) {
    const paid = state.money;
    state.money = 0;
    state.maintenanceCosts += paid;
    state.roundCosts += paid;
    logs.push(`⚠️ Forced payment of ${paid} Gold (Needed ${cost} Gold)`);
    if (announce) logs.push("⚠️ Funds depleted! Cannot continue sailing...");
    return "bankruptcy";
  }
  // An empty purse, most often because a raid took every coin this round,
  // has nothing to pay with. Say so, rather than ending the voyage under a
  // maintenance header with no line beneath it.
  logs.push(`⚠️ No Gold left to pay the Ship Maintenance Fee of ${cost} Gold`);
  if (announce) logs.push("⚠️ Funds depleted! Cannot continue sailing...");
  return "bankruptcy";
}

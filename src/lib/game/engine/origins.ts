import type { LogLine } from "../logEntry";
import {
  BURDENS,
  CURIOS,
  MODULES,
  originById,
  originUnlocked,
  type OriginId,
} from "../constants";
import type { GameContext, GameState } from "../types";
import { equipModule } from "./boons";
import { DRAGON_KING_TOLL, drawCurios, offerTerms } from "./horizon";
import { createRng, shuffle } from "../rng";

export const PILGRIM_CURIO_CHOICES = 2;
const PRINCE_CURIOS = 4;

function dealPilgrimCurios(state: GameState, logs: LogLine[]) {
  const offer = drawCurios(state, PILGRIM_CURIO_CHOICES);
  if (offer.length === 0) return;
  state.curioChoices = offer;
  state.originCurioDraft = true;
  state.phase = "curio_draft";
  logs.push({ key: "origin.pilgrimCurios" });
}

// The Prince's four come off the top of the voyage's own curio deck. A Daily
// Voyage draws them on a stream of their own; its deck already holds only the
// curios open to every captain, so everyone starts alike.
function heirlooms(state: GameState, ctx?: GameContext): string[] {
  const deck = state.curioDeck.filter((c) => !state.curios.includes(c));
  if (!state.dailyKey) return deck.slice(0, PRINCE_CURIOS);
  const rng = createRng(
    `${ctx?.seedBase ?? state.seedBase}:V${state.voyageEpoch}:heirlooms`,
  );
  const open = CURIOS.map((c) => c.id).filter((c) => deck.includes(c));
  return shuffle(rng, open).slice(0, PRINCE_CURIOS);
}

export function applyOrigin(
  state: GameState,
  logs: LogLine[],
  ctx?: GameContext,
): void {
  if (state.mode !== "horizon" || state.originApplied) return;
  let id: OriginId = state.origin ?? "free_trader";
  if (!state.dailyKey && !originUnlocked(id, state.renownLevel)) {
    logs.push({ key: "origin.locked" });
    id = "free_trader";
  }
  state.origin = id;
  state.originApplied = true;
  const origin = originById(id);
  logs.push({ key: "origin.chosen", params: { origin: origin.id } });
  state.money += originGoldDelta(id);

  switch (id) {
    case "free_trader":
      break;
    case "silk_heiress": {
      state.inventory["Silk"] = (state.inventory["Silk"] ?? 0) + 6;
      state.workers.master.push({
        task: null,
        producedCount: 0,
        isSkilled: true,
      });
      logs.push({ key: "origin.weaver" });
      break;
    }
    case "shipwrights_daughter": {
      state.shipLevel = 1;
      logs.push({ key: "origin.yard" });
      break;
    }
    case "smuggler": {
      state.shipLevel = 1;
      const hold = MODULES.find((m) => m.id === "smugglers_hold");
      if (hold) equipModule(state, hold, null, logs);
      break;
    }
    case "imperial_clerk":
      logs.push({ key: "origin.clerk" });
      break;
    case "pilgrim":
      logs.push({ key: "origin.temple" });
      dealPilgrimCurios(state, logs);
      break;
    case "star_reader":
      logs.push({ key: "origin.stars" });
      break;
    case "dragon_debtor":
      logs.push({
        key: "origin.dragonLoan",
        params: { gold: DRAGON_KING_TOLL },
      });
      break;
    case "wind_keeper":
      logs.push({ key: "origin.winds" });
      break;
    case "exiled_minister":
      state.burdens = BURDENS.map((b) => b.id);
      logs.push({ key: "origin.exile" });
      break;
    case "fallen_prince": {
      const taken = heirlooms(state, ctx);
      state.curioDeck = state.curioDeck.filter((c) => !taken.includes(c));
      state.curios.push(...taken);
      logs.push({ key: "origin.heirlooms", params: { curios: taken } });
      break;
    }
    case "uncrowned_emperor":
      offerTerms(state, ctx);
      logs.push({ key: "origin.terms" });
      break;
  }
}

export function originGoldDelta(id: OriginId): number {
  switch (id) {
    case "silk_heiress":
    case "pilgrim":
      return -30;
    case "shipwrights_daughter":
      return -25;
    case "imperial_clerk":
    case "wind_keeper":
      return -20;
    case "star_reader":
      return 20;
    case "uncrowned_emperor":
      return 30;
    case "dragon_debtor":
      return 100;
    default:
      return 0;
  }
}

// =====================================================================
// [HORIZON 07] Captain Origins: who a captain is before the voyage begins.
//
// Every origin is a starting loadout plus one lasting rule. The choice is
// made in the lobby and saved on GameState, and this module applies the
// loadout once, as the voyage sets sail, so the rules that read state.origin
// during play can trust that the start it describes is really aboard.
//
// The lasting rules themselves live at the points they change, each reading
// state.origin directly: the boon reroll price in ./boons, the Loom threshold
// in ./core, ship upgrades and draft width in ./boons, the raid roll in
// ./pirates, rumors in ./orders, demands in ./horizon, and odds and temple
// rites in the Tiding and Temple helpers. Keeping those reads beside the
// numbers they touch means a rule can never be applied by one screen and
// missed by the engine that charges for it.
// =====================================================================
import {
  MODULES,
  originById,
  originUnlocked,
  type OriginId,
} from "../constants";
import type { GameState } from "../types";
import { equipModule } from "./boons";

// How many Jade Curios the Pilgrim is offered at the very start.
export const PILGRIM_CURIO_CHOICES = 2;

// Deals the Pilgrim's opening offer from the voyage's own curio deck. Like
// the Assessment offers, every curio in the offer leaves the deck whichever
// is chosen, so the voyage never sees one twice.
function dealPilgrimCurios(state: GameState, logs: string[]) {
  const offer: string[] = [];
  const rest: string[] = [];
  for (const id of state.curioDeck) {
    if (state.curios.includes(id)) continue;
    if (offer.length < PILGRIM_CURIO_CHOICES) offer.push(id);
    else rest.push(id);
  }
  state.curioDeck = rest;
  if (offer.length === 0) return;
  state.curioChoices = offer;
  state.originCurioDraft = true;
  state.phase = "curio_draft";
  logs.push(
    "🏺 The Pilgrim's road begins with jade: choose one of two curios to carry from the first day.",
  );
}

// Applies the chosen origin's loadout exactly once. beginVoyage calls this on
// every Horizon Voyage; a classic voyage never reaches it, and every origin
// rule below is also guarded on mode for the same reason.
export function applyOrigin(state: GameState, logs: string[]): void {
  if (state.mode !== "horizon" || state.originApplied) return;
  let id: OriginId = state.origin ?? "free_trader";
  // A save that names an origin the captain's Renown has not unlocked (a
  // doctored save, or a legacy refetch that moved backward) falls back to the
  // one origin that changes nothing, rather than granting the loadout.
  // [HORIZON 10] A Daily Voyage is the one exception: the day itself bestows
  // the origin, so every captain sails the voyage the card promised even if
  // their Renown has not opened that origin yet.
  if (!state.dailyKey && !originUnlocked(id, state.renownLevel)) {
    logs.push(
      "⚓ That origin is still locked. You sail as the Free Trader this voyage.",
    );
    id = "free_trader";
  }
  state.origin = id;
  state.originApplied = true;
  const origin = originById(id);
  logs.push(`⚓ Captain Origin: ${origin.icon} ${origin.name}. ${origin.rule}`);

  switch (id) {
    case "free_trader":
      break;
    case "silk_heiress": {
      state.money -= 30;
      state.inventory["Silk"] = (state.inventory["Silk"] ?? 0) + 6;
      state.workers.master.push({
        task: null,
        progress: 0,
        producedCount: 0,
        isSkilled: true,
      });
      logs.push(
        "🧵 A skilled Master Weaver joins, 6 Silk fill the hold, and 30 Gold is spent on your name.",
      );
      break;
    }
    case "shipwrights_daughter": {
      state.money -= 25;
      state.shipLevel = 1;
      logs.push(
        "🛠️ The yard remembers its own: you start at ship level 1, 25 Gold lighter.",
      );
      break;
    }
    case "smuggler": {
      state.shipLevel = 1;
      const hold = MODULES.find((m) => m.id === "smugglers_hold");
      if (hold) equipModule(state, hold, null, logs);
      // equipModule needs a free slot, which ship level 1 above just gave it.
      // If a damaged save somehow had no hold, the rule still stands.
      break;
    }
    case "imperial_clerk":
      state.money -= 20;
      logs.push("📜 A clerk's purse is a light purse: 20 Gold less to start.");
      break;
    case "pilgrim":
      state.money -= 30;
      logs.push("🏺 30 Gold goes to the temple before the first tide.");
      dealPilgrimCurios(state, logs);
      break;
  }
}

// The starting Gold a selected origin will actually leave a captain with,
// before Renown's own bonus is counted. The Welcome screen and the Sail
// Alone dialog read this so the card they show matches the purse the
// voyage opens with. Only ever shown for a Horizon Voyage, since a classic
// one never offers an origin at all.
export function originGoldDelta(id: OriginId): number {
  switch (id) {
    case "silk_heiress":
    case "pilgrim":
      return -30;
    case "shipwrights_daughter":
      return -25;
    case "imperial_clerk":
      return -20;
    default:
      return 0;
  }
}

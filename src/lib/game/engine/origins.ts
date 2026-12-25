// =====================================================================
// [HORIZON 07] Captain Origins: who a captain is before the voyage begins.
//
// Every origin is a starting loadout plus one lasting rule. The choice is
// made in the lobby and saved on GameState, and this module applies the
// loadout once, as the voyage sets sail, so the rules that read state.origin
// during play can trust that the start it describes is really aboard.
//
// The lasting rules themselves live at the points they change, each asking
// hasOrigin in ./core: the boon reroll price and lingering winds in ./boons,
// the Loom threshold and Edicts in ./core, ship upgrades and draft width in
// ./boons, the raid roll in ./pirates, rumors and order pay in ./orders, and
// routes, demands, Burdens, curio trays and temple rites in ./horizon. Odds
// are read by the Tiding helpers. Keeping those reads beside the
// numbers they touch means a rule can never be applied by one screen and
// missed by the engine that charges for it.
// =====================================================================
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
import { DRAGON_KING_TOLL, offerTerms } from "./horizon";
import { createRng, shuffle } from "../rng";
import { curioUnlockLevel } from "../almanac";

// How many Jade Curios the Pilgrim is offered at the very start.
export const PILGRIM_CURIO_CHOICES = 2;
// How many the Fallen Prince carries out of the palace.
export const PRINCE_CURIOS = 4;

// Deals the Pilgrim's opening offer from the voyage's own curio deck. Like
// the Assessment offers, every curio in the offer leaves the deck whichever
// is chosen, so the voyage never sees one twice.
function dealPilgrimCurios(state: GameState, logs: LogLine[]) {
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
  logs.push({ key: "origin.pilgrimCurios" });
}

// The Prince's four come off the top of the voyage's own curio deck. That
// deck opens with Renown, so on a Daily Voyage, where everyone must start
// alike, they are drawn from the curios open to every captain instead.
function heirlooms(state: GameState, ctx?: GameContext): string[] {
  const deck = state.curioDeck.filter((c) => !state.curios.includes(c));
  if (!state.dailyKey) return deck.slice(0, PRINCE_CURIOS);
  const rng = createRng(
    `${ctx?.seedBase ?? state.seedBase}:V${state.voyageEpoch}:heirlooms`,
  );
  const open = CURIOS.map((c) => c.id).filter(
    (c) => deck.includes(c) && curioUnlockLevel(c) === 1,
  );
  return shuffle(rng, open).slice(0, PRINCE_CURIOS);
}

// Applies the chosen origin's loadout exactly once. beginVoyage calls this on
// every Horizon Voyage; a classic voyage never reaches it, and every origin
// rule below is also guarded on mode for the same reason.
export function applyOrigin(
  state: GameState,
  logs: LogLine[],
  ctx?: GameContext,
): void {
  if (state.mode !== "horizon" || state.originApplied) return;
  let id: OriginId = state.origin ?? "free_trader";
  // A save that names an origin the captain's Renown has not unlocked (a
  // doctored save, or a legacy refetch that moved backward) falls back to the
  // one origin that changes nothing, rather than granting the loadout.
  // [HORIZON 10] A Daily Voyage is the one exception: the day itself bestows
  // the origin, so every captain sails the voyage the card promised even if
  // their Renown has not opened that origin yet.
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
      // equipModule needs a free slot, which ship level 1 above just gave it.
      // If a damaged save somehow had no hold, the rule still stands.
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

// What an origin adds to or takes from the starting Gold. applyOrigin charges
// it, and the Welcome screen and the Sail Alone dialog preview it, so the card
// always matches the purse the voyage opens with.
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

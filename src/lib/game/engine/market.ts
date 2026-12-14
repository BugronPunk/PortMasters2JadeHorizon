// =====================================================================
// Phase 1, the port market: what a captain may buy this round, what it
// costs them, and the deterministic draw that decides the board.
//
// The generators here are the reason this file matters. They run on a
// seeded RNG (see ../rng) keyed to the captain, the room and the voyage
// epoch, so every captain gets their own market that is reproducible
// across a reload but different from everyone else's. That only holds
// while the draw depends on nothing but the seed and the charter, which
// is why the pools are passed in as an argument rather than read from
// mutable state, and why genMixedOrder is deliberately a pure function of
// the RNG alone.
//
// genRawOrder, genProductOrder and genMixedOrder are exported rather than
// private because Phase 2 (./orders) draws the trade board with the same
// generators. They were file private before the split purely because
// everything lived in one file.
// =====================================================================
import {
  COMMODITIES,
  ICONS,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  PRODUCT_PRICES,
  RECIPES,
  RESOURCE_WEIGHTS,
} from "../constants";
import {
  charterOpensOn,
  horizonLegFor,
  marketCountsFor,
  unlockedTierFor,
} from "../difficulty";
import {
  unlockedPorts,
  unlockedProducts,
  unlockedResourceDraw,
  unlockedResources,
} from "../pools";
import { createRng, pick, randInt, type Rng } from "../rng";
import type { GameContext, GameState, OrderCard, ResourceCard } from "../types";
import { computeHarborPulse } from "../harborPulse";
import {
  activeEdict,
  addOwnedAmount,
  fleetEdictScale,
  fleetExtraCargoLots,
  fleetSkipPurchase,
  sailingTogether,
  streamRng,
} from "./core";
import { activeChartTrait, MARKET_DAY_EXTRA_LOTS } from "./horizon";
import { getCardFinalCost } from "./pricing";

// [ONLINE] These run on the seeded RNG handed to them, so a captain's board
// rebuilds identically from the same seed.
// quantityOverride is only ever set by callBrokersFavor, letting a captain
// choose exactly how much of a filtered good the guaranteed order asks for
// instead of leaving it to the usual randInt roll below.
// What the market may draw from this round: whatever the room's tier has
// unlocked by now (see ./pools). Passed in rather than read from module scope
// so these generators stay pure functions of (rng, pools) and a captain's
// seeded draw depends only on the seed and the charter, never on mutable state.
export type MarketPools = {
  resources: string[];
  products: string[];
  ports: string[];
  draw: { items: string[]; probs: number[] };
};

// The state itself is the voyage key here (see VoyageKey in ../difficulty),
// so a Horizon Voyage draws from the tiers its legs have opened through the
// same call a classic voyage uses for its charters.
export function poolsFor(state: GameState): MarketPools {
  const { currentRound } = state;
  return {
    resources: unlockedResources(state, currentRound),
    products: unlockedProducts(state, currentRound),
    ports: unlockedPorts(state, currentRound),
    draw: unlockedResourceDraw(state, currentRound),
  };
}

// Deals one port per card from shuffled decks of the open ports. Every port
// comes round once before any repeats, so a board shows a name twice only once
// it holds more cards than there are open ports. Drawn from the board's own
// seeded stream, so a reload rebuilds the same board.
export function dealPorts(
  rng: Rng,
  ports: readonly string[],
  count: number,
): string[] {
  const dealt: string[] = [];
  while (dealt.length < count) {
    const deck = [...ports];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = randInt(rng, 0, i);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    dealt.push(...deck);
  }
  return dealt.slice(0, count);
}

export function genRawOrder(
  rng: Rng,
  pools: MarketPools,
  filter: string | null = null,
  quantityOverride?: number,
  dealtPort: string | null = null,
): Omit<OrderCard, "id"> {
  const num = randInt(rng, 1, 3);
  const resources: { type: string; required: number }[] = [];
  const available = [...pools.resources];
  const port = dealtPort ?? pick(rng, pools.ports);
  let total = 0;
  if (pools.resources.includes(filter ?? "")) {
    const req = quantityOverride ?? randInt(rng, 2, 5);
    total += req;
    resources.push({ type: filter as string, required: req });
  } else {
    for (let i = 0; i < num; i++) {
      if (!available.length) break;
      const r = pick(rng, available);
      available.splice(available.indexOf(r), 1);
      const req = randInt(rng, 2, 5);
      total += req;
      resources.push({ type: r, required: req });
    }
  }
  const base = resources.reduce((s, r) => s + r.required * 5, 0);
  return {
    demandPort: port,
    resources,
    reward: base + randInt(rng, 10, 25),
    totalItems: total,
    isProductOrder: false,
  };
}

export function genProductOrder(
  rng: Rng,
  pools: MarketPools,
  filter: string | null = null,
  quantityOverride?: number,
  dealtPort: string | null = null,
): Omit<OrderCard, "id"> {
  const product =
    filter && pools.products.includes(filter)
      ? filter
      : pick(rng, pools.products);
  const req = quantityOverride ?? randInt(rng, 1, 3);
  const port = dealtPort ?? pick(rng, pools.ports);
  const basePrice = randInt(
    rng,
    PRODUCT_PRICES[product][0],
    PRODUCT_PRICES[product][1],
  );
  return {
    demandPort: port,
    resources: [{ type: product, required: req }],
    reward: basePrice * req,
    totalItems: req,
    isProductOrder: true,
  };
}

// Deliberately a pure function of rng only. It used to also take `state`
// so it could fold a captain's own revealed Broker's Whisper intel
// straight into whichever order slot it was generating at the time, which
// meant the number of rng() calls this consumed depended on
// that captain's own purchase history. orderRng below is a fixed
// deterministic stream (seeded per captain and per voyage, see the file
// header), so letting the draw depend on mutable intel state made a
// captain's own orders unreproducible: regenerating the draw after a
// reload, with different intel state, silently shifted every order after
// the one the intel touched. See startPhase2 for where the intel guarantee
// happens now: entirely after, and independent of, this draw.
export function genMixedOrder(
  rng: Rng,
  pools: MarketPools,
  dealtPort: string | null = null,
): Omit<OrderCard, "id"> {
  return rng() < 0.5
    ? genRawOrder(rng, pools, null, undefined, dealtPort)
    : genProductOrder(rng, pools, null, undefined, dealtPort);
}

function genProductPurchaseCard(
  rng: Rng,
  pools: MarketPools,
  portOverride: string | null = null,
  dealtPort: string | null = null,
): Omit<ResourceCard, "id"> {
  const product = pick(rng, pools.products);
  const qty = randInt(rng, 1, 2);
  const port = portOverride ?? dealtPort ?? pick(rng, pools.ports);
  const recipe = RECIPES[product];
  let matCost = 0;
  const details: string[] = [];
  for (const [m, a] of Object.entries(recipe.materials)) {
    const avg = (COMMODITIES[m].basePrice[0] + COMMODITIES[m].basePrice[1]) / 2;
    matCost += avg * a;
    details.push(`${m}×${a}`);
  }
  const markup = 1.4 + rng() * 0.4;
  let unitPrice = Math.floor(matCost * markup);
  const [min, max] = PRODUCT_PRICES[product];
  unitPrice = Math.max(min, Math.min(unitPrice, max));
  return {
    port,
    resources: [
      {
        type: product,
        quantity: qty,
        price: unitPrice,
        materialCost: matCost,
        materialDetails: details.join(" + "),
      },
    ],
    totalCost: unitPrice * qty,
    isProductCard: true,
  };
}

// A port that buys a good sells it a Gold under base price. The purchase
// screen reads the same rule for its "Cheaper here" tag, so the tag and the
// price cannot disagree.
export function portCheapens(port: string, good: string): boolean {
  return COMMODITIES[good]?.ports.includes(port) ?? false;
}

// [MANIFEST 01: The Harbor Pulse] pulse holds a per resource multiplier for
// this round, e.g. { Silk: 0.08 } meaning Silk runs 8% pricier this round
// because the room leaned into it last round. Optional and defaulted to an
// empty object so every existing call site (and every test of the
// preserved verbatim economy) keeps producing identical prices when no
// pulse is in play, which is always true on round 1.
// [HORIZON 02] portOverride is the round's port of call. When set, every
// card is held at that port (so its own goods carry the home port price) and
// the draw leans toward the goods that port is known for, at double weight;
// everything else still appears, so no port is a dead end. With no port of
// call (every classic voyage) the goods draw is what it always was, and each
// card's port comes from the board's deal (see startPhase1) instead.
function genResourceCard(
  rng: Rng,
  pools: MarketPools,
  pulse: Record<string, number> = {},
  portOverride: string | null = null,
  dealtPort: string | null = null,
): Omit<ResourceCard, "id"> {
  if (rng() < 0.3)
    return genProductPurchaseCard(rng, pools, portOverride, dealtPort);
  const num = randInt(rng, 1, 3);
  const resources: { type: string; quantity: number; price: number }[] = [];
  const available = [...pools.draw.items];
  let probs = [...pools.draw.probs];
  if (portOverride) {
    probs = available.map(
      (item, i) =>
        probs[i] * (COMMODITIES[item].ports.includes(portOverride) ? 2 : 1),
    );
    const total = probs.reduce((s, p) => s + p, 0);
    if (total > 0) probs = probs.map((p) => p / total);
  }
  const port = portOverride ?? dealtPort ?? pick(rng, pools.ports);
  for (let i = 0; i < num; i++) {
    if (!available.length) break;
    let r = rng(),
      acc = 0,
      chosen = available[0];
    for (let j = 0; j < available.length; j++) {
      acc += probs[j];
      if (r <= acc) {
        chosen = available[j];
        break;
      }
    }
    const idx = available.indexOf(chosen);
    available.splice(idx, 1);
    probs.splice(idx, 1);
    const qty = randInt(rng, 1, 3);
    const [min, max] = COMMODITIES[chosen].basePrice;
    const base = randInt(rng, min, max);
    let price = portCheapens(port, chosen) ? base - 1 : base + 1;
    const nudge = pulse[chosen];
    if (nudge) price = Math.max(1, Math.round(price * (1 + nudge)));
    resources.push({ type: chosen, quantity: qty, price });
  }
  const total = resources.reduce((s, r) => s + r.quantity * r.price, 0);
  return { port, resources, totalCost: total, isProductCard: false };
}

// [MANIFEST 01: The Harbor Pulse] What this captain bought this Phase 1,
// summed by raw good only, the same goods genResourceCard prices. Finished product purchase cards (genProductPurchaseCard) don't
// count, the pulse is about the harbor leaning into a raw good, not about who
// bought a finished Sachet. Read once, right before completePhase1 clears
// purchasedCards/resourceCards, and relayed to the server (see
// src/lib/usePhaseSync.ts) so it can fold this captain's draw into the
// room wide tally the next round's pulse is built from.
export function tallyPurchasesByResource(
  state: GameState,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of state.purchasedCards) {
    const card = state.resourceCards.find((c) => c.id === id);
    if (!card || card.isProductCard) continue;
    for (const r of card.resources) {
      if (!(r.type in RESOURCE_WEIGHTS)) continue;
      out[r.type] = (out[r.type] || 0) + (r.quantity ?? 0);
    }
  }
  return out;
}

// [MANIFEST 01: The Harbor Pulse] Stamps the room wide pulse the server
// computed for this round onto local state, so genResourceCard picks it up
// the moment startPhase1 runs below. A plain setter kept as its own function,
// the same convention purchaseIntel/receiveLoan/etc already follow, so the
// client's phase advance handler can call it through the same act() dispatch
// as every other socket driven state change.
export function applyHarborPulse(
  state: GameState,
  pulse: Record<string, number>,
) {
  state.harborPulse = pulse;
}

// [MANIFEST 03: Tidewatch Alerts] Applied on every client in the room the
// instant the server confirms the combined Reputation threshold was crossed
// (see the game:status handler in src/server/realtime.ts). A one direction
// flip: nothing in this codebase ever sets tidewatchSurge back to false
// mid voyage, and a fresh voyage already resets it through
// createInitialGameState. Logged once here, at the moment it happens,
// rather than every round afterward in startPhase1.
export function applyTidewatchSurge(state: GameState, logs: string[]) {
  if (state.tidewatchSurge) return;
  state.tidewatchSurge = true;
  logs.push(
    `🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins the Port Purchase board, every round, for the rest of this voyage.`,
  );
}

export function purchaseCard(state: GameState, cardId: number, logs: string[]) {
  const card = state.resourceCards.find((c) => c.id === cardId);
  if (!card) return;
  if (state.purchasedCards.includes(card.id)) return;
  const cost = getCardFinalCost(state, card);
  if (state.money < cost) {
    logs.push(
      `❌ Insufficient funds! Need ${cost} Gold, Have ${state.money} Gold`,
    );
    return;
  }
  state.money -= cost;
  state.roundCosts += cost;
  state.materialCosts += cost;
  // Routed through addOwnedAmount rather than writing state.inventory
  // directly. This was the one unguarded `+=` in the engine, so buying a good
  // whose key the hold did not yet carry evaluated `undefined + n` and stored
  // NaN, losing the cargo and the Gold that paid for it. Every mutation now
  // goes through the one defensive helper.
  for (const r of card.resources)
    addOwnedAmount(state, r.type, r.quantity ?? 0);
  state.purchasedCards.push(card.id);
  state.purchaseCount++;
  if (card.isProductCard) {
    const r = card.resources[0];
    logs.push(
      `🛒 Bought Product at ${card.port}: ${ICONS[r.type]}${r.type}×${r.quantity} (@${r.price} Gold/item, Mat Cost ${r.materialCost} Gold), Total ${cost} Gold`,
    );
    logs.push("   💡 Tip: VAT applies when selling finished products");
  } else {
    const txt = card.resources
      .map(
        (r) => `${ICONS[r.type]}${r.type}×${r.quantity}(${r.price} Gold/item)`,
      )
      .join(" + ");
    logs.push(`🛒 Bought at ${card.port}: ${txt}, Total ${cost} Gold`);
    // Worded for any source: a module (Smuggler's Hold, Kiln Cellar, Foreign
    // Quarter Pass) cuts the price just as often as a boon does.
    if (cost < card.totalCost)
      logs.push(`   ✨ Discount applied! Saved ${card.totalCost - cost} Gold`);
  }
  logs.push(
    `📊 Purchased ${state.purchaseCount} cargo batch${state.purchaseCount === 1 ? "" : "es"}`,
  );
}

export function startPhase1(
  state: GameState,
  ctx: GameContext,
  logs: string[],
) {
  state.phase = 1;
  state.purchaseCount = 0;
  state.purchasedCards = [];
  state.phase2DemandTags = [];
  state.rumorsThisRound = 0;
  // [ONLINE] Deterministic intel pool per captain, voyage and round.
  const intelRng = createRng(
    `${ctx.seedBase}:V${state.voyageEpoch}:R${state.currentRound}:intel`,
  );
  const marketPools = poolsFor(state);
  const allItems = [...marketPools.resources, ...marketPools.products];
  for (let i = 0; i < 5; i++) {
    let t = pick(intelRng, allItems as readonly string[]);
    if (!state.phase2DemandTags.includes(t)) state.phase2DemandTags.push(t);
  }
  state.revealedIntel = [];
  // Farsight hands over its rumors here rather than at boon selection, since
  // the demand pool above is what they are drawn from and it has only just
  // been rolled. Free in every sense: no fee, and it does not consume the
  // captain's paid Broker's Whisper for the round.
  const freeIntel = state.modifierFlags.free_intel ?? 0;
  // [HORIZON 10] Seeded like the paid rumors, so a Farsight rumor reproduces
  // exactly on a reload and the Daily Voyage draws the same one for everyone.
  const farsightRng = streamRng(state, "farsight");
  for (let i = 0; i < freeIntel; i++) {
    if (!state.phase2DemandTags.length) break;
    const idx = Math.floor(farsightRng() * state.phase2DemandTags.length);
    const item = state.phase2DemandTags.splice(idx, 1)[0];
    const openPorts = unlockedPorts(state, state.currentRound);
    const port = openPorts[Math.floor(farsightRng() * openPorts.length)];
    state.revealedIntel.push({ item, port });
    logs.push(
      `🔮 Farsight: 'Word from ${port}: High demand for ${item}!' (free)`,
    );
  }
  logs.push(`\n⚓=== Round ${state.currentRound} · Phase 1: Port Purchase ===`);
  logs.push(`💰 Current Funds: ${state.money} Gold`);
  // [ONLINE] Deterministic port market per captain, voyage and round.
  const marketRng = createRng(
    `${ctx.seedBase}:V${state.voyageEpoch}:R${state.currentRound}:market`,
  );
  state.resourceCards = [];
  // [DIFFICULTY] Card count comes from the room's tier and the current round
  // (see marketCountsFor): flat for Fair Winds, widening on the harder tiers.
  const tierPurchaseCount = marketCountsFor(state, state.currentRound).purchase;
  // Announce the charter the moment it opens, so the market getting busier
  // reads as an event rather than an unexplained jump in card count. Fair
  // Winds schedules none, so this never fires on the entry tier. Based on
  // the tier's own count, not the Tidewatch bonus below, so the charter
  // banner never takes credit for a card the room itself earned.
  if (charterOpensOn(state, state.currentRound)) {
    if (state.mode === "horizon") {
      // [HORIZON 01] On a Horizon Voyage the new tier arrives with a new leg.
      const tier = unlockedTierFor(state, state.currentRound);
      const ports = [PORTS_TIER0, PORTS_TIER1, PORTS_TIER2][tier] ?? [];
      logs.push(
        `🧭 Leg ${horizonLegFor(state.difficulty, state.currentRound)} begins and the horizon widens: ${ports.join(" and ")} open to trade, with ${tierPurchaseCount} cargo lots and as many buyers from this round on.`,
      );
    } else {
      logs.push(
        `🗺️ The Silk Road Charter opens! The harbor grows busier: ${tierPurchaseCount} cargo lots and as many buyers from this round on.`,
      );
    }
  }
  // [MANIFEST 03: Tidewatch Alerts] Purely additive on top of whatever the
  // difficulty tier already rolls, never a substitute for it. Already
  // announced once, the moment the surge itself triggered (see
  // applyTidewatchSurge), so this stays a quiet +1 every round after that
  // rather than repeating the announcement.
  // [HORIZON 03] The Grain Inspector's edict holds back two lots, never the
  // last one. Fewer draws from the same seeded stream, so the lots that do
  // appear are the ones that would have led the board anyway.
  // [FLEET 09] Friends Everywhere halves that: one lot fewer instead of two.
  const inspected = activeEdict(state) === "grain_inspector";
  const inspectedLots = inspected
    ? Math.max(1, Math.round(2 * fleetEdictScale(state)))
    : 0;
  if (inspected)
    logs.push(
      inspectedLots === 2
        ? "🌾 The Grain Inspector's edict: two fewer cargo lots at market this round."
        : "🌾 The Grain Inspector's edict: one fewer cargo lot, halved by Friends Everywhere.",
    );
  // [HORIZON 02] Market Day adds two lots at the port that carries it.
  const chartTrait = activeChartTrait(state);
  const marketDay = chartTrait === "market_day";
  if (marketDay)
    logs.push(
      `🎪 Market Day at ${state.portOfCall}: two extra cargo lots crowd the quay.`,
    );
  // [FLEET 05] Ships sailing together in a Fleet Voyage share the quay: one
  // fewer lot each, drawn the same way as the Grain Inspector's, so the lots
  // left are the ones that would have led the board. Null outside a fleet.
  const together = sailingTogether(state);
  // [FLEET 06] The Merchantman's own lot and an Open the Market order add to
  // the quay, drawn from the same stream after the usual lots so the rest of
  // the board is unchanged. Zero outside a Fleet Voyage.
  const roleLots = fleetExtraCargoLots(state);
  // [FLEET 10] A captain the fleet's tiding named as its volunteer sits out
  // the quay this round: no lots are dealt at all. Null outside a Fleet
  // Voyage and on every other round, so the usual board is untouched.
  const skipPurchase = fleetSkipPurchase(state);
  const purchaseCount = skipPurchase
    ? 0
    : Math.max(
        1,
        tierPurchaseCount +
          (state.tidewatchSurge ? 1 : 0) -
          inspectedLots +
          (marketDay ? MARKET_DAY_EXTRA_LOTS : 0) -
          (together ? 1 : 0) +
          roleLots,
      );
  // [HORIZON 02] The port of call sets the market: every card is held there.
  const portOfCall = state.mode === "horizon" ? state.portOfCall : null;
  if (portOfCall)
    logs.push(`⚓ The market is held at ${portOfCall}, your port of call.`);
  // With no port of call, the board's ports are dealt up front, so each card
  // names a port the board has not yet shown until every open port has come round.
  const boardPorts = portOfCall
    ? null
    : dealPorts(marketRng, marketPools.ports, purchaseCount);
  for (let i = 0; i < purchaseCount; i++) {
    state.resourceCards.push({
      id: i,
      ...genResourceCard(
        marketRng,
        marketPools,
        state.harborPulse,
        portOfCall,
        boardPorts?.[i] ?? null,
      ),
    });
  }
}

export function completePhase1(state: GameState, logs: string[]) {
  if (state.purchaseCount === 0)
    logs.push(
      fleetSkipPurchase(state)
        ? "⏭️ Port Purchase skipped: this ship volunteered for the fleet's tiding"
        : "⏭️ Port Purchase skipped",
    );
  else
    logs.push(
      `✅ Port Purchase ended, bought ${state.purchaseCount} batch${state.purchaseCount === 1 ? "" : "es"}`,
    );
  // [HORIZON 01 / MANIFEST 01] A solo room files no ready votes, so the
  // server's maybeAdvance never runs for it and can never hand back the
  // Harbor Pulse it builds at the top of a multiplayer round. The pulse is
  // meant to keep reacting to this captain's own buying, so it is computed
  // here instead, at the one moment the tally still exists: the end of
  // Phase 1. The next startPhase1 reads it exactly when a multiplayer room
  // would have received the room wide figure.
  if (state.solo) {
    state.harborPulse = computeHarborPulse(
      tallyPurchasesByResource(state),
      unlockedResources(state, state.currentRound),
    );
  }
  // [HORIZON 01] Nobody to barter with on a solo voyage, so the window is
  // skipped. The server's checkpoint already accepts any later phase a client
  // reports, so moving straight to worker_mgmt needs no protocol change.
  state.phase = state.solo ? "worker_mgmt" : "barter";
}

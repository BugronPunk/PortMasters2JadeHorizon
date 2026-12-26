import type { LogLine } from "../logEntry";
import {
  COMMODITIES,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  PRODUCT_PRICES,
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
import {
  createRng,
  pick,
  randInt,
  shuffle,
  weightedPick,
  type Rng,
} from "../rng";
import type { GameContext, GameState, OrderCard, ResourceCard } from "../types";
import { computeHarborPulse } from "../harborPulse";
import {
  activeEdict,
  addOwnedAmount,
  canPay,
  fleetEdictScale,
  fleetExtraCargoLots,
  fleetSkipPurchase,
  sailingTogether,
  streamRng,
} from "./core";
import { activeChartTrait, MARKET_DAY_EXTRA_LOTS } from "./horizon";
import {
  getCardFinalCost,
  portCheapens,
  productPurchasePrice,
  rawPurchasePrice,
} from "./pricing";

export { portCheapens };

type MarketPools = {
  resources: string[];
  products: string[];
  ports: string[];
  draw: { items: string[]; probs: number[] };
};

export function poolsFor(state: GameState): MarketPools {
  const { currentRound } = state;
  return {
    resources: unlockedResources(state, currentRound),
    products: unlockedProducts(state, currentRound),
    ports: unlockedPorts(state, currentRound),
    draw: unlockedResourceDraw(state, currentRound),
  };
}

// Exhaust one shuffled deck before repeating a port.
export function dealPorts(
  rng: Rng,
  ports: readonly string[],
  count: number,
): string[] {
  const dealt: string[] = [];
  while (dealt.length < count) dealt.push(...shuffle(rng, ports));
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
  if (filter && pools.resources.includes(filter)) {
    const req = quantityOverride ?? randInt(rng, 2, 5);
    total += req;
    resources.push({ type: filter, required: req });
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
  const base = total * 5;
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

// Keep rumor guarantees on a separate stream so buying intel never changes the draw.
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
  const { price: unitPrice, materialCost } = productPurchasePrice(
    product,
    rng(),
  );
  return {
    port,
    resources: [
      {
        type: product,
        quantity: qty,
        price: unitPrice,
        materialCost,
      },
    ],
    totalCost: unitPrice * qty,
    isProductCard: true,
  };
}

// A Horizon port doubles the draw weight of local goods.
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
  const available: [string, number][] = pools.draw.items.map((item, i) => [
    item,
    pools.draw.probs[i] *
      (portOverride && portCheapens(portOverride, item) ? 2 : 1),
  ]);
  const port = portOverride ?? dealtPort ?? pick(rng, pools.ports);
  for (let i = 0; i < num; i++) {
    if (!available.length) break;
    // Draw against the remaining weight each time. Otherwise the missing
    // share after removing a good falls to the first item on the list.
    const chosen = weightedPick(rng, available);
    const idx = available.findIndex(([item]) => item === chosen);
    available.splice(idx, 1);
    const qty = randInt(rng, 1, 3);
    const [min, max] = COMMODITIES[chosen].basePrice;
    const base = randInt(rng, min, max);
    const price = rawPurchasePrice(
      base,
      portCheapens(port, chosen),
      pulse[chosen],
    );
    resources.push({ type: chosen, quantity: qty, price });
  }
  const total = resources.reduce((s, r) => s + r.quantity * r.price, 0);
  return { port, resources, totalCost: total, isProductCard: false };
}

// Only raw goods contribute to Harbor Pulse.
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

function savePulseReport(state: GameState) {
  state.pulseReport = {
    round: state.currentRound,
    tally: tallyPurchasesByResource(state),
  };
}

export function applyHarborPulse(
  state: GameState,
  pulse: Record<string, number>,
) {
  state.harborPulse = pulse;
}

export function applyTidewatchSurge(state: GameState, logs: LogLine[]) {
  if (state.tidewatchSurge) return;
  state.tidewatchSurge = true;
  logs.push({ key: "market.tidewatch" });
}

export function purchaseCard(
  state: GameState,
  cardId: number,
  logs: LogLine[],
) {
  // A Fleet Tiding can reach a reconnecting captain after the board was
  // dealt. Recheck at payment, including for lots already in the basket.
  if (state.phase !== 1 || state.gameOver || fleetSkipPurchase(state)) return;
  const card = state.resourceCards.find((c) => c.id === cardId);
  if (!card) return;
  if (state.purchasedCards.includes(card.id)) return;
  const cost = getCardFinalCost(state, card);
  if (!canPay(state, cost)) {
    logs.push({
      key: "market.cantAfford",
      params: { need: cost, have: state.money },
    });
    return;
  }
  state.money -= cost;
  state.roundCosts += cost;
  state.materialCosts += cost;
  for (const r of card.resources)
    addOwnedAmount(state, r.type, r.quantity ?? 0);
  state.purchasedCards.push(card.id);
  state.purchaseCount++;
  // A captain can pay, then leave before the room advances. Keep the
  // cumulative tally in the same save as the debit, including free lots.
  if (!state.solo && !card.isProductCard) savePulseReport(state);
  if (card.isProductCard) {
    const r = card.resources[0];
    logs.push({
      key: "market.boughtProduct",
      params: {
        port: card.port,
        good: r.type,
        n: r.quantity!,
        price: r.price!,
        materials: r.materialCost!,
        total: cost,
      },
    });
  } else {
    const lots = card.resources.map((r) => ({
      type: r.type,
      n: r.quantity!,
      price: r.price!,
    }));
    logs.push({
      key: "market.bought",
      params: { port: card.port, lots, total: cost },
    });
  }
  if (cost < card.totalCost)
    logs.push({
      key: "market.saved",
      params: { gold: card.totalCost - cost },
    });
  if (card.isProductCard) logs.push({ key: "market.vatTip" });
  logs.push({ key: "market.batches", params: { n: state.purchaseCount } });
}

export function startPhase1(
  state: GameState,
  ctx: GameContext,
  logs: LogLine[],
) {
  state.phase = 1;
  delete state.pulseReport;
  state.purchaseCount = 0;
  state.purchasedCards = [];
  state.phase2DemandTags = [];
  state.rumorsThisRound = 0;
  const intelRng = createRng(
    `${ctx.seedBase}:V${state.voyageEpoch}:R${state.currentRound}:intel`,
  );
  const marketPools = poolsFor(state);
  const allItems = [...marketPools.resources, ...marketPools.products];
  for (let i = 0; i < 5; i++) {
    const t = pick(intelRng, allItems as readonly string[]);
    if (!state.phase2DemandTags.includes(t)) state.phase2DemandTags.push(t);
  }
  state.revealedIntel = [];
  // Farsight neither risks a leak nor uses the Celadon Lantern.
  const freeIntel = state.modifierFlags.free_intel ?? 0;
  const farsightRng = streamRng(state, "farsight");
  for (let i = 0; i < freeIntel; i++) {
    if (!state.phase2DemandTags.length) break;
    const idx = Math.floor(farsightRng() * state.phase2DemandTags.length);
    const item = state.phase2DemandTags.splice(idx, 1)[0];
    const openPorts = unlockedPorts(state, state.currentRound);
    const port = openPorts[Math.floor(farsightRng() * openPorts.length)];
    state.revealedIntel.push({ item, port });
    logs.push({ key: "market.farsight", params: { port, good: item } });
  }
  logs.push({ key: "market.header", params: { round: state.currentRound } });
  logs.push({ key: "market.funds", params: { gold: state.money } });
  const marketRng = createRng(
    `${ctx.seedBase}:V${state.voyageEpoch}:R${state.currentRound}:market`,
  );
  state.resourceCards = [];
  const tierPurchaseCount = marketCountsFor(state, state.currentRound).purchase;
  if (charterOpensOn(state, state.currentRound)) {
    if (state.mode === "horizon") {
      const tier = unlockedTierFor(state, state.currentRound);
      const ports = [PORTS_TIER0, PORTS_TIER1, PORTS_TIER2][tier] ?? [];
      logs.push({
        key: "market.horizonWidens",
        params: {
          leg: horizonLegFor(state.difficulty, state.currentRound),
          ports: [...ports],
          lots: tierPurchaseCount,
        },
      });
    } else {
      logs.push({ key: "market.charter", params: { lots: tierPurchaseCount } });
    }
  }
  const inspected = activeEdict(state) === "grain_inspector";
  const inspectedLots = inspected
    ? Math.max(1, Math.round(2 * fleetEdictScale(state)))
    : 0;
  if (inspected)
    logs.push({
      key: inspectedLots === 2 ? "market.inspectorTwo" : "market.inspectorOne",
    });
  const chartTrait = activeChartTrait(state);
  const marketDay = chartTrait === "market_day";
  if (marketDay)
    logs.push({ key: "market.marketDay", params: { port: state.portOfCall! } });
  const together = sailingTogether(state);
  const roleLots = fleetExtraCargoLots(state);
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
  const portOfCall = state.mode === "horizon" ? state.portOfCall : null;
  if (portOfCall)
    logs.push({ key: "market.heldAt", params: { port: portOfCall } });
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

export function completePhase1(state: GameState, logs: LogLine[]) {
  if (state.phase !== 1) return;
  if (state.purchaseCount === 0)
    logs.push({
      key: fleetSkipPurchase(state)
        ? "market.skippedForFleet"
        : "market.skipped",
    });
  else logs.push({ key: "market.ended", params: { n: state.purchaseCount } });
  // Solo computes the Pulse locally. Save an empty report for skipped
  // markets and recover any purchases made before saves included a tally.
  if (state.solo) {
    state.harborPulse = computeHarborPulse(
      tallyPurchasesByResource(state),
      unlockedResources(state, state.currentRound),
    );
  } else if (state.pulseReport?.round !== state.currentRound) {
    savePulseReport(state);
  }
  state.phase = state.solo ? "worker_mgmt" : "barter";
}

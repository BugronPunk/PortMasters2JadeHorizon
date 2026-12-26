import type { LogLine } from "../logEntry";
import {
  BROKERS_FAVOR_UNLOCK_LEVEL,
  PRODUCTS,
  PRODUCTS_TIER1,
  PRODUCTS_TIER2,
  RESOURCES,
  RESOURCES_TIER1,
  WORD_ON_THE_DOCKS_REWARD,
  WORD_ON_THE_DOCKS_THRESHOLD,
} from "../constants";
import {
  MANDATE_TEMPLATES,
  difficultyConfig,
  mandateIndexFor,
  marketCountsFor,
} from "../difficulty";
import { sealOrderPenalty } from "../seals";
import { unlockedPorts } from "../pools";
import { createRng, type Rng } from "../rng";
import type { AgeId } from "../ages";
import type { GameContext, GameState, OrderCard } from "../types";
import {
  activeEdict,
  canPay,
  fleetEdictScale,
  hasCurio,
  hasModule,
  hasOrigin,
  lineLit,
  streamRng,
} from "./core";
import { activeChartTrait, levyOrderFor } from "./horizon";
import {
  dealPorts,
  genMixedOrder,
  genProductOrder,
  genRawOrder,
  poolsFor,
} from "./market";
import {
  brokersFavorCommission,
  calcVAT,
  carriesSilk,
  explainTransportCost,
  type PriceBreakdown,
} from "./pricing";

const KILN_AND_FORGE_GOODS = new Set<string>(PRODUCTS_TIER1);
const BUREAU_GOODS = new Set<string>([...RESOURCES_TIER1, ...PRODUCTS_TIER1]);
const EXOTIC_GOODS = new Set<string>(PRODUCTS_TIER2);
const PATCH_ROBE_GOODS = new Set<string>(["Linen Clothes", "Cotton Clothes"]);
const LOOM_GOODS = new Set<string>(["Brocade", "Sachet"]);

// Order of operations: VAT, compounding bonuses, commission, then freight.
export type OrderQuote = {
  freight: number;
  freightBreakdown: PriceBreakdown;
  fleetSaving: number;
  vat: number;
  bonuses: { name: string; amount: number; log: LogLine }[];
  // The Broker's cut of a Broker's Favor sale, in Gold and as a share of what
  // the sale pays after VAT and bonuses. Both are 0 on every other order.
  commission: number;
  commissionPercent: number;
  payout: number;
  // Net excludes chance effects and bonus Reputation.
  net: number;
  extraReputation: number;
};

const CHICKEN_CUP_REPUTATION = 12;

// The first tied order wins. Completed orders stay on the board.
function auctionOrderId(state: GameState): number | null {
  let best: OrderCard | null = null;
  for (const order of state.customerCards)
    if (!order.isBrokerFavor && (!best || order.reward > best.reward))
      best = order;
  return best?.id ?? null;
}

export function quoteOrder(
  state: GameState,
  order: OrderCard,
  age: AgeId | null = null,
): OrderQuote {
  const hasSilk = carriesSilk(order.resources);
  const freightBreakdown = explainTransportCost(
    state,
    order.totalItems,
    hasSilk,
  );
  let freight = freightBreakdown.final;
  let reward = order.reward;
  let vat = 0;
  if (order.isProductOrder) {
    const required = order.resources[0].required!;
    vat = calcVAT(state, order.resources[0].type, reward / required) * required;
    reward -= vat;
  }
  let fleetSaving = 0;
  if (hasModule(state, "fleet_of_treasures")) {
    const exoticUnits = order.resources
      .filter((r) => EXOTIC_GOODS.has(r.type))
      .reduce((s, r) => s + (r.required ?? 0), 0);
    const discounted = Math.max(0, freight - exoticUnits * 3);
    fleetSaving = freight - discounted;
    freight = discounted;
    if (fleetSaving > 0) {
      freightBreakdown.steps.push({
        label: "Fleet of Treasures module",
        delta: -fleetSaving,
      });
      freightBreakdown.final = freight;
    }
  }
  const bonuses: OrderQuote["bonuses"] = [];
  // Compute increments separately. Multiplying by 1.15 can turn 115 into 114.
  const addBonus = (name: string, pct: number, log: LogLine) => {
    const amount = Math.floor(reward * pct);
    bonuses.push({ name, amount, log });
    reward += amount;
  };
  if (hasModule(state, "silk_monopoly") && hasSilk) {
    addBonus("Silk Road Monopoly", 0.2, { key: "bonus.silkMonopoly" });
  }
  const has = (goods: Set<string>) =>
    order.resources.some((r) => goods.has(r.type));
  if (has(KILN_AND_FORGE_GOODS) && state.modifierFlags.charter_order_bonus) {
    const pct = state.modifierFlags.charter_order_bonus;
    addBonus("Kiln and Forge Guild", pct, {
      key: "bonus.kilnGuild",
      params: { percent: Math.round(pct * 100) },
    });
  }
  if (has(BUREAU_GOODS) && hasModule(state, "bureau_token")) {
    addBonus("Maritime Bureau Token", 0.1, { key: "bonus.bureauToken" });
  }
  if (has(EXOTIC_GOODS) && state.modifierFlags.exotic_order_bonus) {
    const pct = state.modifierFlags.exotic_order_bonus;
    addBonus("Exotic Treasures", pct, {
      key: "bonus.exotic",
      params: { percent: Math.round(pct * 100) },
    });
  }
  if (
    state.modifierFlags.top_order_bonus &&
    order.id === auctionOrderId(state)
  ) {
    const pct = state.modifierFlags.top_order_bonus;
    addBonus("Moonlit Auction", pct, {
      key: "bonus.auction",
      params: { percent: Math.round(pct * 100) },
    });
  }
  if (has(KILN_AND_FORGE_GOODS) && hasCurio(state, "dragon_kiln_ember")) {
    addBonus("Dragon Kiln Ember", 0.1, { key: "bonus.dragonKiln" });
  }
  if (has(EXOTIC_GOODS) && hasCurio(state, "spice_scale")) {
    addBonus("Spice Merchant's Scale", 0.1, { key: "bonus.spiceScale" });
  }
  if (state.orderCount === 0 && hasCurio(state, "quanzhou_abacus")) {
    addBonus("Quanzhou Abacus", 0.1, { key: "bonus.abacus" });
  }
  if (has(PATCH_ROBE_GOODS) && hasCurio(state, "hundred_patch_robe")) {
    addBonus("Hundred Patch Robe", 0.25, { key: "bonus.patchRobe" });
  }
  // The Empty Gourd reads the hold as it stands, so an order already
  // delivered, or one the hold cannot fill yet, never quotes it.
  if (
    hasCurio(state, "empty_gourd") &&
    !state.completedOrders.includes(order.id) &&
    order.resources.every(
      (r) => (state.inventory[r.type] ?? 0) >= r.required!,
    ) &&
    order.resources.some((r) => (state.inventory[r.type] || 0) === r.required)
  ) {
    addBonus("Empty Gourd", 0.1, { key: "bonus.emptyGourd" });
  }
  if (has(LOOM_GOODS) && lineLit(state, "loom", 3)) {
    addBonus("Loom line", 0.15, { key: "bonus.loomLine" });
  }
  if (has(KILN_AND_FORGE_GOODS) && lineLit(state, "kiln", 3)) {
    addBonus("Kiln line", 0.15, { key: "bonus.kilnLine" });
  }
  if (has(EXOTIC_GOODS) && lineLit(state, "southern_seas", 3)) {
    addBonus("Southern Seas line", 0.15, { key: "bonus.southernLine" });
  }
  if (lineLit(state, "broker", 3) && isGuaranteedOrder(state, order.id)) {
    addBonus("Broker line", 0.15, { key: "bonus.brokerLine" });
  }
  if (activeChartTrait(state) === "pirate_waters") {
    addBonus("Pirate Waters", 0.2, { key: "bonus.pirateWaters" });
  }
  if (activeChartTrait(state) === "dry_island") {
    addBonus("Dry Island", 0.1, { key: "bonus.dryIsland" });
  }
  if (hasOrigin(state, "exiled_minister") && state.burdens.length > 0) {
    addBonus("The Exiled Minister", state.burdens.length / 10, {
      key: "bonus.exiledMinister",
      params: { percent: state.burdens.length * 10 },
    });
  }
  if (hasSilk && activeEdict(state) === "silk_censor") {
    const scale = fleetEdictScale(state);
    const amount = -Math.floor(reward * 0.2 * scale);
    bonuses.push({
      name: "The Silk Censor's Edict",
      amount,
      log: { key: scale < 1 ? "bonus.silkCensorHalved" : "bonus.silkCensor" },
    });
    reward += amount;
  }
  if (state.burdens.includes("ill_repute")) {
    const amount = -Math.floor(reward * 0.05);
    bonuses.push({
      name: "Ill Repute",
      amount,
      log: { key: "bonus.illRepute" },
    });
    reward += amount;
  }
  const sale = reward;
  const commission = order.isBrokerFavor
    ? brokersFavorCommission(sale, age)
    : 0;
  const commissionPercent =
    sale > 0 ? Math.round((commission / sale) * 100) : 0;
  reward -= commission;
  return {
    freight,
    freightBreakdown,
    fleetSaving,
    vat,
    bonuses,
    commission,
    commissionPercent,
    payout: reward,
    net: reward - freight,
    extraReputation:
      has(KILN_AND_FORGE_GOODS) && hasCurio(state, "chicken_cup")
        ? CHICKEN_CUP_REPUTATION
        : 0,
  };
}

export function completeOrder(
  state: GameState,
  orderId: number,
  logs: LogLine[],
  age: AgeId | null = null,
) {
  deliverOrder(state, orderId, age, logs);
}

// Plans apply the same debits to a copy, with no chance rolls or receipts.
export function deliverOrder(
  state: GameState,
  orderId: number,
  age: AgeId | null,
  target: "preview" | LogLine[],
): OrderQuote | undefined {
  if (
    state.phase !== 2 ||
    state.gameOver ||
    state.completedOrders.includes(orderId)
  )
    return;
  const order = state.customerCards.find((o) => o.id === orderId);
  if (!order || !order.resources.length) return;
  const seen = new Set<string>();
  for (const { type, required } of order.resources) {
    if (
      !required ||
      !Number.isSafeInteger(required) ||
      required < 1 ||
      seen.has(type)
    )
      return;
    seen.add(type);
    if ((state.inventory[type] ?? 0) < required) {
      if (target !== "preview")
        target.push({
          key: "orders.short",
          params: { good: type, n: required },
        });
      return;
    }
  }
  const quote = quoteOrder(state, order, age);
  const { payout, vat, extraReputation } = quote;
  const refunded =
    target !== "preview" &&
    quote.freight > 0 &&
    hasModule(state, "salvage_crane") &&
    streamRng(state, `order:${order.id}:salvage`)() < 0.3;
  const freight = refunded ? 0 : quote.freight;
  const audit =
    target !== "preview" &&
    hasModule(state, "tax_evasion") &&
    streamRng(state, `order:${order.id}:audit`)() < 0.15
      ? 20
      : 0;
  // An audit takes Gold only. A refund also reduces freight for tax and Reputation.
  const reputation = Math.floor(payout - freight) + extraReputation;
  for (const r of order.resources) state.inventory[r.type] -= r.required!;
  const net = payout - freight - audit;
  state.money += net;
  state.roundCosts += freight;
  state.roundRevenue += payout;
  state.vatPaid += vat;
  state.score += reputation;
  state.completedOrders.push(order.id);
  state.orderCount++;
  state.totalOrdersCompleted++;
  if (target === "preview") return quote;

  order.receipt = { payout, freight, audit, reputation };
  if (order.isProductOrder)
    target.push({ key: "orders.vat", params: { gold: vat } });
  if (quote.fleetSaving > 0)
    target.push({
      key: "orders.fleetFreight",
      params: { gold: quote.fleetSaving },
    });
  for (const bonus of quote.bonuses) target.push(bonus.log);
  if (refunded)
    target.push({ key: "orders.salvage", params: { gold: quote.freight } });
  if (audit) target.push({ key: "orders.audit" });
  if (order.isBrokerFavor) {
    target.push({
      key: "orders.commission",
      params: { percent: quote.commissionPercent, gold: quote.commission },
    });
    if (age === "broker") target.push({ key: "orders.ageBroker" });
  }
  if (extraReputation > 0)
    target.push({
      key: "curio.chickenCup",
      params: { reputation: extraReputation },
    });
  const items = order.resources.map((r) => ({ type: r.type, n: r.required! }));
  target.push(
    { key: "orders.completed", params: { port: order.demandPort, items } },
    { key: "orders.reward", params: { reward: payout, freight, profit: net } },
    { key: "orders.count", params: { n: state.orderCount } },
  );
  if (
    !state.solo &&
    state.totalOrdersCompleted === WORD_ON_THE_DOCKS_THRESHOLD
  ) {
    state._pendingDocksClaim = { total: state.totalOrdersCompleted };
  }
  return quote;
}

export function claimWordOnTheDocksReward(state: GameState, logs: LogLine[]) {
  if (state.solo || state.docksRewardClaimed) return;
  state.docksRewardClaimed = true;
  state.money += WORD_ON_THE_DOCKS_REWARD;
  logs.push({
    key: "docks.first",
    params: {
      orders: WORD_ON_THE_DOCKS_THRESHOLD,
      gold: WORD_ON_THE_DOCKS_REWARD,
    },
  });
}

// Additional orders draw an unused port while any remain.
function availableBuyerPorts(ports: string[], used: string[]): string[] {
  const remaining = ports.filter((port) => !used.includes(port));
  return remaining.length ? remaining : ports;
}

export function callBrokersFavor(
  state: GameState,
  item: string,
  qty: number,
  logs: LogLine[],
) {
  if (state.phase !== 2 || state.gameOver) return;
  if (state.renownLevel < BROKERS_FAVOR_UNLOCK_LEVEL) {
    logs.push({
      key: "broker.locked",
      params: { level: BROKERS_FAVOR_UNLOCK_LEVEL },
    });
    return;
  }
  if (state.brokersFavorUsed) {
    logs.push({ key: "broker.used" });
    return;
  }
  const isRaw = (RESOURCES as readonly string[]).includes(item);
  const isProduct = (PRODUCTS as readonly string[]).includes(item);
  if (!isRaw && !isProduct) {
    logs.push({ key: "broker.noBuyer", params: { good: item } });
    return;
  }
  const held = state.inventory[item] || 0;
  if (held <= 0) {
    logs.push({ key: "broker.noStock", params: { good: item } });
    return;
  }
  if (!Number.isInteger(qty) || qty < 1 || qty > held) {
    logs.push({ key: "broker.chooseAmount", params: { held, good: item } });
    return;
  }
  const localRng: Rng = streamRng(state, "brokerfavor");
  // The Favor sells the selected cargo, even if that good is outside this
  // round's regular draw. Keep the current ports and the normal prices.
  const pools = poolsFor(state);
  pools.ports = availableBuyerPorts(
    pools.ports,
    state.customerCards.filter((o) => !o.isMandate).map((o) => o.demandPort),
  );
  const order = isRaw
    ? genRawOrder(localRng, { ...pools, resources: [item] }, item, qty)
    : genProductOrder(localRng, { ...pools, products: [item] }, item, qty);
  const nextId =
    state.customerCards.reduce((m, c) => Math.max(m, c.id), -1) + 1;
  state.customerCards.push({ id: nextId, ...order, isBrokerFavor: true });
  state.brokersFavorUsed = true;
  const txt = order.resources.map((r) => ({ type: r.type, n: r.required! }));
  logs.push({
    key: "broker.favor",
    params: { port: order.demandPort, items: txt },
  });
}

function revealBrokerRumor(state: GameState, logs: LogLine[]): boolean {
  if (!state.phase2DemandTags.length) return false;
  // One stream per rumor, keyed by how many are already known,
  // so a reload rebuilds the same whispers and a Daily Voyage deals the same
  // word to everyone. The corruption roll below shares the stream.
  const rng = streamRng(state, `rumor:${state.revealedIntel.length}`);
  const item =
    state.phase2DemandTags[Math.floor(rng() * state.phase2DemandTags.length)];
  state.phase2DemandTags.splice(state.phase2DemandTags.indexOf(item), 1);
  const openPorts = availableBuyerPorts(
    unlockedPorts(state, state.currentRound),
    state.revealedIntel.map((tip) => tip.port),
  );
  const port = openPorts[Math.floor(rng() * openPorts.length)];
  state.revealedIntel.push({ item, port });
  logs.push({ key: "broker.whisper", params: { port, good: item } });
  // A leak increases raid odds once per round without invalidating any rumor.
  const cfg = difficultyConfig(state.difficulty);
  if (
    cfg.brokerCorruption &&
    !state.brokerTippedPirates &&
    rng() < cfg.brokerCorruptionChance
  ) {
    state.brokerTippedPirates = true;
    logs.push({
      key: "broker.corrupt",
      params: { points: Math.round(cfg.brokerCorruptionRisk * 100) },
    });
  }
  return true;
}

export function rumorUnitCost(state: GameState): number {
  if (activeChartTrait(state) === "customs_house") return 0;
  const base = hasOrigin(state, "smuggler") ? 1 : state.intelCost;
  return lineLit(state, "broker", 2) ? Math.max(0, base - 2) : base;
}

function rumorsOnOffer(state: GameState): number {
  const left = state.phase2DemandTags.length || Infinity;
  return Math.min(hasModule(state, "brokers_network") ? 2 : 1, left);
}

export function rumorQuote(state: GameState): {
  paid: number;
  free: number;
  cost: number;
} {
  const left = state.phase2DemandTags.length || Infinity;
  const unit = rumorUnitCost(state);
  const lantern = lanternRumorFree(state) ? 1 : 0;
  // The Network sells the second rumor only when the purse can pay for it.
  // Keep the first price visible even if the button is disabled.
  const offered = rumorsOnOffer(state);
  const paid =
    state.phase2DemandTags.length && !canPay(state, (offered - lantern) * unit)
      ? 1
      : offered;
  const free = Math.min(interpreterRumors(state), left - paid);
  return { paid, free, cost: (paid - lantern) * unit };
}

function interpreterRumors(state: GameState): number {
  return hasModule(state, "ocean_relay") ? 1 : 0;
}

function lanternRumorFree(state: GameState): boolean {
  return hasCurio(state, "celadon_lantern") && state.rumorsThisRound === 0;
}

export function purchaseIntel(state: GameState, logs: LogLine[]) {
  if (state.phase !== 1 || state.gameOver) return;
  if (!state.phase2DemandTags.length) {
    logs.push({ key: "broker.silent" });
    return;
  }
  const unit = rumorUnitCost(state);
  if (!canPay(state, unit) && !lanternRumorFree(state)) {
    logs.push({ key: "broker.cantAffordFirst", params: { gold: unit } });
    return;
  }
  // A partial sale can still include an Interpreter rumor.
  const offered = rumorsOnOffer(state);
  // A price of nothing has other causes too, such as the Broker line on top of
  // Broker's Network, and only the Customs House waives a fee.
  if (activeChartTrait(state) === "customs_house")
    logs.push({ key: "broker.feeWaived" });
  for (let i = 0; i < offered; i++) {
    const price = lanternRumorFree(state) ? 0 : unit;
    if (!canPay(state, price)) {
      logs.push({ key: "broker.cantAffordAnother", params: { gold: unit } });
      break;
    }
    if (!revealBrokerRumor(state, logs)) break;
    state.money -= price;
    state.rumorsThisRound = (state.rumorsThisRound ?? 0) + 1;
    if (price === 0 && unit > 0) logs.push({ key: "broker.lantern" });
  }
  for (let i = 0; i < interpreterRumors(state); i++)
    revealBrokerRumor(state, logs);
}

export function startPhase2(
  state: GameState,
  ctx: GameContext,
  logs: LogLine[],
) {
  // A repeated ready callback must never reset fills or first-order perks.
  // Checkpoints and new rounds start with an empty order board.
  if (state.gameOver || state.customerCards.length > 0) return;
  state.phase = 2;
  state.orderCount = 0;
  state.completedOrders = [];
  logs.push({ key: "trade.header", params: { round: state.currentRound } });
  const orderRng = createRng(
    `${ctx.seedBase}:V${state.voyageEpoch}:R${state.currentRound}:orders`,
  );
  const orderPools = poolsFor(state);
  const orderCount = Math.max(
    1,
    marketCountsFor(state, state.currentRound).order -
      sealOrderPenalty(state.seal),
  );
  const extraOrders = state.modifierFlags.extra_order ?? 0;
  const teahouse = hasCurio(state, "teahouse_token") ? 1 : 0;
  const boardPorts = dealPorts(
    orderRng,
    orderPools.ports,
    orderCount + extraOrders + teahouse,
  );
  state.customerCards = boardPorts.map((port, id) => ({
    id,
    ...genMixedOrder(orderRng, orderPools, port),
  }));
  for (let i = 0; i < extraOrders; i++) logs.push({ key: "trade.converge" });
  if (teahouse) logs.push({ key: "trade.teahouse" });
  // Replace one distinct slot per rumor. The badge keys off the resulting order ID.
  for (const intel of state.revealedIntel) intel.orderId = undefined;
  const guaranteedCount = Math.min(
    state.revealedIntel.length,
    state.customerCards.length,
  );
  for (let i = 0; i < guaranteedCount; i++) {
    const intel = state.revealedIntel[i];
    const card = state.customerCards[i];
    const localRng: Rng = streamRng(state, `guarantee:${i}`);
    const guaranteed = (RESOURCES as readonly string[]).includes(intel.item)
      ? genRawOrder(localRng, orderPools, intel.item)
      : genProductOrder(localRng, orderPools, intel.item);
    // If a later buyer drew this port, give it the displaced destination.
    // Never rewrite a promise already made, including one in an older save.
    const conflict = state.customerCards.find(
      (other, j) => j > i && other.demandPort === intel.port,
    );
    if (conflict) conflict.demandPort = card.demandPort;
    state.customerCards[i] = {
      id: card.id,
      ...guaranteed,
      demandPort: intel.port,
    };
    intel.orderId = card.id;
  }
  const mandateIdx = mandateIndexFor(state, state.currentRound);
  const mandate =
    mandateIdx === undefined ? undefined : MANDATE_TEMPLATES[mandateIdx];
  if (mandate) {
    const nextId =
      state.customerCards.reduce((m, c) => Math.max(m, c.id), -1) + 1;
    // Prepend imperial orders only after the guarantee pass has finished writing by index.
    state.customerCards.unshift({
      id: nextId,
      demandPort: mandate.port,
      resources: mandate.resources.map((r) => ({
        type: r.type,
        required: r.required,
      })),
      reward: mandate.reward,
      totalItems: mandate.resources.reduce((s, r) => s + r.required, 0),
      isProductOrder: false,
      isMandate: true,
    });
    const need = mandate.resources.map((r) => ({
      type: r.type,
      n: r.required,
    }));
    logs.push({
      key: "trade.mandate",
      params: { port: mandate.port, items: need, reward: mandate.reward },
    });
  }
  const levy = levyOrderFor(state);
  if (levy) {
    const nextId =
      state.customerCards.reduce((m, c) => Math.max(m, c.id), -1) + 1;
    state.customerCards.unshift({ id: nextId, ...levy });
    const need = levy.resources.map((r) => ({ type: r.type, n: r.required! }));
    logs.push({
      key: "trade.levy",
      params: { port: levy.demandPort, items: need, reward: levy.reward },
    });
  }
}

export function isGuaranteedOrder(state: GameState, orderId: number): boolean {
  return state.revealedIntel.some((intel) => intel.orderId === orderId);
}

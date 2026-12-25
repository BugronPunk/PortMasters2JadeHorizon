// =====================================================================
// Phase 2, the trade manifest: the orders a captain can fill, what
// filling one actually pays, and the two ways an order can be conjured
// outside the ordinary draw (an Emperor's Mandate, or calling in the
// Broker's Favor).
//
// Settling an order is strictly ordered and the order is the behavior: VAT
// comes off the original reward before any percentage bonus is applied to
// what remains, freight is charged before the Salvage Crane can refund it,
// and the Broker's commission is taken last of all. quoteOrder holds every
// deterministic step of that sequence, top to bottom, and completeOrder
// applies the quote and then rolls the two chance effects in their old
// places. The split exists so the trade board can show a captain the exact
// payout before they commit: it used to rebuild the math itself and left out
// the Fleet of Treasures and every percentage bonus. A past bug came from
// reordering this sequence and paying every crane refund out twice, which is
// why completeOrder hands the freight back in one place only.
//
// The order generators come from ./market: Phase 1 and Phase 2 draw from
// the same seeded deck, so there is exactly one implementation of them.
// =====================================================================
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
  calcTransportCost,
  calcVAT,
  carriesSilk,
  explainTransportCost,
  type PriceBreakdown,
} from "./pricing";

// Each charter lane buff names its own goods. Keeping them as separate sets
// stops one broad "charter good" test from making the three buffs pay each
// other's orders.
const KILN_AND_FORGE_GOODS = new Set<string>(PRODUCTS_TIER1);
const BUREAU_GOODS = new Set<string>([...RESOURCES_TIER1, ...PRODUCTS_TIER1]);
const EXOTIC_GOODS = new Set<string>(PRODUCTS_TIER2);
// [HORIZON 04] The two plain cloths the Hundred Patch Robe pays for.
const PATCH_ROBE_GOODS = new Set<string>(["Linen Clothes", "Cotton Clothes"]);
// [HORIZON 05] The two finished goods the Loom line capstone pays for.
const LOOM_GOODS = new Set<string>(["Brocade", "Sachet"]);

// Everything an order pays and costs that does not depend on chance, worked
// out in the exact order completeOrder settles it. The Salvage Crane refund
// and the Tax Evasion audit are left out because they are rolled at the
// moment of sale and no quote can promise either.
export type OrderQuote = {
  // Freight after every discount, the Fleet of Treasures included.
  freight: number;
  freightBreakdown: PriceBreakdown;
  // Freight the Fleet of Treasures actually saved on this order.
  fleetSaving: number;
  vat: number;
  // The percentage bonuses in the order they apply, each with what it added.
  bonuses: { name: string; amount: number; log: LogLine }[];
  // The Broker's cut of a Broker's Favor sale, in Gold and as a share of what
  // the sale pays after VAT and bonuses. Both are 0 on every other order.
  commission: number;
  commissionPercent: number;
  // What the captain is paid once VAT, bonuses and commission are applied.
  payout: number;
  // The payout less freight: the order's change to Gold and to Reputation.
  net: number;
  // Reputation on top of the net, from the Chicken Cup curio.
  extraReputation: number;
};

// [HORIZON 04] What the Chicken Cup adds to each kiln or forge order.
const CHICKEN_CUP_REPUTATION = 12;

// The order Moonlit Auction pays more for: the one with the highest price on
// the board, the first of them if several tie. A Broker's Favor is left out,
// since the captain writes that order and could otherwise move the auction to
// it.
export function auctionOrderId(state: GameState): number | null {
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
  let freight = calcTransportCost(state, order.totalItems, hasSilk);
  const freightBreakdown = explainTransportCost(
    state,
    order.totalItems,
    hasSilk,
  );
  let reward = order.reward;
  let vat = 0;
  if (order.isProductOrder) {
    const required = order.resources[0].required!;
    vat = calcVAT(state, order.resources[0].type, reward / required) * required;
    reward -= vat;
  }
  // Fleet of Treasures discount applied before money moves, so the captain
  // is never charged the pre discount freight.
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
  if (hasModule(state, "silk_monopoly") && hasSilk) {
    const boosted = Math.floor(reward * 1.2);
    bonuses.push({
      name: "Silk Road Monopoly",
      amount: boosted - reward,
      log: { key: "bonus.silkMonopoly" },
    });
    reward = boosted;
  }
  // Charter lane payouts. Each buff only pays for the goods its own
  // description names: Kiln and Forge Guild for the two tier1 finished
  // goods, the Maritime Bureau Token for tier1 raw and finished goods, and
  // Exotic Treasures for the two tier2 finished goods. A single broad
  // "charter good" check used to make all three overlap.
  //
  // Added as `reward + floor(reward * pct)` rather than `floor(reward * (1 +
  // pct))`: the latter loses a coin to floating point on common rates (100 *
  // 1.15 is 114.999... in binary), so a stated 15% quietly paid 14%.
  const addBonus = (name: string, pct: number, log: LogLine) => {
    const amount = Math.floor(reward * pct);
    bonuses.push({ name, amount, log });
    reward += amount;
  };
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
  // [HORIZON 04] Curio payouts, the same shape as the charter lane buffs
  // above and applied after them. The Quanzhou Abacus reads orderCount, so it
  // quotes on every card until the round's first order is filled, which is
  // exactly when it would pay.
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
    order.resources.some((r) => (state.inventory[r.type] || 0) === r.required)
  ) {
    addBonus("Empty Gourd", 0.1, { key: "bonus.emptyGourd" });
  }
  // [HORIZON 05] Trade Line capstones. Each pays on exactly the goods its line
  // names, the same shape as the charter buffs above and added before the
  // round's edicts and burdens so those still come last.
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
  // [HORIZON 02] Pirate Waters pays for the risk it adds at Settlement.
  if (activeChartTrait(state) === "pirate_waters") {
    addBonus("Pirate Waters", 0.2, { key: "bonus.pirateWaters" });
  }
  // [HORIZON 02] An island with no water of its own pays well for a visit.
  if (activeChartTrait(state) === "dry_island") {
    addBonus("Dry Island", 0.1, { key: "bonus.dryIsland" });
  }
  // [HORIZON 07] The Exiled Minister turns disgrace into trade: every Burden
  // aboard adds a tenth. Before the Edict and Ill Repute, which come last.
  if (hasOrigin(state, "exiled_minister") && state.burdens.length > 0) {
    addBonus("The Exiled Minister", state.burdens.length / 10, {
      key: "bonus.exiledMinister",
      params: { percent: state.burdens.length * 10 },
    });
  }
  // [HORIZON 03] The Silk Censor's Edict takes a fifth off Silk goods,
  // recorded as a bonus with a negative amount so the trade board lists it
  // beside the others and the payout already includes it.
  // [FLEET 09] Friends Everywhere halves it to a tenth.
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
  // [HORIZON 06] Ill Repute follows the captain from port to port until a
  // Temple rite or a Tiding lifts it. Applied to the quote, so the board and
  // the settlement agree on the smaller payout.
  if (state.burdens.includes("ill_repute")) {
    const amount = -Math.floor(reward * 0.05);
    bonuses.push({
      name: "Ill Repute",
      amount,
      log: { key: "bonus.illRepute" },
    });
    reward += amount;
  }
  // Broker's Favor commission: the Broker takes a cut of what the sale
  // pays once VAT and every bonus are in (see brokersFavorCommission), so the
  // captain's own money, revenue, and score all reflect the amount net of the
  // commission. It used to be reckoned on the price before both, so VAT could
  // push a large favor below nothing and a bonus could carry one far past the
  // cap the commission exists to hold.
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
  const order = state.customerCards.find((o) => o.id === orderId);
  if (!order) return;
  if (state.completedOrders.includes(order.id)) return;
  for (const r of order.resources) {
    if ((state.inventory[r.type] || 0) < r.required!) {
      logs.push({
        key: "orders.short",
        params: { good: r.type, n: r.required! },
      });
      return;
    }
  }
  const quote = quoteOrder(state, order, age);
  for (const r of order.resources) state.inventory[r.type] -= r.required!;
  if (order.isProductOrder) {
    state.vatPaid += quote.vat;
    logs.push({ key: "orders.vat", params: { gold: quote.vat } });
  }
  if (quote.fleetSaving > 0)
    logs.push({
      key: "orders.fleetFreight",
      params: { gold: quote.fleetSaving },
    });
  let transport = quote.freight;
  state.money -= transport;
  state.roundCosts += transport;
  for (const bonus of quote.bonuses) logs.push(bonus.log);
  // [HORIZON 10] Both module rolls are seeded per order, so a completed order
  // reproduces on a reload and a Daily Voyage pays or audits the same way for
  // every captain. Distinct streams mean the two modules never share a roll.
  if (
    hasModule(state, "salvage_crane") &&
    streamRng(state, `order:${order.id}:salvage`)() < 0.3
  ) {
    // The round's cost ledger is refunded with the purse, so its freight total
    // and the income tax charged on it both reflect what was really paid.
    state.money += transport;
    state.roundCosts -= transport;
    logs.push({ key: "orders.salvage", params: { gold: transport } });
    transport = 0;
  }
  if (
    hasModule(state, "tax_evasion") &&
    streamRng(state, `order:${order.id}:audit`)() < 0.15
  ) {
    state.money -= 20;
    logs.push({ key: "orders.audit" });
  }
  if (order.isBrokerFavor) {
    logs.push({
      key: "orders.commission",
      params: { percent: quote.commissionPercent, gold: quote.commission },
    });
    if (age === "broker") {
      logs.push({ key: "orders.ageBroker" });
    }
  }
  const reward = quote.payout;
  state.money += reward;
  state.roundRevenue += reward;
  state.score += Math.floor(reward - transport) + quote.extraReputation;
  if (quote.extraReputation > 0)
    logs.push({
      key: "curio.chickenCup",
      params: { reputation: quote.extraReputation },
    });
  state.completedOrders.push(order.id);
  state.orderCount++;
  state.totalOrdersCompleted++;
  const txt = order.resources.map((r) => ({ type: r.type, n: r.required! }));
  logs.push({
    key: "orders.completed",
    params: { port: order.demandPort, items: txt },
  });
  logs.push({
    key: "orders.reward",
    params: { reward, freight: transport, profit: reward - transport },
  });
  logs.push({ key: "orders.count", params: { n: state.orderCount } });
  // [MANIFEST 02: Word on the Docks] Fires exactly once per voyage, the
  // instant this captain's own running total crosses the threshold, whether
  // or not they actually turn out to be first in the room. The React layer
  // (see GameRoom.tsx) relays this as a claim to the server, which is the
  // one place that actually knows whether anyone else beat them to it.
  // [HORIZON 01] Not on a solo voyage, where the race has no one to lose it.
  if (
    !state.solo &&
    state.totalOrdersCompleted === WORD_ON_THE_DOCKS_THRESHOLD
  ) {
    state._pendingDocksClaim = { total: state.totalOrdersCompleted };
  }
}

// [MANIFEST 02: Word on the Docks] Applied only on the one client the
// server confirmed actually won the race (see the docks:won listener in
// GameRoom.tsx); every other client that also crossed the threshold just
// never receives this call, so a losing claim costs nothing and needs no
// rollback.
export function claimWordOnTheDocksReward(state: GameState, logs: LogLine[]) {
  state.money += WORD_ON_THE_DOCKS_REWARD;
  logs.push({
    key: "docks.first",
    params: {
      orders: WORD_ON_THE_DOCKS_THRESHOLD,
      gold: WORD_ON_THE_DOCKS_REWARD,
    },
  });
}

// Broker's Favor: the Renown gated, once per voyage skill (see the flag on
// GameState and BROKERS_FAVOR_UNLOCK_LEVEL). Appends one extra standard trade
// order for a chosen quantity of a good this captain is currently holding,
// so a hold full of otherwise unsellable stock still has a guaranteed buyer.
// Like the paid Broker's Whisper guarantee in startPhase2, it draws on its
// own seeded stream and only appends to this captain's own customerCards, so
// it never shifts the seeded board a reload rebuilds.
// Quantity is capped at the captain's own hold rather than the
// usual order sizes (1 to 3 of a product, 2 to 5 of each raw good), since
// brokersFavorCommission (see quoteOrder) is what keeps an oversized ask from
// paying out too much, not a quantity limit.
export function callBrokersFavor(
  state: GameState,
  item: string,
  quantity: number,
  logs: LogLine[],
) {
  if (state.phase !== 2) return;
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
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty < 1 || qty > held) {
    logs.push({ key: "broker.chooseAmount", params: { held, good: item } });
    return;
  }
  // [HORIZON 10] A dedicated stream, so the Favor reproduces and never
  // disturbs the round's seeded board.
  const localRng: Rng = streamRng(state, "brokerfavor");
  const order = isRaw
    ? genRawOrder(localRng, poolsFor(state), item, qty)
    : genProductOrder(localRng, poolsFor(state), item, qty);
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
  // [HORIZON 10] One stream per rumor, keyed by how many are already known,
  // so a reload rebuilds the same whispers and a Daily Voyage deals the same
  // word to everyone. The corruption roll below shares the stream.
  const rng = streamRng(state, `rumor:${state.revealedIntel.length}`);
  const item =
    state.phase2DemandTags[Math.floor(rng() * state.phase2DemandTags.length)];
  state.phase2DemandTags.splice(state.phase2DemandTags.indexOf(item), 1);
  const openPorts = unlockedPorts(state, state.currentRound);
  const port = openPorts[Math.floor(rng() * openPorts.length)];
  state.revealedIntel.push({ item, port });
  logs.push({ key: "broker.whisper", params: { port, good: item } });
  // [DIFFICULTY] Corrupt broker (Monsoon only). The rumor above is always
  // delivered and always true, on every tier: the intel guarantee is never
  // touched. What a corrupt broker does instead is also sell word of this
  // hold to the pirates, raising the round's raid odds once. Announced
  // plainly here rather than hidden, so the captain can price the risk.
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

// [HORIZON 02] What one rumor costs right now. The Customs House trait waves
// the fee for its round; every other price modifier (Broker's Network,
// Ocean Interpreter, the Celadon Lantern) still applies on top. rumorQuote
// and purchaseIntel both read this, so the button's price and the charge
// stay one figure.
export function rumorUnitCost(state: GameState): number {
  if (activeChartTrait(state) === "customs_house") return 0;
  // [HORIZON 07] A smuggler already knows who to ask: a rumor costs 1 Gold,
  // whatever the Broker's Network would otherwise charge.
  const base = hasOrigin(state, "smuggler") ? 1 : state.intelCost;
  // [HORIZON 05] The Broker line takes two Gold off each bought whisper,
  // after Broker's Network has already set its own lower price and after the
  // Smuggler's fixed one, so the line never silently does nothing.
  return lineLit(state, "broker", 2) ? Math.max(0, base - 2) : base;
}

// What one press of the rumor button buys while the Broker still has
// whispers and the purse can cover them: Broker's Network makes it two paid
// rumors at its own lower price each, and Ocean Interpreter adds one free.
// The rumor board's button reads this, so it can never quote one price and
// charge another the way "Buy Rumor (2)" once charged 4.
export function rumorQuote(state: GameState): {
  paid: number;
  free: number;
  cost: number;
} {
  const paid = hasModule(state, "brokers_network") ? 2 : 1;
  const free = hasModule(state, "ocean_relay") ? 1 : 0;
  const lantern = lanternRumorFree(state) ? 1 : 0;
  return { paid, free, cost: (paid - lantern) * rumorUnitCost(state) };
}

// [HORIZON 04] The Celadon Lantern makes the round's first paid rumor free.
// rumorQuote and purchaseIntel both ask this, so the button's price and the
// charge stay one figure.
function lanternRumorFree(state: GameState): boolean {
  return hasCurio(state, "celadon_lantern") && state.rumorsThisRound === 0;
}

export function purchaseIntel(state: GameState, logs: LogLine[]) {
  if (!state.phase2DemandTags.length) {
    logs.push({ key: "broker.silent" });
    return;
  }
  const unit = rumorUnitCost(state);
  if (!canPay(state, unit) && !lanternRumorFree(state)) {
    logs.push({ key: "broker.cantAffordFirst", params: { gold: unit } });
    return;
  }
  // The free rumor still arrives when only one paid rumor can be afforded.
  // Each paid reveal is checked against the purse on its own; Broker's
  // Network used to deduct twice after one check and could drive a
  // captain's money below zero.
  const { paid, free } = rumorQuote(state);
  if (unit === 0) logs.push({ key: "broker.feeWaived" });
  for (let i = 0; i < paid; i++) {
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
  for (let i = 0; i < free; i++) revealBrokerRumor(state, logs);
}

export function startPhase2(
  state: GameState,
  ctx: GameContext,
  logs: LogLine[],
) {
  state.phase = 2;
  state.orderCount = 0;
  state.completedOrders = [];
  logs.push({ key: "trade.header", params: { round: state.currentRound } });
  // [ONLINE] Deterministic trade orders per captain, voyage and round: the
  // seed carries the captain's own id, so each captain gets a board of their
  // own that rebuilds identically after a reload.
  const orderRng = createRng(
    `${ctx.seedBase}:V${state.voyageEpoch}:R${state.currentRound}:orders`,
  );
  state.customerCards = [];
  const orderPools = poolsFor(state);
  // [DIFFICULTY] Same widening as the port market above, applied to the trade
  // board, so both boards grow together as a tier's charter opens.
  // [HORIZON 08] The Thin Ledger deals one fewer order each round. Kept at a
  // floor of one so a seal can never leave a captain with no trade at all.
  const orderCount = Math.max(
    1,
    marketCountsFor(state, state.currentRound).order -
      sealOrderPenalty(state.seal),
  );
  const extraOrders = state.modifierFlags.extra_order ?? 0;
  // [HORIZON 04] Teahouse Token adds one more buyer after the rest of the board.
  const teahouse = hasCurio(state, "teahouse_token") ? 1 : 0;
  // Every order on the board, Merchants and Teahouse included, takes its port
  // from one dealt deck, so a name repeats only once the board outgrows the ports.
  const boardPorts = dealPorts(
    orderRng,
    orderPools.ports,
    orderCount + extraOrders + teahouse,
  );
  for (let i = 0; i < orderCount; i++) {
    state.customerCards.push({
      id: i,
      ...genMixedOrder(orderRng, orderPools, boardPorts[i]),
    });
  }
  for (let i = 0; i < extraOrders; i++) {
    const nextId = orderCount + i;
    state.customerCards.push({
      id: nextId,
      ...genMixedOrder(orderRng, orderPools, boardPorts[nextId]),
    });
    logs.push({ key: "trade.converge" });
  }
  // Drawn from the same seeded stream after the rest of the board, so the
  // cards before it never shift.
  if (teahouse) {
    const nextId =
      state.customerCards.reduce((m, c) => Math.max(m, c.id), -1) + 1;
    state.customerCards.push({
      id: nextId,
      ...genMixedOrder(orderRng, orderPools, boardPorts[nextId]),
    });
    logs.push({ key: "trade.teahouse" });
  }
  // Broker's Whisper guarantee, applied after the seeded draw above and
  // entirely with this captain's own live randomness, so it never shifts
  // the seeded cards a reload rebuilds. Each rumor this captain revealed
  // (see purchaseIntel) owns exactly one order card: it overwrites one
  // distinct slot with a matching order at the port the Broker named, then
  // records that card's id on the rumor. The id, not the item name, is what
  // the trade manifest uses, so another order that happens to want the
  // same good is never marked as guaranteed. Previously a single
  // `intelOrderUsed` flag capped this at one guarantee per round no matter
  // how many rumors a captain had revealed, and the board highlighted every
  // matching order instead of the one the rumor actually created.
  for (const intel of state.revealedIntel) intel.orderId = undefined;
  const guaranteedCount = Math.min(
    state.revealedIntel.length,
    state.customerCards.length,
  );
  for (let i = 0; i < guaranteedCount; i++) {
    const intel = state.revealedIntel[i];
    const card = state.customerCards[i];
    // [HORIZON 10] One seeded stream per guaranteed card.
    const localRng: Rng = streamRng(state, `guarantee:${i}`);
    const guaranteed = (RESOURCES as readonly string[]).includes(intel.item)
      ? genRawOrder(localRng, orderPools, intel.item)
      : genProductOrder(localRng, orderPools, intel.item);
    state.customerCards[i] = {
      id: card.id,
      ...guaranteed,
      demandPort: intel.port,
    };
    intel.orderId = card.id;
  }
  // [DIFFICULTY] Imperial mandate: on the rounds this tier schedules one, the
  // Emperor commissions a single large order. Fixed template data with no rng,
  // appended after the seeded draw, so every captain in the room is dealt the
  // identical mandate and nobody's seeded market shifts. Flagged
  // isProductOrder: false, since an imperial levy is never charged VAT.
  const mandateIdx = mandateIndexFor(state, state.currentRound);
  const mandate =
    mandateIdx === undefined ? undefined : MANDATE_TEMPLATES[mandateIdx];
  if (mandate) {
    const nextId =
      state.customerCards.reduce((m, c) => Math.max(m, c.id), -1) + 1;
    // Placed first rather than appended. It is the round's headline commission
    // and should read that way regardless of how wide the charter has grown
    // the board. Inserted after the intel guarantee loop above, which writes
    // by index, so it cannot be overwritten; card identity stays on `id`, so
    // position carries presentation only and no logic depends on it.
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
  // [HORIZON 03] An Assessment's Levy waits at the head of the board, placed
  // after the intel loop for the same reason the mandate is. A Horizon Voyage
  // has no mandates (see mandateIndexFor), so the two never meet.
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

// True only for the exact Phase 2 card a revealed rumor overwrote. Matching
// on the demanded item alone would light up every order that shares the good,
// which made one rumor look like it had guaranteed several orders.
export function isGuaranteedOrder(state: GameState, orderId: number): boolean {
  return state.revealedIntel.some((intel) => intel.orderId === orderId);
}

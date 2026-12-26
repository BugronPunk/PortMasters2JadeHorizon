import {
  BOONS,
  BROKERS_FAVOR_PAYOUT_CAP,
  COMMODITIES,
  PRODUCT_PRICES,
  RECIPES,
  RESOURCES,
  RESOURCES_TIER1,
  RESOURCES_TIER2,
  WAGES,
  WORKER_TYPES,
  workerType,
  type WorkerTypeId,
} from "../constants";
import { brokersFavorCommissionForAge, type AgeId } from "../ages";
import { unlockedPorts } from "../pools";
import type { GameState, ResourceCard } from "../types";
import {
  activeEdict,
  fleetEdictScale,
  fleetFreightFloor,
  fleetVatScale,
  hasCurio,
  hasModule,
  lineLit,
} from "./core";
import { activeChartTrait } from "./horizon";

// A change of basis (from margin to VAT) displays the new subtotal
// instead of presenting the tax itself as a discount.
type PriceStep = { label: string; delta: number; subtotal?: number };
export type PriceBreakdown = {
  base: number;
  steps: PriceStep[];
  final: number;
};

export type ExpectedPrice = {
  min: number;
  max: number;
  isProduct: boolean;
  modifiers: string[];
};

function boonNameForModifierKey(key: string): string {
  return BOONS.find((b) => key in b.modifiers)?.name ?? "Active boon";
}

// Silk freight excludes both charter products even though their recipes use Silk.
const SILK_GOODS = new Set(["Silk", "Cotton Clothes", "Brocade", "Sachet"]);

export function carriesSilk(resources: readonly { type: string }[]): boolean {
  return resources.some((r) => SILK_GOODS.has(r.type));
}

export function minFreight(state: GameState): number {
  const base = hasCurio(state, "tide_table") ? 3 : 5;
  const talent = fleetFreightFloor(state);
  return talent > 0 ? Math.min(base, talent) : base;
}

export function calcTransportCost(
  state: GameState,
  totalItems: number,
  hasSilk = false,
): number {
  return explainTransportCost(state, totalItems, hasSilk).final;
}

export function explainTransportCost(
  state: GameState,
  totalItems: number,
  hasSilk = false,
): PriceBreakdown {
  const steps: PriceStep[] = [];
  const base = totalItems * 2;
  let cost = base;
  const floor = minFreight(state);

  // Raise small orders to the floor before showing any discount.
  if (cost < floor) {
    steps.push({
      label:
        floor === 5
          ? "Minimum freight"
          : hasCurio(state, "tide_table")
            ? "Minimum freight (Tide Table curio)"
            : "Minimum freight (Ride the Wind Talent)",
      delta: floor - cost,
    });
    cost = floor;
  }
  const shipDiscount = state.shipLevel * 5;
  if (shipDiscount > 0) {
    const next = Math.max(floor, cost - shipDiscount);
    steps.push({
      label: `Ship Level ${state.shipLevel} discount`,
      delta: next - cost,
    });
    cost = next;
  }
  if (state.modifierFlags.transport_flat_discount) {
    const next = Math.max(
      floor,
      cost - state.modifierFlags.transport_flat_discount,
    );
    steps.push({
      label: `${boonNameForModifierKey("transport_flat_discount")} (${state.modifierFlags.transport_flat_discount} Gold off)`,
      delta: next - cost,
    });
    cost = next;
  }
  if (hasSilk && state.modifierFlags.transport_silk_discount) {
    const next = Math.max(
      floor,
      Math.floor(cost * state.modifierFlags.transport_silk_discount),
    );
    steps.push({
      label: `${boonNameForModifierKey("transport_silk_discount")} on Silk, Cotton Clothes, Brocade and Sachet`,
      delta: next - cost,
    });
    cost = next;
  }
  if (lineLit(state, "freight", 2)) {
    const next = Math.max(floor, cost - 2);
    if (next !== cost) {
      steps.push({ label: "Freight line (2 Gold off)", delta: next - cost });
      cost = next;
    }
  }
  if (lineLit(state, "freight", 3) && cost > 10) {
    steps.push({
      label: "Freight line capstone (capped at 10 Gold)",
      delta: 10 - cost,
    });
    cost = 10;
  }
  // Borrowed East Wind can cut freight below the minimum.
  const gust =
    (state.modifierFlags.transport_chain_discount ?? 0) * state.orderCount;
  if (gust > 0 && cost > 0) {
    const next = Math.max(0, cost - gust);
    steps.push({
      label: `${boonNameForModifierKey("transport_chain_discount")} (${gust} Gold off)`,
      delta: next - cost,
    });
    cost = next;
  }
  if (hasModule(state, "bulk_hauler")) {
    const next = Math.max(0, cost - totalItems);
    steps.push({ label: "Bulk Hauler Rigging module", delta: next - cost });
    cost = next;
  }
  if (hasModule(state, "overdrive_engine")) {
    const next = Math.max(0, cost - 5);
    steps.push({ label: "Overdrive Engine module", delta: next - cost });
    cost = next;
  }
  if (hasModule(state, "silk_monopoly") && hasSilk) {
    steps.push({
      label: "Silk Road Monopoly module (Silk freight waived)",
      delta: -cost,
    });
    cost = 0;
  }
  if (activeEdict(state) === "salt_commissioner" && cost > 0) {
    const scale = fleetEdictScale(state);
    const next = Math.floor(cost * (1 + scale));
    steps.push({
      label:
        scale < 1
          ? "The Salt Commissioner's Edict (halved by Friends Everywhere)"
          : "The Salt Commissioner's Edict (freight doubled)",
      delta: next - cost,
    });
    cost = next;
  }
  return { base, steps, final: Math.max(0, cost) };
}

// VAT and the price of a finished lot both start from the midpoint cost
// of the recipe's raw materials.
function averageMaterialCost(product: string): number {
  let cost = 0;
  for (const [good, units] of Object.entries(RECIPES[product].materials)) {
    const [min, max] = COMMODITIES[good].basePrice;
    cost += ((min + max) / 2) * units;
  }
  return cost;
}

export function calcVAT(
  state: GameState,
  product: string,
  sellingPrice: number,
): number {
  return explainVAT(state, product, sellingPrice).final;
}

export function explainVAT(
  state: GameState,
  product: string,
  sellingPrice: number,
): PriceBreakdown {
  const recipe = RECIPES[product];
  const matCost = averageMaterialCost(product);
  const workerCost = WAGES[recipe.worker_type];
  const taxable = sellingPrice - matCost - workerCost;
  const steps: PriceStep[] = [
    { label: "Average material cost", delta: -matCost },
    {
      label: `${workerType(recipe.worker_type)?.label ?? "Artisan"} wage`,
      delta: -workerCost,
    },
  ];
  let vat = Math.max(0, Math.floor(taxable * 0.05));
  steps.push({
    label: "5% VAT on the margin",
    delta: vat - taxable,
    subtotal: vat,
  });
  if (taxable <= 0) return { base: sellingPrice, steps, final: 0 };
  if (state.modifierFlags.vat_discount) {
    const next = Math.floor(vat * (1 - state.modifierFlags.vat_discount));
    steps.push({
      label: `${boonNameForModifierKey("vat_discount")} (${Math.round(state.modifierFlags.vat_discount * 100)}% off)`,
      delta: next - vat,
    });
    vat = next;
  }
  if (hasModule(state, "tax_evasion")) {
    const next = Math.floor(vat * 0.5);
    steps.push({
      label: "Tax Evasion Ledger module (halved)",
      delta: next - vat,
    });
    vat = next;
  }
  if (lineLit(state, "ledger", 3)) {
    const next = Math.floor(vat * 0.5);
    steps.push({ label: "Ledger line capstone (halved)", delta: next - vat });
    vat = next;
  }
  const talentScale = fleetVatScale(state);
  if (talentScale < 1 && vat > 0) {
    const next = Math.floor(vat * talentScale);
    steps.push({ label: "Half the Duty Talent (halved)", delta: next - vat });
    vat = next;
  }
  if (activeEdict(state) === "customs_censor" && vat > 0) {
    const scale = fleetEdictScale(state);
    const next = Math.floor(vat * (1 + scale));
    steps.push({
      label:
        scale < 1
          ? "The Customs Censor's Edict (halved by Friends Everywhere)"
          : "The Customs Censor's Edict (VAT doubled)",
      delta: next - vat,
    });
    vat = next;
  }
  return { base: sellingPrice, steps, final: vat };
}

// Apply and floor each module multiplier separately.
const SMUGGLERS_HOLD_TAX_SCALE = 1.2;
const TAX_EVASION_TAX_SCALE = 0.5;

export function incomeTaxModuleFactor(state: GameState): number {
  let factor = 1;
  if (hasModule(state, "smugglers_hold")) factor *= SMUGGLERS_HOLD_TAX_SCALE;
  if (hasModule(state, "tax_evasion")) factor *= TAX_EVASION_TAX_SCALE;
  return factor;
}

// Nominal rate before module multipliers.
export function incomeTaxRate(state: GameState): number {
  let rate = state.modifierFlags.income_tax_override || 0.1;
  if (activeChartTrait(state) === "customs_house") rate += 0.05;
  if (lineLit(state, "ledger", 2)) rate = Math.max(0, rate - 0.02);
  return rate;
}

export function calcIncomeTax(state: GameState, preTax: number): number {
  if (preTax <= 0) return 0;
  if (lacquerLedgerWaives(state)) return 0;
  if (cicadaWaives(state)) return 0;
  const rate = incomeTaxRate(state);
  let tax = Math.floor(preTax * rate);
  if (hasModule(state, "smugglers_hold"))
    tax = Math.floor(tax * SMUGGLERS_HOLD_TAX_SCALE);
  if (hasModule(state, "tax_evasion"))
    tax = Math.floor(tax * TAX_EVASION_TAX_SCALE);
  return tax;
}

export function cicadaWaives(state: GameState): boolean {
  return Boolean(state.modifierFlags.bills_waived);
}

export function lacquerLedgerWaives(state: GameState): boolean {
  return hasCurio(state, "lacquer_ledger") && state.orderCount >= 3;
}

export function portCheapens(port: string, good: string): boolean {
  return COMMODITIES[good]?.ports.includes(port) ?? false;
}

export function rawPurchasePrice(
  base: number,
  home: boolean,
  pulse = 0,
): number {
  const price = home ? base - 1 : base + 1;
  // Clear floating point noise at half a Gold (e.g. 15 × 31/30)
  // before rounding each unit and multiplying by the lot quantity.
  return pulse
    ? Math.max(1, Math.round(Number((price * (1 + pulse)).toFixed(9))))
    : price;
}

export function productPurchasePrice(product: string, roll: number) {
  const materialCost = averageMaterialCost(product);
  // Keep the 140% to 180% factor in fifths until the final division,
  // so 37.5 with a 60% markup lands on 60 Gold exactly.
  const markedUp = Math.floor((materialCost * (7 + roll * 2)) / 5);
  const [min, max] = PRODUCT_PRICES[product];
  return { materialCost, price: Math.max(min, Math.min(markedUp, max)) };
}

type UnitCut = {
  goods: readonly string[];
  gold: number;
  source: string;
  per: string;
};

function unitCuts(state: GameState): UnitCut[] {
  const cuts: UnitCut[] = [];
  const hemp = state.modifierFlags.hemp_price_reduction;
  if (hemp)
    cuts.push({
      goods: ["Hemp"],
      gold: hemp,
      source: boonNameForModifierKey("hemp_price_reduction"),
      per: "Hemp",
    });
  if (hasCurio(state, "silkworm_basket"))
    cuts.push({
      goods: ["Silk"],
      gold: 1,
      source: "Silkworm Basket curio",
      per: "Silk",
    });
  if (lineLit(state, "loom", 2))
    cuts.push({
      goods: ["Hemp", "Silk"],
      gold: 1,
      source: "Loom line",
      per: "Hemp or Silk",
    });
  if (hasModule(state, "kiln_cellar"))
    cuts.push({
      goods: RESOURCES_TIER1,
      gold: 2,
      source: "Kiln Cellar module",
      per: "unit",
    });
  if (lineLit(state, "kiln", 2))
    cuts.push({
      goods: RESOURCES_TIER1,
      gold: 1,
      source: "Kiln line",
      per: "Porcelain Clay or Copper Ore",
    });
  if (hasModule(state, "foreign_quarter_pass"))
    cuts.push({
      goods: RESOURCES_TIER2,
      gold: 3,
      source: "Foreign Quarter Pass module",
      per: "unit",
    });
  return cuts;
}

export function explainCardPrice(
  state: GameState,
  card: Pick<ResourceCard, "resources" | "totalCost">,
): PriceBreakdown {
  const steps: PriceStep[] = [];
  let cost = card.totalCost;

  if (state.modifierFlags.purchase_discount) {
    const next = Math.floor(cost * (1 - state.modifierFlags.purchase_discount));
    steps.push({
      label: `${boonNameForModifierKey("purchase_discount")} (${Math.round(state.modifierFlags.purchase_discount * 100)}% off)`,
      delta: next - cost,
    });
    cost = next;
  }
  for (const cut of unitCuts(state)) {
    const units = card.resources.reduce(
      (sum, r) => (cut.goods.includes(r.type) ? sum + (r.quantity ?? 0) : sum),
      0,
    );
    if (units === 0) continue;
    steps.push({
      label: `${cut.source} (${cut.gold} Gold off per ${cut.per})`,
      delta: -units * cut.gold,
    });
    cost -= units * cut.gold;
  }
  if (hasModule(state, "smugglers_hold")) {
    const next = Math.floor(cost * 0.85);
    steps.push({
      label: "Smuggler's Hold module (15% off)",
      delta: next - cost,
    });
    cost = next;
  }

  const final = Math.max(0, cost);
  if (final !== cost)
    steps.push({ label: "Floor at 0 Gold", delta: final - cost });
  return { base: card.totalCost, steps, final };
}

export function getCardFinalCost(state: GameState, card: ResourceCard): number {
  return explainCardPrice(state, card).final;
}

// Quote one unit at the current port during purchase, or a general range otherwise.
export function explainExpectedPrice(
  state: GameState,
  itemType: string,
): ExpectedPrice {
  const isResource = (RESOURCES as readonly string[]).includes(itemType);
  // Quote the two ends of the market roll without advancing its stream.
  let [min, max] = isResource
    ? COMMODITIES[itemType].basePrice
    : [
        productPurchasePrice(itemType, 0).price,
        productPurchasePrice(itemType, 1 - 2 ** -32).price,
      ];

  if (isResource && state.phase === 1) {
    const ports =
      state.mode === "horizon" && state.portOfCall
        ? [state.portOfCall]
        : unlockedPorts(state, state.currentRound);
    const home = (port: string) => portCheapens(port, itemType);
    const pulse = state.harborPulse?.[itemType];
    min = rawPurchasePrice(min, ports.some(home), pulse);
    max = rawPurchasePrice(max, ports.every(home), pulse);
  }

  const resources = [{ type: itemType, quantity: 1 }];
  const lower = explainCardPrice(state, { resources, totalCost: min });
  const upper =
    min === max
      ? lower
      : explainCardPrice(state, { resources, totalCost: max });
  return {
    min: lower.final,
    max: upper.final,
    isProduct: !isResource,
    modifiers: lower.steps.map((step) => step.label),
  };
}

export function getHireCost(state: GameState, type: string): number {
  return wageFor(state, type, tradesAboard(state));
}

// Family Quarters counts the new trade when quoting its first hire.
export function hireQuote(state: GameState, type: string): number {
  const joins = (state.workers[type as WorkerTypeId] ?? []).length === 0;
  return wageFor(state, type, tradesAboard(state) + (joins ? 1 : 0));
}

function wageFor(state: GameState, type: string, trades: number): number {
  let wage = WAGES[type];
  if (state.modifierFlags.hire_discount)
    wage = Math.floor(wage * (1 - state.modifierFlags.hire_discount));
  if (hasModule(state, "artisans_workshop")) wage = Math.floor(wage * 1.2);
  if (lineLit(state, "crew", 2)) wage = Math.floor(wage * 0.9);
  if (hasCurio(state, "rice_wine_cask")) wage = Math.max(0, wage - 2);
  if (hasModule(state, "family_quarters"))
    wage = Math.max(0, wage - Math.min(FAMILY_CUT_MAX, trades));
  return wage;
}

const FAMILY_CUT_MAX = 4;

function tradesAboard(state: GameState): number {
  return WORKER_TYPES.filter((w) => (state.workers[w.id] ?? []).length > 0)
    .length;
}

export function maintenanceDue(state: GameState): number {
  const cost = maintenanceExtras(state).reduce(
    (sum, extra) => sum + extra.gold,
    state.fixedCost,
  );
  return Math.max(0, cost);
}

export function maintenanceExtras(
  state: GameState,
): { name: string; gold: number }[] {
  const extras: { name: string; gold: number }[] = [];
  if (state.maintenancePenalty > 0)
    extras.push({ name: "Overdrive Engine", gold: state.maintenancePenalty });
  if (activeChartTrait(state) === "dry_island")
    extras.push({ name: "Dry Island", gold: 5 });
  if (hasCurio(state, "lacquered_hull"))
    extras.push({ name: "Lacquered Hull", gold: -4 });
  return extras;
}

export function brokersFavorCommission(
  reward: number,
  age: AgeId | null = null,
): number {
  const net =
    BROKERS_FAVOR_PAYOUT_CAP *
    (1 - Math.exp(-reward / BROKERS_FAVOR_PAYOUT_CAP));
  // The curve stays strictly below its limit. From a sale of 7,486 Gold
  // the subtraction can round to 1 before the whole-Gold payout is taken.
  const payout = Math.min(BROKERS_FAVOR_PAYOUT_CAP - 1, Math.floor(net));
  return brokersFavorCommissionForAge(Math.max(0, reward - payout), age);
}

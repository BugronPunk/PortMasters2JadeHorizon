// =====================================================================
// Every "what does this cost" question the game asks: freight, VAT,
// income tax, the price of a market card, the wage of an artisan, and the
// Broker's cut on a favor.
//
// Everything here is a pure function of state plus its arguments. Nothing
// in this file writes to GameState, pushes a log line, or draws from the
// RNG, which is what makes it the safest part of the engine to reason
// about and the natural first real subsystem to stand on its own.
//
// calc* helpers share the discount, bonus, and margin rules with the explain*
// helpers below so UI price tooltips stay aligned with actual transactions.
// =====================================================================
import {
  BOONS,
  BROKERS_FAVOR_PAYOUT_CAP,
  COMMODITIES,
  PRODUCT_PRICES,
  RECIPES,
  RESOURCES,
  WAGES,
  workerType,
} from "../constants";
import { brokersFavorCommissionForAge, type AgeId } from "../ages";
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

type PriceStep = { label: string; delta: number };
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

// At most one boon's modifiers are ever active at a time (selecting a new
// one replaces state.modifierFlags wholesale, see applyBoon), so finding
// whichever boon owns a given modifier key reliably names the source of a
// price adjustment for the breakdowns below.
function boonNameForModifierKey(key: string): string {
  return BOONS.find((b) => key in b.modifiers)?.name ?? "Active boon";
}

// ========== Transport ==========
// The goods Silk Winds and the Silk Road Monopoly count as Silk cargo: raw
// Silk and the three founding goods made with it. An order carrying any of
// them counts in full. The charter goods that also take a Silk thread (Foreign
// Balm, Pearl String) are left out on purpose, as they always have been, and
// both effect descriptions name these four goods so nobody has to guess.
const SILK_GOODS = new Set(["Silk", "Cotton Clothes", "Brocade", "Sachet"]);

export function carriesSilk(resources: readonly { type: string }[]): boolean {
  return resources.some((r) => SILK_GOODS.has(r.type));
}

// The floor every freight discount stops at: 5 Gold, or 3 with the Tide Table
// curio aboard [HORIZON 04], and 3 with the Seamanship III Talent [FLEET 09].
// Both calcTransportCost and its explain mirror read it from here, so the two
// floors can never drift apart.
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

// Single source of truth for freight pricing: used both by calcTransportCost
// at settlement and by the order breakdown tooltip.
export function explainTransportCost(
  state: GameState,
  totalItems: number,
  hasSilk = false,
): PriceBreakdown {
  const steps: PriceStep[] = [];
  const base = totalItems * 2;
  let cost = base;
  const floor = minFreight(state);

  const shipDiscount = state.shipLevel * 5;
  if (shipDiscount > 0) {
    const next = Math.max(floor, cost - shipDiscount);
    steps.push({
      label: `Ship Level ${state.shipLevel} discount`,
      delta: next - cost,
    });
    cost = next;
  } else if (cost < floor) {
    // calcTransportCost floors freight at 5 Gold even with no discount to
    // apply, which a level 0 ship moving one or two items always hits. Left
    // out, the breakdown quoted 2 or 4 Gold under a charge of 5.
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
  // [HORIZON 05] The same two Freight line steps calcTransportCost applies.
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
    // [FLEET 09] Friends Everywhere halves an edict's price effect, so the
    // Salt Commissioner's doubling becomes a rise of half.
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

// ========== Taxes ==========
export function calcVAT(
  state: GameState,
  product: string,
  sellingPrice: number,
): number {
  return explainVAT(state, product, sellingPrice).final;
}

// Single source of truth for VAT pricing: used both by calcVAT at settlement
// and by the order breakdown tooltip.
export function explainVAT(
  state: GameState,
  product: string,
  sellingPrice: number,
): PriceBreakdown {
  const recipe = RECIPES[product];
  let matCost = 0;
  for (const [m, a] of Object.entries(recipe.materials)) {
    matCost +=
      ((COMMODITIES[m].basePrice[0] + COMMODITIES[m].basePrice[1]) / 2) * a;
  }
  const workerCost = WAGES[recipe.worker_type];
  const taxable = sellingPrice - matCost - workerCost;
  const steps: PriceStep[] = [
    { label: "Average material cost", delta: -matCost },
    {
      // Named from the roster rather than a three way branch, which labeled
      // every charter artisan (Coppersmith, Potter, Perfumer, Jeweler) as a
      // Sachet Maker.
      label: `${workerType(recipe.worker_type)?.label ?? "Artisan"} wage`,
      delta: -workerCost,
    },
  ];
  if (taxable <= 0) return { base: sellingPrice, steps, final: 0 };
  let vat = Math.floor(taxable * 0.05);
  steps.push({ label: "5% VAT on the margin", delta: -vat });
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
  // [HORIZON 05] The same capstone halving calcVAT applies.
  if (lineLit(state, "ledger", 3)) {
    const next = Math.floor(vat * 0.5);
    steps.push({ label: "Ledger line capstone (halved)", delta: next - vat });
    vat = next;
  }
  // [FLEET 09] The Commerce III Talent halves what is left, after every
  // other discount, the same place the Ledger line halves.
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

// The Smuggler's Hold module raises the income tax charge by a fifth, and the
// Tax Evasion Ledger halves it. Both scale the charge after the rate is set.
const SMUGGLERS_HOLD_TAX_SCALE = 1.2;
const TAX_EVASION_TAX_SCALE = 0.5;

// The product of the module scales on the income tax charge.
export function incomeTaxModuleFactor(state: GameState): number {
  let factor = 1;
  if (hasModule(state, "smugglers_hold")) factor *= SMUGGLERS_HOLD_TAX_SCALE;
  if (hasModule(state, "tax_evasion")) factor *= TAX_EVASION_TAX_SCALE;
  return factor;
}

// [HORIZON 02] The nominal income tax rate, before the module scales. The
// Customs House trait adds 5 points for its round. calcIncomeTax charges this
// rate scaled by incomeTaxModuleFactor, and the round's closing log prints the
// same scaled rate.
export function incomeTaxRate(state: GameState): number {
  let rate = state.modifierFlags.income_tax_override || 0.1;
  if (activeChartTrait(state) === "customs_house") rate += 0.05;
  // [HORIZON 05] The Ledger line cuts two points off the final rate, after the
  // port trait has had its say, and never sends it below zero.
  if (lineLit(state, "ledger", 2)) rate = Math.max(0, rate - 0.02);
  return rate;
}

export function calcIncomeTax(state: GameState, preTax: number): number {
  if (preTax <= 0) return 0;
  // [HORIZON 04] The Lacquer Ledger waives the whole bill on a busy round.
  // orderCount still holds the round's tally when endRound asks for the tax.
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

// Whether the Jade Cicada saved the captain this round, which waives the rest
// of the round's bills. Without this a captain it had just left at 0 Gold was
// charged income tax on the round and sailed on in debt.
export function cicadaWaives(state: GameState): boolean {
  return Boolean(state.modifierFlags.bills_waived);
}

// Whether the Lacquer Ledger curio waives this round's income tax: held, and
// three or more orders completed this round. Exported so the round's closing
// log can say why no tax was charged.
export function lacquerLedgerWaives(state: GameState): boolean {
  return hasCurio(state, "lacquer_ledger") && state.orderCount >= 3;
}

// ========== Market card pricing ==========
// The same math as getCardFinalCost, but reported as a step by step
// breakdown so the buying phase tooltip can show exactly where a price
// came from: base cost, then whatever boon or module touched it.
export function explainCardPrice(
  state: GameState,
  card: ResourceCard,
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
  if (state.modifierFlags.hemp_price_reduction) {
    const reduction = card.resources.reduce(
      (sum, r) =>
        r.type === "Hemp"
          ? sum + (r.quantity ?? 0) * state.modifierFlags.hemp_price_reduction
          : sum,
      0,
    );
    if (reduction > 0) {
      steps.push({
        label: `${boonNameForModifierKey("hemp_price_reduction")} (${state.modifierFlags.hemp_price_reduction} Gold off per Hemp)`,
        delta: -reduction,
      });
      cost -= reduction;
    }
  }
  // [HORIZON 04] Silkworm Basket, a per unit cut like the Hemp Monopoly's.
  if (hasCurio(state, "silkworm_basket")) {
    const reduction = card.resources.reduce(
      (sum, r) => (r.type === "Silk" ? sum + (r.quantity ?? 0) : sum),
      0,
    );
    if (reduction > 0) {
      steps.push({
        label: "Silkworm Basket curio (1 Gold off per Silk)",
        delta: -reduction,
      });
      cost -= reduction;
    }
  }
  // [HORIZON 05] The Loom line makes the two fibres cheaper by a coin each.
  if (lineLit(state, "loom", 2)) {
    const reduction = card.resources.reduce(
      (sum, r) =>
        r.type === "Hemp" || r.type === "Silk" ? sum + (r.quantity ?? 0) : sum,
      0,
    );
    if (reduction > 0) {
      steps.push({
        label: "Loom line (1 Gold off per Hemp or Silk)",
        delta: -reduction,
      });
      cost -= reduction;
    }
  }
  if (hasModule(state, "kiln_cellar")) {
    const reduction = card.resources.reduce(
      (sum, r) =>
        r.type === "Porcelain Clay" || r.type === "Copper Ore"
          ? sum + (r.quantity ?? 0) * 2
          : sum,
      0,
    );
    if (reduction > 0) {
      steps.push({
        label: "Kiln Cellar module (2 Gold off per unit)",
        delta: -reduction,
      });
      cost -= reduction;
    }
  }
  // [HORIZON 05] The Kiln line adds a coin off each clay and ore unit.
  if (lineLit(state, "kiln", 2)) {
    const reduction = card.resources.reduce(
      (sum, r) =>
        r.type === "Porcelain Clay" || r.type === "Copper Ore"
          ? sum + (r.quantity ?? 0)
          : sum,
      0,
    );
    if (reduction > 0) {
      steps.push({
        label: "Kiln line (1 Gold off per Porcelain Clay or Copper Ore)",
        delta: -reduction,
      });
      cost -= reduction;
    }
  }
  if (hasModule(state, "foreign_quarter_pass")) {
    const reduction = card.resources.reduce(
      (sum, r) =>
        r.type === "Spices" || r.type === "Pearls"
          ? sum + (r.quantity ?? 0) * 3
          : sum,
      0,
    );
    if (reduction > 0) {
      steps.push({
        label: "Foreign Quarter Pass module (3 Gold off per unit)",
        delta: -reduction,
      });
      cost -= reduction;
    }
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

// A general "what does this typically cost" estimate for a raw material
// or product, independent of any specific market card. Used for the
// hover preview during the buying phase (Phase 1) so a captain can size
// up the whole market, including goods that didn't happen to roll onto
// one of this round's market cards. Ports nudge a raw
// material's roll by
// 1 Gold up or down depending on whether the port specializes in it
// (see genResourceCard), which is why the range carries a margin note
// instead of trying to fold that into the numbers themselves.
export function explainExpectedPrice(
  state: GameState,
  itemType: string,
): ExpectedPrice {
  const isResource = (RESOURCES as readonly string[]).includes(itemType);
  let [min, max] = isResource
    ? COMMODITIES[itemType].basePrice
    : PRODUCT_PRICES[itemType];
  const modifiers: string[] = [];

  // Merchant's Charm says every port purchase, and explainCardPrice charges it
  // on finished goods as well as raw ones. The preview used to skip products,
  // quoting an undiscounted range for exactly the cards the boon cheapens.
  if (state.modifierFlags.purchase_discount) {
    const factor = 1 - state.modifierFlags.purchase_discount;
    min = Math.floor(min * factor);
    max = Math.floor(max * factor);
    modifiers.push(
      `${boonNameForModifierKey("purchase_discount")} (${Math.round(state.modifierFlags.purchase_discount * 100)}% off)`,
    );
  }
  if (isResource) {
    if (itemType === "Hemp" && state.modifierFlags.hemp_price_reduction) {
      min = Math.max(0, min - state.modifierFlags.hemp_price_reduction);
      max = Math.max(0, max - state.modifierFlags.hemp_price_reduction);
      modifiers.push(
        `${boonNameForModifierKey("hemp_price_reduction")} (${state.modifierFlags.hemp_price_reduction} Gold off per unit)`,
      );
    }
    if (itemType === "Silk" && hasCurio(state, "silkworm_basket")) {
      min = Math.max(0, min - 1);
      max = Math.max(0, max - 1);
      modifiers.push("Silkworm Basket curio (1 Gold off per unit)");
    }
    // [HORIZON 05] The Loom line, the same coin off Hemp and Silk the market
    // card breakdown applies.
    if (
      (itemType === "Hemp" || itemType === "Silk") &&
      lineLit(state, "loom", 2)
    ) {
      min = Math.max(0, min - 1);
      max = Math.max(0, max - 1);
      modifiers.push("Loom line (1 Gold off per unit)");
    }
    // The same per unit module discounts explainCardPrice applies, in the same
    // order. This estimate used to skip both, so a captain with either module
    // saw the undiscounted range for exactly the goods it cheapens.
    if (
      (itemType === "Porcelain Clay" || itemType === "Copper Ore") &&
      hasModule(state, "kiln_cellar")
    ) {
      min = Math.max(0, min - 2);
      max = Math.max(0, max - 2);
      modifiers.push("Kiln Cellar module (2 Gold off per unit)");
    }
    // [HORIZON 05] The Kiln line's extra coin, on top of the module's two.
    if (
      (itemType === "Porcelain Clay" || itemType === "Copper Ore") &&
      lineLit(state, "kiln", 2)
    ) {
      min = Math.max(0, min - 1);
      max = Math.max(0, max - 1);
      modifiers.push("Kiln line (1 Gold off per unit)");
    }
    if (
      (itemType === "Spices" || itemType === "Pearls") &&
      hasModule(state, "foreign_quarter_pass")
    ) {
      min = Math.max(0, min - 3);
      max = Math.max(0, max - 3);
      modifiers.push("Foreign Quarter Pass module (3 Gold off per unit)");
    }
  }
  // Smuggler's Hold is likewise charged on every card, products included, and
  // after the per unit cuts, so the preview applies it in the same place.
  if (hasModule(state, "smugglers_hold")) {
    min = Math.floor(min * 0.85);
    max = Math.floor(max * 0.85);
    modifiers.push("Smuggler's Hold module (15% off)");
  }

  return { min, max, isProduct: !isResource, modifiers };
}

// ========== Wages ==========
// The canonical per worker, per round wage for a given type, given every
// currently active modifier. There is no separate one time "hiring fee"
// in this game (see hireWorker, which never touches state.money);
// the number this returns is what Phase 3 actually charges for that
// worker, so every place that shows or charges a wage, this function,
// payWages, and the Pending Payroll preview in WorkerMgmt (GamePhasePanel.tsx),
// must all read from here rather than working the formula out again themselves.
// Root cause of the Master's Apprentice bug: payWages and that preview
// used to hardcode WAGES[type] with only the Artisan's Workshop
// surcharge, so hire_discount silently never reduced the actual wage
// payment even though the hiring screen's own price looked discounted.
export function getHireCost(state: GameState, type: string): number {
  let wage = WAGES[type];
  if (state.modifierFlags.hire_discount)
    wage = Math.floor(wage * (1 - state.modifierFlags.hire_discount));
  if (hasModule(state, "artisans_workshop")) wage = Math.floor(wage * 1.2);
  // [HORIZON 05] The Crew line cuts wages by a tenth, after the workshop's
  // surcharge has been folded in, so the quote matches the pay.
  if (lineLit(state, "crew", 2)) wage = Math.floor(wage * 0.9);
  // [HORIZON 04] Rice Wine Cask: a flat cut after every percentage.
  if (hasCurio(state, "rice_wine_cask")) wage = Math.max(0, wage - 2);
  return wage;
}

// ========== Maintenance ==========
// What this round's ship maintenance comes to: the tier's fee, plus the
// Overdrive Engine's surcharge, less the Lacquered Hull curio's cut
// [HORIZON 04]. payMaintenance charges exactly this and every screen that
// shows the bill reads it, the same single source getHireCost is for wages.
export function maintenanceDue(state: GameState): number {
  const cost = state.fixedCost + state.maintenancePenalty;
  return hasCurio(state, "lacquered_hull") ? Math.max(0, cost - 4) : cost;
}

// ========== Broker's Favor ==========
// The Broker's cut on a Broker's Favor order, a saturating curve rather
// than a flat rate. Net payout climbs almost one for one with reward at
// first (a small order keeps the feel of a low flat rate) but bends hard as
// reward grows, approaching BROKERS_FAVOR_PAYOUT_CAP without ever reaching
// it. That gives callBrokersFavor a hard ceiling on what a single favor can
// pay out regardless of how large a quantity a captain asks for, instead of
// needing to cap the quantity itself.
export function brokersFavorCommission(
  reward: number,
  age: AgeId | null = null,
): number {
  const net =
    BROKERS_FAVOR_PAYOUT_CAP *
    (1 - Math.exp(-reward / BROKERS_FAVOR_PAYOUT_CAP));
  return brokersFavorCommissionForAge(
    Math.max(0, reward - Math.floor(net)),
    age,
  );
}

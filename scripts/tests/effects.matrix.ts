import { suite, test, assert, assertEqual, summary } from "./harness";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider as TooltipProvider } from "@radix-ui/react-tooltip";
import { HoldPanel } from "../../src/components/portmasters/game/HoldPanel";
import { Purse } from "../../src/components/portmasters/game/Purse";
import { PriceBreakdownTooltip } from "../../src/components/portmasters/game/PriceTooltips";
import type { LogLine } from "../../src/lib/game/logEntry";
import { createRng, type Rng } from "../../src/lib/game/rng";
import { computeHarborPulse } from "../../src/lib/game/harborPulse";
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  MODULES,
  ORIGINS,
  TRADE_LINES,
  WORKER_TYPES,
  type Boon,
  type EdictId,
  type OriginId,
  type TradeLineId,
} from "../../src/lib/game/constants";
import {
  CHART_TRAITS,
  createInitialGameState,
  type ChartTrait,
  type GameState,
  type OrderCard,
  type ResourceCard,
} from "../../src/lib/game/types";
import type { Difficulty } from "../../src/lib/game/difficulty";
import type { AgeId } from "../../src/lib/game/ages";
import * as E from "../../src/lib/game/engine";
import {
  brokersFavorCommission,
  maintenanceDue,
} from "../../src/lib/game/engine/pricing";
import { demandScale, scaledDemand } from "../../src/lib/game/engine/horizon";
import { carryWind, moduleDraftSize } from "../../src/lib/game/engine/boons";

const RANDOM_CASES = 40000;
const BOARD_CASES = 6000;

// The rules, as the cards word them

const SILK_CARGO = ["Silk", "Cotton Clothes", "Brocade", "Sachet"];
const CHARTER = ["Celadon Ware", "Bronze Mirror"];
const BUREAU = [...CHARTER, "Porcelain Clay", "Copper Ore"];
const EXOTIC = ["Foreign Balm", "Pearl String"];
const WAGE: Record<string, number> = {
  weaver: 8,
  master: 12,
  sachet_maker: 20,
  coppersmith: 12,
  potter: 14,
  perfumer: 18,
  jeweler: 24,
};
// What VAT treats as each good's cost, doubled so halves stay whole: the
// middle of each material's price range, plus the artisan's wage.
const COST_TWICE: Record<string, number> = {
  "Linen Clothes": 2 * 9 + 16,
  "Cotton Clothes": 2 * 9 + 16 + 16,
  Brocade: 3 * 16 + 24,
  Sachet: 16 + 2 * 24 + 40,
  "Bronze Mirror": 3 * 25 + 24,
  "Celadon Ware": 3 * 20 + 28,
  "Foreign Balm": 2 * 34 + 16 + 36,
  "Pearl String": 2 * 40 + 16 + 48,
};
const RAW = [
  "Hemp",
  "Silk",
  "Tea",
  "Porcelain Clay",
  "Copper Ore",
  "Spices",
  "Pearls",
];
const FINISHED = Object.keys(COST_TWICE);
const TIER = {
  fair_winds: { rounds: 8, upkeep: 15, odds: [20, 20], escort: 100 },
  open_waters: { rounds: 12, upkeep: 18, odds: [22, 30], escort: 120 },
  monsoon: { rounds: 16, upkeep: 22, odds: [28, 38], escort: 150 },
} as const;

// n × num / den, rounded down, in whole numbers only.
const part = (n: number, num: number, den: number) => {
  const x = n * num;
  return (x - (((x % den) + den) % den)) / den;
};

type Kit = {
  boon: string | null;
  // The Wind Keeper's boon from the round before, blowing beside it.
  wind: string | null;
  modules: string[];
  curios: string[];
  lines: Record<TradeLineId, number>;
  horizon: boolean;
  origin: OriginId | null;
  seal: number;
  edict: EdictId | null;
  trait: ChartTrait | null;
  burdens: string[];
  // Fleet effects in force this round, already cleared of stale ones.
  talents: { vat: boolean; edict: boolean; floor: boolean; convoy: boolean };
  ward: boolean;
  quiet: boolean;
  covered: boolean;
  ships: number;
  warship: boolean;
  signal: boolean;
  lots: number;
  skip: boolean;
};

const blows = (k: Kit, boon: string) => k.boon === boon || k.wind === boon;

const lit = (k: Kit, line: TradeLineId, tier: 1 | 2) =>
  k.lines[line] >=
  tier + 1 - (k.origin === "silk_heiress" && line === "loom" ? 1 : 0);

function freightRule(s: GameState, k: Kit, goods: string[], units: number) {
  const silk = goods.some((g) => SILK_CARGO.includes(g));
  const floor = k.curios.includes("tide_table") || k.talents.floor ? 3 : 5;
  let f = Math.max(floor, units * 2 - s.shipLevel * 5);
  if (blows(k, "favorable_tides")) f = Math.max(floor, f - 4);
  if (blows(k, "silk_wind") && silk) f = Math.max(floor, part(f, 1, 2));
  if (lit(k, "freight", 1)) f = Math.max(floor, f - 2);
  if (lit(k, "freight", 2)) f = Math.min(10, f);
  if (blows(k, "borrowed_east_wind")) f = Math.max(0, f - 5 * s.orderCount);
  if (k.modules.includes("bulk_hauler")) f = Math.max(0, f - units);
  if (k.modules.includes("overdrive_engine")) f = Math.max(0, f - 5);
  if (k.modules.includes("silk_monopoly") && silk) f = 0;
  if (k.edict === "salt_commissioner")
    f = k.talents.edict ? part(f, 3, 2) : f * 2;
  return f;
}

function vatRule(k: Kit, good: string, reward: number, units: number) {
  // Five percent of (price per unit − cost), per unit.
  const margin = 2 * reward - units * COST_TWICE[good];
  if (margin <= 0) return 0;
  let v = part(margin, 5, 200 * units);
  if (blows(k, "frontier_tariff_relief")) v = part(v, 1, 2);
  if (k.modules.includes("tax_evasion")) v = part(v, 1, 2);
  if (lit(k, "ledger", 2)) v = part(v, 1, 2);
  if (k.talents.vat) v = part(v, 1, 2);
  if (k.edict === "customs_censor") v = k.talents.edict ? part(v, 3, 2) : v * 2;
  return v * units;
}

// What the sale pays before the Broker's cut, and the freight it costs.
function saleRule(s: GameState, k: Kit, o: OrderCard, tipped: boolean) {
  const goods = o.resources.map((r) => r.type);
  const has = (xs: string[]) => goods.some((g) => xs.includes(g));
  let freight = freightRule(s, k, goods, o.totalItems);
  let pay = o.reward;
  const vat = o.isProductOrder
    ? vatRule(k, goods[0], o.reward, o.totalItems)
    : 0;
  pay -= vat;
  if (k.modules.includes("fleet_of_treasures")) {
    const exotic = o.resources
      .filter((r) => EXOTIC.includes(r.type))
      .reduce((n, r) => n + r.required!, 0);
    freight = Math.max(0, freight - 3 * exotic);
  }
  const more = (when: boolean, percent: number) => {
    if (when) pay += part(pay, percent, 100);
  };
  const less = (when: boolean, percent: number) => {
    if (when) pay -= part(pay, percent, 100);
  };
  const silk = has(SILK_CARGO);
  more(k.modules.includes("silk_monopoly") && silk, 20);
  more(blows(k, "kiln_and_forge_guild") && has(CHARTER), 15);
  more(k.modules.includes("bureau_token") && has(BUREAU), 10);
  more(blows(k, "exotic_treasures") && has(EXOTIC), 15);
  const bids = s.customerCards.filter((c) => !c.isBrokerFavor);
  const top = Math.max(...bids.map((c) => c.reward));
  more(
    blows(k, "moonlit_auction") &&
      bids.find((c) => c.reward === top)?.id === o.id,
    20,
  );
  more(k.curios.includes("dragon_kiln_ember") && has(CHARTER), 10);
  more(k.curios.includes("spice_scale") && has(EXOTIC), 10);
  more(k.curios.includes("quanzhou_abacus") && s.orderCount === 0, 10);
  more(
    k.curios.includes("hundred_patch_robe") &&
      has(["Linen Clothes", "Cotton Clothes"]),
    25,
  );
  more(
    k.curios.includes("empty_gourd") &&
      !s.completedOrders.includes(o.id) &&
      Math.min(
        ...o.resources.map((r) => (s.inventory[r.type] ?? 0) - r.required!),
      ) === 0,
    10,
  );
  more(lit(k, "loom", 2) && has(["Brocade", "Sachet"]), 15);
  more(lit(k, "kiln", 2) && has(CHARTER), 15);
  more(lit(k, "southern_seas", 2) && has(EXOTIC), 15);
  more(lit(k, "broker", 2) && tipped, 15);
  more(k.trait === "pirate_waters", 20);
  more(k.trait === "dry_island", 10);
  more(k.origin === "exiled_minister", 10 * k.burdens.length);
  less(k.edict === "silk_censor" && silk, k.talents.edict ? 10 : 20);
  less(k.burdens.includes("ill_repute"), 5);
  return { freight, vat, pay };
}

function cardRule(k: Kit, card: ResourceCard) {
  const units = (...goods: string[]) =>
    card.resources
      .filter((r) => goods.includes(r.type))
      .reduce((n, r) => n + (r.quantity ?? 0), 0);
  let c = card.totalCost;
  if (blows(k, "merchant_charm")) c = part(c, 85, 100);
  if (blows(k, "hemp_monopoly")) c -= 2 * units("Hemp");
  if (k.curios.includes("silkworm_basket")) c -= units("Silk");
  if (lit(k, "loom", 1)) c -= units("Hemp", "Silk");
  if (k.modules.includes("kiln_cellar"))
    c -= 2 * units("Porcelain Clay", "Copper Ore");
  if (lit(k, "kiln", 1)) c -= units("Porcelain Clay", "Copper Ore");
  if (k.modules.includes("foreign_quarter_pass"))
    c -= 3 * units("Spices", "Pearls");
  if (k.modules.includes("smugglers_hold")) c = part(c, 85, 100);
  return Math.max(0, c);
}

// trades is how many different trades the crew counts when the wage is asked.
function wageRule(k: Kit, type: string, trades: number) {
  let w = WAGE[type];
  if (blows(k, "master_apprentice")) w = part(w, 1, 2);
  if (k.modules.includes("artisans_workshop")) w = part(w, 120, 100);
  if (lit(k, "crew", 1)) w = part(w, 90, 100);
  if (k.curios.includes("rice_wine_cask")) w = Math.max(0, w - 2);
  if (k.modules.includes("family_quarters"))
    w = Math.max(0, w - Math.min(4, trades));
  return w;
}

function taxRule(s: GameState, k: Kit, profit: number) {
  if (profit <= 0) return 0;
  if (k.curios.includes("lacquer_ledger") && s.orderCount >= 3) return 0;
  let points = blows(k, "tax_shelter") ? 5 : 10;
  if (k.trait === "customs_house") points += 5;
  if (lit(k, "ledger", 1)) points -= 2;
  let t = part(profit, points, 100);
  if (k.modules.includes("smugglers_hold")) t = part(t, 120, 100);
  if (k.modules.includes("tax_evasion")) t = part(t, 1, 2);
  return t;
}

// Raid odds in points, as a plain number.
function oddsRule(s: GameState, k: Kit) {
  if (k.quiet || k.covered || k.ward || k.trait === "divine_wind") return 0;
  const tier = TIER[s.difficulty];
  let p: number = tier.odds[s.currentRound > tier.rounds / 2 ? 1 : 0];
  if (s.brokerTippedPirates) p += 8;
  if (k.trait === "pirate_waters") p += 10;
  if (k.origin === "smuggler") p += 5;
  if (k.seal >= 5) p += 5;
  if (blows(k, "deep_sea_escort_pact")) p *= 0.5;
  if (k.modules.includes("persian_dome_compass")) p *= 0.7;
  if (lit(k, "southern_seas", 1)) p *= 0.9;
  if (k.ships >= 2 && p > 5)
    p = Math.max(5, p - (k.talents.convoy ? 15 : 10) * (k.ships - 1));
  return p;
}

// What a round without an escort leaves in the purse, raided or not.
function raidRule(s: GameState, k: Kit, struck: boolean) {
  if (!struck) return s.money + (k.curios.includes("cricket_cage") ? 8 : 0);
  if (blows(k, "borrowed_arrows")) return s.money + 40;
  if (s.money <= 0) return s.money;
  return k.modules.includes("watertight_bulkheads")
    ? s.money - part(s.money, 1, 2)
    : 0;
}

function escortRule(s: GameState, k: Kit) {
  let halves = 0;
  if (blows(k, "deep_sea_escort_pact")) halves++;
  if (k.curios.includes("monsoon_pennant")) halves++;
  if (k.warship) halves++;
  return part(
    Math.max(0, s.money),
    TIER[s.difficulty].escort,
    1000 * 2 ** halves,
  );
}

function upkeepRule(s: GameState, k: Kit) {
  let u: number = TIER[s.difficulty].upkeep;
  if (k.seal >= 1) u += 3;
  if (k.modules.includes("overdrive_engine")) u += 10;
  if (k.trait === "dry_island") u += 5;
  if (k.curios.includes("lacquered_hull")) u -= 4;
  return u;
}

function upgradeRule(s: GameState, k: Kit) {
  if (s.shipLevel >= (k.origin === "wind_keeper" ? 2 : 3)) return 0;
  let c = [15, 25, 40][s.shipLevel];
  if (k.modules.includes("bulk_hauler")) c += 15;
  if (k.origin === "shipwrights_daughter") c -= 10;
  return k.trait === "shipyard" ? Math.floor((c * 3 + 2) / 4) : c;
}

function rumorRule(s: GameState, k: Kit) {
  let each = k.modules.includes("brokers_network") ? 2 : 5;
  if (k.origin === "smuggler") each = 1;
  if (lit(k, "broker", 1)) each = Math.max(0, each - 2);
  if (k.trait === "customs_house") each = 0;
  const paid = k.modules.includes("brokers_network") ? 2 : 1;
  const free = k.modules.includes("ocean_relay") ? 1 : 0;
  const lantern =
    k.curios.includes("celadon_lantern") && s.rumorsThisRound === 0 ? 1 : 0;
  return { each, paid, free, cost: (paid - lantern) * each };
}

function rerollRule(s: GameState, k: Kit) {
  if (k.signal) return 0;
  if (k.seal >= 4) return 20;
  const leg = { fair_winds: 4, open_waters: 4, monsoon: 6 }[s.difficulty];
  const now = Math.min(3, Math.floor((s.currentRound - 1) / leg) + 1);
  if (k.origin === "free_trader" && s.originRerollLeg !== now) return 0;
  return 10;
}

// Demand multiplier as a whole number of ten billionths, so it is exact.
function demandRule(k: Kit): bigint {
  let n = BigInt(1);
  const times = (when: boolean, percent: number) => {
    n *= BigInt(when ? percent : 100);
  };
  times(k.burdens.includes("under_watch"), 125);
  times(k.burdens.includes("owed_favor"), 120);
  times(k.curios.includes("imperial_writ"), 80);
  times(k.origin === "imperial_clerk", 85);
  times(k.seal >= 2, 115);
  return n;
}

// Building a captain

const pick = <T>(rng: Rng, xs: readonly T[]) =>
  xs[Math.floor(rng() * xs.length)];
const int = (rng: Rng, lo: number, hi: number) =>
  lo + Math.floor(rng() * (hi - lo + 1));
const some = <T>(rng: Rng, xs: readonly T[], n: number) => {
  const left = [...xs];
  const out: T[] = [];
  while (out.length < n && left.length)
    out.push(...left.splice(Math.floor(rng() * left.length), 1));
  return out;
};

const PORT = "Quanzhou Port";
const emptyLines = (): Record<TradeLineId, number> => ({
  loom: 0,
  kiln: 0,
  freight: 0,
  broker: 0,
  southern_seas: 0,
  crew: 0,
  ledger: 0,
});

function captain(n: number): { s: GameState; k: Kit; rng: Rng } {
  const rng = createRng(`matrix:${n}`);
  const difficulty = pick(rng, Object.keys(TIER) as Difficulty[]);
  const horizon = rng() < 0.75;
  const fleet = horizon && rng() < 0.4;
  const origin = horizon ? pick(rng, ORIGINS).id : null;
  const seal = horizon && rng() < 0.6 ? int(rng, 0, 8) : 0;
  const s = createInitialGameState(0, 12, 3, difficulty, {
    mode: horizon ? "horizon" : "classic",
    origin: origin ?? undefined,
    seal,
    seedBase: `matrix:${n}`,
  });
  s.currentRound = int(rng, 1, s.maxRounds);
  s.money = pick(rng, [0, 1, 7, int(rng, 0, 60), int(rng, 0, 900), -12]);
  s.shipLevel = int(rng, 0, origin === "wind_keeper" ? 2 : 3);
  s.orderCount = int(rng, 0, 4);
  s.rumorsThisRound = rng() < 0.6 ? 0 : int(rng, 1, 3);
  s.originRerollLeg = int(rng, 0, 3);
  // Fit the hold through the real installer, with some modules swapped in and
  // out on the way, so a fee a module left behind would show below.
  const logs: LogLine[] = [];
  const wanted = some(rng, MODULES, int(rng, 0, s.shipLevel));
  for (const [slot, m] of wanted.entries()) {
    const spare = MODULES.filter(
      (x) => !wanted.includes(x) && !s.equippedModules.includes(x),
    );
    if (rng() < 0.5) {
      E.equipModule(s, pick(rng, spare), null, logs);
      E.equipModule(s, m, slot, logs);
    } else E.equipModule(s, m, null, logs);
  }
  // A Wind Keeper may still have last round's boon, and never drafts it twice.
  let wind: Boon | null = null;
  if (origin === "wind_keeper" && rng() < 0.75) {
    wind = pick(rng, BOONS);
    E.applyBoon(s, wind, []);
    carryWind(s, wind.id);
    s.activeBoonId = null;
  }
  const boon: Boon | null =
    rng() < 0.9
      ? pick(
          rng,
          BOONS.filter((b) => b !== wind),
        )
      : null;
  if (boon) E.applyBoon(s, boon, []);
  const lines = emptyLines();
  let curios: string[] = [];
  let edict: EdictId | null = null;
  let trait: ChartTrait | null = null;
  if (horizon) {
    s.curios = some(rng, CURIOS, int(rng, 0, 7)).map((c) => c.id);
    s.curiosSpent = s.curios.filter(
      (id) => (id === "jade_cicada" || id === "imperial_writ") && rng() < 0.4,
    );
    curios = s.curios.filter((id) => !s.curiosSpent.includes(id));
    const pieces = [
      ...wanted,
      ...CURIOS.filter((c) => s.curios.includes(c.id)),
      ...(boon ? [boon] : []),
      ...(wind ? [wind] : []),
    ];
    for (const p of pieces) if (p.line) lines[p.line]++;
    s.burdens = some(
      rng,
      ["under_watch", "owed_favor", "ill_repute"],
      pick(rng, [0, 0, 1, 2, 3]),
    );
    const carried = pick(rng, EDICTS).id;
    const now = rng() < 0.6;
    s.assessments = [
      {
        leg: 1,
        round: now ? s.currentRound : s.currentRound + 1,
        final: false,
        demand: { kind: "tribute", gold: int(rng, 20, 400) },
        edict: carried,
        // The Emperor's demand once chosen; a fleet leaves none to choose.
        ...(origin === "uncrowned_emperor" && !fleet
          ? { terms: { other: null } }
          : {}),
      },
    ];
    if (now && origin !== "uncrowned_emperor") edict = carried;
    if (rng() < 0.7) trait = pick(rng, CHART_TRAITS);
    s.chart = {
      leg: 1,
      rounds: [s.currentRound],
      columns: [],
      traits: { [PORT]: trait ?? "temple" },
    };
    // A trait counts only once the ship has called at its port.
    if (trait) s.portOfCall = PORT;
  }
  if (rng() < 0.2 && difficulty === "monsoon") s.brokerTippedPirates = true;

  const k: Kit = {
    boon: boon?.id ?? null,
    wind: wind?.id ?? null,
    modules: wanted.map((m) => m.id),
    curios,
    lines,
    horizon,
    origin,
    seal,
    edict,
    trait,
    burdens: [...s.burdens],
    talents: { vat: false, edict: false, floor: false, convoy: false },
    ward: false,
    quiet: false,
    covered: false,
    ships: 1,
    warship: false,
    signal: false,
    lots: 0,
    skip: false,
  };
  if (fleet) {
    // A quarter of the hooks belong to another round or another voyage, and
    // must do nothing at all.
    const stamp = () => {
      const live = rng() < 0.75;
      const old = rng() < 0.5;
      return {
        live,
        epoch: s.voyageEpoch - (!live && old ? 1 : 0),
        round: s.currentRound - (!live && !old ? 1 : 0),
      };
    };
    const yes = (p = 0.5) => rng() < p;
    const f = stamp();
    const ships = int(rng, 1, 4);
    s.formation = {
      epoch: f.epoch,
      round: f.round,
      ships,
      raidSeed: `convoy:${n}`,
      wide: yes(),
    };
    if (f.live) k.ships = ships;
    const r = stamp();
    const lots = int(rng, 0, 3);
    const signal = yes(0.3);
    const warship = yes(0.4);
    s.fleetRole = {
      epoch: r.epoch,
      round: r.round,
      extraCargoLots: lots,
      freeReroll: signal,
      escortScale: warship ? 0.5 : 1,
      appliedOrders: [],
    };
    if (r.live) Object.assign(k, { signal, warship, lots });
    const q = stamp();
    const quiet = yes(0.2);
    const covered = yes(0.2);
    s.redSails = {
      epoch: q.epoch,
      round: q.round,
      raids: !quiet,
      closedPort: null,
      escortCover: covered,
    };
    if (q.live) Object.assign(k, { quiet, covered });
    const t = stamp();
    const have = { vat: yes(), edict: yes(), floor: yes(), convoy: yes() };
    const ward = yes(0.2);
    const lot = yes() ? 1 : 0;
    s.fleetTalents = {
      epoch: t.epoch,
      round: t.round,
      extraCargoLots: lot,
      vatScale: have.vat ? 0.5 : 1,
      formationCut: have.convoy ? 0.15 : 0,
      freightFloor: have.floor ? 3 : 0,
      raidWard: ward,
      edictScale: have.edict ? 0.5 : 1,
    };
    if (t.live) {
      k.talents = have;
      k.ward = ward;
      k.lots += lot;
    }
    const v = stamp();
    const skip = yes(0.2);
    s.fleetTidings = { epoch: v.epoch, round: v.round, skipPurchase: skip };
    if (v.live) k.skip = skip;
  }
  return { s, k, rng };
}

function orderOf(rng: Rng, id: number): OrderCard {
  if (rng() < 0.6) {
    const good = pick(rng, FINISHED);
    const required = pick(rng, [1, 2, 3, int(rng, 1, 40)]);
    const reward = required * int(rng, 20, 170) + int(rng, 0, required);
    return {
      id,
      demandPort: PORT,
      resources: [{ type: good, required }],
      reward,
      totalItems: required,
      isProductOrder: true,
      isBrokerFavor: rng() < 0.3 || undefined,
    };
  }
  // Raw loads, and the mixed and finished goods of a Mandate or a Levy.
  const imperial = rng() < 0.3;
  const goods = some(
    rng,
    imperial ? [...RAW, ...FINISHED] : RAW,
    int(rng, 1, 3),
  );
  const resources = goods.map((type) => ({ type, required: int(rng, 1, 6) }));
  return {
    id,
    demandPort: PORT,
    resources,
    reward: int(rng, 1, 600),
    totalItems: resources.reduce((a, r) => a + r.required, 0),
    isProductOrder: false,
    isMandate: imperial || undefined,
    isBrokerFavor: (!imperial && rng() < 0.2) || undefined,
  };
}

// Collecting what disagrees

const wrong = new Map<string, string[]>();
let compared = 0;
function same(rule: string, n: number, k: Kit, got: number, want: number) {
  compared++;
  if (Math.abs(got - want) < 1e-9) return;
  const list = wrong.get(rule) ?? [];
  wrong.set(rule, list);
  if (list.length < 3)
    list.push(`case ${n}: engine ${got}, card ${want}, ${JSON.stringify(k)}`);
}
const check = (rule: string, says: string) =>
  test(says, () => {
    const list = wrong.get(rule);
    assert(!list, `${rule}:\n      ${(list ?? []).join("\n      ")}`);
  });

// The Broker's cut has its own curve, so it is held to what it promises: he
// never takes a sale below nothing, no favor pays past 200 Gold, and his cut
// is a quarter lighter in his own Age.
function checkBroker(
  n: number,
  k: Kit,
  sale: number,
  age: AgeId | null,
  cut: number,
) {
  // Subtract the ceiling of the positive remainder from 200 to avoid
  // rounding away the last fraction of a Gold on a large sale.
  const plain =
    sale - 200 + Math.max(1, Math.ceil(200 * Math.exp(-sale / 200)));
  same("broker curve", n, k, brokersFavorCommission(sale, null), plain);
  same("broker sale below nothing", n, k, Math.max(0, cut - sale), 0);
  same("broker cut negative", n, k, Math.min(0, cut), 0);
  same("broker cap", n, k, Math.max(0, sale - plain - 200), 0);
  same("broker age", n, k, cut, age === "broker" ? part(plain, 3, 4) : plain);
}

// Every Boon, with every set of Modules, on every good

const AGES: (AgeId | null)[] = [null, "lender", "trader", "broker"];

for (const horizon of [false, true]) {
  const sets: number[][] = [[]];
  for (let a = 0; a < MODULES.length; a++) {
    sets.push([a]);
    for (let b = a + 1; b < MODULES.length; b++) {
      sets.push([a, b]);
      for (let c = b + 1; c < MODULES.length; c++) {
        sets.push([a, b, c]);
        if (horizon)
          for (let d = c + 1; d < MODULES.length; d++) sets.push([a, b, c, d]);
      }
    }
  }
  let n = 0;
  for (const boon of [null, ...BOONS]) {
    for (const set of sets) {
      n++;
      const s = createInitialGameState(0, 12, 0, "open_waters", {
        mode: horizon ? "horizon" : "classic",
        origin: "imperial_clerk",
      });
      s.shipLevel = 3;
      s.orderCount = 1;
      if (set.length === 4) s.curios = ["lubans_rule"];
      for (const i of set) E.equipModule(s, MODULES[i], null, []);
      assertEqual(
        s.equippedModules.length,
        set.length,
        "all test modules installed",
      );
      if (boon) E.applyBoon(s, boon, []);
      const lines = emptyLines();
      if (set.length === 4) lines.freight++;
      if (horizon)
        for (const p of [...s.equippedModules, ...(boon ? [boon] : [])])
          if (p.line) lines[p.line]++;
      const k: Kit = {
        boon: boon?.id ?? null,
        wind: null,
        modules: s.equippedModules.map((m) => m.id),
        curios: [...s.curios],
        lines,
        horizon,
        origin: horizon ? "imperial_clerk" : null,
        seal: 0,
        edict: null,
        trait: null,
        burdens: [],
        talents: { vat: false, edict: false, floor: false, convoy: false },
        ward: false,
        quiet: false,
        covered: false,
        ships: 1,
        warship: false,
        signal: false,
        lots: 0,
        skip: false,
      };
      for (const [i, good] of [...RAW, ...FINISHED].entries()) {
        const units = 1 + ((n + i) % 12);
        const product = FINISHED.includes(good);
        const o: OrderCard = {
          id: i,
          demandPort: PORT,
          resources: [{ type: good, required: units }],
          reward: units * (product ? 40 + ((n * 7 + i) % 110) : 9) + (n % 3),
          totalItems: units,
          isProductOrder: product,
        };
        const rule = saleRule(s, k, o, false);
        const quote = E.quoteOrder(s, o);
        same("freight", n, k, quote.freight, rule.freight);
        same("vat", n, k, quote.vat, rule.vat);
        same("payout", n, k, quote.payout, rule.pay);
        if (!product) {
          const card: ResourceCard = {
            id: i,
            port: PORT,
            resources: [{ type: good, quantity: units }],
            totalCost: units * (3 + (n % 20)),
            isProductCard: false,
          };
          same(
            "market price",
            n,
            k,
            E.getCardFinalCost(s, card),
            cardRule(k, card),
          );
        }
      }
      for (const w of WORKER_TYPES)
        same("wage", n, k, E.getHireCost(s, w.id), wageRule(k, w.id, 0));
      for (const p of [-5, 0, 1, 99, 100, 777])
        same("income tax", n, k, E.calcIncomeTax(s, p), taxRule(s, k, p));
      same("raid odds", n, k, E.raidChance(s) * 100, oddsRule(s, k));
      same("escort", n, k, E.escortCost(s), escortRule(s, k));
      same("upkeep", n, k, maintenanceDue(s), upkeepRule(s, k));
      s.shipLevel = n % 3;
      same("upgrade", n, k, E.shipUpgradePrice(s), upgradeRule(s, k));
    }
  }
}
const exhaustive = compared;

// Random captains

const seen = new Set<string>();
let raidsMet = 0;
let raidsExpected = 0;
let raidsSpread = 0;
let kilnBatches = 0;
let kilnDoubled = 0;
for (let n = 0; n < RANDOM_CASES; n++) {
  const { s, k, rng } = captain(n);
  const turn = `matrix:${n}:V3:R${s.currentRound}`;
  for (const id of [k.boon, ...k.modules, ...k.curios, k.edict, k.trait])
    if (id) seen.add(id);
  for (const id of [k.origin, ...k.burdens]) if (id) seen.add(id);
  if (k.wind && k.boon) seen.add("two winds");
  same("fittings", n, k, s.equippedModules.length, k.modules.length);
  for (const [slot, id] of k.modules.entries())
    same("fittings", n, k, Number(s.equippedModules[slot]?.id === id), 1);
  same("active trait", n, k, Number(E.activeChartTrait(s) === k.trait), 1);
  same("active edict", n, k, Number(E.activeEdict(s) === k.edict), 1);
  for (const { id } of TRADE_LINES) {
    const first = lit(k, id, 1);
    const capstone = lit(k, id, 2);
    same("line threshold", n, k, +E.lineLit(s, id, 2), +first);
    same("line threshold", n, k, +E.lineLit(s, id, 3), +capstone);
    if (first) seen.add(`${id}:lit`);
    if (capstone) seen.add(`${id}:capstone`);
  }

  // A purchase: the price on the card is the Gold that leaves the purse.
  const goods = some(rng, rng() < 0.8 ? RAW : FINISHED, int(rng, 1, 3));
  const card: ResourceCard = {
    id: 0,
    port: PORT,
    resources: goods.map((type) => ({ type, quantity: int(rng, 1, 8) })),
    totalCost: int(rng, 0, 260),
    isProductCard: FINISHED.includes(goods[0]),
  };
  same("market price", n, k, E.getCardFinalCost(s, card), cardRule(k, card));
  {
    // Give the captain exactly the quoted price, a coin less, or the
    // original purse. Include duplicate marks and repeat submissions.
    const want = cardRule(k, card);
    const funds = [want, want - 1, s.money][n % 3];
    // A volunteer sits out the market even if a stale lot remains.
    const accepted = !k.skip && (want === 0 || funds >= want);
    const spent = accepted ? want : 0;
    const g: GameState = {
      ...s,
      money: funds,
      phase: 1,
      resourceCards: [card],
      purchasedCards: [],
      inventory: { ...s.inventory },
    };
    const plan = E.planPurchases(g, [0, 0]);
    E.purchaseCard(g, 0, []);
    E.purchaseCard(g, 0, []);
    for (const snap of [plan.after, g]) {
      same("purchase settled", n, k, snap.purchaseCount, +accepted);
      same("purchase settled", n, k, snap.money, funds - spent);
      same("purchase settled", n, k, snap.roundCosts, spent);
      same("purchase settled", n, k, snap.materialCosts, spent);
      for (const r of card.resources) {
        const delta =
          (snap.inventory[r.type] ?? 0) - (s.inventory[r.type] ?? 0);
        same("purchase settled", n, k, delta, accepted ? r.quantity! : 0);
      }
    }
  }

  // Orders: the quote against the rule, then the sale against the quote.
  const o = orderOf(rng, 5);
  const tipped = rng() < 0.4;
  if (tipped) s.revealedIntel = [{ item: goods[0], port: PORT, orderId: 5 }];
  const age = pick(rng, AGES);
  // The board it hangs on, with another order beside it.
  const rival = { ...orderOf(rng, 6), reward: int(rng, 1, 900) };
  s.customerCards = rng() < 0.5 ? [o, rival] : [rival, o];
  const rule = saleRule(s, k, o, tipped);
  const quote = E.quoteOrder(s, o, age);
  same("freight", n, k, quote.freight, rule.freight);
  same("vat", n, k, quote.vat, rule.vat);
  same("payout", n, k, quote.payout + quote.commission, rule.pay);
  same("save guard", n, k, +(rule.pay > 4 * o.reward), 0);
  if (o.isBrokerFavor) checkBroker(n, k, rule.pay, age, quote.commission);
  else same("broker cut on another order", n, k, quote.commission, 0);
  {
    const g = structuredClone(s);
    g.phase = 2;
    for (const r of o.resources)
      g.inventory[r.type] = (g.inventory[r.type] ?? 0) + r.required!;
    // With the goods aboard, the Empty Gourd may pay where it did not before.
    const rule = saleRule(g, k, o, tipped);
    const quote = E.quoteOrder(g, o, age);
    if (o.isBrokerFavor) checkBroker(n, k, rule.pay, age, quote.commission);
    same("payout", n, k, quote.payout + quote.commission, rule.pay);
    same("save guard", n, k, +(rule.pay > 4 * o.reward), 0);
    const refunded =
      k.modules.includes("salvage_crane") &&
      rule.freight > 0 &&
      createRng(`${turn}:order:5:salvage`)() * 100 < 30;
    const audited =
      k.modules.includes("tax_evasion") &&
      createRng(`${turn}:order:5:audit`)() * 100 < 15;
    const freight = refunded ? 0 : rule.freight;
    const payout = rule.pay - quote.commission;
    const reputation =
      payout -
      freight +
      (k.curios.includes("chicken_cup") &&
      o.resources.some((r) => CHARTER.includes(r.type))
        ? 12
        : 0);
    const logs: LogLine[] = [];
    E.completeOrder(g, 5, logs, age);
    const receipt = g.customerCards.find((c) => c.id === 5)!.receipt!;
    same(
      "salvage",
      n,
      k,
      logs.filter((l) => l.key === "orders.salvage").length,
      +refunded,
    );
    same(
      "audit",
      n,
      k,
      logs.filter((l) => l.key === "orders.audit").length,
      +audited,
    );
    same(
      "sale",
      n,
      k,
      g.money,
      s.money + payout - freight - (audited ? 20 : 0),
    );
    same("sale", n, k, g.orderCount, s.orderCount + 1);
    same("sale", n, k, g.roundCosts - s.roundCosts, freight);
    same("sale", n, k, g.roundRevenue - s.roundRevenue, payout);
    same("sale", n, k, g.vatPaid - s.vatPaid, rule.vat);
    same("reputation", n, k, g.score - s.score, reputation);
    same("receipt", n, k, receipt.payout, payout);
    same("receipt", n, k, receipt.reputation, reputation);
    same("receipt", n, k, receipt.freight, freight);
    same("receipt", n, k, receipt.audit, audited ? 20 : 0);
    for (const r of o.resources)
      same(
        "goods delivered",
        n,
        k,
        g.inventory[r.type],
        s.inventory[r.type] ?? 0,
      );
  }

  // Artisans: wages, what they make, and who arrives skilled.
  {
    const g = structuredClone(s);
    // Hire every trade with the final charter open. Restore the sampled
    // round and tier for its specific production rolls and maintenance.
    g.difficulty = "open_waters";
    g.currentRound = 9;
    g.phase = "worker_mgmt";
    g.money = 5000;
    let bill = 0;
    for (const [trades, w] of WORKER_TYPES.entries()) {
      const wage = wageRule(k, w.id, trades);
      same("wage", n, k, E.getHireCost(g, w.id), wage);
      const quoted = E.hireQuote(g, w.id);
      E.hireWorker(g, w.id, []);
      same("hire quote", n, k, quoted, wageRule(k, w.id, trades + 1));
      same("hire quote", n, k, quoted, E.getHireCost(g, w.id));
      bill += wageRule(k, w.id, WORKER_TYPES.length);
      const skilled =
        k.trait === "guild_hall" ||
        (k.curios.includes("weavers_thimble") &&
          ["weaver", "master"].includes(w.id)) ||
        (k.curios.includes("glaziers_seal") &&
          ["potter", "coppersmith"].includes(w.id));
      same("skilled hire", n, k, +g.workers[w.id][0].isSkilled, +skilled);
    }
    g.difficulty = s.difficulty;
    g.currentRound = s.currentRound;
    const w = pick(rng, WORKER_TYPES);
    const hand = g.workers[w.id][0];
    hand.isSkilled = rng() < 0.5;
    const wasSkilled = hand.isSkilled;
    hand.task = "Brocade";
    const extra =
      (blows(k, "artisan_inspiration") ? 1 : 0) +
      (k.modules.includes("artisans_workshop") ? 1 : 0) +
      (lit(k, "crew", 2) ? 1 : 0);
    const held = g.inventory.Brocade ?? 0;
    // Beside it, a batch from the kiln, which one boon may double.
    const other = g.workers[w.id === "potter" ? "coppersmith" : "potter"][0];
    other.task = pick(rng, CHARTER);
    const kiln = other.task;
    const kilnHeld = g.inventory[kiln] ?? 0;
    const kilnMade = (other.isSkilled ? 2 : 1) + extra;
    const silk = g.inventory.Silk ?? 0;
    E.processProduction(g, []);
    const made = (wasSkilled ? 2 : 1) + extra;
    same("production", n, k, (g.inventory.Brocade ?? 0) - held, made);
    const fired = (g.inventory[kiln] ?? 0) - kilnHeld;
    if (blows(k, "kiln_transmutation")) {
      kilnBatches++;
      if (fired === 2 * kilnMade) kilnDoubled++;
    }
    const doubled =
      blows(k, "kiln_transmutation") && createRng(`${turn}:kiln`)() * 2 < 1;
    same("production", n, k, fired, doubled ? 2 * kilnMade : kilnMade);
    same("production", n, k, g.roundProduction?.[kiln] ?? Number.NaN, fired);
    same(
      "silk spun",
      n,
      k,
      (g.inventory.Silk ?? 0) - silk,
      k.modules.includes("mulberry_deck")
        ? Math.min(3, 1 + part(silk, 1, 4))
        : 0,
    );
    const after = k.curios.includes("foremans_whistle") ? 1 : 2;
    same("promotion", n, k, +hand.isSkilled, +(wasSkilled || made >= after));
    const upkeep = upkeepRule(s, k);
    same("upkeep", n, k, maintenanceDue(g), upkeep);
    g.assessments = [];
    g.phase = 3;
    E.finishSettlement(g, []);
    same("bills paid", n, k, g.money, 5000 - bill - upkeep);
  }

  // The Shipyard, the tax and the raid.
  same("upgrade", n, k, E.shipUpgradePrice(s), upgradeRule(s, k));
  same(
    "module draft",
    n,
    k,
    moduleDraftSize(s),
    k.origin === "shipwrights_daughter" || k.trait === "shipyard" ? 4 : 3,
  );
  const profit = pick(rng, [int(rng, -200, 60), int(rng, 0, 3000)]);
  same("income tax", n, k, E.calcIncomeTax(s, profit), taxRule(s, k, profit));
  same("raid odds", n, k, E.raidChance(s) * 100, oddsRule(s, k));
  // Twice Woken looks twice, all through the last leg.
  const lastLeg = { fair_winds: 5, open_waters: 9, monsoon: 13 }[s.difficulty];
  const once = oddsRule(s, k) / 100;
  const risk =
    k.seal >= 8 && s.currentRound >= lastLeg ? once + (1 - once) * once : once;
  same("raid risk", n, k, E.raidRisk(s) * 100, risk * 100);
  same("escort", n, k, E.escortCost(s), escortRule(s, k));
  {
    const g = structuredClone(s);
    g.phase = 3;
    const barred = k.edict === "admiralty_envoy" || k.covered;
    same("escort hired", n, k, +E.escortAvailable(g), +!barred);
    E.hireEscort(g, []);
    same("escort hired", n, k, +g.escortHired, +!barred);
    same(
      "escort hired",
      n,
      k,
      g.money,
      s.money - (barred ? 0 : escortRule(s, k)),
    );
    same("escort hired", n, k, +g.pirateAttackResolved, +!barred);
    E.resolvePirateAttack(g, []);
    if (!barred)
      same("escort holds", n, k, g.money, s.money - escortRule(s, k));
    // Then the same captain without one.
    const bare = structuredClone(s);
    const logs: LogLine[] = [];
    bare.phase = 3;
    E.resolvePirateAttack(bare, logs);
    const stream = k.ships >= 2 ? `convoy:${n}` : turn;
    const first = createRng(`${stream}:raid`)() < once;
    const retry =
      !first &&
      k.seal >= 8 &&
      s.currentRound >= lastLeg &&
      createRng(`${stream}:raid2`)() < once;
    const struck = logs.some((l) => /^pirates\.(lost|arrows)/.test(l.key));
    same("raid roll", n, k, +struck, +(first || retry));
    same(
      "raid roll",
      n,
      k,
      +logs.some((l) => l.key === "pirates.secondSail"),
      +retry,
    );
    raidsExpected += risk;
    raidsSpread += risk * (1 - risk);
    if (struck) raidsMet++;
    same(
      "a raid takes the purse",
      n,
      k,
      bare.money,
      raidRule(s, k, first || retry),
    );
  }

  // Rumors: the price quoted, the price paid and the number that arrive.
  const rumor = rumorRule(s, k);
  const told = E.rumorQuote(s);
  same("rumor price", n, k, told.cost, rumor.cost);
  same("rumors sold", n, k, told.paid + told.free, rumor.paid + rumor.free);
  {
    const g = structuredClone(s);
    g.phase = 1;
    g.money = 200;
    g.revealedIntel = [];
    g.phase2DemandTags = some(rng, [...RAW, ...FINISHED], int(rng, 0, 5));
    const waiting = g.phase2DemandTags.length;
    const asked = E.rumorQuote(g);
    const heard: LogLine[] = [];
    E.purchaseIntel(g, heard);
    same("rumor quote kept", n, k, 200 - g.money, asked.cost);
    same(
      "rumor quote kept",
      n,
      k,
      g.revealedIntel.length,
      asked.paid + asked.free,
    );
    same(
      "who waives the fee",
      n,
      k,
      +heard.some((l) => l.key === "broker.feeWaived"),
      +(waiting > 0 && k.trait === "customs_house"),
    );
    const paid = Math.min(waiting, rumor.paid);
    const lantern = rumor.cost < rumor.paid * rumor.each && paid > 0 ? 1 : 0;
    const delivered = Math.min(waiting, rumor.paid + rumor.free);
    let leak = false;
    if (s.difficulty === "monsoon" && !s.brokerTippedPirates) {
      for (let i = 0; i < delivered; i++) {
        const draw = createRng(`${turn}:rumor:${i}`);
        draw(); // good
        draw(); // port
        if (draw() * 100 < 30) leak = true;
      }
    }
    same(
      "broker leak",
      n,
      k,
      +g.brokerTippedPirates,
      +(s.brokerTippedPirates || leak),
    );
    same(
      "broker leak",
      n,
      k,
      heard.filter((l) => l.key === "broker.corrupt").length,
      +leak,
    );
    same("rumors paid", n, k, 200 - g.money, (paid - lantern) * rumor.each);
    same("rumors heard", n, k, g.revealedIntel.length, delivered);
    // A thin purse buys what it can, and is never pushed below nothing.
    const thin = structuredClone(s);
    thin.phase = 1;
    thin.money = int(rng, 0, 3);
    thin.phase2DemandTags = ["Hemp", "Tea", "Silk"];
    const before = thin.money;
    const allowance = Number(rumor.cost < rumor.paid * rumor.each);
    const bought = rumor.each
      ? Math.min(rumor.paid, Math.floor(before / rumor.each) + allowance)
      : rumor.paid;
    E.purchaseIntel(thin, []);
    same(
      "a thin purse",
      n,
      k,
      before - thin.money,
      (bought - allowance) * rumor.each,
    );
    same(
      "a thin purse",
      n,
      k,
      thin.revealedIntel.length - s.revealedIntel.length,
      bought ? bought + rumor.free : 0,
    );
  }
  same("reroll", n, k, E.boonRerollCost(s), rerollRule(s, k));

  // The demand on an Assessment, rounded up to whole Gold.
  if (k.horizon) {
    const a = s.assessments[0];
    const gold = a.demand.kind === "tribute" ? a.demand.gold : 0;
    const scale = demandRule(k);
    // The Emperor pays a quarter more for the choice, on top of every rule.
    const whole = scale * BigInt(a.terms ? 125 : 100);
    const unit = BigInt(10) ** BigInt(12);
    const due = Number((BigInt(gold) * whole + unit - BigInt(1)) / unit);
    const got = scaledDemand(s, a);
    same("demand", n, k, got.kind === "tribute" ? got.gold : -1, due);
    same("demand scale", n, k, demandScale(s), Number(scale) / 1e10);
    const toll = k.origin === "dragon_debtor" ? 50 : 0;
    same("dragon king", n, k, E.dragonKingDue(s), toll);
    const held = scaledDemand(s, {
      ...a,
      demand: { kind: "feat", feat: "hold_gold", gold },
    });
    same(
      "hold gold",
      n,
      k,
      held.kind === "feat" && held.feat === "hold_gold" ? held.gold : -1,
      due,
    );

    const count = int(rng, 2, 6);
    const feat = scaledDemand(s, {
      ...a,
      demand: { kind: "feat", feat: "orders", count },
    });
    const asked =
      feat.kind === "feat" && feat.feat === "orders" ? feat.count : 0;
    // Exact half up rounding. A change of at least 10% must move one unit.
    const nearest = Number((BigInt(count) * whole + unit / BigInt(2)) / unit);
    const step =
      Math.abs(Number(whole - unit)) >= 1e11
        ? Math.sign(Number(whole - unit))
        : 0;
    const units = nearest === count ? count + step : nearest;
    same("orders due", n, k, asked, Math.max(1, units));

    const levy = scaledDemand(s, {
      ...a,
      demand: {
        kind: "levy",
        port: "Quanzhou Port",
        reward: 25,
        resources: [
          { type: "Hemp", required: count - 1 },
          { type: "Silk", required: 1 },
        ],
      },
    });
    const total = Math.max(2, units);
    // With two goods a tie awards the spare unit to the first good.
    const silk = Math.max(1, Math.ceil(total / count - 0.5));
    const goods = levy.kind === "levy" ? levy.resources : [];
    same("levy", n, k, goods[0]?.required ?? -1, total - silk);
    same("levy", n, k, goods[1]?.required ?? -1, silk);
  }
}

// The boards a round opens with

for (let n = 0; n < BOARD_CASES; n++) {
  const { s, k, rng } = captain(100000 + n);
  s.tidewatchSurge = rng() < 0.3;
  const legs = { fair_winds: [4], open_waters: [4, 8], monsoon: [6, 12] };
  const opens: Record<Difficulty, number[]> = k.horizon
    ? legs
    : { fair_winds: [], open_waters: [3, 7], monsoon: [5, 10] };
  const wider = { fair_winds: [2], open_waters: [2, 2], monsoon: [2, 3] };
  let size = 6;
  opens[s.difficulty].forEach((after, i) => {
    if (s.currentRound > after) size += wider[s.difficulty][i];
  });
  const lots = k.skip
    ? 0
    : Math.max(
        1,
        size +
          (s.tidewatchSurge ? 1 : 0) -
          (k.edict === "grain_inspector" ? (k.talents.edict ? 1 : 2) : 0) +
          (k.trait === "market_day" ? 2 : 0) -
          (k.ships >= 2 ? 1 : 0) +
          k.lots,
      );
  s.portOfCall = k.trait ? PORT : null;
  E.startPhase1(s, { seedBase: s.seedBase }, []);
  same("cargo lots", n, k, s.resourceCards.length, lots);
  same("Farsight", n, k, s.revealedIntel.length, blows(k, "farsight") ? 1 : 0);
  same("rumors reset", n, k, s.rumorsThisRound, 0);
  s.assessments = s.assessments.filter((a) => a.demand.kind !== "levy");
  E.startPhase2(s, { seedBase: s.seedBase }, []);
  const mandate = s.customerCards.filter((c) => c.isMandate).length;
  same(
    "trade orders",
    n,
    k,
    s.customerCards.length - mandate,
    size -
      (k.seal >= 3 ? 1 : 0) +
      (blows(k, "merchants_converge") ? 1 : 0) +
      (k.curios.includes("teahouse_token") ? 1 : 0),
  );
  same(
    "card numbers repeat",
    n,
    k,
    new Set(s.customerCards.map((c) => c.id)).size,
    s.customerCards.length,
  );
  for (const tip of s.revealedIntel) {
    const c = s.customerCards.find((x) => x.id === tip.orderId);
    same(
      "a tip brings its order",
      n,
      k,
      +!!c?.resources.some((r) => r.type === tip.item),
      1,
    );
  }
  // The round's Boon draft: none on a round of Rites, never a repeat.
  E.startBoonDrafting(s, []);
  const offered = s.boonChoices.map((b) => b.id);
  same(
    "boons offered",
    n,
    k,
    offered.length,
    k.edict === "ministry_of_rites"
      ? 0
      : k.curios.includes("incense_clock")
        ? 4
        : 3,
  );
  same("the blowing boon", n, k, +offered.includes(k.wind ?? ""), 0);
  s.money = 100;
  const fee = rerollRule(s, k);
  E.swapBoonChoices(s, []);
  if (k.edict === "ministry_of_rites") same("no reroll", n, k, s.money, 100);
  else {
    same("reroll paid", n, k, 100 - s.money, fee);
    same(
      "a reroll repeats",
      n,
      k,
      s.boonChoices.filter((b) => offered.includes(b.id)).length,
      0,
    );
  }
}

console.log(
  `${exhaustive.toLocaleString("en")} figures from the full Boon and Module grid, ` +
    `${(compared - exhaustive).toLocaleString("en")} from random captains`,
);

suite("every order pays what the cards promise");
test("VAT changes from sale margin to a positive tax subtotal before discounts", () => {
  const s = createInitialGameState();
  s.modifierFlags.vat_discount = 0.5;
  const breakdown = E.explainVAT(s, "Sachet", 152);
  const html = renderToStaticMarkup(
    createElement(PriceBreakdownTooltip, { breakdown }),
  );
  assert(html.includes("= 5g"), "100 Gold of margin yields 5 Gold of VAT");
  assert(html.includes("−3g"), "the discount takes 3 Gold off");
  for (const good of FINISHED) {
    for (const margin of [-1, 0, 1, 19, 20, 21, 39, 40, 41, 100]) {
      const b = E.explainVAT(s, good, COST_TWICE[good] / 2 + margin);
      const total = b.steps.reduce((n, step) => n + step.delta, b.base);
      assertEqual(
        total,
        Math.max(0, part(margin, 1, 40)),
        `${good} margin ${margin}`,
      );
      assertEqual(b.final, total, `${good} VAT steps reconcile`);
    }
  }
});

test("the income tax ledger preserves fractional rates after both module scales", () => {
  const hold = MODULES.find((m) => m.id === "smugglers_hold")!;
  const ledger = MODULES.find((m) => m.id === "tax_evasion")!;
  const shelter = BOONS.find((b) => b.id === "tax_shelter")!;
  // Columns are neither module, Hold, Ledger, both. In Horizon any two of
  // those modules and the Boon also activate the Ledger line's 2-point cut.
  const loadouts = [[], [hold], [ledger], [hold, ledger]];
  for (const [mode, customs, sheltered, rates] of [
    ["classic", false, false, [10, 12, 5, 6]],
    ["classic", false, true, [5, 6, 2.5, 3]],
    ["horizon", false, false, [10, 12, 5, 4.8]],
    ["horizon", false, true, [5, 3.6, 1.5, 1.8]],
    ["horizon", true, false, [15, 18, 7.5, 7.8]],
    ["horizon", true, true, [10, 9.6, 4, 4.8]],
  ] as const) {
    for (const [i, mods] of loadouts.entries()) {
      const s = createInitialGameState(0, 12, 0, "open_waters", { mode });
      s.shipLevel = 2;
      if (customs) {
        s.chart = {
          leg: 1,
          rounds: [1],
          columns: [],
          traits: { [PORT]: "customs_house" },
        };
        s.portOfCall = PORT;
      }
      if (sheltered) E.applyBoon(s, shelter, []);
      for (const mod of mods) E.equipModule(s, mod, null, []);
      s.roundRevenue = s.money = 1000;
      s.phase = 4;
      const logs: LogLine[] = [];
      E.skipUpgrade(s, logs);
      const bill = logs.find((line) => line.key === "tax.income");
      assert(bill !== undefined, "income tax charged");
      assertEqual(bill.params.gold, rates[i] * 10, "Gold paid on 1,000");
      assertEqual(bill.params.percent, rates[i], "displayed rate");
    }
  }
});
check("freight", "freight follows every discount, floor, cap and edict");
check("vat", "VAT follows every halving and doubling");
check("payout", "every bonus and cut lands on the goods it names, in turn");
check("save guard", "no stack of bonuses passes what the save guard allows");
check("sale", "a completed order moves exactly the quoted Gold");
check("reputation", "Reputation moves by the profit, and the Chicken Cup's 12");
check("goods delivered", "a completed order takes exactly its goods");
check(
  "salvage",
  "each refund follows the order's 30% roll and requires positive freight",
);
check("audit", "each audit follows its own 15% roll");
check(
  "receipt",
  "receipts record actual payout, freight, audit and Reputation",
);

suite("the Broker's Favor keeps its promises");
test("a large Favor rounds the payout down before the Age discounts its commission", () => {
  const g = createInitialGameState(0, 20, 0, "monsoon", {
    mode: "horizon",
    solo: true,
    seedBase: "favor-cap",
  });
  g.currentRound = 14;
  g.shipLevel = 3;
  g.inventory.Sachet = 35;
  g.portOfCall = "Quanzhou Port";
  g.chart = {
    leg: 3,
    rounds: [13, 14, 15, 16],
    columns: [],
    traits: { [g.portOfCall]: "pirate_waters" },
  };
  g.curios = ["quanzhou_abacus", "empty_gourd"];
  for (const id of ["silk_monopoly", "mulberry_deck", "artisans_workshop"])
    E.equipModule(
      g,
      MODULES.find((m) => m.id === id)!,
      null,
      [],
    );
  E.applyBoon(
    g,
    BOONS.find((b) => b.id === "silk_wind")!,
    [],
  );
  E.startPhase2(g, { seedBase: g.seedBase }, []);
  E.callBrokersFavor(g, "Sachet", 35, []);
  const order = g.customerCards.find((o) => o.isBrokerFavor)!;
  // 3,990 minus 105 VAT, then Monopoly, Abacus, Gourd, Loom, Pirate Waters.
  // 3,885 → 4,662 → 5,128 → 5,640 → 6,486 → 7,783. Freight is waived.
  for (const [age, commission, net] of [
    [null, 7584, 199],
    ["broker", 5688, 2095],
  ] as const) {
    const quote = E.quoteOrder(g, order, age);
    assertEqual(
      quote.payout + quote.commission,
      7783,
      "sale after every bonus",
    );
    assertEqual(quote.commission, commission, `${age} commission`);
    assertEqual(quote.net, net, `${age} preview`);
    const sold = structuredClone(g);
    E.completeOrder(sold, order.id, [], age);
    assertEqual(sold.money - g.money, net, `${age} purse`);
    assertEqual(sold.score - g.score, net, `${age} Reputation`);
  }
});
check(
  "broker curve",
  "the Broker applies the 200 Gold payout curve after bonuses",
);
check("broker sale below nothing", "his cut never exceeds the sale");
check("broker cut negative", "his cut is never a gift");
check("broker cap", "no favor pays past 200 Gold outside his own Age");
check(
  "broker age",
  "his cut is a quarter lighter in his own Age, and in no other",
);
check("broker cut on another order", "he takes nothing from any other order");

suite("the market, the crew and the ship");
test("Dues and the purse reflect marked lots, deliveries and Gold a Feat only checks", () => {
  const game = createInitialGameState(0, 1, 0, "fair_winds", {
    mode: "horizon",
    solo: true,
  });
  const noop = () => {};
  const dues = (after: GameState) =>
    renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(HoldPanel, {
          game,
          after,
          logs: [],
          tab: "dues",
          onTab: noop,
          onRepayLoan: noop,
          convoy: {
            ventures: [],
            locked: false,
            error: null,
            clearError: noop,
            post: noop,
            contribute: noop,
          },
          myUserId: "me",
          assessment: false,
          spread: true,
        }),
      ),
    );
  game.phase = 1;
  game.money = 20;
  game.resourceCards = [
    {
      id: 0,
      port: PORT,
      resources: [{ type: "Hemp", quantity: 2, price: 3 }],
      totalCost: 6,
      isProductCard: false,
    },
  ];
  const bought = E.planPurchases(game, [0]).after;
  assert(
    dues(bought).includes("1 Gold short"),
    "basket leaves 14 against 15 maintenance",
  );
  assert(
    !dues(game).includes("Gold short"),
    "unmarking the lot clears the shortage",
  );
  game.phase = 2;
  game.money = 5;
  game.inventory.Hemp = 2;
  game.customerCards = [
    {
      id: 0,
      demandPort: PORT,
      resources: [{ type: "Hemp", required: 2 }],
      reward: 20,
      totalItems: 2,
      isProductOrder: false,
    },
  ];
  const delivered = E.planDeliveries(game, [0]).after;
  assert(dues(game).includes("10 Gold short"), "no delivery");
  assert(
    dues(delivered).includes("5 free"),
    "5 + 20 - 5 freight - 15 maintenance",
  );
  game.currentRound = 4;
  game.phase = 3;
  game.money = 69;
  game.tributeArrears = 5;
  game.assessments = [
    {
      leg: 1,
      round: 4,
      final: false,
      edict: "grain_inspector",
      demand: { kind: "feat", feat: "hold_gold", gold: 50 },
    },
  ];
  const html = dues(game);
  assert(
    html.includes("1 Gold short"),
    "15 maintenance, 5 arrears and 50 held",
  );
  assert(
    html.includes("Hold for the Feat"),
    "required balance is not a payment",
  );
  assert(!html.includes("Sell something"), "trade already closed");
  const dock = renderToStaticMarkup(
    createElement(Purse, { game, after: game }),
  );
  assert(dock.includes("needed"), "the dock never calls 70 Gold payable");
});
test("Harbor Pulse rounds a half Gold up before lot quantity and purchase discounts", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters");
  g.currentRound = 6;
  const ctx = { seedBase: "tea-price-11" };
  E.startPhase1(g, ctx, []);
  const lot = g.resourceCards[0].resources[0];
  assertEqual(lot.type, "Tea", "away from its home port");
  assertEqual(lot.quantity, 2, "two units");
  assertEqual(lot.price, 15, "14 Gold roll + 1 Gold away");
  E.applyBoon(
    g,
    BOONS.find((b) => b.id === "merchant_charm")!,
    [],
  );
  g.shipLevel = 1;
  E.equipModule(
    g,
    MODULES.find((m) => m.id === "smugglers_hold")!,
    null,
    [],
  );
  // 23 Tea out of 90 with five goods gives (23/90 - 1/5) x 3/5 =
  // 1/30, exactly half a Gold on a unit of 15. Vary by one on each side.
  for (const tea of [22, 23, 24]) {
    const tally = {
      Tea: tea,
      Hemp: 43 - tea,
      Silk: 19,
      "Porcelain Clay": 17,
      "Copper Ore": 11,
    };
    E.applyHarborPulse(g, computeHarborPulse(tally, Object.keys(tally)));
    E.startPhase1(g, ctx, []);
    const card = g.resourceCards[0];
    const unit = tea === 22 ? 15 : 16;
    assertEqual(card.resources[0].price, unit, `${tea}/90 unit price`);
    assertEqual(card.totalCost, unit * 2, `${tea}/90 lot price`);
    const expected = tea === 22 ? 21 : 22; // 30 → 25 → 21 vs. 32 → 27 → 22.
    assertEqual(E.getCardFinalCost(g, card), expected, "discounted preview");
    g.money = expected;
    E.purchaseCard(g, card.id, []);
    assertEqual(g.money, 0, "the price settles exactly");
  }
});
test("raw price ranges include the port and Pulse before single-unit discounts", () => {
  // Pearls roll 16 to 24. A full +12% Pulse applies to the home or away
  // price. Classic deals from both kinds of ports on the same board.
  for (const [port, low, high] of [
    ["Quanzhou Port", 19, 28],
    ["Guangzhou Port", 17, 26],
    [null, 17, 28],
  ] as const) {
    const g = createInitialGameState(0, 20, 0, "monsoon", {
      mode: port ? "horizon" : "classic",
      solo: !!port,
    });
    g.currentRound = 14;
    g.portOfCall = port;
    E.applyHarborPulse(g, computeHarborPulse({ Pearls: 1 }, RAW));
    E.startPhase1(g, { seedBase: "pearl-price-235" }, []);
    const plain = E.explainExpectedPrice(g, "Pearls");
    assertEqual(plain.min, low, `${port} Pearl minimum`);
    assertEqual(plain.max, high, `${port} Pearl maximum`);
    if (port === "Quanzhou Port") {
      const lot = g.resourceCards[2];
      assertEqual(lot.resources[0].type, "Pearls", "one Pearl on the board");
      assertEqual(lot.totalCost, 28, "one unit reaches the advertised maximum");
    }
    E.applyBoon(
      g,
      BOONS.find((b) => b.id === "merchant_charm")!,
      [],
    );
    g.shipLevel = 2;
    for (const id of ["foreign_quarter_pass", "smugglers_hold"])
      E.equipModule(
        g,
        MODULES.find((m) => m.id === id)!,
        null,
        [],
      );
    const discounted = (price: number) =>
      part(part(price, 85, 100) - 3, 85, 100);
    const quote = E.explainExpectedPrice(g, "Pearls");
    assertEqual(quote.min, discounted(low), `${port} discounted minimum`);
    assertEqual(quote.max, discounted(high), `${port} discounted maximum`);
    if (port === "Quanzhou Port") {
      g.money = 17; // 28 → 23 → 20 → 17
      E.purchaseCard(g, 2, []);
      assertEqual(g.money, 0, "exactly enough to buy the dearest Pearl");
    }
  }
});
test("finished goods quote the market's purchase range for one, before and after discounts", () => {
  // Port lots mark up average materials by 40% to under 80% before
  // clamping to the product range. Only Bronze Mirrors can exceed the
  // minimum at today's prices (37.5 x 1.8 rounds down to 67).
  const ranges: Record<string, [number, number]> = {
    "Linen Clothes": [30, 30],
    "Cotton Clothes": [50, 50],
    Brocade: [70, 70],
    Sachet: [95, 95],
    "Bronze Mirror": [55, 67],
    "Celadon Ware": [78, 78],
    "Foreign Balm": [100, 100],
    "Pearl String": [125, 125],
  };
  const s = createInitialGameState(0, 20, 0, "monsoon");
  s.currentRound = 14;
  const prices = new Map(FINISHED.map((good) => [good, new Set<number>()]));
  for (let n = 0; n < 512; n++) {
    E.startPhase1(s, { seedBase: `price-ranges-${n}` }, []);
    for (const card of s.resourceCards) {
      if (!card.isProductCard) continue;
      const { type, price } = card.resources[0];
      prices.get(type)!.add(price!);
    }
  }
  for (const [good, observed] of prices) {
    const [low, high] = ranges[good];
    assertEqual(Math.min(...observed), low, `${good} cheapest lot`);
    assertEqual(Math.max(...observed), high, `${good} dearest lot`);
    for (let bits = 0; bits < 4; bits++) {
      const g = createInitialGameState(0, 20, 0, "monsoon");
      g.currentRound = 14;
      g.shipLevel = 1;
      if (bits & 1)
        E.applyBoon(
          g,
          BOONS.find((b) => b.id === "merchant_charm")!,
          [],
        );
      if (bits & 2)
        E.equipModule(
          g,
          MODULES.find((m) => m.id === "smugglers_hold")!,
          null,
          [],
        );
      const discounted = (base: number) => {
        const afterCharm = bits & 1 ? part(base, 85, 100) : base;
        return bits & 2 ? part(afterCharm, 85, 100) : afterCharm;
      };
      const preview = E.explainExpectedPrice(g, good);
      assertEqual(
        preview.min,
        discounted(low),
        `${good} preview minimum, kit ${bits}`,
      );
      assertEqual(
        preview.max,
        discounted(high),
        `${good} preview maximum, kit ${bits}`,
      );
    }
  }
});
check("market price", "every lot costs what its discounts say");
check(
  "purchase settled",
  "basket and purchase agree on funds, goods and both cost ledgers",
);
check("wage", "every wage follows its cuts and surcharges");
check("hire quote", "a hire is quoted the wage it will draw");
check("skilled hire", "hires arrive skilled only when a card says so");
check("production", "every artisan makes the promised extra");
check("silk spun", "only a Mulberry Deck spins Silk, 1 to 3 by the hold");
test("Kiln Transmutation doubles about half of its batches", () => {
  const share = kilnDoubled / kilnBatches;
  assert(
    kilnBatches > 200 && Math.abs(share - 0.5) < 0.08,
    `${kilnDoubled} of ${kilnBatches}`,
  );
});
check("promotion", "artisans are promoted when the cards say");
check("upkeep", "maintenance follows the tier, seal, module and curio");
check("bills paid", "Settlement charges exactly those wages and that upkeep");
check("upgrade", "ship upgrades cost what the yard quotes");
check("module draft", "the module draft offers three, or four");
check("income tax", "income tax follows every rate and waiver");

suite("pirates and rumors");
check("raid odds", "raid odds follow every rise and cut, in order");
check("raid risk", "the risk shown counts both looks of Twice Woken");
test("raids come as often as the risk shown", () => {
  assert(
    Math.abs(raidsMet - raidsExpected) < 5 * Math.sqrt(raidsSpread),
    `${raidsMet} raids, ${raidsExpected.toFixed(1)} expected`,
  );
});
check("escort", "an escort costs its share, halved as promised");
check(
  "escort hired",
  "only an uncovered ship without the Envoy pays the quoted fee",
);
check("escort holds", "a hired escort means no raid");
check(
  "raid roll",
  "personal and convoy raid rolls match the active odds and eligible retries",
);
check(
  "a raid takes the purse",
  "a raid takes the purse, or what the ship lets it, and a quiet night pays the cricket",
);
check("rumor price", "rumors are quoted at their price");
check("rumors sold", "and in their number");
check("rumors paid", "and charged at that price, for what the Broker had");
check("rumors heard", "and all of them arrive");
check("rumor quote kept", "the last rumors are quoted as they are charged");
check("who waives the fee", "only the Customs House waives the fee");
check(
  "broker leak",
  "each rumor risks a leak on Monsoon, with at most one penalty per round",
);
check("a thin purse", "a thin purse is never pushed into debt by a rumor");
check("reroll", "a boon reroll costs what the seal, origin and signal say");

suite("demands and boards");
check("demand", "a demand is scaled by every rule and rounded up once");
check("demand scale", "the scale is the product of every rule");
check("dragon king", "only the Debtor owes the Dragon King, 50 Gold a time");
check("hold gold", "a Gold holding requirement rounds up once");
check(
  "orders due",
  "order counts round to the nearest whole order with a minimum step at 10%",
);
check(
  "levy",
  "a Levy spreads its rounded total across both goods in template order",
);
check("cargo lots", "the market deals the right number of lots");
check("trade orders", "the trade board deals the right number of orders");
check("Farsight", "Farsight reveals one rumor, and nothing else does");
check("rumors reset", "the rumor count starts over each round");
check("card numbers repeat", "no two orders share a number");
check("a tip brings its order", "every rumor brings the order it promised");
check(
  "boons offered",
  "three boons are offered, four by the Incense Clock, or none on a round of Rites",
);
check("the blowing boon", "no draft offers the boon still blowing");
check("no reroll", "a round of Rites sells no reroll");
check("reroll paid", "a reroll is charged once, at that price");
check("a reroll repeats", "a reroll shows only new boons");

suite("Effect coverage");
check("fittings", "each slot retains the requested Ship Module after a swap");
check("active trait", "a chart trait applies only after arrival");
check(
  "active edict",
  "the Edict applies only this round and spares the Uncrowned Emperor",
);
check(
  "line threshold",
  "spent Curios, both winds and the Silk Heiress use the right thresholds",
);
test("every Boon, Ship Module, Curio, Edict, trait, Origin, Burden and Trade Line", () => {
  const all = [
    ...BOONS,
    ...MODULES,
    ...CURIOS,
    ...EDICTS,
    ...ORIGINS,
    ...BURDENS,
  ].map((x) => x.id as string);
  all.push("two winds", ...CHART_TRAITS);
  for (const { id } of TRADE_LINES) all.push(`${id}:lit`, `${id}:capstone`);
  const missed = all.filter((id) => !seen.has(id));
  assert(missed.length === 0, `never met: ${missed.join(", ")}`);
});
test("every disagreement above was reported", () => {
  const rules = [...wrong.keys()];
  assert(rules.length === 0, rules.join(", "));
});

process.exit(summary() ? 0 : 1);

import { deepStrictEqual } from "node:assert";
import { roundDues } from "../../src/components/portmasters/game/roundDues";
import { restoreSavedGame } from "../../src/lib/useGameSession";
import { settleMarks } from "../../src/lib/useMarks";
import {
  BOONS,
  CURIOS,
  ORIGINS,
  PRODUCTS_TIER1,
  RECIPES,
  type OriginId,
  WORKER_TYPES,
} from "../../src/lib/game/constants";
import { dailyVoyageFor } from "../../src/lib/game/daily";
import {
  DIFFICULTY_ORDER,
  type Difficulty,
} from "../../src/lib/game/difficulty";
import * as E from "../../src/lib/game/engine";
import type { LogLine } from "../../src/lib/game/logEntry";
import { unlockedPorts, unlockedWorkerTypes } from "../../src/lib/game/pools";
import { createRng, pick, shuffle } from "../../src/lib/game/rng";
import { MAX_SEAL } from "../../src/lib/game/seals";
import { tidingChoiceCost } from "../../src/lib/game/tidings";
import {
  createInitialGameState,
  type GameState,
} from "../../src/lib/game/types";
import { assert, assertEqual, suite, summary, test } from "./harness";

type Start = {
  seedBase: string;
  difficulty: Difficulty;
  level: number;
  solo: boolean;
  seal: number;
  origin?: OriginId;
  dailyKey?: string;
};

const counts = {
  voyages: 0,
  rounds: 0,
  reloads: 0,
  stalePlans: 0,
  deliveries: 0,
  production: 0,
  rescues: 0,
  rites: 0,
  finalRites: 0,
  templePurchases: 0,
  rumorVisits: 0,
  guarantees: 0,
  favors: 0,
  audits: 0,
  salvage: 0,
  taxed: 0,
};
const endings: Record<string, number> = {};
const demands = new Set<string>();
const crafted = new Set<string>();
const wins = new Set<string>();
// Co-occurrence at delivery measures the variety of the sample. The
// independent calculations for individual effects live in effects.matrix.
const pairs = new Set<string>();
const triples = new Set<string>();

// Reconstruct the relevant holdings from the actual pieces, independently of
// modifierFlags and the engine's line, wage and tax calculations. These three
// lines use the normal two-piece threshold for every Origin.
function aboard(s: GameState) {
  const modules = s.equippedModules.map((m) => m.id);
  const winds = [s.activeBoonId, s.windBoonId];
  const pieces = [
    ...s.equippedModules,
    ...BOONS.filter((b) => winds.includes(b.id)),
    ...CURIOS.filter((c) => s.curios.includes(c.id)),
  ];
  return {
    trait: s.portOfCall && s.chart?.traits[s.portOfCall],
    boon: (id: string) => winds.includes(id),
    fitted: (id: string) => modules.includes(id),
    active: (id: string) =>
      s.curios.includes(id) && !s.curiosSpent.includes(id),
    lit: (line: "ledger" | "crew" | "broker", needed = 2) =>
      s.mode === "horizon" &&
      pieces.filter((p) => p.line === line).length >= needed,
  };
}

function bills(s: GameState) {
  const { trait, boon, fitted, active, lit } = aboard(s);
  const trades = WORKER_TYPES.filter((w) => s.workers[w.id].length > 0);
  const wages = trades.reduce((total, w) => {
    let wage = w.wage;
    if (boon("master_apprentice")) wage = Math.floor(wage / 2);
    if (fitted("artisans_workshop")) wage = Math.floor((wage * 6) / 5);
    if (lit("crew")) wage = Math.floor((wage * 9) / 10);
    if (active("rice_wine_cask")) wage -= 2;
    if (fitted("family_quarters")) wage -= Math.min(4, trades.length);
    return total + Math.max(0, wage) * s.workers[w.id].length;
  }, 0);
  const maintenance =
    { fair_winds: 15, open_waters: 18, monsoon: 22 }[s.difficulty] +
    (s.seal >= 1 ? 3 : 0) +
    (fitted("overdrive_engine") ? 10 : 0) +
    (trait === "dry_island" ? 5 : 0) -
    (active("lacquered_hull") ? 4 : 0);
  return { wages, maintenance };
}

// A refit can change the current round's closing bill after Settlement.
function closingTax(s: GameState, rescued: boolean) {
  const { trait, boon, fitted, active, lit } = aboard(s);
  if (rescued || (active("lacquer_ledger") && s.completedOrders.length >= 3))
    return 0;
  const rate =
    (boon("tax_shelter") ? 5 : 10) +
    (trait === "customs_house" ? 5 : 0) -
    (lit("ledger") ? 2 : 0);
  const profit = Math.max(0, s.roundRevenue - s.roundCosts);
  let tax = Math.floor((profit * rate) / 100);
  if (fitted("smugglers_hold")) tax = Math.floor((tax * 6) / 5);
  if (fitted("tax_evasion")) tax = Math.floor(tax / 2);
  return tax;
}

function workshopOutput(s: GameState) {
  const { boon, fitted, lit } = aboard(s);
  const extra =
    Number(boon("artisan_inspiration")) +
    Number(fitted("artisans_workshop")) +
    Number(lit("crew", 3));
  const kiln = createRng(
    `${s.seedBase}:V${s.voyageEpoch}:R${s.currentRound}:kiln`,
  );
  const output: Record<string, number> = {};
  for (const { id } of WORKER_TYPES) {
    for (const { task, isSkilled } of s.workers[id]) {
      if (!task) continue;
      const doubled =
        boon("kiln_transmutation") &&
        PRODUCTS_TIER1.some((p) => p === task) &&
        kiln() < 0.5;
      const batch = (isSkilled ? 2 : 1) + extra;
      output[task] = (output[task] ?? 0) + (doubled ? 2 : 1) * batch;
    }
  }
  if (fitted("mulberry_deck"))
    output.Silk = Math.min(3, 1 + Math.floor(s.inventory.Silk / 4));
  return output;
}

// The screen's bills, plus the demand and any arrears on the captain's card.
// Predict from the balances *before* confirming, then check the resulting
// purse, assessment, reputation, outcome and whether the Cicada was spent.
function settle(s: GameState, logs: LogLine[]) {
  const { wages, maintenance } = bills(s);
  const shown = roundDues(s);
  assert(shown.owed, "Settlement hides unpaid bills");
  assertEqual(shown.wages, wages, "crew payroll");
  assertEqual(shown.maintenance, maintenance, "ship upkeep");
  const gold = s.money;
  const reputation = s.score;
  const assessment = s.assessments.find((a) => a.round === s.currentRound);
  const d = assessment && E.scaledDemand(s, assessment);
  const extra = s.tributeArrears + (s.origin === "dragon_debtor" ? 50 : 0);
  const need = d && "gold" in d ? d.gold : 0;
  assertEqual(E.assessmentGoldNeeded(s), d ? need + extra : 0, "cash reserve");
  const preview = E.assessmentPreview(s, wages + maintenance);
  const short = gold < wages + maintenance;
  const cicada =
    s.curios.includes("jade_cicada") && !s.curiosSpent.includes("jade_cicada");
  const afterBills = short ? 0 : gold - wages - maintenance;
  const delivered = s.customerCards.some(
    (o) => o.isLevy && s.completedOrders.includes(o.id),
  );
  const pass =
    afterBills >= need + extra &&
    (d?.kind !== "levy" || delivered) &&
    (d?.kind !== "feat" || d.feat !== "orders" || s.orderCount >= d.count);
  const reached = d && (!short || cicada);
  const paid = reached && pass ? extra + (d.kind === "tribute" ? need : 0) : 0;
  assertEqual(preview.cicada, short && cicada, "Cicada forecast");
  assertEqual(preview.charge, paid, "assessment charge preview");
  assertEqual(
    preview.verdict,
    reached ? (pass ? "passed" : "failed") : "none",
    "assessment forecast",
  );
  E.finishSettlement(s, logs);
  const settled = JSON.stringify(s);
  E.finishSettlement(s, logs);
  assert(JSON.stringify(s) === settled, "confirmation settled twice");
  assert(!roundDues(s).owed, "the next screen still asks for paid bills");
  if (short && !cicada) {
    assertEqual(s.outcome, "bankrupt", "uncured shortfall");
    assertEqual(
      assessment?.result,
      undefined,
      "bankruptcy must precede assessment",
    );
    // Unpaid wages cause a strike. Maintenance takes any partial payment.
    assertEqual(s.money, gold < wages ? gold : 0, "bankruptcy purse");
    return false;
  }
  if (short) {
    assert(
      s.curiosSpent.includes("jade_cicada"),
      "rescue did not spend Cicada",
    );
    counts.rescues++;
  }
  if (d && assessment) {
    const kind = d.kind === "feat" ? d.feat : d.kind;
    demands.add(kind + (pass ? " passed" : " failed"));
    assertEqual(assessment.result, pass ? "passed" : "failed", kind);
    const impounded = !pass && s.difficulty !== "fair_winds";
    assertEqual(s.gameOver, impounded, "assessment finality");
    if (impounded) assertEqual(s.outcome, "impounded", "failed assessment");
    const carry = !pass && !impounded && !assessment.final;
    assertEqual(
      s.tributeArrears,
      carry ? extra + (d.kind === "tribute" ? need : 0) : 0,
      "arrears",
    );
  }
  assertEqual(s.money, afterBills - paid, "bills and assessment");
  assertEqual(
    s.score,
    reputation + (assessment?.final && pass ? 25 : 0),
    "commendation",
  );
  return short;
}

// Quote the available tips, including the last partial Network batch. A
// Lantern waives a charge, while the Interpreter adds a separate free tip.
function askBroker(s: GameState, logs: LogLine[]) {
  const { trait, active, fitted, lit } = aboard(s);
  const before = s.revealedIntel.length;
  const remaining = s.phase2DemandTags.length;
  const gold = s.money;
  const regular =
    s.origin === "smuggler" ? 1 : fitted("brokers_network") ? 2 : 5;
  const unit =
    trait === "customs_house"
      ? 0
      : Math.max(0, regular - (lit("broker") ? 2 : 0));
  const allowance = Number(active("celadon_lantern") && !s.rumorsThisRound);
  const limit = fitted("brokers_network") ? 2 : 1;
  const affordable = unit
    ? Math.floor(Math.max(0, gold) / unit) + allowance
    : limit;
  const paid = Math.min(remaining, limit, affordable);
  const extra = Number(paid > 0 && remaining > paid && fitted("ocean_relay"));
  const cost = Math.max(0, paid - allowance) * unit;
  if (paid) {
    deepStrictEqual(E.rumorQuote(s), { paid, free: extra, cost });
    counts.rumorVisits++;
  }
  E.purchaseIntel(s, logs);
  assertEqual(s.money, gold - cost, "rumor charge");
  assertEqual(s.revealedIntel.length, before + paid + extra, "rumors received");
  assertEqual(
    s.phase2DemandTags.length,
    remaining - paid - extra,
    "rumors left",
  );
}

// Capture the promise at the quay, before the order board can change it.
function checkBuyers(s: GameState, promises: { item: string; port: string }[]) {
  const buyers = s.customerCards.filter((o) => !o.isMandate);
  const ports = unlockedPorts(s, s.currentRound);
  const destinations = new Set(buyers.map((o) => o.demandPort));
  assert(
    buyers.every((o) => ports.includes(o.demandPort)),
    "buyer at a locked port",
  );
  assertEqual(
    destinations.size,
    Math.min(ports.length, buyers.length),
    "distinct buyer ports",
  );
  assertEqual(s.revealedIntel.length, promises.length, "remembered rumors");
  const assigned = new Set<number>();
  for (const [i, { item, port }] of promises.entries()) {
    const id = s.revealedIntel[i].orderId;
    const order = buyers.find((o) => o.id === id);
    assert(!!order && !order.isBrokerFavor, "rumor lost its own buyer");
    assert(!assigned.has(order.id), "two tips used the same order");
    assigned.add(order.id);
    assertEqual(order.demandPort, port, "rumored port");
    assert(
      order.resources.some((r) => r.type === item),
      "rumored cargo",
    );
    counts.guarantees++;
  }
}

// Reconstruct the sale from line items. Check the two independent rolls
// against their own streams, then reconcile the actual receipt and ledger.
function trade(s: GameState, logs: LogLine[], rng: () => number) {
  const age = rng() < 0.5 ? "broker" : "trader";
  const cards = shuffle(rng, s.customerCards).sort(
    (a, b) => Number(!!b.isLevy) - Number(!!a.isLevy) || b.reward - a.reward,
  );
  const plan = E.planDeliveries(
    s,
    cards.map((o) => o.id),
    age,
  );
  const hold = { ...s.inventory };
  const fills: number[] = [];
  for (const o of cards) {
    if (o.resources.some((r) => hold[r.type] < r.required!)) continue;
    for (const r of o.resources) hold[r.type] -= r.required!;
    fills.push(o.id);
    const q = plan.quotes[o.id];
    const revenue =
      o.reward -
      q.vat +
      q.bonuses.reduce((sum, b) => sum + b.amount, 0) -
      q.commission;
    const gold = s.money,
      rep = s.score,
      gross = s.roundRevenue,
      costs = s.roundCosts;
    const start = logs.length;
    E.completeOrder(s, o.id, logs, age);
    const newLines = logs.slice(start);
    const has = (key: string) =>
      newLines.some((l) => typeof l !== "string" && l.key === key);
    const { fitted } = aboard(s);
    const roll = (kind: string) =>
      createRng(
        `${s.seedBase}:V${s.voyageEpoch}:R${s.currentRound}:order:${o.id}:${kind}`,
      )();
    const salvage = fitted("salvage_crane") && roll("salvage") < 0.3;
    const audit = fitted("tax_evasion") && roll("audit") < 0.15 ? 20 : 0;
    const freight = salvage ? 0 : q.freight;
    if (salvage && q.freight) counts.salvage++;
    if (audit) counts.audits++;
    assertEqual(
      has("orders.salvage"),
      salvage && q.freight > 0,
      "refund notice",
    );
    assertEqual(has("orders.audit"), audit > 0, "audit notice");
    deepStrictEqual(o.receipt, {
      payout: revenue,
      freight,
      audit,
      reputation: revenue - freight + q.extraReputation,
    });
    assertEqual(q.net, revenue - q.freight, "quoted net after commission");
    assertEqual(s.money, gold + revenue - freight - audit, "sale proceeds");
    assertEqual(
      s.score,
      rep + revenue - freight + q.extraReputation,
      "sale reputation",
    );
    assertEqual(s.roundRevenue, gross + revenue, "taxable revenue");
    assertEqual(s.roundCosts, costs + freight, "taxable freight");
    E.completeOrder(s, o.id, logs, age);
    counts.deliveries++;
  }
  deepStrictEqual(s.completedOrders, fills, "delivered orders");
  deepStrictEqual(plan.ids, fills, "overlapping requirements");
  deepStrictEqual(s.inventory, hold, "cargo delivered exactly once");
  if (fills.length) {
    for (const boon of [s.activeBoonId, s.windBoonId]) {
      if (!boon) continue;
      for (const mod of s.equippedModules) {
        pairs.add(`${boon}+${mod.id}`);
        for (const curio of s.curios) {
          if (!s.curiosSpent.includes(curio))
            triples.add(`${boon}+${mod.id}+${curio}`);
        }
      }
    }
  }
  return plan;
}

function play(start: Start, resume: boolean, explore = false) {
  const { seedBase, level, difficulty, dailyKey, origin } = start;
  const voyage = {
    ...start,
    mode: origin ? ("horizon" as const) : ("classic" as const),
  };
  const ctx = { seedBase };
  const mixTrades = explore && !origin;
  const rng = createRng("decisions:" + seedBase);
  const bonus = Math.min(60, 3 * (level - 1));
  let s = createInitialGameState(bonus, level, 0, difficulty, voyage);
  const logs: LogLine[] = [];
  const checkpoints: string[] = [];
  function checkpoint() {
    assert(
      Object.values(s.inventory).every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ),
      "invalid cargo before loading",
    );
    assert(
      [s.money, s.score, s.roundRevenue, s.roundCosts].every(
        Number.isSafeInteger,
      ),
      "invalid Gold or Reputation",
    );
    if (resume) {
      const saved = JSON.stringify(s);
      s = restoreSavedGame(saved, ctx, {
        ...voyage,
        renownLevel: level,
        fleetActive: false,
      });
      assertEqual(s.saveRevision, 1, "reload queues the next revision");
      delete s.saveRevision;
      assert(JSON.stringify(s) === saved, "reloading altered a live save");
      counts.reloads++;
    }
    // Renown belongs to the account. All the day's draws and outcomes
    // must agree for the same decisions, including after every resumption.
    if (dailyKey)
      checkpoints.push(JSON.stringify([{ ...s, renownLevel: 0 }, logs]));
    logs.length = 0;
  }
  let previousPurchase: E.PurchasePlan | undefined;
  let previousSale: E.DeliveryPlan | undefined;
  function delayed(plan?: E.PurchasePlan | E.DeliveryPlan) {
    if (!plan?.ids.length) return;
    const before = JSON.stringify(s);
    settleMarks(plan, s, logs);
    assert(
      JSON.stringify(s) === before,
      "previous board settled against reused IDs",
    );
    counts.stalePlans++;
  }
  try {
    E.beginVoyage(s, ctx, logs);
    assertEqual(s.origin, origin ?? null, "the origin at launch");
    for (let round = 1; !s.gameOver; round++) {
      assert(round <= s.maxRounds, "sailed past final round");
      counts.rounds++;
      assertEqual(s.currentRound, round, "round sequence");
      checkpoint();
      if (s.originCurioDraft)
        E.chooseCurio(s, pick(rng, s.curioChoices), logs, ctx);
      if (origin) {
        assertEqual(s.phase, "chart", "chart at opening");
        if (E.pendingTerms(s)) E.chooseTerms(s, rng() < 0.5 ? 0 : 1, logs);
        const port = pick(rng, E.chartOptions(s));
        E.choosePortOfCall(s, port.port, logs);
        assertEqual(s.route.length, round, "one stop per round");
        const story = E.pendingTiding(s);
        if (story) {
          const choices = E.tidingChoicesFor(s, story).filter((c) =>
            E.canPay(s, tidingChoiceCost(c)),
          );
          const answer = pick(rng, choices);
          assert(
            E.resolveTiding(s, ctx, answer.id, logs),
            "affordable Tiding refused",
          );
          checkpoint();
          assert(
            !E.resolveTiding(s, ctx, answer.id, logs),
            "reloaded Tiding paid again",
          );
        }
        if (
          explore &&
          s.portOfCall &&
          s.chart?.traits[s.portOfCall] === "temple"
        ) {
          const leg = s.chart.leg - 1;
          const rite = origin === "pilgrim" ? 0 : [25, 45, 70][leg];
          const price = [40, 60, 90][leg];
          if (s.burdens.length && (rite === 0 || s.money >= rite)) {
            const gold = s.money;
            const burdens = s.burdens.slice(1);
            E.shedBurdenAtTemple(s, s.burdens[0], logs);
            counts.rites++;
            if (s.currentRound === s.maxRounds) counts.finalRites++;
            checkpoint();
            if (burdens.length) E.shedBurdenAtTemple(s, burdens[0], logs);
            deepStrictEqual(
              s.burdens,
              burdens,
              "one burden shed per Temple visit",
            );
            assertEqual(s.money, gold - rite, "Temple rite");
          }
          if (s.templeCurioChoices.length && s.money >= price) {
            const gold = s.money;
            const choice = pick(rng, s.templeCurioChoices);
            const curios = [...s.curios, choice];
            E.takeTempleCurio(s, choice, logs);
            counts.templePurchases++;
            checkpoint();
            E.takeTempleCurio(s, choice, logs);
            deepStrictEqual(s.curios, curios, "Temple purchase after reload");
            assertEqual(s.money, gold - price, "Temple purchase");
          }
        }
        E.setSail(s, logs);
        checkpoint();
      }
      assertEqual(s.phase, 5, "Boon draft");
      if (s.boonChoices.length) {
        if (E.boonRerollCost(s) === 0 || rng() < 0.1)
          E.swapBoonChoices(s, logs);
        E.selectBoon(s, ctx, pick(rng, s.boonChoices).id, logs);
      } else E.skipBoon(s, ctx, logs);
      assertEqual(s.phase, 1, "purchase board");
      assert(!s.pulseReport, "last round's tally survived into a new market");
      checkpoint();
      delayed(previousPurchase);
      if (!explore) {
        if (rng() < 0.5) askBroker(s, logs);
      } else {
        for (
          let k = 0;
          k < 6 && s.phase2DemandTags.length && rng() < 0.72;
          k++
        ) {
          if (!E.canPay(s, E.rumorQuote(s).cost)) break;
          askBroker(s, logs);
          checkpoint();
        }
      }
      const promises = s.revealedIntel.map(({ port, item }) => ({
        port,
        item,
      }));
      let spare = s.money - roundDues(s).total - 30;
      const buy: number[] = [];
      for (const c of shuffle(rng, s.resourceCards)) {
        const cost = E.getCardFinalCost(s, c);
        if (cost <= spare) {
          buy.push(c.id);
          spare -= cost;
        }
      }
      previousPurchase = E.planPurchases(s, buy);
      const cargo = { ...s.inventory };
      const tally: Record<string, number> = {};
      for (const c of s.resourceCards) {
        if (!buy.includes(c.id)) continue;
        for (const r of c.resources) {
          cargo[r.type] += r.quantity!;
          if (!c.isProductCard)
            tally[r.type] = (tally[r.type] ?? 0) + r.quantity!;
        }
      }
      deepStrictEqual(previousPurchase.ids, buy, "affordable lots");
      settleMarks(previousPurchase, s, logs);
      settleMarks(previousPurchase, s, logs);
      deepStrictEqual(s.inventory, cargo, "lots delivered once");
      assertEqual(s.money, previousPurchase.after.money, "purchase forecast");
      E.completePhase1(s, logs);
      assertEqual(
        s.phase,
        s.solo ? "worker_mgmt" : "barter",
        "barter eligibility",
      );
      if (!s.solo) E.completeBarterPhase(s, [], logs);
      checkpoint();
      deepStrictEqual(
        s.pulseReport,
        s.solo ? undefined : { round, tally },
        "raw purchases retained for Harbor Pulse",
      );
      if (
        !mixTrades &&
        s.workers.master.length === 0 &&
        s.inventory.Silk >= 3 &&
        s.money > 45
      ) {
        E.hireWorker(s, "master", logs);
      }
      const inputs = { ...s.inventory };
      const trades = unlockedWorkerTypes(s, round);
      const recipes = Object.keys(RECIPES);
      // The Classic refit routes give the newest charter first choice of
      // materials. Weavers try Cotton before Linen when both are possible.
      if (mixTrades) {
        trades.sort((a, b) => b.tier - a.tier);
        recipes.reverse();
      }
      for (const w of trades) {
        const candidate = () =>
          recipes.find(
            (good) =>
              RECIPES[good].worker_type === w.id &&
              Object.entries(RECIPES[good].materials).every(
                ([m, n]) => inputs[m] >= n,
              ),
          );
        // Once charter goods open, try other trades with their inputs ready.
        if (
          explore &&
          (w.tier > 0 || (mixTrades && w.id !== "master")) &&
          !s.workers[w.id].length &&
          candidate() &&
          s.money >= w.wage
        ) {
          E.hireWorker(s, w.id, logs);
        }
        for (const worker of s.workers[w.id]) {
          const recipe = candidate();
          if (recipe) {
            for (const [m, n] of Object.entries(RECIPES[recipe].materials))
              inputs[m] -= n;
            E.assignTask(s, w.id, recipe, logs);
            assertEqual(worker.task, recipe, "available work");
            crafted.add(recipe);
          }
        }
      }
      deepStrictEqual(
        s.inventory,
        inputs,
        "artisan inputs reserved before trading",
      );
      E.startPhase2(s, ctx, logs);
      checkpoint();
      delayed(previousSale);
      // Compare only actions available to both captains on a Daily Voyage.
      if (explore && !dailyKey && !s.brokersFavorUsed && level >= 5) {
        const stocked = Object.keys(s.inventory).filter(
          (k) => s.inventory[k] > 0,
        );
        if (stocked.length && rng() < 0.4) {
          const item = pick(rng, stocked);
          E.callBrokersFavor(s, item, s.inventory[item], logs);
          assert(s.brokersFavorUsed, "eligible Favor refused");
          counts.favors++;
        }
      } else if (
        !dailyKey &&
        !s.brokersFavorUsed &&
        level >= 5 &&
        s.inventory.Brocade > 0 &&
        s.money < 90
      ) {
        E.callBrokersFavor(s, "Brocade", s.inventory.Brocade, logs);
        counts.favors++;
      }
      checkBuyers(s, promises);
      previousSale = trade(s, logs, rng);
      const held = { ...s.inventory };
      const output = workshopOutput(s);
      E.completePhase2(s, logs);
      deepStrictEqual(
        s.roundProduction,
        output,
        "workshop results after sales",
      );
      for (const [good, n] of Object.entries(output)) {
        held[good] += n;
        counts.production++;
      }
      deepStrictEqual(s.inventory, held, "Settlement production report");
      assertEqual(s.phase, 3, "settlement");
      checkpoint();
      if (E.escortAvailable(s) && rng() < 0.8) E.hireEscort(s, logs);
      else E.resolvePirateAttack(s, logs);
      checkpoint();
      const purse = s.money;
      E.resolvePirateAttack(s, logs);
      assertEqual(s.money, purse, "second raid on reload");
      const rescued = settle(s, logs);
      if (s.gameOver) break;
      if (s.phase === "curio_draft") {
        checkpoint();
        E.chooseCurio(s, pick(rng, s.curioChoices), logs, ctx);
      }
      assertEqual(s.phase, 4, "shipyard");
      checkpoint();
      if (s.money > (explore ? 29 : 65) && rng() < (explore ? 0.6 : 0.5))
        E.upgradeShip(s, logs);
      if (E.moduleSlots(s) > 0 && rng() < 0.7) {
        E.startModuleDrafting(s);
        checkpoint();
        if (rng() < (explore ? 0.79 : 0.3)) E.swapModuleChoices(s, logs);
        const n = s._draftChoices?.length ?? 0;
        assert(n > 0, "empty Shipyard for an eligible captain");
        E.handleModuleSelect(s, Math.floor(rng() * n), logs);
        if (s.phase === "module_swap") {
          checkpoint();
          E.finalizeModuleSwap(
            s,
            Math.floor(rng() * s.equippedModules.length),
            logs,
          );
        }
      }
      const preTax = s.money;
      const taxPaid = s.incomeTaxPaid;
      const expectedTax = closingTax(s, rescued);
      if (expectedTax > 0) counts.taxed++;
      E.skipUpgrade(s, logs, ctx);
      assertEqual(s.incomeTaxPaid - taxPaid, expectedTax, "closing income tax");
      assertEqual(
        s.money,
        preTax - (s.incomeTaxPaid - taxPaid),
        "closing tax charged once",
      );
      assertEqual(s.roundCosts, 0, "cost reset");
      assertEqual(s.activeBoonId, null, "Boon expired");
      assertEqual(s.currentRound, round + 1, "next round");
    }
    checkpoint();
    assert(s.outcome !== null, "missing outcome");
    assertEqual(
      s.phase,
      s.outcome === "bankrupt" ? "bankruptcy" : "endgame",
      "ending",
    );
    if (s.outcome === "completed") {
      assertEqual(s.currentRound, s.maxRounds + 1, "full voyage");
      if (!dailyKey) wins.add(`${difficulty}:${s.solo ? "solo" : s.mode}`);
    }
    counts.voyages++;
    endings[s.outcome] = (endings[s.outcome] ?? 0) + 1;
    return checkpoints;
  } catch (err) {
    throw new Error(
      `${seedBase} round ${s.currentRound} phase ${s.phase}: ${(err as Error).message}`,
    );
  }
}

suite("State transitions with ordinary starting funds");
for (const difficulty of DIFFICULTY_ORDER) {
  test(`${difficulty}: Classic across Renown 1 to 21`, () => {
    for (let level = 1; level <= 21; level++) {
      play(
        {
          difficulty,
          seedBase: `classic:${difficulty}:${level}`,
          level,
          solo: false,
          seal: 0,
        },
        true,
      );
    }
  });
  test(`${difficulty}: each Horizon origin, Seal and barter setting`, () => {
    for (const { id: origin } of ORIGINS) {
      for (let seal = 0; seal <= MAX_SEAL; seal++) {
        for (const solo of [false, true]) {
          const seedBase = `horizon:${difficulty}:${origin}:${seal}:${solo}`;
          play({ difficulty, origin, seedBase, seal, solo, level: 20 }, true);
        }
      }
    }
  });
}

// The first grid mostly reaches the hard endings. Keep a reproducible
// successful path on each long route too, with the same decisions and funds
// as every other run and no overrides for the pirates or the Assessments.
test("Classic, Horizon and Solo can complete all three difficulties", () => {
  for (const [difficulty, solo, origin, n] of [
    ["open_waters", false, undefined, 2],
    ["monsoon", false, undefined, 590],
    ["open_waters", true, "silk_heiress", 1138],
    ["open_waters", false, "silk_heiress", 1138],
    ["monsoon", true, "silk_heiress", 5411],
    ["monsoon", false, "silk_heiress", 157],
  ] as const) {
    const seedBase = `finish:${difficulty}:${origin ?? "classic"}:${n}`;
    play({ difficulty, origin, seedBase, seal: 0, solo, level: 21 }, true);
  }
  for (const difficulty of DIFFICULTY_ORDER) {
    for (const route of ["classic", "horizon", "solo"])
      assert(
        wins.has(`${difficulty}:${route}`),
        `no ${difficulty} ${route} completion`,
      );
  }
});

test("120 Daily Voyages replay identically after repeated reloads and a change in Renown", () => {
  const origins = new Set<OriginId>();
  const waters = new Set<Difficulty>();
  for (let i = 0; i < 120; i++) {
    const dailyKey = new Date(Date.UTC(2027, 11, 1 + i))
      .toISOString()
      .slice(0, 10);
    const { seedBase, origin, difficulty } = dailyVoyageFor(dailyKey);
    origins.add(origin);
    waters.add(difficulty);
    const start = {
      seedBase,
      dailyKey,
      origin,
      difficulty,
      solo: true,
      seal: 0,
    };
    const live = play({ ...start, level: 1 }, false);
    const resumed = play({ ...start, level: 20 }, true);
    assertEqual(resumed.length, live.length, dailyKey);
    // Restoring a previously undefined field can change its order in JSON.
    live.forEach((save, at) =>
      deepStrictEqual(
        JSON.parse(resumed[at]),
        JSON.parse(save),
        `${dailyKey} checkpoint ${at}`,
      ),
    );
  }
  assertEqual(origins.size, ORIGINS.length, "Daily Origins");
  assertEqual(waters.size, DIFFICULTY_ORDER.length, "Daily difficulties");
});

test("a final Temple rite expires before the completed voyage is restored", () => {
  const before = counts.finalRites;
  const finished = endings.completed;
  play(
    {
      seedBase: "temple:318",
      origin: "exiled_minister",
      level: 21,
      difficulty: "fair_winds",
      solo: false,
      seal: 0,
    },
    true,
    true,
  );
  assertEqual(counts.finalRites, before + 1, "rite in round eight");
  assertEqual(endings.completed, finished + 1, "the Minister finished");
});

test("frequent refits, Temple visits, repeated rumors and Favors for varied cargo", () => {
  for (const difficulty of DIFFICULTY_ORDER) {
    for (const { id: origin } of ORIGINS) {
      for (const seal of [0, 3, 6, 8]) {
        const seedBase = `refit:${difficulty}:${origin}:${seal}`;
        const solo = createRng(seedBase)() < 0.5;
        play(
          { difficulty, origin, seedBase, seal, solo, level: 21 },
          true,
          true,
        );
      }
    }
  }
  assert(counts.templePurchases > 0, "unreached Temple purchases");
  assert(counts.rites > counts.finalRites, "no rite before the last round");
});

// Seed 15 crafts Pearl String in round twelve, 47 makes Foreign Balm in ten.
// No added stock or forced production results are needed for late recipes.
test("Classic workers can carry a workshop from basic goods to the second charter", () => {
  for (const n of [0, 15, 47]) {
    play(
      {
        seedBase: `workshop:${n}`,
        level: 21,
        difficulty: "open_waters",
        solo: false,
        seal: 0,
      },
      true,
      true,
    );
  }
  deepStrictEqual(
    [...crafted].sort(),
    Object.keys(RECIPES).sort(),
    "recipes made throughout the sweep",
  );
});

test("the sweep reaches each verdict, including the one-use rescue", () => {
  for (const kind of ["hold_gold", "orders", "levy", "tribute"]) {
    for (const result of ["passed", "failed"]) {
      assert(demands.has(kind + " " + result), `missing ${kind} ${result}`);
    }
  }
  assert(counts.rescues > 0, "no Cicada rescue");
  assert(counts.salvage > 0 && counts.audits > 0, "missing order rolls");
  assert(counts.rumorVisits > 0 && counts.guarantees > 0, "no Broker tips");
  assert(counts.favors > 0 && counts.taxed > 0, "missing Favors or tax");
  assert(counts.stalePlans > 0, "no delayed confirms");
  assert(
    counts.deliveries > 0 && counts.production > 0,
    "no sales or production",
  );
  assert(
    !!endings.completed && !!endings.bankrupt && !!endings.impounded,
    "missing ending",
  );
});

suite("A late captain's final settlement");
// These three actual final boards draw a Tribute and a raid. The captain
// hires one Master Weaver, finishes a Brocade, loses their whole purse,
// then borrows the bills plus ten Gold from a peer. The failed Tribute
// ends the two harder voyages immediately. Fair Winds continues to the
// Shipyard before the unpaid loan determines the ending.
for (const [difficulty, seed, maintenance] of [
  ["fair_winds", 65, 15],
  ["open_waters", 33, 18],
  ["monsoon", 3, 22],
] as const) {
  test(`${difficulty}: production, raid, loan, bills, Assessment and partial default`, () => {
    const ctx = { seedBase: `bill:${difficulty}:${seed}` };
    const s = createInitialGameState(0, 1, 0, difficulty, {
      mode: "horizon",
      ...ctx,
    });
    const lender = createInitialGameState(0, 1, 0, difficulty, {
      mode: "horizon",
    });
    const initial = lender.money;
    E.snapToCheckpoint(s, ctx, s.maxRounds, "worker_mgmt", []);
    E.hireWorker(s, "master", []);
    E.assignTask(s, "master", "Brocade", []);
    E.startPhase2(s, ctx, []);
    E.completePhase2(s, []);
    assertEqual(s.inventory.Brocade, 1, "a finished piece at Settlement");
    E.resolvePirateAttack(s, []);
    assertEqual(s.money, 0, "raided");
    assertEqual(E.currentAssessment(s)?.demand.kind, "tribute", "final demand");
    const amount = 12 + maintenance + 10;
    E.grantLoan(
      lender,
      { id: "aid", borrowerId: "b", borrowerName: "Borrower", amount },
      [],
    );
    E.receiveLoan(
      s,
      { id: "aid", fromUserId: "l", fromName: "Lender", amount },
      [],
    );
    assertEqual(lender.money + s.money, initial, "no Gold created by lending");
    E.finishSettlement(s, []);
    assertEqual(
      s.assessments.at(-1)?.result,
      "failed",
      "short after both bills",
    );
    if (difficulty === "fair_winds") {
      assertEqual(s.phase, 4, "shipyard before debt settlement");
      E.skipUpgrade(s, [], ctx);
    }
    assertEqual(
      s.outcome,
      difficulty === "fair_winds" ? "defaulted" : "impounded",
      "outcome precedence",
    );
    assert(s.defaultedDebt && !s.debts.length, "shortfall closes the debt");
    const saved: GameState = JSON.parse(JSON.stringify(s));
    E.finishSettlement(saved, []);
    E.skipUpgrade(saved, [], ctx);
    assertEqual(
      saved._pendingDebtSettlements?.length,
      1,
      "exactly one repayment after reload",
    );
    const repayment = saved._pendingDebtSettlements![0];
    assertEqual(repayment.amount, 10, "only remaining Gold returns to lender");
    E.receiveRepayment(
      lender,
      repayment.debtId,
      repayment.amount,
      "Borrower",
      [],
    );
    assertEqual(
      lender.money + saved.money,
      initial - 12 - maintenance,
      "only wages and maintenance left the pair",
    );
  });
}

console.log({
  counts,
  endings,
  demands: [...demands].sort(),
  recipes: [...crafted].sort(),
  boonModulePairsAtDelivery: pairs.size,
  boonModuleCurioTriplesAtDelivery: triples.size,
});
process.exit(summary() ? 0 : 1);

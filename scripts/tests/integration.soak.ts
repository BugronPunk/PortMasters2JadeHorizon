import { suite, test, assert, summary } from "./harness";
import { renderEntry, type LogLine } from "../../src/lib/game/logEntry";
import { createRng } from "../../src/lib/game/rng";
import {
  BOONS,
  CURIOS,
  EDICTS,
  MODULES,
  ORIGINS,
  RECIPES,
  WORKER_TYPES,
  type OriginId,
} from "../../src/lib/game/constants";
import { TIDINGS, tidingChoiceCost } from "../../src/lib/game/tidings";
import {
  createInitialGameState,
  normalizeHorizonFields,
  normalizeInventory,
  normalizeWorkerRoster,
  type GameContext,
  type GameState,
} from "../../src/lib/game/types";
import type { Difficulty } from "../../src/lib/game/difficulty";
import { checkSave, snapshotFromSave } from "../../src/lib/game/integrity";
import { entityNameZh, priceLabel } from "../../src/lib/i18n/pricingText";
import * as E from "../../src/lib/game/engine";
import * as F from "../../src/lib/game/fleet";

// Shared checks

type Problems = Map<string, string>;
const record = (problems: Problems, kind: string, detail: string) => {
  if (!problems.has(kind)) problems.set(kind, detail);
};
const HOLE = /undefined|NaN|Infinity|\[object|null\b|\{|\}/;
const NAMES = [
  "Captain Alpha",
  "Captain Bravo",
  "Captain Charlie",
  "Captain Delta",
];
const englishIn = (zh: string) =>
  /[A-Za-z]{2,}/.test(
    zh
      .replace(/\b[IVX]+\b/g, "")
      .replace(/Captain (Alpha|Bravo|Charlie|Delta)/g, ""),
  );
const chineseIn = (en: string) => /\p{Script=Han}/u.test(en);

function nonFinite(value: unknown, path: string, out: string[]) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) out.push(path);
  } else if (Array.isArray(value)) {
    value.forEach((x, i) => nonFinite(x, `${path}[${i}]`, out));
  } else if (value && typeof value === "object") {
    for (const [k, x] of Object.entries(value))
      nonFinite(x, `${path}.${k}`, out);
  }
}

function checkState(s: GameState, problems: Problems, where: string) {
  const bad: string[] = [];
  nonFinite(s, "save", bad);
  for (const path of bad)
    record(problems, "a number is NaN or Infinity", `${where}: ${path}`);
  if (!Number.isInteger(s.money))
    record(problems, "Gold is not a whole number", `${where}: ${s.money}`);
  if (!Number.isInteger(s.score))
    record(
      problems,
      "Reputation is not a whole number",
      `${where}: ${s.score}`,
    );
  for (const [good, n] of Object.entries(s.inventory))
    if (!Number.isInteger(n) || n < 0)
      record(
        problems,
        "the hold holds an impossible count",
        `${where}: ${good} ${n}`,
      );
  // A Fallen Prince may hand Luban's Rule over and keeps the module it let
  // the ship carry, so that captain is allowed one more than the slots.
  const spare = s.origin === "fallen_prince" ? 1 : 0;
  if (s.equippedModules.length > E.moduleSlots(s) + spare)
    record(problems, "more modules than slots", where);
  if (
    new Set(s.equippedModules.map((m) => m.id)).size !==
    s.equippedModules.length
  )
    record(problems, "a module is installed twice", where);
  if (s.origin === "wind_keeper" && s.shipLevel > 2)
    record(problems, "a Wind Keeper passes ship level 2", where);
  if (s.windBoonId && s.origin !== "wind_keeper")
    record(problems, "a boon lingers for another captain", where);
  if (s.windBoonId && s.windBoonId === s.activeBoonId)
    record(problems, "one boon blows twice over", where);
  if (new Set(s.curios).size !== s.curios.length)
    record(problems, "a curio is held twice", where);
}

// Marks every lot and order on the board, backward so that the ones that
// change a later price come first as often as last, and pays the plan on a
// copy. Nothing here rolls the captain's dice, so the voyage sails on as if
// it had not been looked at.
function checkPlans(s: GameState, problems: Problems, where: string) {
  const before = JSON.stringify(s);
  const hold = (g: GameState) => JSON.stringify(g.inventory);

  const lots = s.resourceCards.map((c) => c.id).reverse();
  const bought = structuredClone(s);
  const buying = E.planPurchases(s, lots);
  for (const id of buying.ids) E.purchaseCard(bought, id, []);
  const spent = buying.ids.reduce((sum, id) => sum + buying.costs[id], 0);
  if (
    bought.money !== buying.after.money ||
    s.money - spent !== bought.money ||
    hold(bought) !== hold(buying.after)
  )
    record(
      problems,
      "marked lots came to other than their forecast",
      `${where}: forecast ${buying.after.money}, paid down to ${bought.money}`,
    );
  if (buying.after.money < Math.min(0, s.money))
    record(problems, "a forecast spends Gold nobody has", where);

  const orders = s.customerCards.map((o) => o.id).reverse();
  const sold = structuredClone(s);
  const lines: LogLine[] = [];
  const selling = E.planDeliveries(s, orders);
  for (const id of selling.ids) E.completeOrder(sold, id, lines);
  // The two rolls a forecast leaves out, as the ledger settled them.
  let refunds = 0;
  let audits = 0;
  for (const line of lines) {
    if (typeof line === "string") continue;
    if (line.key === "orders.salvage")
      refunds += Number((line.params as { gold: number }).gold);
    if (line.key === "orders.audit") audits += 20;
  }
  if (
    sold.money !== selling.after.money + refunds - audits ||
    sold.score !== selling.after.score + refunds ||
    sold.orderCount !== selling.after.orderCount ||
    hold(sold) !== hold(selling.after)
  )
    record(
      problems,
      "marked orders came to other than their forecast",
      `${where}: forecast ${selling.after.money} Gold and ${selling.after.score} Reputation, got ${sold.money} and ${sold.score}, refunds ${refunds}, audits ${audits}`,
    );
  if (JSON.stringify(s) !== before)
    record(problems, "a forecast changed the voyage", where);
}

function checkLines(
  logs: LogLine[],
  from: number,
  problems: Problems,
  where: string,
) {
  for (let i = from; i < logs.length; i++) {
    const line = logs[i];
    if (typeof line === "string") {
      record(
        problems,
        "the engine wrote a plain sentence",
        `${where}: ${line}`,
      );
      continue;
    }
    const en = renderEntry(line, "en");
    const zh = renderEntry(line, "zh");
    if (en === null || zh === null) {
      record(
        problems,
        "a ledger line does not render",
        `${where}: ${JSON.stringify(line)}`,
      );
      continue;
    }
    if (HOLE.test(en) || HOLE.test(zh))
      record(
        problems,
        "a ledger line has a gap",
        `${where}: ${line.key}: ${en} | ${zh}`,
      );
    if (chineseIn(en))
      record(
        problems,
        "an English ledger line holds Chinese",
        `${where}: ${en}`,
      );
    if (englishIn(zh))
      record(
        problems,
        "a Chinese ledger line holds English",
        `${where}: ${zh}`,
      );
  }
}

// What a reload does: the save goes through JSON and the loader's own
// normalizers, and must come back exactly as it was.
function checkReload(
  s: GameState,
  problems: Problems,
  where: string,
  voyage: { mode: string; solo: boolean; seal: number; seedBase: string },
) {
  const before = JSON.stringify(s);
  const game = JSON.parse(before) as GameState;
  game.inventory = normalizeInventory(game.inventory);
  game.workers = normalizeWorkerRoster(game.workers, game as never);
  normalizeHorizonFields(game, { ...voyage, dailyKey: null } as never);
  if (JSON.stringify(game) !== before)
    record(problems, "a reload changes the save", where);
}

function checkPrices(s: GameState, problems: Problems, where: string) {
  const label = (en: string, zh: string) => {
    if (englishIn(zh) || zh === "其他价格调整")
      record(
        problems,
        "a price label has no Chinese wording",
        `${where}: ${en} -> ${zh}`,
      );
  };
  for (const card of s.resourceCards)
    for (const step of E.explainCardPrice(s, card).steps)
      label(step.label, priceLabel(step.label, "zh"));
  for (const order of s.customerCards) {
    const quote = E.quoteOrder(s, order);
    for (const step of quote.freightBreakdown.steps)
      label(step.label, priceLabel(step.label, "zh"));
    for (const bonus of quote.bonuses)
      label(bonus.name, entityNameZh(bonus.name) ?? bonus.name);
  }
  for (const good of Object.keys(s.inventory))
    for (const m of E.explainExpectedPrice(s, good).modifiers)
      label(m, priceLabel(m, "zh"));
}

// Classic and Horizon voyages

const DIFFICULTIES: Difficulty[] = ["fair_winds", "open_waters", "monsoon"];
const RANDOM_MODULES = new Set(["salvage_crane", "tax_evasion"]);
const voyageProblems: Problems = new Map();
const seen = {
  boon: new Set<string>(),
  module: new Set<string>(),
  curio: new Set<string>(),
  tiding: new Set<string>(),
  edict: new Set<string>(),
  origin: new Set<string>(),
  ending: new Set<string>(),
};

function playVoyage(n: number) {
  const rng = createRng(`soak:${n}`);
  const roll = (k: number) => Math.floor(rng() * k);
  const chance = (p: number) => rng() < p;
  const mode = chance(0.6) ? "horizon" : "classic";
  const difficulty = DIFFICULTIES[roll(3)];
  const seal = mode === "horizon" && chance(0.5) ? roll(9) : 0;
  const origin =
    mode === "horizon"
      ? (ORIGINS[roll(ORIGINS.length)].id as OriginId)
      : undefined;
  const solo = mode === "horizon" && chance(0.5);
  // A rich captain has Gold topped up, so late rounds and late content get
  // played; the integrity check below skips those voyages.
  const rich = chance(0.6);
  const seedBase = `soak:${n}`;
  const ctx: GameContext = { seedBase };
  const s = createInitialGameState(roll(40), 1 + roll(30), 0, difficulty, {
    mode,
    solo,
    origin,
    seal,
    seedBase,
  });
  const logs: LogLine[] = [];
  const where = () =>
    `voyage ${n} (${mode} ${difficulty} seal ${seal} ${origin ?? ""}) round ${s.currentRound} phase ${s.phase}`;
  const step = (label: string, fn: () => void) => {
    const from = logs.length;
    try {
      fn();
    } catch (e) {
      record(
        voyageProblems,
        "a rule throws",
        `${where()} ${label}: ${(e as Error).message}`,
      );
      throw e;
    }
    checkLines(logs, from, voyageProblems, `${where()} after ${label}`);
    checkState(s, voyageProblems, `${where()} after ${label}`);
  };
  step("beginVoyage", () => E.beginVoyage(s, ctx, logs));
  // A locked choice falls back to the Free Trader when the voyage opens.
  if (s.origin) seen.origin.add(s.origin);
  for (let guard = 0; !s.gameOver && guard < 900; guard++) {
    const phase = String(s.phase);
    const before = `${s.currentRound}:${phase}`;
    if (rich && s.money < 400) s.money += 600;
    if (phase === "chart") {
      const options = E.chartOptions(s);
      if (options.length)
        step("choose port", () =>
          E.choosePortOfCall(s, options[roll(options.length)].port, logs),
        );
      const story = E.pendingTiding(s);
      if (story) {
        const open = E.tidingChoicesFor(s, story).filter((c) =>
          E.canPay(s, tidingChoiceCost(c)),
        );
        if (!open.length)
          record(
            voyageProblems,
            "a Tiding has no answer this purse may take",
            where(),
          );
        else
          step("answer Tiding", () =>
            E.resolveTiding(s, ctx, open[roll(open.length)].id, logs),
          );
      }
      if (E.pendingTerms(s)) {
        const round = s.currentRound;
        step("set sail before the terms", () => E.setSail(s, logs));
        if (s.phase !== "chart" || s.currentRound !== round)
          record(voyageProblems, "a ship sails with its terms open", where());
        step("choose terms", () => E.chooseTerms(s, roll(2) as 0 | 1, logs));
        if (E.pendingTerms(s))
          record(voyageProblems, "chosen terms stay open", where());
      }
      if (s.templeCurioChoices.length && chance(0.5))
        step("temple curio", () =>
          E.takeTempleCurio(
            s,
            s.templeCurioChoices[roll(s.templeCurioChoices.length)],
            logs,
          ),
        );
      if (s.burdens.length && chance(0.3))
        step("temple rite", () =>
          E.shedBurdenAtTemple(s, s.burdens[roll(s.burdens.length)], logs),
        );
      step("set sail", () => E.setSail(s, logs));
    } else if (phase === "curio_draft") {
      step("choose curio", () =>
        E.chooseCurio(
          s,
          s.curioChoices[roll(s.curioChoices.length)],
          logs,
          ctx,
        ),
      );
    } else if (phase === "5") {
      if (chance(0.3)) step("reroll boons", () => E.swapBoonChoices(s, logs));
      // Only an empty draft permits skipping. Exercise an invalid skip
      // before making a legal choice, so the voyage can still progress.
      if (s.boonChoices.length && chance(0.15)) {
        const beforeSkip = JSON.stringify(s);
        step("refuse skip", () => E.skipBoon(s, ctx, logs));
        if (beforeSkip !== JSON.stringify(s))
          record(voyageProblems, "skipped a nonempty draft", where());
      }
      if (s.boonChoices.length)
        step("select boon", () =>
          E.selectBoon(
            s,
            ctx,
            s.boonChoices[roll(s.boonChoices.length)].id,
            logs,
          ),
        );
      else step("skip boon", () => E.skipBoon(s, ctx, logs));
    } else if (phase === "1") {
      if (chance(0.4)) step("buy rumor", () => E.purchaseIntel(s, logs));
      checkPlans(s, voyageProblems, where());
      for (const card of [...s.resourceCards])
        if (
          chance(0.5) &&
          E.getCardFinalCost(s, card) + (rich ? 0 : 60) <= s.money
        )
          step("buy card", () => E.purchaseCard(s, card.id, logs));
      checkPrices(s, voyageProblems, where());
      step("finish purchase", () => E.completePhase1(s, logs));
    } else if (phase === "barter") {
      step("finish barter", () => E.completeBarterPhase(s, [], logs));
    } else if (phase === "worker_mgmt") {
      if (chance(0.5))
        step("hire", () =>
          E.hireWorker(s, WORKER_TYPES[roll(WORKER_TYPES.length)].id, logs),
        );
      for (const w of WORKER_TYPES) {
        const crew = s.workers[w.id] ?? [];
        if (crew.length && chance(0.08))
          step("fire", () => E.fireWorker(s, w.id, roll(crew.length), logs));
        const tasks = Object.keys(RECIPES).filter(
          (t) => RECIPES[t].worker_type === w.id,
        );
        for (let k = 0; k < (s.workers[w.id] ?? []).length; k++)
          if (tasks.length && chance(0.7))
            step("assign", () =>
              E.assignTask(s, w.id, tasks[roll(tasks.length)], logs),
            );
      }
      step("start trade", () => E.startPhase2(s, ctx, logs));
    } else if (phase === "2") {
      checkPrices(s, voyageProblems, where());
      checkPlans(s, voyageProblems, where());
      for (let k = 0; k < 6; k++) {
        const open = s.customerCards.filter(
          (o) => !s.completedOrders.includes(o.id),
        );
        if (!open.length) break;
        const order = open[roll(open.length)];
        const quote = E.quoteOrder(s, order);
        const gold = s.money;
        const chancy = s.equippedModules.some((m) => RANDOM_MODULES.has(m.id));
        step("deliver", () => E.completeOrder(s, order.id, logs));
        if (
          s.completedOrders.includes(order.id) &&
          !chancy &&
          s.money - gold !== quote.net
        )
          record(
            voyageProblems,
            "an order paid other than its quote",
            `${where()}: quote ${quote.net}, paid ${s.money - gold}`,
          );
      }
      if (s.renownLevel >= 5 && !s.brokersFavorUsed && chance(0.3)) {
        const held = Object.entries(s.inventory).filter(([, v]) => v > 0);
        if (held.length) {
          const [good, count] = held[roll(held.length)];
          step("Broker's Favor", () =>
            E.callBrokersFavor(s, good, 1 + roll(count), logs),
          );
        }
      }
      step("finish trade", () => E.completePhase2(s, logs));
    } else if (phase === "3") {
      if (!s.pirateAttackResolved) {
        if (chance(0.4)) step("escort", () => E.hireEscort(s, logs));
        if (!s.pirateAttackResolved)
          step("pirates", () => E.resolvePirateAttack(s, logs));
      }
      if (rich && s.money < 400) s.money += 600;
      step("settle", () => E.finishSettlement(s, logs));
    } else if (phase === "4") {
      if (chance(0.5)) step("upgrade", () => E.upgradeShip(s, logs));
      if (s.shipLevel > 0 && chance(0.7)) {
        step("draft modules", () => E.startModuleDrafting(s));
        continue;
      }
      step("continue", () => E.skipUpgrade(s, logs, ctx));
    } else if (phase === "module_draft") {
      if (chance(0.25))
        step("reroll modules", () => E.swapModuleChoices(s, logs));
      const choices = s._draftChoices ?? [];
      if (choices.length && chance(0.8))
        step("pick module", () =>
          E.handleModuleSelect(s, roll(choices.length), logs),
        );
      else s.phase = 4;
      if (String(s.phase) === "4")
        step("continue", () => E.skipUpgrade(s, logs, ctx));
    } else if (phase === "module_swap") {
      if (chance(0.8))
        step("swap module", () =>
          E.finalizeModuleSwap(s, roll(s.equippedModules.length), logs),
        );
      else s.phase = "module_draft";
    } else break;
    const now = `${s.currentRound}:${s.phase}`;
    if (now === before && phase !== "module_draft" && phase !== "module_swap") {
      record(voyageProblems, "a voyage stalls", `${where()}`);
      break;
    }
    if (chance(0.15))
      checkReload(s, voyageProblems, where(), { mode, solo, seal, seedBase });
    if (s.activeBoonId) seen.boon.add(s.activeBoonId);
    for (const m of s.equippedModules) seen.module.add(m.id);
    for (const c of s.curios ?? []) seen.curio.add(c);
    const edict = E.activeEdict(s);
    if (edict) seen.edict.add(edict);
    for (const t of s.tidingHistory ?? []) seen.tiding.add(t.tiding);
  }
  if (!s.gameOver) record(voyageProblems, "a voyage never ends", where());
  seen.ending.add(`${mode} ${s.outcome}`);
  if (!rich) {
    const snapshot = snapshotFromSave(JSON.parse(JSON.stringify(s)));
    const verdict = snapshot
      ? checkSave(snapshot, Math.max(1, s.currentRound))
      : null;
    if (verdict && verdict.findings.length)
      record(
        voyageProblems,
        "the Integrity Pass flags an honest voyage",
        `${where()}: ${JSON.stringify(verdict.findings)}`,
      );
  }
}

suite("soak: random Classic and Horizon voyages keep every invariant");
for (let n = 0; n < 300; n++) {
  try {
    playVoyage(n);
  } catch (e) {
    // Forecasts and reloads run outside step(). Keep its more specific
    // error when one is present, but never lose an exception between steps.
    record(voyageProblems, "a rule throws", `voyage ${n}: ${String(e)}`);
  }
}
for (const kind of [
  "a rule throws",
  "a voyage stalls",
  "a voyage never ends",
  "a Tiding has no answer this purse may take",
  "a number is NaN or Infinity",
  "Gold is not a whole number",
  "Reputation is not a whole number",
  "the hold holds an impossible count",
  "more modules than slots",
  "a module is installed twice",
  "a reload changes the save",
  "the engine wrote a plain sentence",
  "a ledger line does not render",
  "a ledger line has a gap",
  "an English ledger line holds Chinese",
  "a Chinese ledger line holds English",
  "a price label has no Chinese wording",
  "an order paid other than its quote",
  "the Integrity Pass flags an honest voyage",
]) {
  test(`never: ${kind}`, () => {
    const example = voyageProblems.get(kind);
    assert(!example, example ?? "");
  });
}
test("no other problem of any kind", () => {
  assert(
    voyageProblems.size === 0,
    [...voyageProblems].map(([k, v]) => `${k}: ${v}`).join("\n"),
  );
});
test("the sweep reaches every boon, module, curio, Tiding, Edict and origin", () => {
  const missing = [
    ...BOONS.filter((b) => !seen.boon.has(b.id)).map((b) => `boon ${b.id}`),
    ...MODULES.filter((m) => !seen.module.has(m.id)).map(
      (m) => `module ${m.id}`,
    ),
    ...CURIOS.filter((c) => !seen.curio.has(c.id)).map((c) => `curio ${c.id}`),
    ...TIDINGS.filter((t) => !seen.tiding.has(t.id)).map(
      (t) => `Tiding ${t.id}`,
    ),
    ...EDICTS.filter((e) => !seen.edict.has(e.id)).map((e) => `edict ${e.id}`),
    ...ORIGINS.filter((o) => !seen.origin.has(o.id)).map(
      (o) => `origin ${o.id}`,
    ),
  ];
  assert(missing.length === 0, `never played: ${missing.join(", ")}`);
});
test("the sweep reaches every ending in both modes", () => {
  for (const ending of [
    "classic completed",
    "classic bankrupt",
    "horizon completed",
    "horizon bankrupt",
    "horizon impounded",
  ])
    assert(seen.ending.has(ending), `no voyage ended ${ending}`);
});

// Fleet Voyages

const fleetProblems: Problems = new Map();
const fleetSeen = { event: new Set<string>(), outcome: new Set<string>() };

type Ship = {
  userId: string;
  name: string;
  s: GameState;
  logs: LogLine[];
  ctx: GameContext;
};
type FleetResultLike = { ok: boolean; reason?: string; value?: unknown };

// Round each captain's share before raising their sum under the Ensign.
// No ship leaves these rooms, so a layup still owes a share. The Council
// cannot reach Diplomacy IV in the one or two sittings on these routes.
function tributeFor(
  ships: Ship[],
  leg: number,
  ensign: number,
  arrears: number,
) {
  const bases = {
    fair_winds: [45, 120],
    open_waters: [70, 160, 280],
    monsoon: [90, 210, 360],
  };
  let sum = 0;
  for (const { s } of ships) {
    const writ =
      s.curios.includes("imperial_writ") &&
      !s.curiosSpent.includes("imperial_writ");
    const amount =
      bases[s.difficulty][leg - 1] *
      (s.seal >= 2 ? 115 : 100) *
      (s.origin === "imperial_clerk" ? 85 : 100) *
      (writ ? 80 : 100) *
      (s.burdens.includes("under_watch") ? 125 : 100) *
      (s.burdens.includes("owed_favor") ? 120 : 100);
    sum +=
      Math.ceil(amount / 100 ** 5) + (s.origin === "dragon_debtor" ? 50 : 0);
  }
  return Math.ceil((sum * (ensign >= 2 ? 115 : 100)) / 100) + arrears;
}

const fleetStats = {
  ships: 0,
  layupsAtEnd: 0,
  mixedEndings: 0,
  topUps: 0,
  assessments: 0,
  bothDemandIncreases: 0,
  rejoins: 0,
  restoredRefunds: 0,
  outcomes: { triumph: 0, impounded: 0, completed: 0, lost_at_sea: 0 },
};

function playFleet(n: number, pair?: { seal: number; ensign: number }) {
  const rng = createRng(`soak-fleet:${n}`);
  const roll = (k: number) => Math.floor(rng() * k);
  const chance = (p: number) => rng() < p;
  const roomId = `soak${n}`;
  const shared = `${roomId}:shared`;
  const seal = pair?.seal ?? 0;
  const difficulty = DIFFICULTIES[pair ? (seal + pair.ensign) % 3 : roll(3)];
  const count = 2 + (pair ? (seal + 2 * pair.ensign) % 3 : roll(3));
  const ensign = pair?.ensign ?? (chance(0.5) ? roll(9) : 0);
  const rich = chance(0.5);
  const crew = NAMES.slice(0, count).map((name, i) => ({
    userId: `u${i}`,
    name,
  }));
  const free = [...F.FLEET_ROLE_IDS];
  const roles: Record<string, F.FleetRoleId> = {};
  for (const c of crew)
    if (chance(0.8) && free.length)
      roles[c.userId] = free.splice(roll(free.length), 1)[0];
  const made = F.createFleetState(difficulty, crew, roles, ensign);
  assert(made.ok, "a fleet of two to four forms");
  const fleet = made.value;
  const nameOf = (u: string) => crew.find((c) => c.userId === u)?.name ?? u;
  const where = (extra = "") =>
    `fleet ${n} (${difficulty} x${count} seal ${seal} ensign ${ensign}) leg ${fleet.leg} ${extra}`;
  const events = (list: F.FleetEvent[], label: string) => {
    for (const e of list) {
      fleetSeen.event.add(e.kind);
      for (const loc of ["en", "zh"] as const) {
        const text = F.fleetEventText(e, loc, nameOf);
        if (!text || HOLE.test(text))
          record(
            fleetProblems,
            "a Fleet event has a gap",
            `${where(label)}: ${e.kind}: ${text}`,
          );
        if (loc === "en" && chineseIn(text))
          record(
            fleetProblems,
            "an English Fleet event holds Chinese",
            `${where(label)}: ${text}`,
          );
        if (loc === "zh" && englishIn(text))
          record(
            fleetProblems,
            "a Chinese Fleet event holds English",
            `${where(label)}: ${text}`,
          );
      }
    }
    F.rememberFleetEvents(fleet, list);
  };
  const checkFleet = (label: string) => {
    const bad: string[] = [];
    nonFinite(fleet, "fleet", bad);
    for (const path of bad)
      record(
        fleetProblems,
        "a Fleet number is NaN or Infinity",
        `${where(label)}: ${path}`,
      );
    if (!Number.isInteger(fleet.treasury) || fleet.treasury < 0)
      record(
        fleetProblems,
        "the Treasury is impossible",
        `${where(label)}: ${fleet.treasury}`,
      );
    if (!Number.isInteger(fleet.honor) || fleet.honor < 0)
      record(
        fleetProblems,
        "Fleet Honor is impossible",
        `${where(label)}: ${fleet.honor}`,
      );
    const cap = Math.max(
      F.fleetTier(fleet.difficulty).redSailsCap,
      fleet.ensign >= 8 ? 10 : 0,
    );
    if (
      !Number.isInteger(fleet.redSails) ||
      fleet.redSails < 0 ||
      fleet.redSails > cap
    )
      record(
        fleetProblems,
        "the Red Sails leave their range",
        `${where(label)}: ${fleet.redSails}`,
      );
    if (
      JSON.stringify(
        F.normalizeFleetState(JSON.parse(JSON.stringify(fleet))),
      ) !== JSON.stringify(fleet)
    )
      record(fleetProblems, "a reload changes the fleet", where(label));
  };
  const answer = (
    res: FleetResultLike,
    label: string,
    list: (value: unknown) => F.FleetEvent[],
  ) => {
    if (res.ok) events(list(res.value), label);
    else {
      for (const loc of ["en", "zh"] as const) {
        const text = F.fleetRefusalText(res.reason ?? "", loc);
        if (!text || text === res.reason || (loc === "zh" && englishIn(text)))
          record(
            fleetProblems,
            "a Fleet refusal does not read",
            `${where(label)}: ${res.reason}`,
          );
      }
    }
    checkFleet(label);
    return res.ok;
  };
  const startLeg = () => [
    ...F.startFleetCommissions(fleet, shared, 0),
    ...F.startFleetTidings(fleet, shared, 0),
    ...F.startFleetAudience(fleet, shared, 0),
  ];
  events(
    [
      ...(ensign > 0 ? [{ kind: "ensign_chosen" as const, ensign }] : []),
      ...startLeg(),
    ],
    "start",
  );
  const ships: Ship[] = crew.map((c) => {
    const seedBase = `${roomId}:${c.userId}`;
    const s = createInitialGameState(0, 1 + roll(20), 0, difficulty, {
      mode: "horizon",
      solo: false,
      origin: ORIGINS[roll(ORIGINS.length)].id as OriginId,
      seal,
      seedBase,
    });
    const purse = difficulty === "monsoon" ? 90 : 100;
    assert(
      s.money === purse - (seal >= 6 ? 20 : 0),
      where("opening Seal charge"),
    );
    return { ...c, s, logs: [], ctx: { seedBase, chartSeedBase: shared } };
  });
  const act = (ship: Ship, label: string, fn: () => void) => {
    const from = ship.logs.length;
    try {
      fn();
    } catch (e) {
      record(
        fleetProblems,
        "a rule throws in a fleet",
        `${where(ship.userId)} ${label}: ${(e as Error).message}`,
      );
      throw e;
    }
    checkLines(
      ship.logs,
      from,
      fleetProblems,
      `${where(ship.userId)} after ${label}`,
    );
    checkState(ship.s, fleetProblems, `${where(ship.userId)} after ${label}`);
  };
  const sailing = () => ships.filter((sh) => !sh.s.gameOver);
  const saves = () => new Map(ships.map((sh) => [sh.userId, sh.s] as const));
  // What FleetLayer writes onto each captain's save whenever it is needed.
  const hooks = (sh: Ship) => {
    const s = sh.s;
    if (fleet.outcome) return;
    act(sh, "Fleet hooks", () => {
      if (F.fleetAlignmentNeeded(s, roomId)) F.alignFleetAssessments(s, roomId);
      F.pendingFleetEffects(s, fleet, sh.userId)?.(s);
    });
    // Everything a fleet writes on a save survives a reload, or its one time
    // effects (a purse, a reroll) would be applied again.
    checkReload(s, fleetProblems, where(sh.userId), {
      mode: "horizon",
      solo: false,
      seal,
      seedBase: `${roomId}:${sh.userId}`,
    });
  };
  const curio = (sh: Ship) => {
    if (String(sh.s.phase) === "curio_draft")
      act(sh, "choose curio", () =>
        E.chooseCurio(
          sh.s,
          sh.s.curioChoices[roll(sh.s.curioChoices.length)],
          sh.logs,
          sh.ctx,
        ),
      );
  };
  for (const sh of ships)
    act(sh, "beginVoyage", () => E.beginVoyage(sh.s, sh.ctx, sh.logs));
  for (
    let guard = 0;
    !fleet.outcome && sailing().length && guard < 60;
    guard++
  ) {
    const round = Math.max(...sailing().map((sh) => sh.s.currentRound));
    // The Sea Chart, with everything a captain may do for the fleet there.
    for (const sh of sailing()) {
      const s = sh.s;
      const before = s.money;
      hooks(sh);
      if (round === 1)
        assert(
          s.money === before - (ensign >= 6 ? 20 : 0),
          where("opening Ensign charge"),
        );
      if (rich && s.money < 400) s.money += 600;
      curio(sh);
      const options = E.chartOptions(s);
      if (options.length)
        act(sh, "choose port", () =>
          E.choosePortOfCall(s, options[roll(options.length)].port, sh.logs),
        );
      const story = E.pendingTiding(s);
      if (story) {
        const open = E.tidingChoicesFor(s, story).filter((c) =>
          E.canPay(s, tidingChoiceCost(c)),
        );
        if (open.length)
          act(sh, "answer Tiding", () =>
            E.resolveTiding(s, sh.ctx, open[roll(open.length)].id, sh.logs),
          );
      }
      if (chance(0.3) && s.money > 20) {
        const amount = 1 + roll(Math.floor(s.money / 3));
        if (
          answer(
            F.depositToTreasury(fleet, sh.userId, amount, s.money),
            "deposit",
            (v) => [v as F.FleetEvent],
          )
        )
          act(sh, "deposit", () => F.applyFleetDeposit(s, amount));
      }
      const me = fleet.captains.find((c) => c.userId === sh.userId);
      if (me?.role && chance(0.5)) {
        const target = ships[roll(ships.length)].userId;
        answer(
          F.placeFleetOrder(
            fleet,
            sh.userId,
            round,
            target,
            fleet.treasury > 0,
          ),
          "order",
          (v) => {
            const r = v as F.FleetOrderRecord;
            return [
              {
                kind: "order_used",
                userId: r.userId,
                role: r.role,
                order: r.order,
                ...(r.targetUserId ? { targetUserId: r.targetUserId } : {}),
              },
            ];
          },
        );
      }
      if (me?.role === "warship" && chance(0.4))
        answer(F.huntRedSails(fleet, sh.userId, round), "hunt", (v) => [
          v as F.FleetEvent,
        ]);
      if (chance(0.15))
        answer(F.bountyRedSails(fleet, sh.userId), "bounty", (v) => [
          v as F.FleetEvent,
        ]);
      if (fleet.councilLeg === fleet.leg && chance(0.8))
        answer(
          F.voteForTalent(
            fleet,
            sh.userId,
            F.FLEET_TALENT_IDS[roll(F.FLEET_TALENT_IDS.length)],
          ),
          "Council vote",
          () => [],
        );
      if (fleet.tiding && fleet.tiding.leg === fleet.leg && chance(0.8)) {
        const opts = Object.keys(
          F.FLEET_TIDINGS[fleet.tiding.id].options,
        ) as F.FleetTidingOptionId[];
        const vote = F.voteForTiding(fleet, sh.userId, opts[roll(opts.length)]);
        answer(
          vote.ok ? { ok: true } : { ok: false, reason: vote.reason },
          "Tiding vote",
          () => [],
        );
        if (chance(0.3)) {
          const offer = F.volunteerForTiding(fleet, sh.userId);
          answer(
            offer.ok ? { ok: true } : { ok: false, reason: offer.reason },
            "volunteer",
            () => [],
          );
        }
      }
    }
    // The server, as the room leaves the chart.
    const courses = new Map(
      sailing()
        .filter((sh) => sh.s.portOfCall)
        .map((sh) => [sh.userId, sh.s.portOfCall!] as const),
    );
    const plan = F.planFleetFormation(
      fleet,
      round,
      courses,
      saves(),
      F.fleetFormationSeed(roomId, 0, round),
    );
    if (plan) {
      const opening =
        round === F.fleetLegStartRound(fleet.difficulty, fleet.leg);
      const council =
        fleet.councilLeg === fleet.leg && opening
          ? F.resolveFleetCouncil(fleet, "u0")
          : [];
      const tiding = opening ? F.resolveFleetTiding(fleet, "u0") : [];
      fleet.formation = plan.formation;
      const red = F.raiseRedSails(
        fleet,
        round,
        plan.formation,
        F.pirateWatersShips(plan.formation.ports, saves()),
        shared,
        0,
      );
      events([...council, ...tiding, ...plan.events, ...red], "formation");
      checkFleet("formation");
    }
    for (const sh of sailing())
      if (E.pendingTerms(sh.s))
        record(
          fleetProblems,
          "a fleet leaves a captain terms to choose",
          where(sh.userId),
        );
    for (const sh of sailing())
      act(sh, "set sail", () =>
        F.withFleetFormation(
          (g, l) => E.setSail(g, l),
          plan?.formation,
          sh.userId,
        )(sh.s, sh.logs),
      );
    // Each captain's own phases up to Settlement.
    for (const sh of sailing()) {
      const s = sh.s;
      hooks(sh);
      for (let k = 0; k < 12 && String(s.phase) !== "3" && !s.gameOver; k++) {
        const phase = String(s.phase);
        if (phase === "5") {
          if (chance(0.3))
            act(sh, "reroll boons", () => E.swapBoonChoices(s, sh.logs));
          if (s.boonChoices.length)
            act(sh, "select boon", () =>
              E.selectBoon(
                s,
                sh.ctx,
                s.boonChoices[roll(s.boonChoices.length)].id,
                sh.logs,
              ),
            );
          else act(sh, "skip boon", () => E.skipBoon(s, sh.ctx, sh.logs));
        } else if (phase === "1") {
          hooks(sh);
          for (const card of [...s.resourceCards])
            if (chance(0.5) && E.getCardFinalCost(s, card) + 40 <= s.money)
              act(sh, "buy card", () => E.purchaseCard(s, card.id, sh.logs));
          act(sh, "finish purchase", () => E.completePhase1(s, sh.logs));
        } else if (phase === "barter")
          act(sh, "finish barter", () => E.completeBarterPhase(s, [], sh.logs));
        else if (phase === "worker_mgmt") {
          if (chance(0.4))
            act(sh, "hire", () =>
              E.hireWorker(
                s,
                WORKER_TYPES[roll(WORKER_TYPES.length)].id,
                sh.logs,
              ),
            );
          for (const w of WORKER_TYPES) {
            const tasks = Object.keys(RECIPES).filter(
              (t) => RECIPES[t].worker_type === w.id,
            );
            for (let j = 0; j < (s.workers[w.id] ?? []).length; j++)
              if (tasks.length)
                act(sh, "assign", () =>
                  E.assignTask(s, w.id, tasks[roll(tasks.length)], sh.logs),
                );
          }
          act(sh, "start trade", () => E.startPhase2(s, sh.ctx, sh.logs));
        } else if (phase === "2") {
          for (let j = 0; j < 5; j++) {
            const open = s.customerCards.filter(
              (o) => !s.completedOrders.includes(o.id),
            );
            if (!open.length) break;
            act(sh, "deliver", () =>
              E.completeOrder(s, open[roll(open.length)].id, sh.logs),
            );
          }
          for (const commission of fleet.commissions.filter(
            (c) => c.leg === fleet.leg && !c.completed && !c.expired,
          ))
            for (const g of commission.items) {
              const held = s.inventory[g.item] ?? 0;
              if (held > 0 && chance(0.6)) {
                const units = 1 + roll(held);
                const res = F.deliverToCommission(
                  fleet,
                  commission,
                  sh.userId,
                  g.item,
                  units,
                  held,
                );
                if (
                  answer(
                    res,
                    "commission",
                    (v) => (v as { events: F.FleetEvent[] }).events,
                  )
                )
                  act(sh, "deliver goods", () =>
                    F.applyFleetDelivery(s, g.item, units),
                  );
              }
            }
          if (fleet.audience && fleet.audience.leg === fleet.leg)
            for (const g of fleet.audience.levy) {
              const held = s.inventory[g.item] ?? 0;
              if (held > 0 && chance(0.7)) {
                const units = 1 + roll(held);
                const res = F.deliverLevy(
                  fleet,
                  sh.userId,
                  g.item,
                  units,
                  held,
                );
                if (
                  answer(
                    res,
                    "Levy",
                    (v) => (v as { events: F.FleetEvent[] }).events,
                  )
                )
                  act(sh, "deliver Levy", () =>
                    F.applyFleetDelivery(s, g.item, units),
                  );
              }
            }
          act(sh, "finish trade", () => E.completePhase2(s, sh.logs));
        } else break;
      }
    }
    // Settlement, the server's verdict, and each captain applying it.
    const bills = new Map<string, number>();
    for (const sh of sailing()) {
      const s = sh.s;
      hooks(sh);
      if (String(s.phase) !== "3")
        record(
          fleetProblems,
          "a captain falls out of step",
          `${where(sh.userId)} at ${s.phase}`,
        );
      if (!s.pirateAttackResolved) {
        if (chance(0.3)) act(sh, "escort", () => E.hireEscort(s, sh.logs));
        if (!s.pirateAttackResolved)
          act(sh, "pirates", () => E.resolvePirateAttack(s, sh.logs));
      }
      const me = fleet.captains.find((c) => c.userId === sh.userId);
      if (
        me?.role === "warship" &&
        s.escortHired &&
        fleet.formation?.round === s.currentRound
      )
        answer(
          F.reportEscortCover(
            fleet,
            sh.userId,
            s.currentRound,
            fleet.formation.ports[sh.userId],
          ),
          "escort cover",
          (v) => [v as F.FleetEvent],
        );
      bills.set(sh.userId, F.settlementShortfall(s));
    }
    const legBefore = fleet.leg;
    const arrears = fleet.arrears;
    const settled = F.planFleetSettlement(fleet, round, saves(), bills);
    const assessmentRound = {
      fair_winds: [4, 8],
      open_waters: [4, 8, 12],
      monsoon: [6, 12, 16],
    }[difficulty].includes(round);
    assert(
      !!settled?.verdict.assessment ===
        (assessmentRound && fleet.outcome !== "lost_at_sea"),
      where(`round ${round} Assessment timing`),
    );
    if (settled?.verdict.assessment) {
      const expected = tributeFor(ships, legBefore, ensign, arrears);
      const charge = settled.events.find(
        (e) =>
          e.kind === "tribute_paid" ||
          e.kind === "pardon_used" ||
          e.kind === "impounded" ||
          e.kind === "voyage_complete",
      );
      const actual =
        charge?.kind === "tribute_paid" ? charge.amount : charge?.due;
      assert(
        actual === expected,
        where(`round ${round}: expected Tribute ${expected}, saw ${actual}`),
      );
      fleetStats.assessments++;
      if (seal >= 2 && ensign >= 2) fleetStats.bothDemandIncreases++;
    }
    if (settled)
      events(
        [
          ...settled.events,
          ...(fleet.leg !== legBefore && !fleet.outcome ? startLeg() : []),
        ],
        "settlement",
      );
    checkFleet("settlement");
    for (const sh of sailing()) {
      act(sh, "settle", () =>
        F.withFleetVerdict(
          (g, l) => E.finishSettlement(g, l),
          settled?.verdict,
          sh.userId,
        )(sh.s, sh.logs),
      );
      curio(sh);
    }
    // The Shipyard, where a laid up ship rejoins once the fleet says so.
    for (const sh of ships) {
      const s = sh.s;
      const me = fleet.captains.find((c) => c.userId === sh.userId);
      if (
        s.gameOver &&
        s.outcome === "bankrupt" &&
        me?.status === "sailing" &&
        !fleet.outcome &&
        fleet.settled.length
      ) {
        const refund = settled?.verdict.commissionRefunds?.[sh.userId] ?? 0;
        act(sh, "rejoin", () =>
          F.applyFleetRejoin(
            s,
            round,
            F.LAID_UP_RETURN_GOLD,
            fleet.settled,
            sh.logs,
            sh.userId,
          ),
        );
        // There are no peer payments in these Fleet runs. A ship returns
        // with its grant and any refund it missed while laid up.
        assert(
          s.money === 30 + refund,
          where(`rejoining purse for ${sh.userId}`),
        );
        fleetStats.rejoins++;
        if (refund) fleetStats.restoredRefunds++;
      }
      if (s.gameOver) continue;
      curio(sh);
      if (String(s.phase) !== "4") {
        record(
          fleetProblems,
          "a captain falls out of step",
          `${where(sh.userId)} at ${s.phase}`,
        );
        continue;
      }
      if (chance(0.4)) act(sh, "upgrade", () => E.upgradeShip(s, sh.logs));
      if (s.shipLevel > 0 && chance(0.5)) {
        act(sh, "draft modules", () => E.startModuleDrafting(s));
        const choices = s._draftChoices ?? [];
        if (choices.length)
          act(sh, "pick module", () =>
            E.handleModuleSelect(s, roll(choices.length), sh.logs),
          );
        if (String(s.phase) === "module_swap")
          act(sh, "swap module", () =>
            E.finalizeModuleSwap(s, roll(s.equippedModules.length), sh.logs),
          );
        if (String(s.phase) === "module_draft") s.phase = 4;
      }
      act(sh, "continue", () => E.skipUpgrade(s, sh.logs, sh.ctx));
    }
  }
  fleetSeen.outcome.add(String(fleet.outcome));
  // An entirely laid-up fleet must also have an outcome (Lost at Sea).
  if (!fleet.outcome)
    record(fleetProblems, "a fleet voyage never ends", where());
  if (new Set(sailing().map((sh) => sh.s.currentRound)).size > 1)
    record(fleetProblems, "a captain falls out of step", where("at the end"));
  // A shared outcome alone would let one unfinished ship pass. Each
  // personal save must reach its own ending, including a final layup.
  const lost = fleet.captains.every((c) => c.status === "laid_up");
  assert(lost === (fleet.outcome === "lost_at_sea"), where("all ships down"));
  for (const { s, userId } of ships) {
    const laidUp =
      fleet.captains.find((c) => c.userId === userId)?.status === "laid_up";
    const expected = laidUp
      ? "bankrupt"
      : fleet.outcome === "impounded"
        ? "impounded"
        : "completed";
    assert(
      s.gameOver &&
        s.outcome === expected &&
        s.phase === (laidUp ? "bankruptcy" : "endgame"),
      where(`${userId} ended ${s.phase}/${s.outcome}, expected ${expected}`),
    );
    if (!laidUp)
      assert(
        s.currentRound ===
          (expected === "completed"
            ? s.maxRounds + 1
            : fleet.settled.at(-1)?.round),
        where(`${userId} ended on the wrong round`),
      );
    checkReload(s, fleetProblems, where(userId), {
      mode: "horizon",
      solo: false,
      seal,
      seedBase: `${roomId}:${userId}`,
    });
    fleetStats.ships++;
    if (laidUp) fleetStats.layupsAtEnd++;
  }
  if (new Set(ships.map((sh) => sh.s.outcome)).size > 1)
    fleetStats.mixedEndings++;
  if (rich) fleetStats.topUps++;
  if (fleet.outcome) fleetStats.outcomes[fleet.outcome]++;
}

suite("soak: random Fleet Voyages keep every invariant");
for (let n = 0; n < 200; n++) {
  try {
    playFleet(n);
  } catch (e) {
    record(
      fleetProblems,
      "a rule throws in a fleet",
      `fleet ${n}: ${String(e)}`,
    );
  }
}
test("no rule throws, and every fleet voyage ends in step", () => {
  assert(
    fleetProblems.size === 0,
    [...fleetProblems].map(([k, v]) => `${k}: ${v}`).join("\n"),
  );
});
test("every Fleet event kind happens, and every one read in both languages", () => {
  const missing = F.FLEET_EVENT_KINDS.filter((k) => !fleetSeen.event.has(k));
  assert(missing.length === 0, `never happened: ${missing.join(", ")}`);
});
test("every fleet ending happens", () => {
  for (const outcome of ["triumph", "completed", "impounded", "lost_at_sea"])
    assert(fleetSeen.outcome.has(outcome), `no fleet ended ${outcome}`);
});

// Preserve the original 200 seeds and event coverage. On each axis the
// added 9 x 9 grid rotates through all tiers and all three legal crew sizes.
test("all 81 Jade Seal and Fleet Ensign pairs can settle and end together", () => {
  for (let seal = 0; seal <= 8; seal++)
    for (let ensign = 0; ensign <= 8; ensign++)
      playFleet(200 + 9 * seal + ensign, { seal, ensign });
  assert(fleetProblems.size === 0, JSON.stringify([...fleetProblems]));
  assert(fleetStats.bothDemandIncreases > 0, "no compounded Tribute");
  assert(fleetStats.mixedEndings > 0, "no mixed personal ending");
  console.log({ fleetStats });
});

// Barter and loans between captains

suite("soak: barter and loans create and destroy nothing");
const GOODS = ["Hemp", "Silk", "Tea", "Linen Clothes", "Brocade"];
const tradeProblems: Problems = new Map();
for (let n = 0; n < 400; n++) {
  const rng = createRng(`soak-trade:${n}`);
  const roll = (k: number) => Math.floor(rng() * k);
  const a = createInitialGameState(0, 1, 0, "monsoon");
  const b = createInitialGameState(0, 1, 0, "monsoon");
  for (const s of [a, b]) {
    s.money = 50 + roll(300);
    for (const g of GOODS) s.inventory[g] = roll(8);
  }
  const logs: LogLine[] = [];
  const offers: {
    item: string;
    amount: number;
    want: string;
    wantAmount: number;
  }[] = [];
  const loans: string[] = [];
  const goods = (g: string) =>
    a.inventory[g] +
    b.inventory[g] +
    offers.filter((o) => o.item === g).reduce((t, o) => t + o.amount, 0);
  const gold0 = a.money + b.money;
  const goods0 = Object.fromEntries(GOODS.map((g) => [g, goods(g)]));
  for (let step = 0; step < 40; step++) {
    const op = roll(5);
    if (op === 0) {
      const item = GOODS[roll(5)],
        want = GOODS[roll(5)],
        amount = 1 + roll(5),
        wantAmount = 1 + roll(5);
      if (E.postBarterOffer(a, item, amount, want, wantAmount, logs))
        offers.push({ item, amount, want, wantAmount });
    } else if (op === 1 && offers.length) {
      const o = offers[roll(offers.length)];
      if (
        E.acceptBarterOffer(b, o.want, o.wantAmount, o.item, o.amount, logs)
      ) {
        offers.splice(offers.indexOf(o), 1);
        E.settleBarterTrade(a, o.want, o.wantAmount, logs);
      }
    } else if (op === 2 && offers.length) {
      const o = offers.splice(roll(offers.length), 1)[0];
      E.refundBarterOffer(a, o.item, o.amount, logs);
    } else if (op === 3) {
      const amount = 1 + roll(80),
        id = `loan${n}:${step}`,
        gold = a.money;
      E.grantLoan(
        a,
        { id, borrowerId: "b", borrowerName: NAMES[1], amount },
        logs,
      );
      if (a.money === gold - amount) {
        E.receiveLoan(
          b,
          { id, fromUserId: "a", fromName: NAMES[0], amount },
          logs,
        );
        loans.push(id);
      }
    } else if (op === 4 && loans.length) {
      const id = loans[roll(loans.length)],
        gold = b.money;
      E.repayLoan(b, id, logs);
      if (b.money < gold) {
        E.receiveRepayment(a, id, gold - b.money, NAMES[1], logs);
        loans.splice(loans.indexOf(id), 1);
      }
    }
    if (a.money + b.money !== gold0)
      record(
        tradeProblems,
        "Gold is created or destroyed",
        `sequence ${n} step ${step}`,
      );
    for (const g of GOODS)
      if (goods(g) !== goods0[g])
        record(
          tradeProblems,
          `${g} is created or destroyed`,
          `sequence ${n} step ${step}`,
        );
    checkLines(logs, 0, tradeProblems, `sequence ${n} step ${step}`);
    logs.length = 0;
  }
}
test("every coin and every good is accounted for, and every line reads in both languages", () => {
  assert(
    tradeProblems.size === 0,
    [...tradeProblems].map(([k, v]) => `${k}: ${v}`).join("\n"),
  );
});

process.exit(summary() ? 0 : 1);

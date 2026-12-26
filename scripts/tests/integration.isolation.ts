import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import { createHash } from "node:crypto";
import { suite, test, assert, assertEqual, summary, english } from "./harness";
import { RECIPES, ORIGINS, type OriginId } from "../../src/lib/game/constants";
import { tidingChoiceCost } from "../../src/lib/game/tidings";
import { DIFFICULTIES, type Difficulty } from "../../src/lib/game/difficulty";
import { SEALS } from "../../src/lib/game/seals";
import {
  unlockedPorts,
  unlockedProducts,
  unlockedResources,
} from "../../src/lib/game/pools";
import {
  assignTask,
  beginVoyage,
  restartGame,
  chartOptions,
  chooseCurio,
  choosePortOfCall,
  completeBarterPhase,
  completeOrder,
  completePhase1,
  completePhase2,
  escortAvailable,
  finishSettlement,
  getCardFinalCost,
  hireEscort,
  hireWorker,
  nextAssessment,
  canPay,
  chooseTerms,
  pendingTerms,
  pendingTiding,
  tidingChoicesFor,
  purchaseCard,
  resolvePirateAttack,
  resolveTiding,
  scaledDemand,
  selectBoon,
  setSail,
  skipBoon,
  skipUpgrade,
  startPhase2,
} from "../../src/lib/game/engine";
import {
  createInitialGameState,
  normalizeHorizonFields,
  type GameContext,
  type GameState,
} from "../../src/lib/game/types";

const MAX_STEPS = 500;
const TIERS = Object.keys(DIFFICULTIES) as Difficulty[];

type Spec = {
  key: string;
  mode: "classic" | "horizon";
  difficulty: Difficulty;
  seed: string;
  origin?: OriginId;
  seal?: number;
  // A bold captain faces the raid roll every third round; a cautious one
  // escorts whenever an escort can be hired. Half of each kind keeps both
  // the pirate rules and the late legs of a long voyage in the sweep.
  bold: boolean;
  // Extra Gold handed over once the voyage has begun. Used only for the
  // long voyages, so the captain can pay its way into the later legs and
  // the sweep still reaches the last Assessments without pinning a seed.
  purse?: number;
};

// Every voyage is generated from the real tables rather than listed by
// hand, so a new tier, origin or seal joins the sweep the day it exists.
function buildSpecs(): Spec[] {
  const specs: Spec[] = [];
  const add = (spec: Omit<Spec, "seed">) =>
    specs.push({ ...spec, seed: `isolation:${spec.key}` });

  // The standard voyages: every tier of each mode, bold and cautious.
  for (const mode of ["classic", "horizon"] as const)
    for (const difficulty of TIERS)
      for (const bold of [true, false])
        add({
          key: `${mode}:${difficulty}:${bold ? "bold" : "cautious"}`,
          mode,
          difficulty,
          bold,
        });

  // Every origin on Horizon, with its seal, tier and style rotating through
  // the tables so each origin's rule is exercised beside a different
  // hardship without needing a chosen seed for each combination.
  ORIGINS.forEach((origin, i) =>
    add({
      key: `horizon:origin:${origin.id}`,
      mode: "horizon",
      difficulty: TIERS[i % TIERS.length],
      origin: origin.id,
      seal: SEALS[i % SEALS.length].level,
      bold: i % 2 === 1,
    }),
  );

  // Every seal level once, likewise rotating origin and tier, so every
  // hardship is played even as the seal table grows.
  SEALS.forEach((seal, i) =>
    add({
      key: `horizon:seal:${seal.level}`,
      mode: "horizon",
      difficulty: TIERS[i % TIERS.length],
      origin: ORIGINS[i % ORIGINS.length].id,
      seal: seal.level,
      bold: i % 2 === 0,
    }),
  );

  // Three long voyages, one per tier, with extra Gold so the later legs,
  // late Assessments and the final round are in the sweep too. The seeds
  // are derived from the key like every other voyage.
  for (const difficulty of TIERS)
    add({
      key: `horizon:${difficulty}:long`,
      mode: "horizon",
      difficulty,
      bold: false,
      purse: DIFFICULTIES[difficulty].startingGold * 50,
    });

  return specs;
}

const SPECS = buildSpecs();

// The finished good a Weaver makes, so the captain exercises hiring,
// production and wages without hard coding a recipe name.
const WEAVER_GOOD = Object.entries(RECIPES).find(
  ([, recipe]) => recipe.worker_type === "weaver",
)?.[0];

const FLEET_HOOK_FIELDS = [
  "formation",
  "fleetRole",
  "redSails",
  "fleetTalents",
  "fleetTidings",
  "fleetEnsign",
] as const;

// Everything that must hold still after a step: the round, phase, purse,
// score, ship, cargo, modules, curios, burdens and the dealt cards.
function snapshot(state: GameState): string {
  return [
    state.currentRound,
    String(state.phase),
    state.mode,
    String(state.origin),
    state.seal,
    state.money,
    state.score,
    state.shipLevel,
    JSON.stringify(state.inventory),
    JSON.stringify(state.resourceCards),
    JSON.stringify(state.customerCards),
    state.equippedModules.map((m) => m.id).join(","),
    state.curios.join(","),
    state.burdens.join(","),
  ].join("|");
}

// Every card on both boards must be legal for the round it was dealt in:
// its port and its goods are unlocked by the tier's schedule. Card ids are
// left aside because they are counters, not content.
function illegalCards(state: GameState): string[] {
  const round = state.currentRound;
  // The state itself is passed, not its difficulty: a Horizon voyage opens
  // its tiers on its legs, while Classic opens them on the charter rounds.
  const goods = new Set([
    ...unlockedResources(state, round),
    ...unlockedProducts(state, round),
  ]);
  const ports = new Set(unlockedPorts(state, round));
  const bad: string[] = [];
  for (const card of state.resourceCards) {
    if (!ports.has(card.port))
      bad.push(`round ${round}: purchase card port ${card.port}`);
    for (const resource of card.resources)
      if (!goods.has(resource.type))
        bad.push(`round ${round}: purchase card good ${resource.type}`);
  }
  for (const order of state.customerCards) {
    if (!ports.has(order.demandPort))
      bad.push(`round ${round}: order port ${order.demandPort}`);
    for (const resource of order.resources)
      if (!goods.has(resource.type))
        bad.push(`round ${round}: order good ${resource.type}`);
  }
  return bad;
}

type Voyage = {
  spec: Spec;
  steps: number;
  logLines: number;
  end: string;
  outcome: string | null;
  round: number;
  money: number;
  score: number;
  hash: string;
  stuck: boolean;
  unhandled: string | null;
  fleetHooks: string[];
  illegal: string[];
  badLogs: string[];
  zhLeaks: string[];
  classicLeaks: string[];
  horizonMissing: string[];
};

// Plays one phase with the captain's fixed policy. Returns false for a phase
// this script does not know; the caller records that as an unhandled phase
// so the sweep can fail loudly.
function takeTurn(
  state: GameState,
  spec: Spec,
  ctx: GameContext,
  logs: LogLine[],
  step: number,
  reserve: number,
): boolean {
  switch (state.phase) {
    case "curio_draft":
      chooseCurio(state, state.curioChoices[0], logs, ctx);
      return true;
    case "chart": {
      const tiding = pendingTiding(state);
      const answer =
        tiding &&
        tidingChoicesFor(state, tiding).find((c) =>
          canPay(state, tidingChoiceCost(c)),
        );
      if (answer) resolveTiding(state, ctx, answer.id, logs);
      const options = chartOptions(state);
      if (options.length && !state.portOfCall)
        choosePortOfCall(state, options[step % options.length].port, logs);
      if (pendingTerms(state)) chooseTerms(state, (step % 2) as 0 | 1, logs);
      setSail(state, logs);
      return true;
    }
    case 5:
      if (state.boonChoices.length)
        selectBoon(state, ctx, state.boonChoices[0].id, logs);
      else skipBoon(state, ctx, logs);
      return true;
    case 1:
      for (const card of state.resourceCards)
        if (state.money - getCardFinalCost(state, card) >= reserve)
          purchaseCard(state, card.id, logs);
      completePhase1(state, logs);
      return true;
    case "barter":
      completeBarterPhase(state, [], logs);
      return true;
    case "worker_mgmt":
      if (
        WEAVER_GOOD &&
        state.workers.weaver.length === 0 &&
        state.money >= reserve + 20
      )
        hireWorker(state, "weaver", logs);
      if (WEAVER_GOOD) assignTask(state, "weaver", WEAVER_GOOD, logs);
      startPhase2(state, ctx, logs);
      return true;
    case 2:
      for (const order of state.customerCards)
        if (
          order.resources.every(
            (resource) =>
              (state.inventory[resource.type] ?? 0) >= (resource.required ?? 0),
          )
        )
          completeOrder(state, order.id, logs);
      completePhase2(state, logs);
      return true;
    case 3:
      if (!state.pirateAttackResolved) {
        const faceRaid =
          !escortAvailable(state) ||
          (spec.bold && state.currentRound % 3 === 0);
        if (faceRaid) resolvePirateAttack(state, logs);
        else hireEscort(state, logs);
      } else finishSettlement(state, logs);
      return true;
    case 4:
      skipUpgrade(state, logs, ctx);
      return true;
    default:
      return false;
  }
}

function play(spec: Spec, reload = false): Voyage {
  let state = createInitialGameState(0, 21, 0, spec.difficulty, {
    mode: spec.mode,
    solo: spec.mode === "horizon",
    origin: spec.origin,
    seal: spec.seal,
    seedBase: spec.seed,
  });
  const ctx: GameContext = { seedBase: spec.seed };
  const logs: LogLine[] = [];
  const snaps: string[] = [];
  const hooks = new Set<string>();
  const illegal = new Set<string>();
  const classicLeaks = new Set<string>();
  const horizonMissing = new Set<string>();

  const inspect = () => {
    for (const field of FLEET_HOOK_FIELDS)
      if (state[field] !== undefined) hooks.add(field);
    for (const problem of illegalCards(state)) illegal.add(problem);
    if (spec.mode === "classic") {
      if (state.mode !== "classic") classicLeaks.add(`mode ${state.mode}`);
      if (state.origin !== null) classicLeaks.add(`origin ${state.origin}`);
      if (state.seal !== 0) classicLeaks.add(`seal ${state.seal}`);
      if (state.assessments.length)
        classicLeaks.add(`${state.assessments.length} Assessments`);
      if (state.curioDeck.length)
        classicLeaks.add(`${state.curioDeck.length} curios in the deck`);
    } else {
      if (state.mode !== "horizon") horizonMissing.add(`mode ${state.mode}`);
      if (state.origin !== (spec.origin ?? "free_trader"))
        horizonMissing.add(`origin ${state.origin}`);
      if (state.seal !== (spec.seal ?? 0))
        horizonMissing.add(`seal ${state.seal}`);
      if (state.assessments.length === 0)
        horizonMissing.add("no Assessments rolled");
    }
  };

  beginVoyage(state, ctx, logs);
  if (spec.purse) state.money += spec.purse;
  inspect();

  let steps = 0;
  let repeats = 0;
  let previousSnap = "";
  let stuck = false;
  let unhandled: string | null = null;
  while (steps < MAX_STEPS) {
    const phase = state.phase;
    if (state.gameOver || phase === "endgame" || phase === "bankruptcy") break;

    // Hold back upkeep, a margin, and any Gold the next Assessment asks for,
    // so Horizon voyages live long enough to record their later legs.
    const coming = spec.mode === "horizon" ? nextAssessment(state) : undefined;
    const demand = coming ? scaledDemand(state, coming) : undefined;
    const saving = demand && "gold" in demand ? demand.gold : 0;
    const reserve = state.fixedCost + state.maintenancePenalty + 40 + saving;

    const handled = takeTurn(state, spec, ctx, logs, steps, reserve);
    if (!handled) unhandled = String(phase);
    if (reload) {
      state = JSON.parse(JSON.stringify(state)) as GameState;
      normalizeHorizonFields(state, {
        mode: spec.mode,
        solo: spec.mode === "horizon",
        seal: spec.seal,
        seedBase: spec.seed,
      });
    }

    inspect();
    const snap = snapshot(state);
    snaps.push(snap);
    repeats = snap === previousSnap ? repeats + 1 : 0;
    previousSnap = snap;
    if (!handled) break;
    // Four identical snapshots in a row means the captain is not moving the
    // voyage forward, so stop rather than spin to the step cap.
    if (repeats > 3) {
      stuck = true;
      break;
    }
    steps++;
  }

  const text = english(logs);
  const badLogs = text.filter(
    (line) => !line.trim() || /undefined|NaN|\[object Object\]/.test(line),
  );
  // Each ledger line is a key with its values, worded in either
  // language when it is shown. Every tier, origin and seal writes its own lines, so the sweep
  // is the widest net for one that shipped without its Chinese. Roman
  // numerals (seal and Ensign levels) are not English words.
  const zhLeaks = [
    ...new Set(
      logs
        .flatMap((entry) => renderLog(entry, "zh").split("\n"))
        .filter((line) => line.trim())
        .filter((zh) => /[A-Za-z]{3,}/.test(zh.replace(/\b[IVX]+\b/g, ""))),
    ),
  ];
  const hash = createHash("sha256")
    .update(text.join("\n"))
    .update("\n#\n")
    .update(snaps.join("\n"))
    .digest("hex");
  return {
    spec,
    steps,
    logLines: logs.length,
    end: String(state.phase),
    outcome: state.gameOver ? (state.outcome ?? "unknown") : null,
    round: state.currentRound,
    money: state.money,
    score: state.score,
    hash,
    stuck,
    unhandled,
    fleetHooks: [...hooks],
    illegal: [...illegal],
    badLogs,
    zhLeaks,
    classicLeaks: [...classicLeaks],
    horizonMissing: [...horizonMissing],
  };
}

const results = SPECS.map((spec) => play(spec));

suite("mode isolation sweep: Classic and Horizon stay their own");

test("the sweep is generated from every tier, origin and seal", () => {
  for (const mode of ["classic", "horizon"] as const)
    for (const difficulty of TIERS)
      assert(
        SPECS.some(
          (s) =>
            s.mode === mode &&
            s.difficulty === difficulty &&
            !s.origin &&
            !s.seal,
        ),
        `expected a standard ${mode} voyage on ${difficulty}`,
      );
  for (const origin of ORIGINS)
    assert(
      SPECS.some((s) => s.mode === "horizon" && s.origin === origin.id),
      `expected a Horizon voyage for origin ${origin.id}`,
    );
  for (const seal of SEALS)
    assert(
      SPECS.some((s) => s.mode === "horizon" && s.seal === seal.level),
      `expected a Horizon voyage under seal ${seal.level}`,
    );
});

test("every ledger line in the sweep reads fully in Chinese", () => {
  const leaks = [...new Set(results.flatMap((r) => r.zhLeaks))];
  assertEqual(
    leaks.length,
    0,
    `lines left in English: ${JSON.stringify(leaks.slice(0, 8), null, 1)}`,
  );
});

test("every voyage in the sweep reaches an honest ending", () => {
  const ended = { classic: 0, horizon: 0 };
  for (const result of results) {
    const { spec, end, outcome, stuck, unhandled, round, steps } = result;
    assert(
      !stuck,
      `${spec.key} got stuck in phase ${end} at round ${round} after ${steps} steps`,
    );
    assert(
      !unhandled,
      `${spec.key} hit an unhandled phase ${unhandled} at round ${round}`,
    );
    assert(
      steps < MAX_STEPS,
      `${spec.key} did not end within ${MAX_STEPS} steps`,
    );
    assert(
      outcome !== null,
      `${spec.key} stopped in phase ${end} at round ${round} without ending`,
    );
    if (end === "bankruptcy") {
      assertEqual(outcome, "bankrupt", `${spec.key} reports bankruptcy`);
    } else {
      assertEqual(end, "endgame", `${spec.key} ends on the endgame screen`);
      assert(
        ["completed", "defaulted", "impounded"].includes(outcome!),
        `${spec.key} reports a known endgame outcome, got ${outcome}`,
      );
    }
    ended[spec.mode]++;
  }
  assert(ended.classic > 0 && ended.horizon > 0, "both modes were played");
});

test("every voyage replays deterministically across phase reloads", () => {
  for (const spec of SPECS) {
    const recorded = results.find((r) => r.spec.key === spec.key)!;
    const again = play(spec, true);
    assertEqual(
      again.hash,
      recorded.hash,
      `${spec.key} replays its exact log and state from the same seed`,
    );
  }
});

test("no voyage in the sweep sets a Fleet hook", () => {
  for (const result of results)
    assertEqual(
      result.fleetHooks.join(","),
      "",
      `${result.spec.key} stays free of Fleet hooks`,
    );
});

test("cards dealt in the sweep stay within each tier's unlocked content", () => {
  for (const result of results)
    assertEqual(
      result.illegal.join("; "),
      "",
      `${result.spec.key} deals only unlocked goods and ports`,
    );
});

test("every ledger line in the sweep reads cleanly", () => {
  for (const result of results) {
    assert(result.logLines > 0, `${result.spec.key} wrote a ledger`);
    assertEqual(
      result.badLogs.join(" | "),
      "",
      `${result.spec.key} logs no blank or mangled line`,
    );
  }
});

test("Classic and Horizon keep their own state", () => {
  for (const result of results) {
    if (result.spec.mode === "classic")
      assertEqual(
        result.classicLeaks.join("; "),
        "",
        `${result.spec.key} keeps no Horizon content`,
      );
    else
      assertEqual(
        result.horizonMissing.join("; "),
        "",
        `${result.spec.key} keeps its Horizon origin, seal and Assessments`,
      );
  }
});

test("Classic starts and restarts ignore Horizon hardships and clear old Fleet effects", () => {
  for (const difficulty of TIERS) {
    const cfg = DIFFICULTIES[difficulty];
    for (const seal of [0, ...SEALS.map((s) => s.level)]) {
      const fresh = createInitialGameState(60, 21, 1, difficulty, {
        mode: "classic",
        seal,
        solo: true,
      });
      const s = createInitialGameState(0, 21, 0, difficulty, {
        mode: "horizon",
        seal,
      });
      const hooks = Object.fromEntries(FLEET_HOOK_FIELDS.map((k) => [k, {}]));
      Object.assign(s, hooks);
      restartGame(s, [], 60, 21, 1, difficulty, { mode: "classic" });
      const loaded = JSON.parse(JSON.stringify(s)) as GameState;
      Object.assign(loaded, hooks, { seal, solo: true, fixedCost: 999 });
      normalizeHorizonFields(loaded, { mode: "classic" });
      for (const state of [fresh, s, loaded]) {
        assertEqual(state.money, cfg.startingGold + 60, "full Classic stake");
        assertEqual(state.fixedCost, cfg.maintenance, "base upkeep");
        assertEqual(state.seal, 0, "unsealed");
        assert(!state.solo, "Classic retains barter");
        for (const field of FLEET_HOOK_FIELDS)
          assert(!(field in state), `stale Fleet effect ${field}`);
      }
    }
  }
});

const ok = summary();
process.exit(ok ? 0 : 1);

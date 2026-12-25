// =====================================================================
// Ledger sweep: every line of the captain's ledger reads cleanly in both
// languages (docs/LEDGER_PLAN.md).
//
// This suite plays a few thousand voyages with an erratic captain, who
// overspends, borrows, skips and buys at random, to write as many different
// lines as it can. It also checks every message in logCatalog.ts against
// every good, port, boon and so on that it can name.
//
// It keeps no recorded fixture, so a balance change never breaks it. To
// prove a change leaves the ledger's words alone, record a transcript in
// both languages before and after, then compare the two files:
//   npm run test:ledger -- --record before.txt
//
// Run with: npx tsx scripts/tests/integration.ledger.ts
// =====================================================================
import {
  renderEntry,
  renderLog,
  renderShared,
  type LogLine,
} from "../../src/lib/game/logEntry";
import { LOG_CATALOG, type LogMessage } from "../../src/lib/game/logCatalog";
import * as kinds from "../../src/lib/game/logKinds";
import { writeFileSync } from "node:fs";
import { suite, test, assert, summary, english } from "./harness";
import {
  BOONS,
  BURDENS,
  COUNTED_GOODS,
  CURIOS,
  EDICTS,
  ITEM_NAMES_ZH,
  MERCHANT_RATINGS,
  MODULES,
  ORIGINS,
  PORT_NAMES_ZH,
  RECIPES,
  WORKER_TYPES,
} from "../../src/lib/game/constants";
import { DIFFICULTIES, type Difficulty } from "../../src/lib/game/difficulty";
import { SEALS } from "../../src/lib/game/seals";
import { TIDINGS } from "../../src/lib/game/tidings";
import { createRng } from "../../src/lib/game/rng";
import { unlockedProducts, unlockedResources } from "../../src/lib/game/pools";
import * as engine from "../../src/lib/game/engine";
import {
  withFleetVerdict,
  type FleetAdvance,
} from "../../src/lib/game/fleet/assessment";
import { applyFleetRejoin } from "../../src/lib/game/fleet/captain";
import {
  CHART_TRAIT_INFO,
  createInitialGameState,
  type AssessmentDemand,
  type GameContext,
  type GameState,
} from "../../src/lib/game/types";

const VOYAGES = 3000;
const MAX_STEPS = 500;
const AGES = [null, "lender", "trader", "broker"] as const;
const OUTCOMES = ["filled", "failed", "destroyed"] as const;

const crashes: string[] = [];

// One voyage from one seed. The captain also has goods, Gold, Burdens and
// curios dropped on it at random, so that rare rules fire often. Every third
// captain has a wealthy patron and the highest Renown, which is what carries
// a voyage into its last legs.
function playVoyage(n: number): LogLine[] {
  const rnd = createRng(`ledger:${n}`);
  const int = (k: number) => Math.floor(rnd() * k);
  const pick = <T>(list: readonly T[]): T => list[int(list.length)];
  const coin = (p = 0.5) => rnd() < p;

  const patron = n % 3 === 0;
  const mode = patron || coin(0.6) ? "horizon" : "classic";
  const s: GameState = createInitialGameState(
    0,
    // High enough for every origin to be the captain's own.
    patron ? 20 : 1 + int(20),
    0,
    pick(Object.keys(DIFFICULTIES) as Difficulty[]),
    {
      mode,
      origin: mode === "horizon" ? pick(ORIGINS).id : undefined,
      seal: mode === "horizon" && coin() ? pick(SEALS).level : 0,
      solo: coin(0.2),
    },
  );
  const ctx: GameContext = { seedBase: `ledger:${n}` };
  const age = pick(AGES);
  const logs: LogLine[] = [];
  const act = (name: string, fn: () => void) => {
    try {
      fn();
    } catch (e) {
      crashes.push(`voyage ${n}, ${name}: ${(e as Error).message}`);
    }
  };
  const goods = () => [
    ...unlockedResources(s, s.currentRound),
    ...unlockedProducts(s, s.currentRound),
  ];
  const items = () => [...goods(), "Gold"];

  if (coin()) s.money += int(3000);
  act("begin", () => engine.beginVoyage(s, ctx, logs));

  for (let step = 0; step < MAX_STEPS && !s.gameOver; step++) {
    if (patron && s.money < 1000) s.money += 3000;
    if (coin(0.02)) s.money += int(800);
    if (coin(0.03)) {
      const good = pick(goods());
      s.inventory[good] = (s.inventory[good] ?? 0) + 1 + int(9);
    }
    if (mode === "horizon" && coin(0.03)) {
      const burden = pick(BURDENS).id;
      if (!s.burdens.includes(burden)) s.burdens.push(burden);
    }
    if (mode === "horizon" && coin(0.02)) {
      const curio = pick(CURIOS).id;
      if (!s.curios.includes(curio)) s.curios.push(curio);
    }

    const phase = String(s.phase);
    switch (phase) {
      case "chart": {
        const options = engine.chartOptions(s);
        if (options.length && coin(0.9))
          act("port", () =>
            engine.choosePortOfCall(s, pick(options).port, logs),
          );
        if (s.templeCurioChoices?.length && coin())
          act("temple", () =>
            engine.takeTempleCurio(s, pick(s.templeCurioChoices), logs),
          );
        if (s.burdens.length && coin())
          act("shed", () =>
            engine.shedBurdenAtTemple(s, pick(s.burdens), logs),
          );
        const tiding = engine.pendingTiding(s);
        if (tiding)
          act("tiding", () =>
            engine.resolveTiding(
              s,
              ctx,
              pick(engine.tidingChoicesFor(s, tiding)).id,
              logs,
            ),
          );
        if (engine.pendingTerms(s) && coin(0.9))
          act("terms", () => engine.chooseTerms(s, coin() ? 1 : 0, logs));
        act("sail", () => engine.setSail(s, logs));
        break;
      }
      case "curio_draft":
        act("curio", () =>
          engine.chooseCurio(s, pick(s.curioChoices), logs, ctx),
        );
        break;
      case "5": {
        if (coin(0.3)) act("swapBoon", () => engine.swapBoonChoices(s, logs));
        if (coin(0.05)) act("swapBoon", () => engine.swapBoonChoices(s, logs));
        if (s.boonChoices.length)
          act("boon", () =>
            engine.selectBoon(s, ctx, pick(s.boonChoices).id, logs),
          );
        else act("skipBoon", () => engine.skipBoon(s, ctx, logs));
        break;
      }
      case "1": {
        for (const card of s.resourceCards)
          if (coin(0.4))
            act("buy", () => engine.purchaseCard(s, card.id, logs));
        if (coin()) act("intel", () => engine.purchaseIntel(s, logs));
        if (coin(0.2)) act("intel", () => engine.purchaseIntel(s, logs));
        act("purchaseDone", () => engine.completePhase1(s, logs));
        break;
      }
      case "barter": {
        act("post", () =>
          engine.postBarterOffer(
            s,
            pick(items()),
            int(5),
            pick(items()),
            1 + int(4),
            logs,
          ),
        );
        if (coin())
          act("refund", () =>
            engine.refundBarterOffer(s, pick(items()), 1 + int(3), logs),
          );
        if (coin())
          act("accept", () =>
            engine.acceptBarterOffer(
              s,
              pick(items()),
              1 + int(4),
              pick(items()),
              1 + int(4),
              logs,
              age,
            ),
          );
        if (coin())
          act("settle", () =>
            engine.settleBarterTrade(s, pick(items()), 1 + int(4), logs, age),
          );
        const open = coin()
          ? []
          : [{ item: pick(items()), amount: 1 + int(3) }];
        act("barterDone", () => engine.completeBarterPhase(s, open, logs));
        break;
      }
      case "worker_mgmt": {
        for (let i = int(4); i > 0; i--)
          act("hire", () => engine.hireWorker(s, pick(WORKER_TYPES).id, logs));
        if (coin(0.15))
          act("fire", () =>
            engine.fireWorker(s, pick(WORKER_TYPES).id, 0, logs),
          );
        for (let i = int(5); i > 0; i--)
          act("assign", () =>
            engine.assignTask(
              s,
              pick(WORKER_TYPES).id,
              pick(Object.keys(RECIPES)),
              logs,
            ),
          );
        act("crewDone", () => engine.startPhase2(s, ctx, logs));
        break;
      }
      case "2": {
        if (coin(0.3))
          act("favor", () =>
            engine.callBrokersFavor(s, pick(items()), int(6), logs),
          );
        for (const order of s.customerCards) {
          if (coin(0.6))
            for (const r of order.resources)
              s.inventory[r.type] = Math.max(
                s.inventory[r.type] ?? 0,
                r.required ?? 0,
              );
          if (coin(0.6))
            act("order", () => engine.completeOrder(s, order.id, logs, age));
        }
        if (coin(0.05))
          act("docks", () => engine.claimWordOnTheDocksReward(s, logs));
        if (coin(0.05))
          act("tidewatch", () => engine.applyTidewatchSurge(s, logs));
        act("tradeDone", () => engine.completePhase2(s, logs));
        break;
      }
      case "3": {
        if (coin(0.4)) act("escort", () => engine.hireEscort(s, logs));
        if (coin(0.05)) act("escort", () => engine.hireEscort(s, logs));
        if (!s.pirateAttackResolved)
          act("raid", () => engine.resolvePirateAttack(s, logs));
        const amount = 1 + int(60);
        if (coin(0.06))
          act("borrow", () =>
            engine.receiveLoan(
              s,
              { id: `L${step}`, fromUserId: "u", fromName: "Z", amount },
              logs,
            ),
          );
        if (coin(0.06))
          act("lend", () =>
            engine.grantLoan(
              s,
              { id: `G${step}`, borrowerId: "u", borrowerName: "Z", amount },
              logs,
            ),
          );
        if (s.debts.length && coin(0.2))
          act("repay", () => engine.repayLoan(s, pick(s.debts).id, logs));
        if (s.loansGiven.length && coin(0.15))
          act("repaid", () =>
            engine.receiveRepayment(s, s.loansGiven[0].id, amount, "Z", logs),
          );
        if (s.loansGiven.length && coin(0.08))
          act("bequest", () =>
            engine.clearRedirectedLoan(s, s.loansGiven[0].id, "Z", logs),
          );
        if (coin(0.06))
          act("pledge", () => engine.pledgeBacking(s, amount, logs));
        if (coin(0.06))
          act("backing", () =>
            engine.receiveBackingOutcome(
              s,
              coin() ? amount : 0,
              coin() ? amount : 0,
              logs,
              age,
            ),
          );
        if (coin(0.04))
          act("cover", () =>
            engine.receiveBackedCoverage(s, amount, "Z", "Z", logs),
          );
        if (coin(0.06))
          act("venture", () => engine.contributeToVenture(s, amount, logs));
        if (coin(0.06))
          act("ventureEnd", () =>
            engine.receiveVentureSettlement(s, amount, logs, pick(OUTCOMES)),
          );
        act("settleRound", () => engine.finishSettlement(s, logs));
        break;
      }
      case "4": {
        if (coin(0.6)) act("upgrade", () => engine.upgradeShip(s, logs));
        // The Shipyard only offers a module draft once the ship has a slot.
        if (s.shipLevel > 0 && coin(0.6)) {
          act("draft", () => engine.startModuleDrafting(s));
          if (coin(0.3))
            act("swapModule", () => engine.swapModuleChoices(s, logs));
          if (coin(0.1))
            act("swapModule", () => engine.swapModuleChoices(s, logs));
          if (s._draftChoices?.length)
            act("module", () =>
              engine.handleModuleSelect(s, int(s._draftChoices!.length), logs),
            );
          if (String(s.phase) === "module_swap")
            act("replaceModule", () =>
              engine.finalizeModuleSwap(s, int(s.equippedModules.length), logs),
            );
          s.phase = 4;
        }
        act("shipyardDone", () => engine.skipUpgrade(s, logs, ctx));
        break;
      }
      default:
        crashes.push(`voyage ${n}: stuck in unknown phase ${phase}`);
        step = MAX_STEPS;
    }
  }
  return logs;
}

// A voyage standing at its first Assessment with its bills still to settle.
function atAssessment(): GameState {
  const s = createInitialGameState(0, 12, 0, "fair_winds", {
    mode: "horizon",
  });
  engine.beginVoyage(s, { seedBase: "ledger:direct" }, []);
  s.currentRound = s.assessments[0].round;
  s.phase = 3;
  s.money = 5000;
  return s;
}

// The lines random play never, or almost never, reaches. Each case names
// words it must write, so it cannot quietly stop exercising its rule.
function directCases(): LogLine[] {
  const all: LogLine[] = [];
  const write = (expected: string, run: (logs: LogLine[]) => void) => {
    const logs: LogLine[] = [];
    run(logs);
    if (!english(logs).some((line) => line.includes(expected)))
      crashes.push(`direct case never wrote "${expected}"`);
    all.push(...logs);
  };
  const round = (s: GameState) => ({
    epoch: s.voyageEpoch,
    round: s.currentRound,
  });

  write("Welcome to", (logs) => engine.showWelcome(atAssessment(), logs));
  write("No Reputation this time", (logs) => {
    const s = atAssessment();
    s.helperReputationEarned = 100000;
    engine.grantLoan(
      s,
      { id: "G", borrowerId: "u", borrowerName: "Z", amount: 10 },
      logs,
    );
  });
  write("Pledge returned in full", (logs) => {
    const s = atAssessment();
    s.helperReputationEarned = 100000;
    engine.receiveBackingOutcome(s, 10, 0, logs);
  });
  write("No empty slots", (logs) =>
    engine.equipModule(atAssessment(), MODULES[0], null, logs),
  );
  write("Nothing to swap", (logs) =>
    engine.swapModuleChoices(atAssessment(), logs),
  );
  write("Signal Flags", (logs) => {
    const s = atAssessment();
    s.assessments = [];
    s.fleetRole = {
      ...round(s),
      extraCargoLots: 0,
      freeReroll: true,
      escortScale: 1,
      appliedOrders: [],
    };
    engine.swapBoonChoices(s, logs);
  });
  const friendsEverywhere = (s: GameState) => ({
    ...round(s),
    extraCargoLots: 0,
    vatScale: 1,
    formationCut: 0,
    freightFloor: 0,
    raidWard: false,
    edictScale: 0.5,
  });
  write("halved by Friends Everywhere", (logs) => {
    const s = atAssessment();
    s.assessments[0].edict = "grain_inspector";
    s.fleetTalents = friendsEverywhere(s);
    engine.startPhase1(s, { seedBase: "ledger:direct" }, logs);
  });
  write("this order pays 10% less", (logs) => {
    const s = atAssessment();
    s.assessments[0].edict = "silk_censor";
    s.fleetTalents = friendsEverywhere(s);
    s.phase = 2;
    s.inventory.Silk = 1;
    s.customerCards = [
      {
        id: 1,
        demandPort: "Quanzhou Port",
        resources: [{ type: "Silk", required: 1 }],
        reward: 100,
        totalItems: 1,
        isProductOrder: false,
      },
    ];
    engine.completeOrder(s, 1, logs, null);
  });
  write("volunteered for the fleet's Tiding", (logs) => {
    const s = atAssessment();
    s.purchaseCount = 0;
    s.fleetTidings = { ...round(s), skipPurchase: true };
    engine.completePhase1(s, logs);
  });
  write("This artisan was making", (logs) => {
    const s = atAssessment();
    s.workers.weaver.push({
      task: Object.keys(RECIPES)[0],
      producedCount: 0,
      isSkilled: false,
    });
    engine.fireWorker(s, "weaver", 0, logs);
  });

  // Wages and maintenance falling short, outside a settlement.
  for (const [expected, money] of [
    ["No Gold left", 0],
    ["Forced payment", 1],
  ] as const)
    write(expected, (logs) => {
      const s = atAssessment();
      s.money = money;
      engine.payMaintenance(s, logs);
    });
  write("Could not pay wages", (logs) => {
    const s = atAssessment();
    s.money = 0;
    s.workers.weaver.push({ task: null, producedCount: 0, isSkilled: false });
    engine.payWages(s, logs);
  });

  // Every kind of Assessment with arrears owed, short and able to pay.
  const demands: AssessmentDemand[] = [
    { kind: "tribute", gold: 100 },
    {
      kind: "levy",
      port: "Quanzhou",
      resources: [{ type: "Silk", required: 2 }],
      reward: 10,
    },
    { kind: "feat", feat: "orders", count: 3 },
    { kind: "feat", feat: "hold_gold", gold: 100 },
  ];
  for (const demand of demands)
    for (const money of [0, 5000])
      write("earlier Assessment", (logs) => {
        const s = atAssessment();
        s.assessments[0].demand = demand;
        s.tributeArrears = 40;
        s.money = money;
        engine.settleAssessment(s, logs);
      });

  write("Defaulted on a Loan", (logs) => {
    const s = atAssessment();
    s.phase = 4;
    s.currentRound = s.maxRounds;
    s.money = 10;
    s.debts = [
      { id: "L", counterpartyId: "u", counterpartyName: "Z", amount: 5000 },
    ] as GameState["debts"];
    engine.skipUpgrade(s, logs, { seedBase: "ledger:default" });
  });
  // The Dragon King's collector, short and able to pay.
  for (const money of [0, 5000])
    write("The Dragon King", (logs) => {
      const s = atAssessment();
      s.origin = "dragon_debtor";
      s.money = money;
      engine.settleAssessment(s, logs);
    });
  write("no working Jade Curio", (logs) => {
    const s = atAssessment();
    s.origin = "fallen_prince";
    s.curios = [];
    engine.dealCurioOffer(s, logs);
  });
  // The Exiled Minister meets a Burden again at sea, after a rite lifted all
  // three, and one no Assessment will take away.
  write("It stays until a Temple rite", (logs) => {
    for (const story of TIDINGS)
      for (const choice of story.choices) {
        const s = atAssessment();
        s.origin = "exiled_minister";
        s.burdens = [];
        s.phase = "chart";
        s.portOfCall = "Quanzhou Port";
        s.chart = {
          leg: 1,
          rounds: [s.currentRound],
          columns: [[{ port: "Quanzhou Port", leads: [], tiding: story.id }]],
          traits: {},
        };
        engine.resolveTiding(s, { seedBase: "ledger:stay" }, choice.id, logs);
      }
  });
  write("for the temple rite", (logs) => {
    const s = atAssessment();
    s.phase = "chart";
    s.portOfCall = "Quanzhou Port";
    s.chart = {
      leg: 1,
      rounds: [s.currentRound],
      columns: [[{ port: "Quanzhou Port", leads: [] }]],
      traits: { "Quanzhou Port": "temple" },
    };
    s.burdens = ["ill_repute"];
    s.money = 0;
    engine.shedBurdenAtTemple(s, "ill_repute", logs);
  });

  // Fleet's own lines.
  const fleetLeg = (
    expected: string,
    verdict: Partial<FleetAdvance>,
    curios: string[] = [],
  ) =>
    write(expected, (logs) => {
      const s = atAssessment();
      s.curios.push(...curios);
      withFleetVerdict(
        engine.finishSettlement,
        {
          round: s.currentRound,
          assessment: { leg: 1, final: false, result: "passed" },
          rescues: {},
          laidUp: [],
          outcome: null,
          ...verdict,
        },
        "me",
      )(s, logs);
    });
  fleetLeg("The Imperial Writ is spent", {}, ["imperial_writ"]);
  fleetLeg("impounds your ship", { outcome: "impounded" });
  fleetLeg("The Emperor commends", { outcome: "triumph" });
  fleetLeg("· Shipyard ===", { outcome: "triumph" });
  fleetLeg("still completes", { outcome: "completed" });
  fleetLeg("sail on Under Watch", {
    assessment: { leg: 1, final: false, result: "pardoned" },
  });
  fleetLeg("Lord of the Red Sails", { theft: { userId: "me", amount: 5 } });
  write("The Imperial Writ is spent", (logs) => {
    const s = atAssessment();
    s.curios.push("imperial_writ");
    applyFleetRejoin(
      s,
      s.currentRound,
      50,
      [
        {
          round: s.currentRound,
          assessment: { leg: 1, final: false, result: "passed" },
          rescues: {},
          laidUp: [],
          outcome: null,
        },
      ],
      logs,
    );
  });
  return all;
}

const transcript = [
  ...Array.from({ length: VOYAGES }, (_, n) => playVoyage(n)).flat(),
  ...directCases(),
];

const record = process.argv.indexOf("--record");
if (record !== -1) {
  const path = process.argv[record + 1];
  if (!path) throw new Error("--record needs a file path");
  writeFileSync(
    path,
    transcript
      .map((entry) => `${renderLog(entry, "en")}\n${renderLog(entry, "zh")}`)
      .join("\n"),
  );
}

// Each distinct line once, with its Chinese.
const ledger = new Map<string, string>();
for (const entry of transcript) {
  const zh = renderLog(entry, "zh").split("\n");
  renderLog(entry, "en")
    .split("\n")
    .forEach((line, i) => {
      if (line.trim()) ledger.set(line, zh[i] ?? "");
    });
}

// Reports one example per wording, so one broken line is one entry in the
// failure however many numbers it was written with.
function assertNone(
  broken: (en: string, zh: string) => boolean,
  message: string,
) {
  const found = new Map<string, string>();
  for (const [en, zh] of ledger)
    if (broken(en, zh)) found.set(en.replace(/\d+/g, "#"), `${en}  ->  ${zh}`);
  assert(
    found.size === 0,
    `${message} (${found.size}):\n        ${[...found.values()].slice(0, 10).join("\n        ")}`,
  );
}

// Every counted noun the ledger uses, as singular and plural.
const NOUNS: (readonly [string, string])[] = [
  ...Object.values(COUNTED_GOODS),
  ...WORKER_TYPES.map((w) => [w.label, w.plural] as const),
  ...[
    "round",
    "leg",
    "order",
    "lot",
    "captain",
    "ship",
    "rumor",
    "module",
    "curio",
    "transaction",
    "trade",
    "piece",
    "artisan",
    "item",
  ].map((word) => [word, `${word}s`] as const),
];
const ONE = /(?<![\d.])1 /.source;
const SEVERAL = /(?<![\d.])(?:[2-9]|\d{2,}) /.source;
// The icon a line may put between a count and its noun.
const ICON = /[^\s\w+×⚠]{0,4}/.source;
const WRONG_COUNTS = NOUNS.filter(([one, many]) => one !== many).flatMap(
  ([one, many]) => [
    new RegExp(`${ONE}${ICON}${many}\\b`),
    // A longer name may begin with the singular: Sachet Maker, trade order.
    new RegExp(`${SEVERAL}${ICON}${one}\\b(?!×| Maker| String| order)`),
  ],
);

suite("Ledger sweep");

test("every voyage and direct case runs as written", () => {
  assert(crashes.length === 0, crashes.slice(0, 5).join("; "));
});

test("the voyages reach the corners the sweep is for", () => {
  const all = [...ledger.keys()];
  assert(
    all.some((line) => /(Funds|Have): -\d/.test(line)),
    "no voyage wrote a purse in debt",
  );
  const missed = TIDINGS.filter(
    (t) => !all.some((line) => line.includes(t.title)),
  ).map((t) => t.id);
  assert(missed.length === 0, `Tidings never answered: ${missed.join(", ")}`);
});

const isBroken = (text: string) => /undefined|NaN|\bnull\b|\[object/.test(text);
const hasChinese = (en: string) => /\p{Script=Han}/u.test(en);
// Roman numerals, such as a seal level, are not English words.
const hasEnglish = (zh: string) =>
  /[A-Za-z]{2,}/.test(zh.replace(/\b[IVX]+\b/g, ""));

test("no line carries a missing or broken value", () => {
  assertNone((en, zh) => isBroken(`${en} ${zh}`), "broken values");
});

test("the English ledger holds no Chinese", () => {
  assertNone((en) => hasChinese(en), "Chinese in English lines");
});

test("the Chinese ledger holds no English", () => {
  assertNone((_, zh) => hasEnglish(zh), "English left in Chinese");
});

test("English counts agree with their nouns", () => {
  assertNone(
    (en) => WRONG_COUNTS.some((re) => re.test(en)),
    "wrong singular or plural",
  );
});

// ----- The message catalog -----
// The sweep only meets the values its voyages happen to use, so each message
// is also written with every good, port, boon and so on that it can name.
const GOODS = Object.keys(ITEM_NAMES_ZH);
const PORTS = Object.keys(PORT_NAMES_ZH);
const id = (table: readonly { id: string }[]) => table.map((e) => e.id);
const rows = GOODS.map((type) => ({ type, n: 2, price: 5, have: 1, need: 3 }));
const pairs = <T>(all: T[]) =>
  all.map((one, i) => [one, all[(i + 1) % all.length]].slice(0, 1 + (i % 2)));

// A captain's name is never translated.
const NAME = "Ann Lee";
const BY_KIND = new Map<kinds.Kind<unknown>, unknown[]>([
  [kinds.num, [0, 1, 2, 137]],
  [kinds.text, [NAME]],
  [kinds.flag, [true, false]],
  [kinds.good, GOODS],
  [kinds.port, PORTS],
  [kinds.worker, id(WORKER_TYPES)],
  [kinds.boon, id(BOONS)],
  [kinds.module_, id(MODULES)],
  [kinds.curio, id(CURIOS)],
  [kinds.edict, id(EDICTS)],
  [kinds.origin, id(ORIGINS)],
  [kinds.story, id(TIDINGS)],
  [kinds.trait, Object.keys(CHART_TRAIT_INFO)],
  [kinds.rating, MERCHANT_RATINGS.map((r) => r.label)],
]);
// Lists and records are sampled by the name of the value, and so is a burden,
// which some messages read as plain text to allow for an edited save.
const DEMANDS: AssessmentDemand[] = [
  { kind: "tribute", gold: 300 },
  {
    kind: "levy",
    port: PORTS[0],
    resources: rows.slice(0, 2).map((r) => ({ type: r.type, required: 3 })),
    reward: 1,
  },
  { kind: "feat", feat: "orders", count: 3 },
  { kind: "feat", feat: "hold_gold", gold: 540 },
];
const BY_NAME: Record<string, unknown[]> = {
  burden: id(BURDENS),
  items: pairs(rows),
  materials: pairs(rows),
  curios: pairs(id(CURIOS)),
  lots: pairs(rows),
  ports: pairs(PORTS),
  demand: DEMANDS,
  first: DEMANDS,
  second: DEMANDS,
  pick: TIDINGS.flatMap((t) =>
    t.choices.flatMap((c) =>
      c.outcomes.map((_, outcome) => ({ story: t.id, choice: c.id, outcome })),
    ),
  ),
};

suite("Message catalog");

test("every message is worded completely, whatever it names", () => {
  const wrong: string[] = [];
  for (const [key, message] of Object.entries(
    LOG_CATALOG as Record<string, LogMessage>,
  )) {
    const samples = Object.entries(message.params).map(([name, kind]) => {
      const found =
        name === "burden"
          ? BY_NAME.burden
          : (BY_KIND.get(kind) ?? BY_NAME[name]);
      assert(found !== undefined, `${key}: no samples for ${name}`);
      return [name, found!] as const;
    });
    const cases = Math.max(1, ...samples.map(([, s]) => s.length));
    for (let i = 0; i < cases; i++) {
      const params = Object.fromEntries(
        samples.map(([name, s], j) => [name, s[(i + j) % s.length]]),
      );
      const en = renderEntry({ key, params }, "en");
      const zh = renderEntry({ key, params }, "zh");
      if (en === null || zh === null)
        wrong.push(`${key}: refused ${JSON.stringify(params)}`);
      else if (isBroken(`${en} ${zh}`) || hasChinese(en))
        wrong.push(`${key}: ${en}  ->  ${zh}`);
      else if (hasEnglish(zh.replaceAll(NAME, "")))
        wrong.push(`${key}: English left in ${zh}`);
      else continue;
      break;
    }
  }
  assert(
    wrong.length === 0,
    `${wrong.length} badly worded:\n        ${wrong.slice(0, 25).join("\n        ")}`,
  );
});

test("the sweep writes every message in the catalog", () => {
  const written = new Set(transcript.map((line) => line.key));
  // No Tiding takes Reputation today, so nothing can write that one.
  const missed = Object.keys(LOG_CATALOG).filter(
    (key) => key !== "tiding.lostReputation" && !written.has(key as never),
  );
  assert(
    missed.length === 0,
    `${missed.length} never written: ${missed.join(", ")}`,
  );
});

// Another captain's details carry whatever their browser sends, which may be
// running another build.
suite("Ledger lines from another captain");

const SENTENCE = "📜 The Imperial Writ is spent.";
const CATALOG: Record<string, LogMessage> = {
  "test.paid": {
    params: { gold: kinds.num, name: kinds.text },
    en: (p: { gold: number; name: string }) => `${p.name} paid ${p.gold}.`,
    zh: (p: { gold: number; name: string }) => `${p.name} 支付 ${p.gold}。`,
  },
};
const paid = (params: unknown) =>
  renderEntry({ key: "test.paid", params }, "en", CATALOG);

test("an unknown key or a junk entry falls back to the sentence", () => {
  const junk = [
    undefined,
    { key: "no.such.line" },
    { key: "toString" },
    { key: 5 },
    {},
    null,
    7,
    "another sentence",
  ];
  for (const entry of junk)
    assert(
      renderShared(SENTENCE, entry, "zh") === SENTENCE,
      `fell back for ${JSON.stringify(entry)}`,
    );
});

test("a keyed line is read from the entry, in the reader's language", () => {
  const clear = renderShared(SENTENCE, { key: "pirates.clear" }, "zh");
  assert(
    clear === renderLog({ key: "pirates.clear" }, "zh") && clear !== SENTENCE,
    "the catalog wrote it, not the sentence",
  );
  const broken = { key: "pirates.lostAll", params: { gold: "all" } };
  assert(renderShared(SENTENCE, broken, "zh") === SENTENCE, "bad value");
});

test("a keyed line is written only when every value fits", () => {
  assert(paid({ gold: 5, name: "Ann" }) === "Ann paid 5.", "a good entry");
  const bad = [
    undefined,
    null,
    3,
    {},
    { gold: 5 },
    { gold: "5", name: "Ann" },
    { gold: Number.NaN, name: "Ann" },
    { gold: 5, name: { toString: 1 } },
  ];
  for (const params of bad)
    assert(paid(params) === null, `refused ${JSON.stringify(params)}`);
});

process.exit(summary() ? 0 : 1);

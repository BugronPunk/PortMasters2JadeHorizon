// Optional bilingual transcript: npm run test:ledger -- --record before.txt
import {
  renderEntry,
  renderLog,
  renderShared,
  type LogLine,
} from "../../src/lib/game/logEntry";
import { LOG_CATALOG, type LogMessage } from "../../src/lib/game/logCatalog";
import * as kinds from "../../src/lib/game/logKinds";
import { writeFileSync } from "node:fs";
import { suite, test, assert, assertEqual, summary, english } from "./harness";
import { apiErrorText, apiErrorWords } from "../../src/lib/api";
import {
  localizeRoomName,
  localizeServerText,
} from "../../src/lib/i18n/serverText";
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
import { computeBackingResolution } from "../../src/lib/game/backing";
import { SEALS } from "../../src/lib/game/seals";
import { TIDINGS } from "../../src/lib/game/tidings";
import { createRng } from "../../src/lib/game/rng";
import { unlockedProducts, unlockedResources } from "../../src/lib/game/pools";
import * as engine from "../../src/lib/game/engine";
import {
  alignFleetAssessments,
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

// Extra resources let every third voyage exercise later rounds.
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
    engine.startBoonDrafting(s, []);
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
  write("With Friends Everywhere", (logs) => {
    const s = atAssessment();
    s.assessments[0].edict = "salt_commissioner";
    s.fleetTalents = friendsEverywhere(s);
    engine.startBoonDrafting(s, logs);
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
    s.phase = 1;
    s.purchaseCount = 0;
    s.fleetTidings = { ...round(s), skipPurchase: true };
    engine.completePhase1(s, logs);
  });
  write("Kiln Transmutation!", (logs) => {
    const s = createInitialGameState(0, 1, 0, "open_waters");
    s.currentRound = 4;
    s.phase = "worker_mgmt";
    s.inventory["Porcelain Clay"] = 3;
    s.modifierFlags.kiln_double_chance = 1;
    engine.hireWorker(s, "potter", logs);
    engine.assignTask(s, "potter", "Celadon Ware", logs);
    s.phase = 2;
    engine.completePhase2(s, logs);
  });
  write("This artisan was making", (logs) => {
    const s = atAssessment();
    s.phase = "worker_mgmt";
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
      port: "Quanzhou Port",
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
  write("The Fleet Tribute leaves no demand to choose", (logs) => {
    const s = createInitialGameState(0, 20, 0, "open_waters", {
      mode: "horizon",
      origin: "uncrowned_emperor",
    });
    engine.beginVoyage(s, { seedBase: "ledger:emperor" }, logs);
    alignFleetAssessments(s, "ledger", logs);
  });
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
  const localized = renderEntry(entry, "zh");
  const original = renderEntry(entry, "en");
  if (original === null || localized === null) {
    crashes.push(`unrenderable entry: ${JSON.stringify(entry)}`);
    continue;
  }
  const zh = localized.split("\n");
  original.split("\n").forEach((line, i) => {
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
  ["batch", "batches"],
  ...WORKER_TYPES.map((w) => [w.label, w.plural] as const),
  ...[
    "percentage point",
    "trade order",
    "cargo lot",
    "buyer",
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
const SEVERAL = /(?<![\d.])(?:0|[2-9]|\d{2,}) /.source;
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

// The message catalog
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
  [kinds.burden, id(BURDENS)],
  [kinds.origin, id(ORIGINS)],
  [kinds.story, id(TIDINGS)],
  [kinds.trait, Object.keys(CHART_TRAIT_INFO)],
  [kinds.rating, MERCHANT_RATINGS.map((r) => r.label)],
]);
const DEMANDS: AssessmentDemand[] = [
  { kind: "tribute", gold: 300 },
  {
    kind: "levy",
    port: PORTS[0],
    resources: rows.slice(0, 2).map((r) => ({ type: r.type, required: 3 })),
    reward: 1,
  },
  { kind: "feat", feat: "orders", count: 1 },
  { kind: "feat", feat: "orders", count: 3 },
  { kind: "feat", feat: "hold_gold", gold: 540 },
];
const BY_NAME: Record<string, unknown[]> = {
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
      const found = BY_KIND.get(kind) ?? BY_NAME[name];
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
      else if (WRONG_COUNTS.some((re) => re.test(en)))
        wrong.push(`${key}: wrong count in ${en}`);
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

test("the sweep reaches every message used by the current rules", () => {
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

test("Friends Everywhere reduces four Edicts and leaves both bans intact", () => {
  const expected: Record<string, [string, string]> = {
    salt_commissioner: ["freight rises by 50%", "运费仅增加 50%"],
    customs_censor: ["VAT rises by 50%", "增值税仅增加 50%"],
    grain_inspector: ["one fewer cargo lot", "只少一批货物"],
    silk_censor: ["10% less", "只少付 10%"],
  };
  for (const e of EDICTS) {
    const entry = {
      key: "boons.edictHalved",
      params: { edict: e.id },
    } as const;
    const [en, zh] = expected[e.id] ?? [e.desc, e.descZh!];
    assert(renderLog(entry, "en").includes(en), e.id);
    assert(renderLog(entry, "zh").includes(zh), e.id);
  }
});

test("every counted good and artisan agrees at zero, one and several", () => {
  for (const n of [0, 1, 2]) {
    for (const [good, names] of Object.entries(COUNTED_GOODS)) {
      const entry = { key: "barter.accepted", params: { good, n } } as const;
      assert(
        renderLog(entry, "en").endsWith(`${n} ${names[n === 1 ? 0 : 1]}`),
        good,
      );
      assert(
        renderLog(entry, "zh").includes(`${n} 件${ITEM_NAMES_ZH[good]}`),
        good,
      );
    }
    for (const w of WORKER_TYPES) {
      const entry = {
        key: "workers.paid",
        params: { worker: w.id, count: n, gold: 10 },
      } as const;
      const title = n === 1 ? w.label : w.plural;
      assert(renderLog(entry, "en").includes(`${n} ${title}:`), w.id);
      assert(renderLog(entry, "zh").includes(`${n} 位${w.labelZh}`), w.id);
    }
  }
});

test("a Backing receipt distinguishes the pledge used from the shortfall covered", () => {
  for (const [paid, spent, returned] of [
    [70, 30, 10],
    [60, 40, 0],
    [0, 40, 0],
  ]) {
    const { refundAmount, calledAmount } = computeBackingResolution(
      100,
      paid,
      40,
    );
    const g = createInitialGameState();
    const logs: LogLine[] = [];
    engine.pledgeBacking(g, 40, logs);
    engine.receiveBackingOutcome(g, refundAmount, calledAmount, logs);
    assertEqual(g.money, 100 - spent, "purse");
    const line = logs.at(-1)!;
    const en = renderLog(line, "en");
    const zh = renderLog(line, "zh");
    if (returned) {
      assert(
        en.includes("covered the shortfall") &&
          en.includes("30 Gold") &&
          en.includes("10 Gold back"),
        en,
      );
      assert(
        zh.includes("补足了亏空") &&
          zh.includes("30 金币") &&
          zh.includes("10 金币"),
        zh,
      );
    } else {
      assert(
        en.includes("entire pledge of 40 Gold") &&
          !en.includes("fully covered"),
        en,
      );
      assert(zh.includes("40 金币已全部支付") && !zh.includes("补足"), zh);
    }
  }
});

test("the market counts cargo lots, and a raid reports a rounded loss", () => {
  for (const n of [0, 1, 2]) {
    for (const key of ["market.batches", "market.ended"] as const) {
      const entry = { key, params: { n } };
      assert(
        renderLog(entry, "en").endsWith(
          n === 1 ? "1 cargo lot" : n + " cargo lots",
        ),
        key,
      );
      assert(renderLog(entry, "zh").includes(n + " 批"), key);
    }
  }
  const raid = { key: "pirates.lostHalf", params: { gold: 0 } } as const;
  assert(
    renderLog(raid, "en").includes("rounded down"),
    "Bulkheads protect last Gold",
  );
  assert(renderLog(raid, "zh").includes("向下取整"), "水密隔舱");
});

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

test("old shared sentences are recovered in the reader's language", () => {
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
  for (const entry of junk) {
    assertEqual(renderShared(SENTENCE, entry, "en"), SENTENCE, "English");
    assertEqual(
      renderShared(SENTENCE, entry, "zh"),
      "📜 皇命恩诏已用去。",
      "Chinese",
    );
    assertEqual(
      renderShared("Old custom line", entry, "zh"),
      "无法显示这条日志。",
      "unknown text",
    );
    assertEqual(
      renderShared("无法显示", entry, "en"),
      "This ledger entry is unavailable.",
      "wrong language",
    );
  }
});

test("a keyed line is read from the entry, in the reader's language", () => {
  const clear = renderShared(SENTENCE, { key: "pirates.clear" }, "zh");
  assert(
    clear === renderLog({ key: "pirates.clear" }, "zh") && clear !== SENTENCE,
    "the catalog wrote it, not the sentence",
  );
  const broken: unknown = { key: "pirates.lostAll", params: { gold: "all" } };
  assertEqual(
    renderShared(SENTENCE, broken, "zh"),
    "📜 皇命恩诏已用去。",
    "bad value",
  );
  assertEqual(renderShared({}, broken, "zh"), "无法显示这条日志。", "bad text");
  assertEqual(
    renderLog(broken as LogLine, "zh"),
    "无法显示这条日志。",
    "bad local data",
  );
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
    { gold: 5, name: "  " },
  ];
  for (const params of bad)
    assert(paid(params) === null, `refused ${JSON.stringify(params)}`);
});

test("corrupt demands and unknown burdens cannot leak internal names", () => {
  const malformed = [
    { kind: "feat", feat: "other", gold: 12 },
    {
      kind: "levy",
      port: PORTS[0],
      resources: [{ type: "Silk", required: 1 }],
    },
    { kind: "levy", port: PORTS[0], resources: [], reward: 5 },
  ];
  for (const demand of malformed) {
    const entry = { key: "assessments.termsSet", params: { round: 1, demand } };
    assertEqual(renderEntry(entry, "zh"), null, JSON.stringify(demand));
  }
  for (const entry of [
    { key: "chart.choose", params: { ports: [] } },
    { key: "orders.completed", params: { port: PORTS[0], items: [] } },
    { key: "workers.assigned", params: { good: "Brocade", materials: [] } },
  ]) {
    assertEqual(renderEntry(entry, "en"), null, entry.key);
    assertEqual(renderShared("", entry, "zh"), "无法显示这条日志。", entry.key);
  }
  const lifted = {
    key: "burden.lifted",
    params: { burden: "untranslated_id" },
  };
  assertEqual(renderEntry(lifted, "zh"), null, "unknown burden");
});

suite("Server messages");

test("new refusals and save conflicts survive language changes", () => {
  const cases = [
    "Daily Voyage not found",
    "This voyage was restarted. Reload to rejoin it.",
    "A newer save is available. Reload to rejoin.",
    "Fleet transfers changed. Reload to rejoin.",
    "Unable to settle that offer.",
    "Check the available Gold and wait for the next save before trying again.",
    "Captain unavailable",
    "Harbor unavailable for Quick Start",
    "Enter the code to join this private harbor.",
  ];
  for (const en of cases) {
    const zh = localizeServerText(en, "zh", "");
    assert(hasChinese(zh) && !hasEnglish(zh), en);
    const error = Object.assign(new Error(en), { en, zh });
    assertEqual(apiErrorText(error, "zh", "", ""), zh, en);
    assertEqual(apiErrorText(error, "en", "", ""), en, en);
  }
});

test("unknown messages use localized fallbacks without rewriting user text", () => {
  const fallback = { en: "Cannot save", zh: "无法保存" };
  const error = new Error("Failed to fetch");
  assertEqual(apiErrorWords(error, fallback).zh, fallback.zh, "plain error");
  const en = apiErrorWords({ en: "No data", zh: " " }, fallback);
  assertEqual(en.en, "No data", "valid English error");
  assertEqual(en.zh, fallback.zh, "blank translation");
  const zh = apiErrorWords({ zh: "暂无数据" }, fallback);
  assertEqual(zh.zh, "暂无数据", "valid Chinese error");
  assertEqual(zh.en, fallback.en, "missing translation");
  assertEqual(
    localizeServerText("Unknown error", "zh", fallback.zh),
    fallback.zh,
    "server",
  );
  assertEqual(
    localizeServerText("错误", "en", fallback.en),
    fallback.en,
    "server",
  );
  assertEqual(
    localizeRoomName("Unauthorized", "zh"),
    "Unauthorized",
    "custom room",
  );
  assertEqual(
    localizeRoomName("Quick Start Harbor", "zh"),
    "快速启航港口",
    "quick start",
  );
  assertEqual(
    localizeRoomName("Daily Voyage 2026-09-01", "zh"),
    "每日航程 2026-09-01",
    "daily",
  );
  const name = "金\nLee";
  const join = name + " entered the harbor";
  assertEqual(
    localizeServerText(join, "zh"),
    name + " 驶入港口。",
    "preserve multiline display names",
  );
  assertEqual(
    localizeServerText(join, "en"),
    join,
    "preserve Chinese display names",
  );
  const ban = "Lee was banned from the harbor. Reason: Chat\nSpam";
  assertEqual(
    localizeServerText(ban, "zh"),
    "Lee 已被港口封禁。原因：Chat\nSpam。",
    "moderation",
  );
});

process.exit(summary() ? 0 : 1);

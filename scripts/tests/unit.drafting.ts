import type { LogLine } from "../../src/lib/game/logEntry";
import { suite, test, assert, assertEqual, summary, english } from "./harness";
import {
  createInitialGameState,
  type GameState,
} from "../../src/lib/game/types";
import {
  boonDraftPool,
  boonDraftSize,
  quoteOrder,
  selectBoon,
  skipBoon,
  skipUpgrade,
  swapBoonChoices,
  swapModuleChoices,
  handleModuleSelect,
  finalizeModuleSwap,
  hireWorker,
  moduleDraftPool,
  moduleSwapFreshCount,
  shipUpgradePrice,
  startBoonDrafting,
  startModuleDrafting,
  startPhase2,
  upgradeShip,
} from "../../src/lib/game/engine";
import {
  BOONS,
  BOONS_TIER0,
  MODULES_TIER0,
  MODULES_TIER1,
  MODULES_TIER2,
} from "../../src/lib/game/constants";
import { createRng } from "../../src/lib/game/rng";
import { discoveriesFromGameState } from "../../src/lib/game/almanac";
import { guideText } from "../../src/lib/game/manual";
import {
  boonDraftLead,
  boonInEffectText,
  boonPoolLines,
  boonSwapText,
  modulePoolLines,
} from "../../src/lib/i18n/draftPoolText";

const mod = (id: string) => MODULES_TIER0.find((m) => m.id === id)!;

function drafting(): GameState {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  startBoonDrafting(g, logs);
  return g;
}

suite("swapBoonChoices");

test("a delayed swap after confirming a boon changes nothing", () => {
  const g = drafting();
  selectBoon(g, { seedBase: "draft" }, g.boonChoices[0].id, []);
  assertEqual(g.phase, 1, "purchase started");
  const before = JSON.stringify(g);
  const gold = g.money;
  swapBoonChoices(g, []);
  assertEqual(g.money, gold, "a stale swap cannot charge Gold");
  assert(JSON.stringify(g) === before, "no new draft or spent swap");
});

test("the Ministry's skip action cannot bypass an ordinary draft", () => {
  const g = drafting();
  const before = JSON.stringify(g);
  skipBoon(g, { seedBase: "draft" }, []);
  assertEqual(g.phase, 5, "an offered boon still needs choosing");
  assert(JSON.stringify(g) === before, "the choices stay put");
});

const rites: GameState["assessments"][number] = {
  leg: 1,
  round: 4,
  final: false,
  demand: { kind: "tribute", gold: 20 },
  edict: "ministry_of_rites",
};

test("Rites blocks a stale offer as well as the free swap, except for the Emperor", () => {
  const ctx = { seedBase: "rites" };
  const loan = BOONS.find((b) => b.id === "emergency_loan")!;
  for (const origin of [
    "free_trader",
    "wind_keeper",
    "uncrowned_emperor",
  ] as const) {
    const g = createInitialGameState(0, 20, 1, "open_waters", {
      mode: "horizon",
      origin,
    });
    g.currentRound = 4;
    g.curios = ["incense_clock"];
    g.assessments = [rites];
    g.fleetRole = {
      epoch: 1,
      round: 4,
      extraCargoLots: 0,
      freeReroll: true,
      escortScale: 1,
      appliedOrders: [],
    };
    startBoonDrafting(g, []);
    const exempt = origin === "uncrowned_emperor";
    assertEqual(g.boonChoices.length, exempt ? 4 : 0, origin);
    assertEqual(boonDraftSize(g), exempt ? 4 : 0, "actual draft width");
    assertEqual(boonDraftPool(g).offerable, exempt ? 9 : 0, "eligible boons");
    const before = JSON.stringify(g);
    swapBoonChoices(g, []);
    if (exempt) {
      assert(g.boonSwapUsed && g.boonChoices.length === 4, "Emperor can swap");
      continue;
    }
    assertEqual(
      JSON.stringify(g),
      before,
      "Signal Flags cannot override Rites",
    );
    // An old saved choice cannot overrule the active Edict or block the exit.
    g.boonChoices = [loan];
    if (origin === "wind_keeper") {
      g.windBoonId = "merchant_charm";
      g.modifierFlags = { purchase_discount: 0.15 };
    }
    const stale = JSON.stringify(g);
    selectBoon(g, ctx, loan.id, []);
    assertEqual(JSON.stringify(g), stale, "cannot take an old Emergency Loan");
    skipBoon(g, ctx, []);
    assertEqual(g.phase, 1, "sails on without a boon");
    assertEqual(g.boonChoices.length, 0, "clears obsolete choices");
    assertEqual(g.activeBoonId, null, "no boon active");
    assertEqual(g.windBoonId, null, "no wind carries through Rites");
    assertEqual(Object.keys(g.modifierFlags).length, 0, "no discount survives");
  }
});

test("the Wind Keeper sees how long a boon will last and when instant Gold pays", () => {
  const ctx = { seedBase: "wind-duration" };
  const loan = BOONS.find((b) => b.id === "emergency_loan")!;
  for (const round of [2, 3, 12]) {
    const g = createInitialGameState(0, 20, 1, "open_waters", {
      mode: "horizon",
      origin: "wind_keeper",
    });
    g.currentRound = round;
    g.assessments = [rites];
    startBoonDrafting(g, []);
    g.boonChoices = [loan];
    const en = boonDraftLead(g, "en");
    const zh = boonDraftLead(g, "zh");
    if (round === 2) {
      assert(en.includes("and the next") && zh.includes("下一回合"), "carries");
      assert(
        en.includes("only once") && zh.includes("仅发放一次"),
        "instant Gold",
      );
    } else if (round === 3) {
      assert(en.includes("Ministry of Rites") && zh.includes("礼部"), "Edict");
    } else {
      assert(
        en.includes("final round") && zh.includes("最后一回合"),
        "voyage end",
      );
    }
    const funds = g.money;
    selectBoon(g, ctx, loan.id, []);
    selectBoon(g, ctx, loan.id, []);
    g.phase = 4;
    skipUpgrade(g, [], ctx);
    assertEqual(g.money, funds + 40, "the grant is never repeated");
    assertEqual(
      g.windBoonId,
      round === 2 ? loan.id : null,
      "the correct duration",
    );
    if (g.windBoonId === loan.id) {
      const en = boonInEffectText(g, loan, "en");
      const zh = boonInEffectText(g, loan, "zh");
      assert(
        en.includes("40 Gold last round") && en.includes("Ledger"),
        "already paid",
      );
      assert(
        zh.includes("上回合") && zh.includes("40") && zh.includes("账房"),
        "已发放",
      );
    }
  }
});

test("Signal Flags credits the right free swap in both languages", () => {
  for (const origin of ["free_trader", "wind_keeper"] as const) {
    const g = createInitialGameState(0, 20, 1, "open_waters", {
      mode: "horizon",
      origin,
    });
    startBoonDrafting(g, []);
    g.fleetRole = {
      epoch: g.voyageEpoch,
      round: g.currentRound,
      extraCargoLots: 0,
      freeReroll: true,
      escortScale: 1,
      appliedOrders: [],
    };
    for (const locale of ["en", "zh"] as const) {
      const swap = boonSwapText(g, locale);
      assertEqual(swap.swapCost, 0, "free for every origin");
      assert(
        !!swap.priceNote?.includes(
          locale === "en" ? "Signal Flags" : "旗语传令",
        ),
        `the price explanation names the order, got ${swap.priceNote}`,
      );
      assert(
        swap.swapLabel.includes(locale === "en" ? "this round" : "本回合"),
        "the button gives the correct duration",
      );
    }
    const gold = g.money;
    swapBoonChoices(g, []);
    assertEqual(g.money, gold, "the promised price");
    assertEqual(g.originRerollLeg, 0, "the personal swap stays unused");
    g.currentRound++;
    startBoonDrafting(g, []);
    const next = boonSwapText(g, "en");
    assertEqual(
      next.swapCost,
      origin === "free_trader" ? 0 : 10,
      "the order ends and the captain's own price returns",
    );
  }
});

test("every Wind Keeper boon pair survives a reload and expires in order", () => {
  const ctx = { seedBase: "wind-pairs" };
  for (const first of BOONS) {
    const g = createInitialGameState(0, 20, 1, "open_waters", {
      mode: "horizon",
      origin: "wind_keeper",
    });
    g.currentRound = 9; // Every tier is open, with two full rounds ahead.
    g.phase = "worker_mgmt";
    hireWorker(g, "weaver", []); // Artisan's Inspiration is eligible.
    g.phase = 5;
    g.boonChoices = [first];
    selectBoon(g, ctx, first.id, []);
    g.phase = 4;
    skipUpgrade(g, [], ctx);
    // A reload on the next chart can be the first chance to report the pick.
    const restored = discoveriesFromGameState(JSON.parse(JSON.stringify(g)));
    assert(
      restored.seen.includes(`boon:${first.id}`),
      "carried boon is still seen",
    );
    assert(
      restored.used.includes(`boon:${first.id}`),
      "carried boon was chosen",
    );
    startBoonDrafting(g, []);
    assertEqual(g.windBoonId, first.id, "last round's boon still blows");
    assert(!g.boonChoices.some((b) => b.id === first.id), "no duplicate");
    for (const second of BOONS) {
      if (second === first) continue;
      const pair = `${first.id} then ${second.id}`;
      const s: GameState = JSON.parse(JSON.stringify(g));
      s.boonChoices = [second];
      selectBoon(s, ctx, second.id, []);
      assertEqual(
        s.money - g.money,
        second.id === "emergency_loan" ? 40 : 0,
        `${pair} grants instant Gold once`,
      );
      assertEqual(
        JSON.stringify(s.modifierFlags),
        JSON.stringify({ ...first.modifiers, ...second.modifiers }),
        `${pair} both apply`,
      );
      // The auction picks its winner after tips and extra orders land.
      const active = [first.id, second.id];
      assertEqual(
        s.revealedIntel.length,
        active.includes("farsight") ? 1 : 0,
        pair,
      );
      assertEqual(
        s.rumorsThisRound,
        0,
        "Farsight leaves the first paid rumor intact",
      );
      startPhase2(s, ctx, []);
      assertEqual(
        s.customerCards.length,
        active.includes("merchants_converge") ? 11 : 10,
        pair,
      );
      for (const tip of s.revealedIntel) {
        const card = s.customerCards.find((c) => c.id === tip.orderId);
        assert(
          !!card && card.resources.some((r) => r.type === tip.item),
          `${pair} rumor honored`,
        );
        assertEqual(card.demandPort, tip.port, `${pair} promised port`);
      }
      const top = s.customerCards.reduce((a, b) =>
        b.reward > a.reward ? b : a,
      );
      for (const card of s.customerCards) {
        const awarded = quoteOrder(s, card).bonuses.some(
          (b) => b.name === "Moonlit Auction",
        );
        assertEqual(
          awarded,
          active.includes("moonlit_auction") && card === top,
          pair,
        );
      }
      s.phase = 4;
      skipUpgrade(s, [], ctx);
      assertEqual(s.windBoonId, second.id, pair);
      assertEqual(
        JSON.stringify(s.modifierFlags),
        JSON.stringify(second.modifiers),
        `${pair} first effect expires`,
      );
    }
  }
});

test("a swap costs 10 Gold and hands back a fresh set of choices", () => {
  const g = drafting();
  const logs: LogLine[] = [];
  const before = g.money;
  assert(g.boonChoices.length > 0, "setup: drafting should have dealt boons");
  const firstBatch = g.boonChoices.map((b) => b.id);

  swapBoonChoices(g, logs);
  assertEqual(g.money, before - 10, "a boon swap should cost 10 Gold");
  assert(g.boonChoices.length > 0, "a fresh set of boons should be dealt");
  assert(
    g.boonChoices.every((b) => !firstBatch.includes(b.id)),
    "a swapped boon batch must not repeat the batch it replaced",
  );
  assert(g.boonSwapUsed, "the once per round flag should be set");
});

test("every four-card opening of the smallest Clock pool swaps to the four unseen boons", () => {
  const eligible = BOONS_TIER0.filter((b) => b.id !== "artisan_inspiration");
  let batches = 0;
  for (const wind of eligible) {
    const g = createInitialGameState(0, 20, 1, "open_waters", {
      mode: "horizon",
      origin: "wind_keeper",
    });
    g.currentRound = 2;
    g.windBoonId = wind.id;
    g.modifierFlags = wind.modifiers;
    g.curios = ["incense_clock"];
    startBoonDrafting(g, []);
    const pool = eligible.filter((b) => b !== wind);
    assertEqual(boonDraftPool(g).offerable, 8, wind.id);
    for (let mask = 0; mask < 1 << pool.length; mask++) {
      const first = pool.filter((_, i) => mask & (1 << i));
      if (first.length !== 4) continue;
      const draft = { ...g, boonChoices: first };
      swapBoonChoices(draft, []);
      const seen = new Set([...first, ...draft.boonChoices].map((b) => b.id));
      assertEqual(draft.boonChoices.length, 4, "no short batches");
      assert(
        pool.every((b) => seen.has(b.id)),
        "every eligible card once",
      );
      selectBoon(draft, { seedBase: "stale" }, first[0].id, []);
      assertEqual(draft.phase, 5, "a discarded pick cannot leave the draft");
      batches++;
    }
  }
  assertEqual(batches, 630, "nine possible winds × 70 opening sets");
});

test("seeded offers follow the situational weights without replacement", () => {
  // In catalogue order, in tenths. The first two captains hold no cargo and
  // straddle the Emergency Loan threshold. The others have all trades and
  // goods. A carried Tax Shelter doubles the other Ledger weights.
  const cases = [
    [
      29,
      false,
      [8, 15, 5, 0, 40, 15, 20, 15, 4, 12, 25, 10, 8, 4, 10, 32, 16, 16],
    ],
    [
      30,
      false,
      [8, 15, 5, 0, 2, 15, 20, 15, 4, 12, 25, 10, 8, 4, 10, 32, 16, 16],
    ],
    [
      61,
      false,
      [25, 15, 20, 30, 2, 15, 20, 15, 18, 12, 12, 28, 30, 30, 30, 18, 16, 16],
    ],
    [
      61,
      true,
      [25, 15, 40, 30, 4, 0, 20, 15, 18, 12, 12, 28, 60, 30, 30, 18, 16, 16],
    ],
  ] as const;
  for (const [money, wind, weights] of cases) {
    const g = createInitialGameState(0, 20, 1, "open_waters", {
      mode: wind ? "horizon" : "classic",
      origin: wind ? "wind_keeper" : undefined,
    });
    g.currentRound = 10;
    g.money = money;
    if (wind) g.windBoonId = "tax_shelter";
    for (const good of Object.keys(g.inventory))
      g.inventory[good] = money === 61 ? 9 : 0;
    if (money === 61)
      for (const roster of Object.values(g.workers))
        roster.push({ task: null, producedCount: 0, isSkilled: false });
    assertEqual(BOONS.length, weights.length, "all weights accounted for");
    const first = new Set<string>();
    for (let seed = 0; seed < 16384; seed++) {
      g.seedBase = `boon-weight-${seed}`;
      const rng = createRng(`${g.seedBase}:V1:R10:boon`);
      startBoonDrafting(g, []);
      const remaining: number[] = [...weights];
      assertEqual(g.boonChoices.length, 3, "full draft");
      first.add(g.boonChoices[0].id);
      for (const pick of g.boonChoices) {
        const target = rng() * remaining.reduce((a, b) => a + b);
        let sum = 0;
        const slot = remaining.findIndex((weight) => (sum += weight) > target);
        assertEqual(
          pick.id,
          BOONS[slot].id,
          `${g.seedBase}, ${money} Gold, wind ${wind}`,
        );
        remaining[slot] = 0;
      }
    }
    assertEqual(
      first.size,
      weights.filter(Boolean).length,
      "all eligible first picks reached",
    );
  }
});

test("a swap weights Emergency Loan using the purse left after the Seal fee", () => {
  // Same three discarded cards and same swap rolls (0.52846, 0.96363, 0.35370).
  // Below 30 Gold the Loan weighs 40 tenths. The remaining totals are 221,
  // 209 and 193, so the third roll hits the Loan at 68.26 (range 30 to 70).
  // At 30 it weighs 2 tenths. Totals 183, 158 and 142 put that roll at
  // 50.22, in Hemp Monopoly's range of 47 to 57.
  const below = "borrowed_east_wind,merchants_converge,emergency_loan";
  const at = "farsight,merchants_converge,hemp_monopoly";
  for (const [gold, signal, balance, expected] of [
    [49, false, 29, below],
    [50, false, 30, at],
    [30, false, 10, below],
    [30, true, 30, at],
  ] as const) {
    const g = createInitialGameState(0, 20, 1, "open_waters", {
      mode: "horizon",
      origin: "free_trader",
      seal: 4,
      seedBase: "swap-balance-0",
    });
    g.currentRound = 10;
    g.money = gold;
    if (signal)
      g.fleetRole = {
        epoch: 1,
        round: 10,
        freeReroll: true,
        extraCargoLots: 0,
        escortScale: 1,
        appliedOrders: [],
      };
    const choices = () => g.boonChoices.map((b) => b.id).join();
    startBoonDrafting(g, []);
    assertEqual(
      choices(),
      "favorable_tides,exotic_treasures,moonlit_auction",
      "same opening",
    );
    swapBoonChoices(g, []);
    assertEqual(g.money, balance, "Signal Flags waives the 20 Gold Seal fee");
    assertEqual(
      choices(),
      expected,
      `swap at ${balance} Gold, Signal Flags ${signal}`,
    );
  }
});

test("the Free Trader's price and allowance survive all seal and Signal Flags boundaries", () => {
  for (let seal = 0; seal <= 8; seal++)
    for (const spent of [false, true])
      for (const signal of ["none", "current", "old-round", "old-voyage"])
        for (const money of [-1, 0, 9, 10, 19, 20]) {
          const g = createInitialGameState(0, 1, 2, "open_waters", {
            mode: "horizon",
            origin: "free_trader",
            seal,
          });
          g.currentRound = 6;
          g.originRerollLeg = spent ? 2 : 1;
          g.money = money;
          if (signal !== "none")
            g.fleetRole = {
              epoch: signal === "old-voyage" ? 1 : 2,
              round: signal === "old-round" ? 5 : 6,
              freeReroll: true,
              extraCargoLots: 0,
              escortScale: 1,
              appliedOrders: [],
            };
          startBoonDrafting(g, []);
          const freeSignal = signal === "current";
          const cost = freeSignal ? 0 : seal >= 4 ? 20 : spent ? 10 : 0;
          const allowed = cost === 0 || money >= cost;
          const label = `seal ${seal}, spent ${spent}, ${signal}, ${money} Gold`;
          assertEqual(boonSwapText(g, "en").swapCost, cost, label);
          swapBoonChoices(g, []);
          swapBoonChoices(g, []);
          assertEqual(g.money, allowed ? money - cost : money, label);
          assertEqual(g.boonSwapUsed, allowed, label);
          assertEqual(
            g.originRerollLeg,
            spent || (!freeSignal && cost === 0) ? 2 : 1,
            label,
          );
        }
});

test("only one swap per round, and the second attempt costs nothing", () => {
  const g = drafting();
  const logs: LogLine[] = [];
  swapBoonChoices(g, logs);
  const afterFirst = g.money;

  swapBoonChoices(g, logs);
  assertEqual(
    g.money,
    afterFirst,
    "a second swap in the same round must not charge again",
  );
});

test("a captain who cannot afford the fee keeps their Gold and their choices", () => {
  const g = drafting();
  const logs: LogLine[] = [];
  g.money = 9;
  const choicesBefore = g.boonChoices.map((b) => b.id).join(",");

  swapBoonChoices(g, logs);
  assertEqual(g.money, 9, "an unaffordable swap must not charge");
  assert(!g.boonSwapUsed, "and must not burn the once per round swap");
  assertEqual(
    g.boonChoices.map((b) => b.id).join(","),
    choicesBefore,
    "the original choices must remain on the table",
  );
});

test("the swap allowance resets when a new round's drafting begins", () => {
  const g = drafting();
  const logs: LogLine[] = [];
  swapBoonChoices(g, logs);
  assert(g.boonSwapUsed, "setup: the swap should be spent");

  startBoonDrafting(g, logs);
  assert(
    !g.boonSwapUsed,
    "a new round's drafting should restore the swap allowance",
  );
});

suite("swapModuleChoices");

test("all charter, leg and Renown boundaries deal only eligible modules", () => {
  const locks: Record<string, number> = {
    salvage_crane: 2,
    smugglers_hold: 4,
    tax_evasion: 4,
    mulberry_deck: 8,
    family_quarters: 12,
    watertight_bulkheads: 16,
  };
  const tiers = [MODULES_TIER0, MODULES_TIER1, MODULES_TIER2];
  let cases = 0;
  for (const [difficulty, rounds, classic, horizon] of [
    ["fair_winds", 8, [1], [1, 5]],
    ["open_waters", 12, [1, 4, 8], [1, 5, 9]],
    ["monsoon", 16, [1, 6, 11], [1, 7, 13]],
  ] as const) {
    for (const kind of ["classic", "horizon", "daily"] as const) {
      const openings = kind === "classic" ? classic : horizon;
      for (let level = 1; level <= 20; level++) {
        for (let round = 1; round <= rounds; round++) {
          const label = `${kind} ${difficulty} R${round} L${level}`;
          const g = createInitialGameState(0, level, 0, difficulty, {
            mode: kind === "classic" ? "classic" : "horizon",
            dailyKey: kind === "daily" ? "2026-12-25" : null,
            seedBase: label,
          });
          g.currentRound = round;
          g.shipLevel = 1;
          g.phase = 4;
          const pages = kind === "daily" ? 1 : level;
          const eligible = tiers
            .slice(0, openings.filter((r) => r <= round).length)
            .flat()
            .filter((m) => kind === "classic" || (locks[m.id] ?? 1) <= pages);
          assertEqual(moduleDraftPool(g).offerable, eligible.length, label);
          startModuleDrafting(g);
          const first = g._draftChoices!.map((m) => m.id);
          swapModuleChoices(g, []);
          const second = g._draftChoices!.map((m) => m.id);
          assertEqual(new Set(first).size, 3, label);
          assertEqual(new Set(second).size, 3, label);
          const dealt = new Set([...first, ...second]);
          assertEqual(dealt.size, Math.min(6, eligible.length), label);
          for (const id of dealt)
            assert(
              eligible.some((m) => m.id === id),
              `${label} dealt locked ${id}`,
            );
          cases++;
        }
      }
    }
  }
  assertEqual(cases, 2160, "all rounds at Renown 1 through 20");
});

test("seeded module drafts and swaps give each favored line twice the weight", () => {
  // Each favored module gets two tickets. Remove both when dealt. The
  // Heiress starts one short of Loom and caps it with just two pieces.
  const cases = [
    [undefined, [], [], 3],
    ["silk_heiress", [], ["loom"], 3],
    ["silk_heiress", ["weavers_thimble", "silkworm_basket"], [], 3],
    [
      "shipwrights_daughter",
      ["lubans_rule", "tide_table", "lacquer_ledger"],
      ["freight", "ledger"],
      4,
    ],
  ] as const;
  const all = [...MODULES_TIER0, ...MODULES_TIER1, ...MODULES_TIER2];
  for (const [origin, curios, favored, width] of cases) {
    const first = new Set<string>();
    const lines = new Set<string>(favored);
    for (let seed = 0; seed < 1024; seed++) {
      const seedBase = `module-weight-${seed}`;
      const g = createInitialGameState(0, 20, 2, "open_waters", {
        mode: origin ? "horizon" : "classic",
        origin,
        seedBase,
      });
      g.shipLevel = 2;
      g.currentRound = 9;
      g.phase = 4;
      g.curios = [...curios];
      let tickets = all.flatMap((m) =>
        lines.has(m.line ?? "") ? [m.id, m.id] : [m.id],
      );
      for (const stream of ["module", "module:swap"]) {
        if (stream === "module") startModuleDrafting(g);
        else swapModuleChoices(g, []);
        const rng = createRng(`${seedBase}:V2:R9:${stream}`);
        const picks = g._draftChoices!;
        assertEqual(picks.length, width, stream);
        first.add(picks[0].id);
        for (const pick of picks) {
          const expected = tickets[Math.floor(rng() * tickets.length)];
          assertEqual(pick.id, expected, `${seedBase} ${stream} ${origin}`);
          tickets = tickets.filter((id) => id !== expected);
        }
      }
    }
    assertEqual(
      first.size,
      all.length,
      "every module appears in the first position",
    );
  }
});

test("upgrades combine rigging, origin and Shipyard costs before rounding", () => {
  for (const origin of [
    "free_trader",
    "shipwrights_daughter",
    "wind_keeper",
  ] as const)
    for (const shipyard of [false, true])
      for (const bulk of [false, true])
        for (
          let level = origin === "shipwrights_daughter" ? 1 : 0;
          level <= 3;
          level++
        ) {
          if (origin === "wind_keeper" && level > 2) continue;
          const g = createInitialGameState(0, 20, 0, "open_waters", {
            mode: "horizon",
            origin,
          });
          g.phase = 4;
          g.shipLevel = level;
          if (bulk && !level) g.curios = ["lubans_rule"];
          if (bulk) {
            g.phase = "module_draft";
            g._draftChoices = [mod("bulk_hauler")];
            handleModuleSelect(g, 0, []);
          }
          if (shipyard) {
            g.portOfCall = "Fuzhou";
            g.chart = {
              leg: 1,
              rounds: [1],
              columns: [],
              traits: { Fuzhou: "shipyard" },
            };
          }
          const max = origin === "wind_keeper" ? 2 : 3;
          const raw =
            [15, 25, 40, 0][level] +
            (bulk ? 15 : 0) -
            (origin === "shipwrights_daughter" ? 10 : 0);
          const cost =
            level === max ? 0 : shipyard ? Math.floor((raw * 3 + 2) / 4) : raw;
          const label = `${origin} ${level} yard=${shipyard} rigging=${bulk}`;
          assertEqual(shipUpgradePrice(g), cost, label);
          g.money = cost - 1;
          const before = JSON.stringify(g);
          upgradeShip(g, []);
          assertEqual(JSON.stringify(g), before, `${label} one short`);
          g.money = cost;
          upgradeShip(g, []);
          assertEqual(g.money, 0, `${label} exact purse`);
          assertEqual(g.shipLevel, Math.min(level + 1, max), label);
        }
});

test("a module fitted then replaced still counts as seen after a reload", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", {
    seedBase: "ship-1",
  });
  g.shipLevel = 1;
  g.phase = 4;
  startModuleDrafting(g);
  const first = g._draftChoices!.map((m) => m.id);
  handleModuleSelect(g, 0, []);
  startModuleDrafting(g);
  handleModuleSelect(g, 0, []);
  finalizeModuleSwap(g, 0, []);
  const restored: GameState = JSON.parse(JSON.stringify(g));
  startModuleDrafting(restored);
  const fresh = moduleSwapFreshCount(restored);
  swapModuleChoices(restored, []);
  assert(
    restored._draftChoices!.every((m) => !first.includes(m.id)),
    "a previously fitted option displaced an unseen one",
  );
  assertEqual(fresh, 6, "three of the nine founding options have been seen");
  restored.phase = 4;
  skipUpgrade(restored, []);
  assertEqual(
    moduleSwapFreshCount(restored),
    8,
    "only the fitted module stays out next round",
  );
});

test("the Almanac recovers a replaced fitting after reload without crediting a pending swap", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
    seedBase: "ship-1",
  });
  g.shipLevel = 1;
  g.phase = 4;
  startModuleDrafting(g);
  const [first, second, third] = g._draftChoices!.map((m) => "module:" + m.id);
  handleModuleSelect(g, 0, []);
  startModuleDrafting(g);
  handleModuleSelect(g, 0, []);
  const pending = discoveriesFromGameState(g);
  assert(pending.seen.includes(second), "replacement shown");
  assert(!pending.used.includes(second), "replacement not confirmed yet");
  finalizeModuleSwap(g, 0, []);

  // The discovery request was interrupted. Only the saved game remains.
  const restored = discoveriesFromGameState(JSON.parse(JSON.stringify(g)));
  for (const key of [first, second]) {
    assert(restored.seen.includes(key), key + " missing from Seen");
    assert(restored.used.includes(key), key + " missing from Used");
  }
  assert(!restored.used.includes(third), "untouched option marked as used");
});

test("a short swap reports what was seen even after two installations", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", { mode: "horizon" });
  g.shipLevel = 1;
  g.phase = 4;
  startModuleDrafting(g);
  const first = g._draftChoices!.map((m) => m.id);
  handleModuleSelect(g, 0, []);
  startModuleDrafting(g);
  handleModuleSelect(g, 0, []);
  finalizeModuleSwap(g, 0, []);
  startModuleDrafting(g);
  assertEqual(moduleSwapFreshCount(g), 2, "the other two founding options");
  const logs: LogLine[] = [];
  swapModuleChoices(g, logs);
  assertEqual(
    g._draftChoices!.filter((m) => !first.includes(m.id)).length,
    2,
    "two unseen",
  );
  assertEqual(g._draftChoices!.length, 3, "one repeat fills the batch");
  assert(
    english(logs).some((l) => l.includes("2 new, 1 kept")),
    "accurate swap log",
  );
});

test("rerolling the module pool is free, unlike the boon swap", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  startModuleDrafting(g);
  const before = g.money;
  const firstBatch = (g._draftChoices ?? []).map((m) => m.id);

  swapModuleChoices(g, logs);
  assertEqual(g.money, before, "a module reroll must not cost Gold");
  assert(g.moduleSwapUsed, "the once per round flag should be set");
  assert(
    (g._draftChoices?.length ?? 0) > 0,
    "a fresh pool should have been rolled",
  );
  assert(
    (g._draftChoices ?? []).every((m) => !firstBatch.includes(m.id)),
    "a swapped module batch must not repeat the batch it replaced",
  );
});

test("refuses to reroll before any modules have been drafted", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g._draftChoices = undefined;

  swapModuleChoices(g, logs);
  assert(
    !g.moduleSwapUsed,
    "with nothing drafted yet there is nothing to swap, so the allowance stays",
  );
});

test("only one reroll per round", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  startModuleDrafting(g);
  swapModuleChoices(g, logs);

  const poolAfterFirst = (g._draftChoices ?? []).map((m) => m.id).join(",");
  swapModuleChoices(g, logs);
  assertEqual(
    (g._draftChoices ?? []).map((m) => m.id).join(","),
    poolAfterFirst,
    "a second reroll in the same round must leave the pool alone",
  );
});

suite("handleModuleSelect :: a free slot installs immediately");

test("picking with a slot free equips the module and closes the draft", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);
  assertEqual(g.equippedModules.length, 1, "the module should be installed");
  assertEqual(
    g.equippedModules[0].id,
    "smugglers_hold",
    "and it should be the one that was picked",
  );
  assertEqual<GameState["phase"]>(
    g.phase,
    4,
    "the draft should hand back to the shipyard",
  );
});

test("a finalised pick leaves the pool, so it cannot be taken twice", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);
  assert(
    !(g._draftChoices ?? []).some((m) => m.id === "smugglers_hold"),
    "a directly installed module should be removed from the pool",
  );
  assert(
    (g._draftChoices ?? []).some((m) => m.id === "bulk_hauler"),
    "but the choices not taken should remain",
  );
});

test("an index that is not in the pool is ignored rather than throwing", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g._draftChoices = [mod("smugglers_hold")];

  g.phase = "module_draft";
  handleModuleSelect(g, 7, logs);
  assertEqual(g.equippedModules.length, 0, "nothing should be installed");
  assertEqual(g.phase, "module_draft", "the draft stays open");
});

test("installing carries the module's own ship penalties with it", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g._draftChoices = [mod("bulk_hauler")];

  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);
  assertEqual(
    g.shipUpgradePenalty,
    15,
    "Bulk Hauler Rigging should add its upgrade penalty on install",
  );
});

suite("handleModuleSelect :: a full ship routes through module_swap");

test("picking with every slot full defers to the swap screen", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);
  assertEqual(
    g.phase,
    "module_swap",
    "a full ship should route to the slot choosing screen",
  );
  assertEqual(
    g._newModule?.id,
    "smugglers_hold",
    "the pending pick should be remembered",
  );
  assertEqual(
    g.equippedModules.length,
    1,
    "nothing should be installed until a slot is actually chosen",
  );
});

test("a pending pick stays in the pool so backing out loses nothing", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);
  assert(
    (g._draftChoices ?? []).some((m) => m.id === "smugglers_hold"),
    "an unconfirmed pick must remain on offer, since the captain may back out",
  );
});

suite("finalizeModuleSwap");

test("confirming a slot installs the pending module over the old one", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._draftChoices = [mod("smugglers_hold")];
  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);

  finalizeModuleSwap(g, 0, logs);
  assertEqual(g.equippedModules.length, 1, "the ship should still hold one");
  assertEqual(
    g.equippedModules[0].id,
    "smugglers_hold",
    "and it should now be the newly chosen module",
  );
  assertEqual<GameState["phase"]>(
    g.phase,
    4,
    "the flow should hand back to the shipyard",
  );
  assertEqual(g._newModule, undefined, "the pending pick should be cleared");
});

test("a confirmed swap finally removes the module from the pool", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];
  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);

  finalizeModuleSwap(g, 0, logs);
  assert(
    !(g._draftChoices ?? []).some((m) => m.id === "smugglers_hold"),
    "once confirmed, the pick should leave the pool",
  );
  assert(
    (g._draftChoices ?? []).some((m) => m.id === "bulk_hauler"),
    "the untaken choice should survive",
  );
});

test("swapping out a module reverses the penalty it was carrying", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g._draftChoices = [mod("bulk_hauler")];
  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);
  assertEqual(g.shipUpgradePenalty, 15, "setup: the penalty is applied");

  g._draftChoices = [mod("smugglers_hold")];
  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);
  finalizeModuleSwap(g, 0, logs);
  assertEqual(
    g.shipUpgradePenalty,
    0,
    "removing Bulk Hauler Rigging should take its penalty away with it",
  );
});

test("finalising with no pending pick changes nothing", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 1;
  g.equippedModules = [mod("tax_evasion")];
  g._newModule = undefined;

  finalizeModuleSwap(g, 0, logs);
  assertEqual(
    g.equippedModules[0].id,
    "tax_evasion",
    "the equipped module must not be disturbed",
  );
  assertEqual(g.phase, 0, "and the phase should be left alone");
});

suite("module draft: no duplicates, honest swaps on a thin pool");

test("handleModuleSelect ignores a module the captain already has installed", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  // The captain already has smugglers_hold equipped.
  g.equippedModules = [mod("smugglers_hold")];
  // The draft mistakenly contains it again (simulates the stale pool scenario).
  g._draftChoices = [mod("smugglers_hold"), mod("bulk_hauler")];

  g.phase = "module_draft";
  handleModuleSelect(g, 0, logs);
  assertEqual(
    g.equippedModules.length,
    1,
    "installing a module that is already equipped must be silently rejected",
  );
  assertEqual(
    g.equippedModules[0].id,
    "smugglers_hold",
    "the original equipped module must be unchanged",
  );
});

// A Horizon draft at Renown 1 opens five tier 0 modules: the nine in the
// table minus the four the Almanac holds back. That is the thinnest pool a
// captain meets, so it is where a swap runs short of new modules.
const horizonRenownOne = (): GameState =>
  createInitialGameState(0, 1, 0, undefined, { mode: "horizon" });

test("a swap deals every new module before keeping any from the last batch", () => {
  const g = horizonRenownOne();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  startModuleDrafting(g);
  const first = (g._draftChoices ?? []).map((m) => m.id);
  assertEqual(first.length, 3, "setup: the first draft deals a full batch");
  assertEqual(
    moduleSwapFreshCount(g),
    2,
    "setup: two of the five modules are not on the table",
  );

  swapModuleChoices(g, logs);
  const second = (g._draftChoices ?? []).map((m) => m.id);
  assertEqual(second.length, 3, "the swap still deals a full batch");
  assertEqual(
    second.filter((id) => !first.includes(id)).length,
    2,
    "both modules the captain had not seen must be in the new batch",
  );
  assert(
    g.moduleSwapUsed,
    "a swap that dealt something new spends the allowance",
  );
  assert(
    english(logs).some(
      (l) =>
        l === "🔄 Swapped Module Choices: 2 new, 1 kept from the last batch",
    ),
    "the log must say how much of the batch is new, not call it a fresh batch",
  );
});

test("with nothing new to deal, the swap is refused and the allowance kept", () => {
  const g = horizonRenownOne();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  // Two installed leave exactly three draftable modules, all on the table.
  g.equippedModules = [mod("bulk_hauler"), mod("artisans_workshop")];
  startModuleDrafting(g);
  const before = (g._draftChoices ?? []).map((m) => m.id).join(",");
  assertEqual(
    moduleSwapFreshCount(g),
    0,
    "setup: nothing new is left to draft",
  );

  swapModuleChoices(g, logs);
  assertEqual(
    (g._draftChoices ?? []).map((m) => m.id).join(","),
    before,
    "the batch on the table must stay as it was",
  );
  assert(!g.moduleSwapUsed, "a refused swap must not spend the allowance");
  assert(
    english(logs).includes("❌ No other modules are available to swap in yet"),
    "the refusal must say why",
  );
  assert(
    (g._draftChoices ?? []).every(
      (m) => !g.equippedModules.some((eq) => eq.id === m.id),
    ),
    "a draft never offers a module the captain already has installed",
  );
});

test("a classic draft has enough modules that a swap is always entirely new", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.shipLevel = 2;
  startModuleDrafting(g);
  const first = (g._draftChoices ?? []).map((m) => m.id);
  swapModuleChoices(g, logs);
  assert(
    (g._draftChoices ?? []).every((m) => !first.includes(m.id)),
    "a classic swap must not repeat the batch it replaced",
  );
  assert(
    english(logs).includes("🔄 Swapped Module Choices for a fresh batch"),
    "an entirely new batch keeps the fresh batch message",
  );
});

// The draft screens print what a draft can deal and why the rest is
// missing, read from these reports. A short pool is the voyage's rule
// (tiers, Renown, installed modules, a boon's own condition), and the note
// has to say so in the same numbers the draft itself uses.
suite("draft pool notes: what a draft can deal and why");

test("a Renown 1 Horizon module draft names the Renown locks and the later legs", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
  });
  const pool = moduleDraftPool(g);
  assertEqual(pool.total, 17, "every module in the game");
  assertEqual(pool.offerable, 5, "nine founding modules minus four locks");
  assertEqual(
    pool.renownLocked
      .map((r) => `${r.module.id}@${r.level}`)
      .sort()
      .join(","),
    "mulberry_deck@8,salvage_crane@2,smugglers_hold@4,tax_evasion@4",
    "the four founding modules behind Renown",
  );
  assertEqual(
    pool.later.map((t) => `${t.count}@leg${t.leg}`).join(","),
    "4@leg2,4@leg3",
    "the later tiers open with legs two and three",
  );
  const en = modulePoolLines(pool, "en").join(" ");
  assert(
    en.includes("Salvage Crane opens at Renown 2") &&
      en.includes("Smuggler's Hold and Tax Evasion Ledger open at Renown 4"),
    `the English note names each lock: ${en}`,
  );
});

test("later draft counts include only modules this voyage can open", () => {
  for (const [level, daily, leg2, leg3] of [
    [1, false, 3, 3],
    [12, false, 4, 3],
    [16, false, 4, 4],
    [20, true, 3, 3],
  ] as const) {
    const g = createInitialGameState(0, level, 0, "open_waters", {
      mode: "horizon",
      dailyKey: daily ? "2026-12-25" : null,
    });
    const pool = moduleDraftPool(g);
    const en = modulePoolLines(pool, "en").join(" ");
    const zh = modulePoolLines(pool, "zh").join("");
    assert(en.includes(`${leg2} in leg 2 and ${leg3} in leg 3`), en);
    assert(zh.includes(`第 2 航段 ${leg2} 种，第 3 航段 ${leg3} 种`), zh);
    assertEqual(en.includes("Family Quarters"), leg2 < 4, "leg two lock");
    assertEqual(zh.includes("水密隔舱"), leg3 < 4, "leg three lock");
    if (daily)
      assert(
        !en.includes("Renown") && !zh.includes("名望"),
        "Daily restrictions",
      );
  }
});

test("an installed module leaves the count and is named in the note", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
  });
  g.shipLevel = 2;
  g.equippedModules = [mod("bulk_hauler")];
  const pool = moduleDraftPool(g);
  assertEqual(pool.offerable, 4, "one fewer once installed");
  assertEqual(pool.installed[0]?.id, "bulk_hauler", "named as installed");
  // The note's count is the draft's own: a first draft and a swap between
  // them show every module the note counts.
  startModuleDrafting(g);
  const seen = new Set((g._draftChoices ?? []).map((m) => m.id));
  swapModuleChoices(g, []);
  for (const m of g._draftChoices ?? []) seen.add(m.id);
  assertEqual(seen.size, pool.offerable, "draft and swap cover the count");
});

test("a classic draft has no Renown locks and opens later tiers by round", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters");
  const pool = moduleDraftPool(g);
  assertEqual(pool.offerable, 9, "all nine founding modules");
  assertEqual(pool.renownLocked.length, 0, "Renown gates only Horizon");
  assertEqual(
    pool.later.map((t) => `${t.count}@r${t.round}:${t.leg}`).join(","),
    "4@r4:null,4@r8:null",
    "classic tiers open on their charter rounds",
  );
  const fair = moduleDraftPool(createInitialGameState(0, 1, 0, "fair_winds"));
  assertEqual(
    fair.later.every((t) => t.round === null),
    true,
    "a classic Fair Winds voyage never opens a later tier",
  );
  assert(
    modulePoolLines(fair, "en").includes(
      "8 more never come up in this voyage.",
    ),
    "the note says so",
  );
});

test("the boon note counts what the draft can deal and names the waiting boons", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
  });
  g.money = 100;
  let pool = boonDraftPool(g);
  assertEqual(pool.total, 18, "every boon in the game");
  assertEqual(pool.offerable, 9, "ten founding boons minus one waiting");
  assertEqual(
    pool.waitsForArtisan?.id,
    "artisan_inspiration",
    "waits for an artisan",
  );
  assertEqual(pool.rareLoan?.id, "emergency_loan", "rare with a full purse");
  g.phase = "worker_mgmt";
  hireWorker(g, "weaver", []);
  g.phase = 5;
  g.money = 20;
  pool = boonDraftPool(g);
  assertEqual(pool.offerable, 10, "an artisan aboard opens the tenth");
  assertEqual(pool.waitsForArtisan, null, "no longer waiting");
  assertEqual(pool.rareLoan, null, "a thin purse makes the loan common");
});

test("every note reads in one language only", () => {
  const states = [
    createInitialGameState(0, 1, 0, "open_waters", { mode: "horizon" }),
    createInitialGameState(0, 1, 0, "fair_winds"),
    createInitialGameState(0, 1, 0, "monsoon", { mode: "horizon" }),
  ];
  states[0].equippedModules = [mod("bulk_hauler"), mod("silk_monopoly")];
  for (const g of states) {
    const zh = [
      ...boonPoolLines(boonDraftPool(g), "zh", true),
      ...modulePoolLines(moduleDraftPool(g), "zh"),
    ].join("");
    const en = [
      ...boonPoolLines(boonDraftPool(g), "en", true),
      ...modulePoolLines(moduleDraftPool(g), "en"),
    ].join(" ");
    assert(!/[A-Za-z]{3,}/.test(zh), `Chinese note keeps English: ${zh}`);
    assert(!/[\u3400-\u9fff]/.test(en), `English note holds Chinese: ${en}`);
  }
});

test("the rules guide explains drafts and swaps in both languages", () => {
  const horizon = guideText("open_waters", "horizon");
  assert(horizon.includes("Boon Draft"), "boons have their own section");
  assert(
    horizon.includes("the later tiers open on rounds 5 and 9"),
    "the guide names when the later tiers arrive",
  );
  assert(
    horizon.includes("Installed modules never return to a draft"),
    "installed modules are explained",
  );
  assert(
    horizon.includes("A swap costs 10 Gold"),
    "the boon swap price is explained",
  );
  const classic = guideText("fair_winds");
  assert(
    classic.includes("no later tier ever opens in these waters"),
    "a Fair Winds voyage says the later tiers never open",
  );
  const zh = guideText("open_waters", "horizon", false, "zh");
  assert(zh.includes("福缘抽取"), "the Chinese guide has the boon section");
  assert(
    zh.includes("后续档位在第 5、9 回合开放"),
    "the Chinese guide names the tier rounds",
  );
  assert(
    zh.includes("已装备的船只模块不会再出现"),
    "the Chinese guide explains installed modules",
  );
});

const ok = summary();
process.exit(ok ? 0 : 1);

import { suite, test, assert, assertEqual, summary } from "./harness";
import {
  normalizeInventory,
  normalizeHorizonFields,
  normalizeWorkerRoster,
  createInitialGameState,
  type Worker,
} from "../../src/lib/game/types";
import {
  maintenanceDue,
  quoteOrder,
  restartGame,
  rumorQuote,
  shipUpgradePrice,
  startModuleDrafting,
} from "../../src/lib/game/engine";
import { ITEMS, MODULES, WORKER_TYPE_IDS } from "../../src/lib/game/constants";

suite("normalizeInventory");

test("null/undefined input produces a zeroed entry for every catalogued item", () => {
  const out = normalizeInventory(null);
  for (const item of ITEMS) {
    assertEqual(out[item], 0, `expected ${item} to default to 0`);
  }
});

test("a JSON poisoned NaN (stored as null) heals back to 0 instead of staying broken", () => {
  // JSON.stringify(NaN) -> "null", so a save damaged before validation
  // existed reads back exactly like this on the next load.
  const out = normalizeInventory({ Hemp: null, Silk: 12 });
  assertEqual(out.Hemp, 0, "a null (formerly NaN) figure should heal to 0");
  assertEqual(out.Silk, 12, "an untouched valid figure should pass through");
});

test("a value that is not a number for a known item is coerced to 0, not carried through", () => {
  const out = normalizeInventory({ Hemp: "eight" as unknown as number });
  assertEqual(out.Hemp, 0, "a string where a number belongs should heal to 0");
});

test("an unrecognized key with a valid number survives (a good retired from the catalogue keeps its count)", () => {
  const out = normalizeInventory({ "Antique Astrolabe": 3 });
  assertEqual(
    out["Antique Astrolabe"],
    3,
    "a retired good's count should not be silently deleted from a captain's hold",
  );
});

test("an unrecognized key with an invalid value is dropped, not defaulted to 0 as a phantom entry", () => {
  const out = normalizeInventory({ "Some Garbage Key": "not a number" });
  assert(
    !("Some Garbage Key" in out),
    "an unknown key that is not a number should not manufacture a new inventory line",
  );
});

test("a hold cannot restore negative or fractional quantities", () => {
  const hold = normalizeInventory({ Silk: -1, Hemp: 2.5, Pearl: 3 });
  assertEqual(hold.Silk, 0, "no negative inventory");
  assertEqual(hold.Hemp, 2, "only complete units");
  assertEqual(hold.Pearl, 3, "valid stock survives");
});

suite("Saving an ordinary shared Harbor");

test("removed fittings leave no upgrade, upkeep or rumor adjustment after a reload", () => {
  const game = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
  });
  game.shipUpgradePenalty = 15;
  game.maintenancePenalty = 10;
  game.intelCost = 2;
  game.phase2DemandTags = ["Tea", "Silk"];
  normalizeHorizonFields(game, { mode: "horizon" });
  assertEqual(shipUpgradePrice(game), 15, "ordinary first upgrade");
  assertEqual(maintenanceDue(game), 18, "ordinary upkeep");
  assertEqual(rumorQuote(game).cost, 5, "one rumor without the Network");
});

test("an ordinary room releases the Daily Voyage lock before it restores a draft", () => {
  const game = createInitialGameState(0, 2, 0, "open_waters", {
    mode: "horizon",
  });
  game.dailyKey = "2026-12-26";
  game.phase = "module_draft";
  game._draftChoices = [MODULES.find((m) => m.id === "salvage_crane")!];
  normalizeHorizonFields(game, { mode: "horizon", dailyKey: null });
  assertEqual(game.dailyKey, null, "the room's explicit setting wins");
  assertEqual(game._draftChoices[0]?.id, "salvage_crane", "Renown 2 applies");
});

test("the current charter decides whether a shared Horizon save still gives Fleet benefits", () => {
  for (const fleetActive of [true, false]) {
    const game = createInitialGameState(0, 1, 2, "open_waters", {
      mode: "horizon",
    });
    game.redSails = {
      epoch: 2,
      round: 1,
      raids: false,
      closedPort: null,
      escortCover: true,
    };
    game.fleetRole = {
      epoch: 2,
      round: 1,
      extraCargoLots: 1,
      freeReroll: true,
      escortScale: 1,
      appliedOrders: [],
    };
    game.fleetTidings = { epoch: 2, round: 1, skipPurchase: true };
    game.fleetEnsign = { epoch: 2, startPenalty: 10 };
    game.money = 90;
    normalizeHorizonFields(game, { mode: "horizon", solo: false, fleetActive });
    assertEqual(game.redSails?.escortCover === true, fleetActive, "Warship");
    assertEqual(
      game.fleetRole?.freeReroll === true,
      fleetActive,
      "Signal Flags",
    );
    assertEqual(
      game.fleetTidings?.skipPurchase === true,
      fleetActive,
      "volunteer",
    );
    assertEqual(game.money, 90, "past payments stand");
    assertEqual(
      game.fleetEnsign?.startPenalty,
      10,
      "no repeated opening penalty",
    );
  }
});

test("the Exiled Minister restores each Burden once, oldest first", () => {
  const game = createInitialGameState(0, 16, 0, "open_waters", {
    mode: "horizon",
    origin: "exiled_minister",
  });
  game.burdens = ["owed_favor", "under_watch", "unknown", "owed_favor"];
  normalizeHorizonFields(game, { mode: "horizon" });
  const sale = quoteOrder(game, {
    id: 0,
    demandPort: "Quanzhou Port",
    resources: [{ type: "Hemp", required: 1 }],
    reward: 100,
    totalItems: 1,
    isProductOrder: false,
  });
  assertEqual(sale.payout, 120, "two distinct Burdens earn two 10% bonuses");
  assertEqual(
    game.burdens.join(),
    "owed_favor,under_watch",
    "a Tiding lifts Owed a Favor first",
  );
});

suite("normalizeWorkerRoster");

const IDLE: Worker = {
  task: null,
  producedCount: 0,
  isSkilled: false,
};

test("null/undefined input with no legacy produces an empty array for every worker type", () => {
  const roster = normalizeWorkerRoster(null);
  for (const id of WORKER_TYPE_IDS) {
    assertEqual(
      roster[id].length,
      0,
      `expected ${id} to default to an empty roster`,
    );
  }
});

test("a partially populated save keeps its real workers and defaults the rest empty", () => {
  const roster = normalizeWorkerRoster({ weaver: [IDLE, IDLE] });
  assertEqual(roster.weaver.length, 2, "weaver roster should be read as is");
  assertEqual(
    roster.master.length,
    0,
    "an absent type should default empty, not crash",
  );
  assertEqual(
    roster.jeweler.length,
    0,
    "a tier2 type absent from an old save should default empty",
  );
});

test("a pre charter save (weavers/masterWeavers/sachetMakers, no roster) migrates via the legacy fallback", () => {
  const roster = normalizeWorkerRoster(
    { weaver: "not-an-array" },
    { weavers: [IDLE], masterWeavers: [IDLE, IDLE], sachetMakers: [] },
  );
  assertEqual(roster.weaver.length, 1, "legacy weavers should populate weaver");
  assertEqual(
    roster.master.length,
    2,
    "legacy masterWeavers should populate master",
  );
  assertEqual(
    roster.sachet_maker.length,
    0,
    "legacy sachetMakers (empty) should populate sachet_maker as empty, not skip it",
  );
});

test("a save already on the new schema is never overwritten by legacy fields, even if both are present", () => {
  const roster = normalizeWorkerRoster(
    { weaver: [IDLE] },
    { weavers: [IDLE, IDLE, IDLE] },
  );
  assertEqual(
    roster.weaver.length,
    1,
    "the new schema roster field should always win over a legacy fallback when both exist",
  );
});

test("garbage in place of an array falls back to empty rather than crashing downstream code that expects an array", () => {
  const roster = normalizeWorkerRoster({ weaver: "garbage", master: 42 });
  assertEqual(
    roster.weaver.length,
    0,
    "weaver data that is not an array should heal to an empty array",
  );
  assertEqual(
    roster.master.length,
    0,
    "master data that is not an array should heal to an empty array",
  );
});

suite("restartGame");

test("restart clears abandoned drafts, votes, claims and trades before drawing again", () => {
  const s = createInitialGameState(0, 1, 0, "fair_winds");
  const pending = {
    _draftChoices: [MODULES[0]],
    _draftTaken: [MODULES[1].id],
    _newModule: MODULES[0],
    _pendingDebtSettlements: [
      { lenderId: "x", lenderName: "X", amount: 50, debtId: "d1" },
    ],
    _pendingDocksClaim: { total: 999 },
    pendingReady: { round: 1, phase: "4" },
    tradeReceipts: ["trade"],
    barterEscrow: [{ id: "trade", item: "Silk", amount: 2 }],
  } satisfies Partial<typeof s>;
  Object.assign(s, pending);
  restartGame(s, [], 0, 1, 1, "monsoon");
  for (const key of Object.keys(pending))
    assert(!Object.hasOwn(s, key), `restart retained ${key}`);
  startModuleDrafting(s);
  assertEqual(s._draftChoices?.length, 3, "a new voyage draws a fresh hand");
});

const ok = summary();
process.exit(ok ? 0 : 1);

import type { LogLine } from "../../src/lib/game/logEntry";
import { suite, test, assert, assertEqual, summary } from "./harness";
import { reducer, type SessionState } from "../../src/lib/useGameSession";
import { restoredTransition } from "../../src/lib/usePhaseSync";
import {
  beginVoyage,
  chartOptions,
  finishSettlement,
  snapToCheckpoint,
  restartGame,
} from "../../src/lib/game/engine";
import {
  alignFleetAssessments,
  applyFleetRejoin,
  createFleetState,
  planFleetSettlement,
  withFleetVerdict,
} from "../../src/lib/game/fleet";
import {
  fleetRejoinRound,
  fleetStateNeeded,
} from "../../src/components/portmasters/fleet/useFleet";
import { createInitialGameState } from "../../src/lib/game/types";
import {
  stepAt,
  stepName,
  whatComesNext,
} from "../../src/components/portmasters/game/steps";

// assertEqual compares with !==, which for two array literals is always
// "not equal" regardless of contents (different references). newLines is
// exactly the kind of ordered sequence assertArrayEqual (which sorts
// before comparing) shouldn't be trusted for either, so this is a plain
// order sensitive equality check instead.
function assertLinesEqual(actual: LogLine[], expected: LogLine[], msg: string) {
  assert(
    JSON.stringify(actual) === JSON.stringify(expected),
    `${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
  );
}

// Ledger lines told apart by a number. What they say does not matter here.
const line = (n: number): LogLine => ({
  key: "pirates.lostAll",
  params: { gold: n },
});

function freshState(): SessionState {
  return {
    game: createInitialGameState(),
    logs: [],
    newLines: [],
    loaded: false,
    saving: false,
    lastSavedAt: null,
  };
}

suite("voyage navigation");

test("an opening Curio leads to the Sea Chart or the late captain's pending step", () => {
  const game = createInitialGameState(0, 10, 0, "open_waters", {
    mode: "horizon",
  });
  game.phase = "curio_draft";
  game.originCurioDraft = true;
  assertEqual(stepAt(game), 0, "the first round has no completed steps");
  assertEqual(stepName(game, "zh"), "珍玩抽选", "the way back from the hold");
  assertEqual(
    whatComesNext(game, "en"),
    "The Sea Chart comes next",
    "first port",
  );
  game.currentRound = 3;
  game.originDraftResume = 5;
  assertEqual(stepAt(game), 1, "waiting on the Boon");
  assertEqual(whatComesNext(game, "zh"), "接下来：福缘罗盘", "pending Boon");
  game.originDraftResume = "worker_mgmt";
  assertEqual(
    whatComesNext(game, "en"),
    "The workshop comes next",
    "pending workshop",
  );
});

test("an Assessment Curio leads to the Shipyard in this round", () => {
  const game = createInitialGameState(0, 1, 0, "fair_winds", {
    mode: "horizon",
    solo: true,
  });
  game.currentRound = 4;
  game.phase = "curio_draft";
  assertEqual(whatComesNext(game, "zh"), "接下来：船坞", "Shipyard");
  assertEqual(whatComesNext(game, "en"), "The Shipyard comes next", "Shipyard");
  game.phase = 4;
  assertEqual(
    whatComesNext(game, "en"),
    "Round 5 opens at dawn",
    "new leg after Shipyard",
  );
});

suite("session reducer :: INIT / START_FRESH");

test("INIT loads the given game and logs, and starts newLines empty", () => {
  const g = createInitialGameState();
  const s = reducer(freshState(), {
    type: "INIT",
    game: g,
    logs: [line(1), line(2)],
  });
  assertEqual(s.game, g, "INIT should install the given game as is");
  assertEqual(s.logs.length, 2, "INIT should install the given logs as is");
  assertEqual(
    s.newLines.length,
    0,
    "INIT must not treat restored history as new, so nothing should toast on load",
  );
  assert(s.loaded, "INIT should mark the session loaded");
});

test("START_FRESH seeds a welcome message and starts newLines empty", () => {
  const s = reducer(freshState(), {
    type: "START_FRESH",
    checkpoint: null,
  });
  assert(
    s.logs.length > 0,
    "expected a welcome message in a fresh voyage's log",
  );
  assertEqual(
    s.newLines.length,
    0,
    "a fresh voyage's own welcome message must not toast either, for the same reason as INIT",
  );
  assert(s.loaded, "START_FRESH should mark the session loaded");
});

suite("session reducer :: APPLY");

test("APPLY captures exactly the lines the action added, not the whole log", () => {
  const s0 = reducer(freshState(), {
    type: "INIT",
    game: createInitialGameState(),
    logs: [line(1), line(2)],
  });
  const s1 = reducer(s0, {
    type: "APPLY",
    fn: (_g, logs) => {
      logs.push(line(3));
    },
  });
  assertEqual(s1.logs.length, 3, "expected the log to grow by one");
  assertLinesEqual(
    s1.newLines,
    [line(3)],
    "newLines should hold exactly the one line this action added, not the existing history",
  );
});

test("APPLY reports zero newLines when the action logs nothing", () => {
  const s0 = reducer(freshState(), {
    type: "INIT",
    game: createInitialGameState(),
    logs: [line(1)],
  });
  const s1 = reducer(s0, { type: "APPLY", fn: () => {} });
  assertEqual(
    s1.newLines.length,
    0,
    "an action that logs nothing should report no new lines",
  );
  assertEqual(s1.logs.length, 1, "and the log itself should be unchanged");
});

test("APPLY captures every line a single action logs, in one batch", () => {
  const s0 = reducer(freshState(), {
    type: "INIT",
    game: createInitialGameState(),
    logs: [],
  });
  const s1 = reducer(s0, {
    type: "APPLY",
    fn: (_g, logs) => {
      logs.push(line(1), line(2), line(3));
    },
  });
  assertLinesEqual(
    s1.newLines,
    [line(1), line(2), line(3)],
    "a single action's several log lines should all land in one newLines batch",
  );
});

test("APPLY trims the ledger to 500 entries, but newLines still reports the true delta, the exact bug this reducer was fixed for", () => {
  // Fill the ledger to exactly the 500 entry cap.
  let s: SessionState = reducer(freshState(), {
    type: "INIT",
    game: createInitialGameState(),
    logs: Array.from({ length: 500 }, (_, i) => line(i)),
  });
  assertEqual(
    s.logs.length,
    500,
    "setup: ledger should start at exactly the cap",
  );

  // One more action, pushing the ledger to 501 lines pre trim.
  s = reducer(s, {
    type: "APPLY",
    fn: (_g, logs) => logs.push(line(500)),
  });

  assertEqual(
    s.logs.length,
    500,
    "the ledger itself should stay pinned at the 500 entry cap",
  );
  // This is the assertion that would have failed before the fix: a
  // length difference approach sees state.logs.length go 500 -> 500 (no change)
  // and concludes nothing happened. newLines sidesteps length entirely.
  assertLinesEqual(
    s.newLines,
    [line(500)],
    "newLines must still report the one line just added, even though the ledger's own length didn't grow",
  );
  assertLinesEqual(
    s.logs.slice(-1),
    [line(500)],
    "the new line should be the last entry, with the oldest one trimmed off the front",
  );
  assertLinesEqual(
    s.logs.slice(0, 1),
    [line(1)],
    "the single oldest entry (line 0) should have been trimmed to make room",
  );
});

test("APPLY continues reporting fresh newLines correctly for many consecutive actions once saturated", () => {
  let s: SessionState = reducer(freshState(), {
    type: "INIT",
    game: createInitialGameState(),
    logs: Array.from({ length: 500 }, (_, i) => line(i)),
  });
  for (let i = 0; i < 20; i++) {
    s = reducer(s, {
      type: "APPLY",
      fn: (_g, logs) => logs.push(line(500 + i)),
    });
    assertLinesEqual(
      s.newLines,
      [line(500 + i)],
      `iteration ${i}: newLines should report that iteration's line even though the ledger length never changes once saturated`,
    );
    assertEqual(
      s.logs.length,
      500,
      `iteration ${i}: ledger should stay pinned at 500`,
    );
  }
});

test("APPLY mutates a clone, never the previous state's game object", () => {
  const originalGame = createInitialGameState();
  const s0 = reducer(freshState(), {
    type: "INIT",
    game: originalGame,
    logs: [],
  });
  const s1 = reducer(s0, {
    type: "APPLY",
    fn: (g) => {
      g.money = 999999;
    },
  });
  assertEqual(
    originalGame.money,
    100,
    "the game object passed into INIT must not be mutated by a later APPLY",
  );
  assertEqual(s1.game.money, 999999, "the new state should carry the mutation");
});

suite("session reducer :: SET_SAVING");

test("SET_SAVING updates only saving/lastSavedAt, leaving game/logs/newLines untouched", () => {
  const s0 = reducer(freshState(), {
    type: "INIT",
    game: createInitialGameState(),
    logs: [line(1)],
  });
  const s1 = reducer(s0, { type: "SET_SAVING", saving: true, at: 12345 });
  assert(s1.saving, "expected saving to flip true");
  assertEqual(s1.lastSavedAt, 12345, "expected lastSavedAt to update");
  assertEqual(s1.game, s0.game, "SET_SAVING should not touch game");
  assertEqual(s1.logs, s0.logs, "SET_SAVING should not touch logs");
  assertEqual(s1.newLines, s0.newLines, "SET_SAVING should not touch newLines");
});

suite("pending votes after a reload");

for (const [phase, next] of [
  ["chart", "5"],
  ["5", "1"],
  ["1", "barter"],
  ["barter", "worker_mgmt"],
  ["worker_mgmt", "2"],
  ["2", "3"],
  ["3", "4"],
  ["4", "5"],
] as const) {
  test(`a saved ${phase} vote resumes only its own checkpoint`, () => {
    const ctx = { seedBase: "ready-resume" };
    const g = createInitialGameState(0, 1, 2, "open_waters", {
      mode: phase === "chart" ? "horizon" : "classic",
    });
    snapToCheckpoint(g, ctx, 1, phase, []);
    if (phase === "chart") {
      const port = chartOptions(g)[0];
      delete port.tiding;
      g.portOfCall = port.port;
    }
    if (phase === "3") g.pirateAttackResolved = true;
    if (phase === "barter") {
      g.inventory.Hemp = 0;
      g.barterEscrow = [{ id: "left", item: "Hemp", amount: 2 }];
    }
    const boonId = phase === "5" ? g.boonChoices[1].id : undefined;
    g.pendingReady = { phase, round: 1, boonId };
    const loaded: typeof g = JSON.parse(JSON.stringify(g));
    assertEqual(
      restoredTransition({ ...loaded, currentRound: 2 }, ctx),
      null,
      "stale vote",
    );
    const transition = restoredTransition(loaded, ctx);
    assert(transition !== null, "saved vote restored");
    transition(loaded, []);
    assertEqual(String(loaded.phase), next, "one step");
    assertEqual(restoredTransition(loaded, ctx), null, "cannot apply again");
    if (phase === "5")
      assertEqual(loaded.activeBoonId, boonId, "second Boon retained");
    if (phase === "barter")
      assertEqual(loaded.inventory.Hemp, 2, "unmatched offer returned");
  });
}

test("save revisions increase within the voyage and old votes disappear on restart", () => {
  const s = reducer(freshState(), { type: "START_FRESH" });
  const marked = reducer(s, {
    type: "APPLY",
    fn: (game) => {
      game.pendingReady = { phase: "1", round: 1 };
    },
  });
  assertEqual(marked.game.saveRevision, 2, "second revision");
  const next = reducer(marked, {
    type: "APPLY",
    fn: (game, logs) => {
      restartGame(game, logs, 0, 1, 1, "open_waters");
    },
  });
  assertEqual(next.game.saveRevision, 1, "first revision of new voyage");
  assertEqual(next.game.pendingReady, undefined, "vote cleared");
});

suite("Fleet recovery after a missed Settlement broadcast");

function missedLayup() {
  const crew = ["a", "b"].map((userId) => ({ userId, name: userId }));
  const result = createFleetState("open_waters", crew);
  assert(result.ok, "Fleet created");
  const fleet = result.value;
  const saves = new Map(
    crew.map(({ userId }) => {
      const game = createInitialGameState(0, 1, 0, "open_waters", {
        mode: "horizon",
      });
      beginVoyage(game, { seedBase: "rejoin:" + userId }, []);
      alignFleetAssessments(game, "rejoin");
      game.phase = 3;
      game.currentRound = 2;
      game.pirateAttackResolved = true;
      game.money = userId === "a" ? 0 : 100;
      return [userId, game] as const;
    }),
  );
  const stale = structuredClone(fleet);
  const down = planFleetSettlement(fleet, 2, saves, new Map());
  assert(down !== null, "first verdict");
  for (const [id, game] of saves)
    withFleetVerdict(finishSettlement, down.verdict, id)(game, []);
  const ship = saves.get("a")!;
  assertEqual(ship.outcome, "bankrupt", "laid up while the other ship sails");
  return { ship, saves, fleet, stale };
}

test("a stale sailing status cannot bring a ship back at an ordinary Shipyard", () => {
  const { ship, saves, stale } = missedLayup();
  const peer = saves.get("b")!;
  assertEqual(stale.captains[0].status, "sailing", "missed Fleet update");
  const checkpoint = { phase: String(peer.phase), round: peer.currentRound };
  const round = fleetRejoinRound(checkpoint, ship.currentRound, stale.settled);
  if (round !== null) applyFleetRejoin(ship, round, 30, stale.settled, [], "a");
  assertEqual(ship.money, 0, "no early 30 Gold");
  assertEqual(ship.outcome, "bankrupt", "still laid up");
});

test("a missed Assessment requests the Fleet update and rejoins only after recovery", () => {
  const { ship, saves, fleet } = missedLayup();
  const stale = structuredClone(fleet);
  const peer = saves.get("b")!;
  Object.assign(peer, {
    phase: 3,
    currentRound: 4,
    pirateAttackResolved: true,
  });
  const advance = planFleetSettlement(fleet, 4, saves, new Map());
  assert(advance !== null, "leg closes");
  const receipt = { fleet: advance.verdict };
  const checkpoint = { phase: "4", round: 4 };
  assert(
    fleetStateNeeded(false, stale.settled, receipt),
    "checkpoint detects lost broadcast",
  );
  assertEqual(
    fleetRejoinRound(checkpoint, 2, stale.settled),
    null,
    "wait for the current verdict",
  );
  assert(
    !fleetStateNeeded(false, fleet.settled, receipt),
    "no request loop after recovery",
  );
  const round = fleetRejoinRound(checkpoint, ship.currentRound, fleet.settled);
  assert(round === 4, "pardoned leg reopens the ship");
  applyFleetRejoin(ship, round, 30, fleet.settled, [], "a");
  assertEqual(ship.money, 30, "rejoining Gold");
  assert(
    ship.burdens.includes("under_watch"),
    "the Pardon reaches this ship too",
  );
  assertEqual(
    fleetRejoinRound(checkpoint, 5, fleet.settled),
    null,
    "a stale checkpoint cannot revive a later layup",
  );
});

const ok = summary();
process.exit(ok ? 0 : 1);

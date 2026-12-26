import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConvoyVenturesSection } from "../../src/components/portmasters/game/ConvoyVentures";
import { guideText } from "../../src/lib/game/manual";
import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import { suite, test, assert, assertEqual, summary } from "./harness";
import {
  computeAcceptedContribution,
  computeSettlements,
  computeVentureDeadlineBounds,
  parseVentureContributions,
  ventureAnnouncementFor,
  ventureTotal,
  type VentureContributions,
} from "../../src/lib/game/convoy";
import { localizeServerText } from "../../src/lib/i18n/serverText";
import {
  CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
  CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
} from "../../src/lib/game/constants";
import { roundsFor, type Difficulty } from "../../src/lib/game/difficulty";
import {
  contributeToVenture,
  receiveVentureSettlement,
} from "../../src/lib/game/engine";
import { createInitialGameState } from "../../src/lib/game/types";

suite("Convoy Ventures: contribution parsing is defensive");

test("a well formed contributions blob round trips exactly", () => {
  const raw = JSON.stringify({
    u1: { name: "Aaron", amount: 40 },
    u2: { name: "Joe", amount: 60 },
  });
  const parsed = parseVentureContributions(raw);
  assertEqual(Object.keys(parsed).length, 2, "both contributors present");
  assertEqual(parsed.u1.amount, 40, "u1 amount preserved");
  assertEqual(parsed.u2.name, "Joe", "u2 name preserved");
  assertEqual(ventureTotal(parsed), 100, "total sums both contributions");
});

test("malformed input degrades to an empty map instead of throwing", () => {
  const cases = [
    "not json",
    "[]",
    "null",
    "{}",
    '{"u1": "not an object"}',
    '{"u1": {"name": 5, "amount": "x"}}',
  ];
  for (const raw of cases) {
    const parsed = parseVentureContributions(raw);
    assertEqual(
      ventureTotal(parsed),
      0,
      `malformed input "${raw}" should parse to an empty, zero total map`,
    );
  }
});

suite("Convoy Venture contributions");

test("requested Gold is limited by the remaining target", () => {
  for (const [total, requested, accepted] of [
    [0, 90, 90],
    [90, 40, 40],
    [90, 100, 60],
    [150, 50, 0],
    [200, 50, 0],
  ]) {
    assertEqual(
      computeAcceptedContribution(total, 150, requested, total, 1),
      accepted,
      `request ${requested} at ${total}`,
    );
  }
});

test("a captain's earlier payments count toward the same cap", () => {
  const share = CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE;
  assertEqual(
    computeAcceptedContribution(0, 200, 200, 0, share),
    100,
    "one captain",
  );
  assertEqual(
    computeAcceptedContribution(80, 200, 60, 70, share),
    30,
    "top up",
  );
  assertEqual(
    computeAcceptedContribution(100, 200, 50, 100, share),
    0,
    "cap reached",
  );
});

test("two captains can fill odd and even targets", () => {
  for (const target of [150, 151, 199, 200, 1999, 2000]) {
    const take = (current: number) =>
      computeAcceptedContribution(
        current,
        target,
        target,
        0,
        CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
      );
    const a = take(0);
    const b = take(a);
    assertEqual(a, Math.ceil(target / 2), "first captain");
    assertEqual(b, Math.floor(target / 2), "second captain");
    assertEqual(a + b, target, "total");
  }
});

suite("Convoy Venture settlements");

test("a saved venture keeps its posted rate in payouts and both announcements", () => {
  const stake = { a: { name: "A", amount: 74 } };
  assertEqual(
    computeSettlements(stake, "filled", 1.25)[0].amount,
    93,
    "92.5 rounds up",
  );
  assertEqual(
    computeSettlements(stake, "failed", 1.25)[0].amount,
    37,
    "half refund",
  );
  assertEqual(
    computeSettlements(stake, "destroyed", 1.25)[0].amount,
    74,
    "full refund",
  );
  const message = ventureAnnouncementFor("filled", 1.25);
  assert(message.includes("1.25 times"), "English rate");
  assert(localizeServerText(message, "zh").includes("1.25 倍"), "Chinese rate");
});

const stakes: VentureContributions = {
  first: { name: "An", amount: 75 },
  second: { name: "Bo", amount: 75 },
};

test("a filled venture rounds each payment before summing", () => {
  const payments = computeSettlements(stakes, "filled");
  assertEqual(payments.length, 2, "two receipts");
  for (const payment of payments)
    assertEqual(payment.amount, 113, payment.userId);
  assertEqual(ventureTotal(stakes), 150, "unchanged principal");
  assertEqual(
    payments[0].amount + payments[1].amount,
    226,
    "two 112.5 Gold payments",
  );
});

test("a missed deadline rounds each refund up, even on one Gold", () => {
  const en = ventureAnnouncementFor("failed");
  const zh = localizeServerText(en, "zh");
  assert(en.includes("half their stake") && en.includes("rounded up"), en);
  assert(zh.includes("一半本金") && zh.includes("向上取整"), zh);
  for (const [amount, refund] of [
    [1, 1],
    [2, 1],
    [3, 2],
    [50, 25],
    [75, 38],
  ]) {
    const [payment] = computeSettlements(
      { a: { name: "An", amount } },
      "failed",
    );
    assertEqual(payment.amount, refund, `refund for ${amount}`);
    const g = createInitialGameState();
    const logs: LogLine[] = [];
    contributeToVenture(g, amount, logs);
    receiveVentureSettlement(g, payment.amount, logs, "failed");
    assertEqual(g.money, 100 - amount + refund, "purse");
    assert(
      renderLog(logs.at(-1)!, "en").endsWith(". Refund: " + refund + " Gold"),
      "refund receipt",
    );
    assert(
      renderLog(logs.at(-1)!, "zh").endsWith("。退回：" + refund + " 金币"),
      "退款记录",
    );
  }
});

test("cancellation returns each full stake", () => {
  for (const payment of computeSettlements(stakes, "destroyed"))
    assertEqual(payment.amount, 75, payment.userId);
  const notice = ventureAnnouncementFor("destroyed");
  assert(
    localizeServerText(notice, "zh").includes("全部本金"),
    "full refund notice",
  );
});

suite("Convoy Venture deadlines");

test("the posted deadline includes the final day for contributions", () => {
  const message = "⚓ 安 posted a Convoy Venture: 150 Gold needed by Round 3.";
  assert(
    localizeServerText(message, "zh").includes("第 3 回合结束前筹得 150 金币"),
    "accept payments through round 3",
  );
});

test("at round 1 of an 8 round Fair Winds voyage, the latest allowed deadline is round 7, never round 8", () => {
  const rounds = roundsFor("fair_winds");
  assertEqual(rounds, 8, "sanity check: fair_winds is 8 rounds");
  const bounds = computeVentureDeadlineBounds(
    1,
    rounds,
    CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
    CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  );
  assert(bounds !== null, "a valid window exists at round 1");
  assertEqual(
    bounds!.maxRound,
    7,
    "capped at maxRounds - 1, never the true final round",
  );
  assert(
    bounds!.maxRound < rounds,
    "the max round is always strictly before the voyage's final round",
  );
});

test("once too close to a voyage's own end, no valid deadline window remains at all", () => {
  const rounds = roundsFor("fair_winds"); // 8
  const bounds = computeVentureDeadlineBounds(
    7,
    rounds,
    CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
    CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  );
  assertEqual(
    bounds,
    null,
    "at round 7 of an 8 round voyage, minRound (8) would exceed maxRound (7): posting must be refused entirely",
  );
});

test("the cap scales correctly across every difficulty tier's own round count", () => {
  const cases: Difficulty[] = ["fair_winds", "open_waters", "monsoon"];
  for (const difficulty of cases) {
    const rounds = roundsFor(difficulty);
    const bounds = computeVentureDeadlineBounds(
      1,
      rounds,
      CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
      CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
    );
    assert(bounds !== null, `${difficulty}: a valid window exists at round 1`);
    assert(
      bounds!.maxRound <= rounds - 1,
      `${difficulty}: max deadline (${bounds!.maxRound}) must never reach the final round (${rounds})`,
    );
  }
});

test("well before a voyage's end, the cap is simply the flat CONVOY_VENTURE_MAX_ROUNDS_AHEAD window, untouched by the final round rule", () => {
  const rounds = roundsFor("monsoon"); // 16, plenty of headroom this early
  const bounds = computeVentureDeadlineBounds(
    1,
    rounds,
    CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
    CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  );
  assertEqual(
    bounds!.maxRound,
    1 + CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
    "far from the voyage's end, the ordinary rounds ahead window applies unmodified",
  );
});

suite("Convoy Ventures: the engine functions apply Gold exactly as settled");

test("contributeToVenture escrows the exact amount, and refuses a contribution the captain can't afford", () => {
  const state = createInitialGameState(0, 1, 0, "fair_winds");
  const startingGold = state.money;
  const logs: LogLine[] = [];
  contributeToVenture(state, 40, logs);
  assertEqual(
    state.money,
    startingGold - 40,
    "exactly the contributed amount is deducted",
  );

  const before = state.money;
  contributeToVenture(state, before + 1, logs);
  assertEqual(
    state.money,
    before,
    "a contribution beyond current Gold is refused, no partial deduction",
  );
});

test("receiveVentureSettlement credits exactly the settled amount for each of the three outcomes", () => {
  for (const outcome of ["filled", "failed", "destroyed"] as const) {
    const state = createInitialGameState(0, 1, 0, "fair_winds");
    const before = state.money;
    const logs: LogLine[] = [];
    receiveVentureSettlement(state, 77, logs, outcome);
    assertEqual(
      state.money,
      before + 77,
      `${outcome}: exactly the settled amount is credited`,
    );
    assert(logs.length > 0, `${outcome}: a log line is written`);
  }
});

test("multiple contributions are distinct, duplicate notifications are harmless", () => {
  const g = createInitialGameState();
  for (const total of [20, 20, 40])
    contributeToVenture(g, 20, [], "voyage-one", total);
  assertEqual(g.money, 60, "two real contributions of 20");
  for (let i = 0; i < 2; i++)
    receiveVentureSettlement(g, 60, [], "filled", "voyage-one");
  assertEqual(g.money, 120, "one payment of 60");
});

suite("Convoy Ventures: the Dues tab and guide match the harbor rules");

test("only captains under way can post or contribute, including the deadline round", () => {
  const game = createInitialGameState();
  const venture = {
    id: "v",
    posterId: "b",
    posterName: "Bo",
    targetGold: 151,
    deadlineRound: 7,
    payoutMultiplier: 1.5,
    status: "open",
    total: 75,
    contributions: [{ userId: "b", name: "Bo", amount: 75 }],
  };
  const render = (open = false) =>
    renderToStaticMarkup(
      createElement(ConvoyVenturesSection, {
        game,
        myUserId: "a",
        convoy: {
          ventures: open ? [venture] : [],
          locked: false,
          error: null,
          clearError() {},
          post() {},
          contribute() {},
        },
      }),
    );
  assert(!render().includes("<button"), "no posting before launch");
  game.phase = 2;
  game.currentRound = 6;
  assert(render().includes(">Post<"), "can still post on round six");
  game.currentRound = 7;
  assert(
    !render().includes("Post one"),
    "no invitation to post without a legal deadline",
  );
  assert(
    render(true).includes("Back it"),
    "existing ventures still accept contributions",
  );
  game.currentRound = 8;
  assert(
    !render(true).includes("Back it"),
    "expired board while waiting for a refresh",
  );
  game.currentRound = 6;
  game.phase = "bankruptcy";
  game.gameOver = true;
  assert(!render(true).includes("<button"), "no commitments after bankruptcy");
  game.fleetLayupPurse = 0;
  assert(
    !render(true).includes("Your voyage has ended"),
    "a Fleet layup can be temporary",
  );
});

test("both guides explain inclusive deadlines and rounding of odd Gold amounts", () => {
  const stake = { a: { name: "An", amount: 75 } };
  assertEqual(computeAcceptedContribution(75, 151, 100, 0, 0.5), 76, "odd cap");
  assertEqual(computeSettlements(stake, "filled")[0].amount, 113, "filled");
  assertEqual(computeSettlements(stake, "failed")[0].amount, 38, "failed");
  const en = guideText("fair_winds");
  const zh = guideText("fair_winds", "classic", false, "zh");
  assert(
    en.includes("through the end of the deadline round") &&
      zh.includes("截止回合结束前"),
    "deadline",
  );
  assert(
    en.includes("50% of the target rounded up") &&
      zh.includes("目标金额的 50% 向上取整"),
    "cap",
  );
  assert(
    en.includes("half a Gold rounds up") && zh.includes("半枚金币向上取整"),
    "individual payout and refund",
  );
});

const ok = summary();
process.exit(ok ? 0 : 1);

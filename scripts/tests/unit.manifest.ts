import type { LogLine } from "../../src/lib/game/logEntry";
import { suite, test, assert, assertEqual, summary, english } from "./harness";
import {
  isQuickStartRoomEligible,
  pickQuickStartRoom,
  QUICK_START_ROOM_CAP,
  type QuickStartRoomCandidate,
} from "../../src/lib/game/quickStart";
import {
  CARGO_BANDS,
  captureSightFor,
  cargoBand,
  cargoBandLabel,
} from "../../src/lib/game/partialSight";
import {
  HOUSE_RALLY_RENOWN_MULTIPLIER,
  houseRallyBonusMultiplier,
  houseRallyFor,
  houseRallyFromStatuses,
} from "../../src/lib/game/houseRally";
import {
  AGE_DURATION_DAYS,
  AGE_LENDER_RENOWN_CAP,
  AGE_TRADER_MAX_TRADES,
  currentAgeCycle,
  ageDaysRemaining,
  currentAgeId,
  ageLenderRenownBonusFor,
  brokersFavorCommissionForAge,
  clampAgeLenderRenown,
  clampAgeTraderTrades,
} from "../../src/lib/game/ages";
import {
  CHART_TRAIT_INFO,
  createInitialGameState,
} from "../../src/lib/game/types";
import { guideText, tipsText, tutorialSteps } from "../../src/lib/game/manual";
import { DIFFICULTY_ORDER } from "../../src/lib/game/difficulty";
import { GLOSSARY } from "../../src/lib/game/glossary";
import { GLOSSARY_ZH } from "../../src/lib/game/glossary.zh";
import {
  ALMANAC_ENTRIES,
  ALMANAC_UNLOCK_SCHEDULE,
  ALMANAC_UNLOCK_SCHEDULE_ZH,
  almanacProgress,
  almanacText,
  mergeAlmanac,
  parseAlmanac,
} from "../../src/lib/game/almanac";
import {
  acceptBarterOffer,
  brokersFavorCommission,
  completeOrder,
  quoteOrder,
  receiveBackingOutcome,
  settleBarterTrade,
} from "../../src/lib/game/engine";
import type { OrderCard } from "../../src/lib/game/types";
import {
  rivalMeetingsFor,
  rivalStandingFor,
  rivalryPairFor,
} from "../../src/lib/game/rivalry";

function candidate(
  overrides: Partial<QuickStartRoomCandidate> = {},
): QuickStartRoomCandidate {
  return {
    id: "room",
    isPublic: true,
    started: false,
    solo: false,
    dailyKey: null,
    memberCount: 1,
    createdAt: "2026-12-14T00:00:00.000Z",
    ...overrides,
  };
}

suite("quick start match :: eligibility and choice");

test("the public harbor cap is four captains", () => {
  assertEqual(QUICK_START_ROOM_CAP, 4, "expected a four captain cap");
});

test("open public non solo non daily harbors below the cap are eligible", () => {
  for (const memberCount of [1, 2, 3]) {
    assert(
      isQuickStartRoomEligible(candidate({ memberCount })),
      `expected a public harbor with ${memberCount} captains to be eligible`,
    );
  }
  assert(
    !isQuickStartRoomEligible(candidate({ memberCount: QUICK_START_ROOM_CAP })),
    "expected a full harbor to be ineligible",
  );
});

test("private, started, solo and daily harbors are never eligible", () => {
  const cases: Array<[Partial<QuickStartRoomCandidate>, string]> = [
    [{ isPublic: false }, "private"],
    [{ started: true }, "started"],
    [{ solo: true }, "solo"],
    [{ dailyKey: "2026-12-14" }, "daily"],
    [{ chartered: true }, "chartered"],
    [{ memberCount: 2.5 }, "invalid roster size"],
    [{ memberCount: 0 }, "empty"],
  ];
  for (const [overrides, label] of cases) {
    assert(
      !isQuickStartRoomEligible(candidate(overrides)),
      `expected a ${label} harbor to be ineligible`,
    );
  }
});

test("the fullest eligible harbor is preferred, oldest breaks ties", () => {
  const one = candidate({
    id: "one",
    memberCount: 1,
    createdAt: "2026-12-14T00:00:00.000Z",
  });
  const twoOld = candidate({
    id: "two-old",
    memberCount: 2,
    createdAt: "2026-12-13T00:00:00.000Z",
  });
  const twoNew = candidate({
    id: "two-new",
    memberCount: 2,
    createdAt: "2026-12-12T00:00:00.000Z",
  });
  const full = candidate({ id: "full", memberCount: 4 });
  assertEqual(
    pickQuickStartRoom([one, twoOld, twoNew, full])?.id,
    "two-new",
    "expected the oldest of the fullest rooms",
  );
  assertEqual(
    pickQuickStartRoom([one, full])?.id,
    "one",
    "expected the room with fewer than four captains",
  );
});

test("tied creation times give the same Quick Start result in either query order", () => {
  const rooms = [
    candidate({ id: "b", createdAt: new Date(1000) }),
    candidate({ id: "a", createdAt: 1000 }),
    candidate({ id: "c", createdAt: "invalid" }),
  ];
  assertEqual(pickQuickStartRoom(rooms)?.id, "a", "first order");
  assertEqual(pickQuickStartRoom(rooms.reverse())?.id, "a", "second order");
});

test("no eligible harbor returns null", () => {
  assertEqual(
    pickQuickStartRoom([candidate({ memberCount: 4 })]),
    null,
    "expected no match when every room is full",
  );
  assertEqual(pickQuickStartRoom([]), null, "expected null for no rooms");
});

suite("partial sight :: cargo bands and trust gate");

test("every positive band spans at least two counts and covers zero upward", () => {
  assertEqual(CARGO_BANDS[0].min, 0, "expected the first band at zero");
  assertEqual(CARGO_BANDS[0].max, 0, "expected zero alone in its band");
  for (const band of CARGO_BANDS.slice(1)) {
    assert(band.min >= 1, "expected positive bands above zero");
    if (band.max !== null) {
      assert(
        band.max - band.min >= 1,
        `expected ${band.label} to span at least two counts`,
      );
    }
  }
  for (const band of CARGO_BANDS) {
    assert(
      cargoBandLabel(band.min) === band.label,
      `expected ${band.min} to read ${band.label}`,
    );
    assert(
      cargoBandLabel(band.min, "zh") === band.labelZh,
      `expected ${band.min} to read ${band.labelZh} in Chinese`,
    );
    if (band.max !== null) {
      assert(
        cargoBandLabel(band.max) === band.label,
        `expected ${band.max} to read ${band.label}`,
      );
    }
  }
  assertEqual(cargoBandLabel(0), "0", "expected empty cargo to read zero");
  assertEqual(cargoBandLabel(-5), "0", "expected negative to clamp to zero");
  assertEqual(cargoBandLabel(Number.NaN), "0", "expected NaN to clamp to zero");
  assertEqual(cargoBandLabel(999), "60+", "expected the open top band");
  assertEqual(cargoBand(2.9).label, "1 to 2", "expected counts to floor");
  assertEqual(
    cargoBandLabel(2.9, "zh"),
    "1至2",
    "expected the Chinese band to join with 至",
  );
});

test("cargo banding never returns a single positive exact count", () => {
  for (let count = 1; count <= 200; count++) {
    const band = cargoBand(count);
    const span = band.max === null ? 2 : band.max - band.min + 1;
    assert(
      span >= 2,
      `expected count ${count} in a band with at least two values, got ${band.label}`,
    );
  }
});

test("partial sight is partial for other members, exact for self and finished voyages", () => {
  assertEqual(
    captureSightFor({ isSelf: true, sameRoom: true, phase: 1 }),
    "exact",
    "expected self to see exact detail",
  );
  assertEqual(
    captureSightFor({ isSelf: false, sameRoom: true, phase: 1 }),
    "partial",
    "expected another member during an ongoing voyage to see Partial Sight",
  );
  assertEqual(
    captureSightFor({ isSelf: false, sameRoom: true, phase: "bankruptcy" }),
    "exact",
    "expected a bankrupt captain to become exact spectator detail",
  );
  assertEqual(
    captureSightFor({ isSelf: false, sameRoom: true, phase: "endgame" }),
    "exact",
    "expected a finished captain to become exact spectator detail",
  );
  assertEqual(
    captureSightFor({ isSelf: false, sameRoom: false, phase: 1 }),
    "none",
    "expected a captain outside the room to see nothing",
  );
});

suite("house rally :: shared origin majority");

test("a strict majority of at least two captains rallies around one origin", () => {
  assertEqual(houseRallyFor(["free_trader"]), null, "expected no rally alone");
  const pair = houseRallyFor(["silk_heiress", "silk_heiress"]);
  assert(pair !== null, "expected two matching captains to rally");
  assertEqual(pair?.origin, "silk_heiress", "expected the shared origin");
  assertEqual(pair?.supporters, 2, "expected two supporters");
  assertEqual(pair?.total, 2, "expected two captains");
  assertEqual(
    houseRallyFor(["smuggler", "smuggler", "pilgrim"])?.origin,
    "smuggler",
    "expected two of three captains to rally",
  );
  assertEqual(
    houseRallyFor(["smuggler", "smuggler", "smuggler", "pilgrim", "pilgrim"])
      ?.origin,
    "smuggler",
    "expected three of five captains to rally",
  );
});

test("an even split or unknown origins never form a false majority", () => {
  assertEqual(
    houseRallyFor(["pilgrim", "pilgrim", "smuggler", "smuggler"]),
    null,
    "expected an even split to have no rally",
  );
  assertEqual(
    houseRallyFor(["pilgrim", "pilgrim", null, null]),
    null,
    "expected unknown origins to count toward the room total",
  );
  assertEqual(
    houseRallyFor(["pilgrim", "pilgrim", null])?.origin,
    "pilgrim",
    "expected a strict majority even with one unknown origin",
  );
  assertEqual(
    houseRallyFor(["not_an_origin", "pilgrim"]),
    null,
    "expected invalid origins to be ignored, not treated as Free Trader",
  );
});

test("the rally bonus applies only to captains of the rally origin", () => {
  assertEqual(
    HOUSE_RALLY_RENOWN_MULTIPLIER,
    1.1,
    "expected a ten percent rally multiplier",
  );
  assertEqual(
    houseRallyBonusMultiplier("silk_heiress", "silk_heiress"),
    1.1,
    "expected matching captains to earn the bonus",
  );
  assertEqual(
    houseRallyBonusMultiplier("pilgrim", "silk_heiress"),
    1,
    "expected other origins to earn normal Renown",
  );
  assertEqual(
    houseRallyBonusMultiplier("silk_heiress", null),
    1,
    "expected no bonus without a rally",
  );
  assertEqual(
    houseRallyBonusMultiplier(null, "silk_heiress"),
    1,
    "expected an unknown origin to receive no bonus",
  );
});

test("the live rally uses the local captain origin and unknown statuses count", () => {
  assertEqual(
    houseRallyFromStatuses({
      memberIds: ["a", "b", "c"],
      myUserId: "a",
      myOrigin: "imperial_clerk",
      statuses: {
        b: { origin: "imperial_clerk" },
      },
    })?.origin,
    "imperial_clerk",
    "expected the local captain and a reported peer to form a majority",
  );
  assertEqual(
    houseRallyFromStatuses({
      memberIds: ["a", "b"],
      myUserId: "a",
      myOrigin: "imperial_clerk",
      statuses: {
        b: { origin: null },
      },
    }),
    null,
    "expected a missing peer origin to break a two captain majority",
  );
  assertEqual(
    houseRallyFor(["free_trader", "free_trader"])?.origin,
    "free_trader",
    "expected the default origin to rally when shared",
  );
});

suite("ages of the ledger :: schedule and rotation");

test("the age cycle is a pure two week UTC rotation from the fixed anchor", () => {
  const day = 24 * 60 * 60 * 1000;
  const epoch = Date.UTC(2026, 0, 5);
  assertEqual(
    currentAgeId(epoch),
    "lender",
    "expected the anchor to open the Age of the Lender",
  );
  assertEqual(
    currentAgeId(epoch + AGE_DURATION_DAYS * day),
    "trader",
    "expected the second cycle to be the Age of the Trader",
  );
  assertEqual(
    currentAgeId(epoch + AGE_DURATION_DAYS * 2 * day),
    "broker",
    "expected the third cycle to be the Age of the Broker",
  );
  assertEqual(
    currentAgeId(epoch + AGE_DURATION_DAYS * 3 * day),
    "lender",
    "expected the rotation to wrap back to the Lender",
  );
  assertEqual(
    currentAgeId(epoch - 1),
    "broker",
    "expected dates before the anchor to wrap cleanly",
  );
  assertEqual(
    currentAgeId(Number.NaN),
    "lender",
    "expected an invalid date to fall back to the anchor",
  );
});

test("days remaining counts down to the next cycle boundary", () => {
  const day = 24 * 60 * 60 * 1000;
  const epoch = Date.UTC(2026, 0, 5);
  const cycle = currentAgeCycle(epoch);
  assertEqual(
    ageDaysRemaining(cycle, epoch),
    AGE_DURATION_DAYS,
    "expected a fresh cycle to show its full length",
  );
  assertEqual(
    ageDaysRemaining(cycle, epoch + (AGE_DURATION_DAYS - 1) * day),
    1,
    "expected the last day to read one day left",
  );
  assertEqual(
    ageDaysRemaining(cycle, epoch + 20 * day),
    1,
    "expected a stale cycle to never report zero or negative days",
  );
});

suite("ages of the ledger :: the three tool emphases");

test("Age of the Lender banks bonus Renown only when a backing returns untouched", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  receiveBackingOutcome(g, 100, 0, logs, "lender");
  assertEqual(
    g.ageLenderRenown,
    10,
    "expected one Renown per ten Gold of an uncalled pledge",
  );
  assert(
    english(logs).some((l) => l.startsWith("📜 Age of the Lender: +10")),
    "expected the Age of the Lender log line",
  );
  receiveBackingOutcome(g, 100, 0, logs, "lender");
  assertEqual(
    g.ageLenderRenown,
    AGE_LENDER_RENOWN_CAP,
    "expected the voyage cap to hold across multiple backings",
  );
  const capped = english(logs).filter((l) =>
    l.includes("Age of the Lender"),
  ).length;
  assertEqual(capped, 2, "expected no log line once the cap is reached");
  receiveBackingOutcome(g, 100, 0, logs, "lender");
  assertEqual(
    english(logs).filter((l) => l.includes("Age of the Lender")).length,
    2,
    "expected further backings at the cap to stay quiet",
  );

  const called = createInitialGameState();
  receiveBackingOutcome(called, 40, 20, logs, "lender");
  assertEqual(
    called.ageLenderRenown,
    0,
    "expected a called backing to earn no Age of the Lender bonus",
  );
  const plain = createInitialGameState();
  receiveBackingOutcome(plain, 100, 0, logs);
  assertEqual(
    plain.ageLenderRenown,
    0,
    "expected omitting the age to keep the old behavior",
  );
  assertEqual(
    ageLenderRenownBonusFor(5, 0, 0),
    1,
    "expected a small uncalled pledge to earn at least one Renown",
  );
  assertEqual(
    ageLenderRenownBonusFor(100, 1, 0),
    0,
    "expected any called amount to cancel the bonus",
  );
  assertEqual(
    clampAgeLenderRenown(999),
    AGE_LENDER_RENOWN_CAP,
    "expected clamp",
  );
  assertEqual(
    clampAgeLenderRenown("nope"),
    0,
    "expected invalid values to zero",
  );
});

test("Age of the Trader grants both sides one Reputation per trade, capped at five", () => {
  const g = createInitialGameState();
  g.phase = "barter";
  const before = g.score;
  const logs: LogLine[] = [];
  for (let i = 0; i < AGE_TRADER_MAX_TRADES + 1; i++) {
    assert(
      acceptBarterOffer(g, "Hemp", 1, "Silk", 1, logs, "trader"),
      "expected the trade to succeed",
    );
  }
  assertEqual(
    g.score - before,
    AGE_TRADER_MAX_TRADES,
    "expected exactly five bonus Reputation across six trades",
  );
  assertEqual(
    g.ageTraderTrades,
    AGE_TRADER_MAX_TRADES,
    "expected the trade counter to stop at its cap",
  );
  assertEqual(
    english(logs).filter((l) => l.startsWith("📜 Age of the Trader")).length,
    AGE_TRADER_MAX_TRADES,
    "expected one bonus log line per counted trade",
  );
  const poster = createInitialGameState();
  poster.phase = "barter";
  settleBarterTrade(poster, "Hemp", 2, logs, "trader");
  assertEqual(
    poster.ageTraderTrades,
    1,
    "expected the posting side to earn its own trade credit",
  );
  const plain = createInitialGameState();
  plain.phase = "barter";
  acceptBarterOffer(plain, "Hemp", 1, "Silk", 1, logs);
  assertEqual(
    plain.ageTraderTrades,
    0,
    "expected omitting the age to keep the old behavior",
  );
  assertEqual(
    clampAgeTraderTrades(99),
    AGE_TRADER_MAX_TRADES,
    "expected clamp",
  );
  assertEqual(clampAgeTraderTrades(-1), 0, "expected negative to zero");
});

test("Age of the Broker lightens the Broker's Favor commission by a quarter", () => {
  const base = brokersFavorCommission(100);
  assert(base > 0, "expected the Broker to take a cut at base");
  assertEqual(
    brokersFavorCommissionForAge(base, null),
    base,
    "expected no discount outside the Age of the Broker",
  );
  assertEqual(
    brokersFavorCommissionForAge(base, "broker"),
    Math.floor(base * 0.75),
    "expected the Age of the Broker to take a quarter off the cut",
  );

  const order: OrderCard = {
    id: 0,
    demandPort: "Guangzhou Port",
    resources: [{ type: "Hemp", required: 1 }],
    reward: 100,
    totalItems: 1,
    isProductOrder: false,
    isBrokerFavor: true,
  };
  const a = createInitialGameState();
  a.customerCards = [order];
  const b = createInitialGameState();
  b.customerCards = [order];
  assertEqual(
    quoteOrder(a, order, "broker").commission,
    Math.floor(base * 0.75),
    "expected the quote to apply the Age of the Broker discount",
  );
  assertEqual(
    quoteOrder(a, order).commission,
    base,
    "expected the quote without an age to stay unchanged",
  );
  const logs: LogLine[] = [];
  a.phase = 2;
  b.phase = 2;
  completeOrder(a, 0, logs, "broker");
  completeOrder(b, 0, logs);
  assert(
    english(logs).some((l) =>
      l.includes("Age of the Broker: the Broker's cut is 25% lighter."),
    ),
    "expected the completion log to mention the lighter cut",
  );
  assert(
    a.money > b.money,
    "expected the captain to keep more Gold under the Age of the Broker",
  );
});

suite("captain's rival :: unordered pairs and head to head");

test("a rival pair is stored in sorted order and never pairs a captain with themselves", () => {
  const reversed = rivalryPairFor("b", "a");
  assertEqual(
    `${reversed?.userAId}:${reversed?.userBId}`,
    "a:b",
    "expected the smaller id first",
  );
  const ordered = rivalryPairFor("a", "b");
  assertEqual(
    `${ordered?.userAId}:${ordered?.userBId}`,
    "a:b",
    "expected the pair to be unordered",
  );
  assertEqual(rivalryPairFor("a", "a"), null, "expected no self rivalry");
  assertEqual(
    rivalryPairFor("", "a"),
    null,
    "expected empty ids to be ignored",
  );
});

test("meetings are recorded for every honest pair, with ties counting only as meetings", () => {
  const meetings = rivalMeetingsFor([
    { userId: "c", reputation: 50 },
    { userId: "a", reputation: 70 },
    { userId: "b", reputation: 50 },
  ]);
  assertEqual(
    meetings.length,
    3,
    "expected one row per pair of three captains",
  );
  const ab = meetings.find((m) => m.userAId === "a" && m.userBId === "b");
  assert(ab !== undefined, "expected the a and b pair");
  assertEqual(ab?.aWins, 1, "expected a to win the a and b meeting");
  assertEqual(ab?.bWins, 0, "expected b to lose the a and b meeting");
  const bc = meetings.find((m) => m.userAId === "b" && m.userBId === "c");
  assert(bc !== undefined, "expected the b and c pair");
  assertEqual(bc?.aWins, 0, "expected a tied meeting to award no win");
  assertEqual(bc?.bWins, 0, "expected a tied meeting to award no win");
  const ac = meetings.find((m) => m.userAId === "a" && m.userBId === "c");
  assertEqual(ac?.aWins, 1, "expected the higher sorted captain to win");
  assertEqual(
    rivalMeetingsFor([{ userId: "a", reputation: 100 }]).length,
    0,
    "expected no pairs from a lone finisher",
  );
});

test("forged finishers are left out of rivalry records entirely", () => {
  const meetings = rivalMeetingsFor([
    { userId: "a", reputation: 900, forged: true },
    { userId: "b", reputation: 50 },
    { userId: "c", reputation: 40 },
  ]);
  assertEqual(meetings.length, 1, "expected only the honest pair");
  assertEqual(meetings[0].userAId, "b", "expected the honest pair to survive");
  assertEqual(
    meetings.some((m) => m.userAId === "a" || m.userBId === "a"),
    false,
    "expected no row mentioning the forged captain",
  );
});

test("a row reads correctly from either captain's side, including ties", () => {
  const row = {
    userAId: "a",
    userBId: "b",
    meetings: 4,
    aWins: 2,
    bWins: 1,
  };
  const fromA = rivalStandingFor(row, "a");
  assertEqual(fromA?.meetings, 4, "expected A to see four meetings");
  assertEqual(fromA?.myWins, 2, "expected A to see two wins");
  assertEqual(fromA?.theirWins, 1, "expected A to see one loss");
  assertEqual(fromA?.ties, 1, "expected A to see one tie");
  const fromB = rivalStandingFor(row, "b");
  assertEqual(fromB?.meetings, 4, "expected B to see four meetings");
  assertEqual(fromB?.myWins, 1, "expected B to see one win");
  assertEqual(fromB?.theirWins, 2, "expected B to see two losses");
  assertEqual(fromB?.ties, 1, "expected B to see one tie");
  assertEqual(
    rivalStandingFor(row, "c"),
    null,
    "expected a captain outside the pair to see nothing",
  );
  assertEqual(
    rivalStandingFor({ ...row, meetings: 0 }, "a"),
    null,
    "expected an unused row to render nothing",
  );
  assertEqual(
    rivalStandingFor(null, "a"),
    null,
    "expected no row to render nothing",
  );
});

suite("English and Chinese reference material");

test("a page recorded as used without a sighting is visible and repaired on merge", () => {
  const key = "module:salvage_crane";
  const raw = JSON.stringify({ used: [key, "module:obsolete"] });
  assert(almanacProgress(raw).seen.has(key), "chosen page is visible");
  const merged = parseAlmanac(mergeAlmanac(raw, [], []));
  assertEqual(merged.seen.join(), key, "known page saved as seen");
  assertEqual(merged.used.join(), key, "choice retained");
});

function checkLanguages(label: string, en: string, zh: string) {
  const plain = (text: string) =>
    text.replace(/<[^>]+>|&nbsp;|&amp;/g, " ").trim();
  const english = plain(en);
  const chinese = plain(zh);
  const stray = chinese
    .replace(/Ctrl\+(?:Enter|S|R)|F1|\b[IV]{1,4}\b/g, "")
    .match(/[a-z]+/i);
  assert(!!english && !/\p{Script=Han}/u.test(english), `${label}: ${english}`);
  assert(!!chinese && !stray, `${label}: ${stray?.[0] ?? "empty"}`);
  assert(
    !/undefined|null|NaN/.test(english + chinese),
    `${label}: missing value`,
  );
}

test("guide, tips and tutorial match each voyage and stay in their selected language", () => {
  for (const difficulty of DIFFICULTY_ORDER)
    for (const mode of ["classic", "horizon"] as const)
      for (const solo of [false, true]) {
        const label = `${difficulty} ${mode} ${solo ? "solo" : "shared"}`;
        for (const text of [guideText, tipsText])
          checkLanguages(
            label,
            text(difficulty, mode, solo, "en"),
            text(difficulty, mode, solo, "zh"),
          );
        const en = tutorialSteps(difficulty, mode, solo, "en");
        const zh = tutorialSteps(difficulty, mode, solo, "zh");
        assertEqual(en.length, zh.length, label);
        en.forEach((step, i) => {
          checkLanguages(label, step.title, zh[i].title);
          checkLanguages(label, step.content, zh[i].content);
          if (solo) {
            assert(!step.content.includes("barter for"), label);
            assert(!zh[i].content.includes("靠易物"), label);
          }
        });
        for (const locale of ["en", "zh"] as const) {
          const guide = guideText(difficulty, mode, solo, locale);
          const threshold = locale === "en" ? "reaches 500" : "达到 500";
          assertEqual(guide.includes(threshold), !solo, label);
          assertEqual(
            /\n\n📣 (Word on the Docks|码头传闻)/.test(guide),
            !solo,
            label,
          );
          const chinese = locale === "zh";
          const clay = chinese
            ? "瓷土（8 至 12💰）"
            : "Porcelain Clay (8 to 12💰)";
          const jeweler = chinese
            ? "珠宝匠（每回合 24 金币）可制作珠链"
            : "Jeweler (24 Gold per round) can make Pearl String";
          assertEqual(
            guide.includes(clay),
            difficulty !== "fair_winds" || mode === "horizon",
            label,
          );
          assertEqual(
            guide.includes(jeweler),
            difficulty !== "fair_winds",
            label,
          );
          assertEqual(
            guide.includes(chinese ? "「报价给」" : '"Offer it to"'),
            !solo,
            label,
          );
          if (mode !== "horizon") continue;
          const assessment =
            (chinese ? zh : en).find((step) => step.title.startsWith("⚖️"))
              ?.content ?? "";
          assert(/Imperial Clerk.*15%|朝廷书吏.*15%/.test(assessment), label);
          assert(/Dragon King.*50 Gold|龙王.*50 金币/.test(assessment), label);
          assert(
            guide.includes(
              chinese ? "先将增减额向下取整" : "before adding or subtracting",
            ),
            label,
          );
          assert(
            guide.includes(chinese ? "每件成品售价" : "VAT per finished item"),
            label,
          );
          for (const trait of Object.values(CHART_TRAIT_INFO)) {
            const desc = locale === "en" ? trait.desc : trait.descZh;
            assert(!!desc && guide.includes(desc), `${label}: ${trait.name}`);
          }
          assert(
            guide.includes(locale === "en" ? "25 Reputation" : "25 点声望"),
            label,
          );
        }
      }
});

test("every glossary term, Almanac page and unlock level has localized copy", () => {
  for (const term of new Set([
    ...Object.keys(GLOSSARY),
    ...Object.keys(GLOSSARY_ZH),
  ])) {
    checkLanguages(term, GLOSSARY[term], GLOSSARY_ZH[term]);
  }
  for (const { key } of ALMANAC_ENTRIES) {
    const en = almanacText(key, "en");
    const zh = almanacText(key, "zh");
    checkLanguages(key, en.name, zh.name);
    checkLanguages(key, en.summary, zh.summary);
    assert(zh.name !== "未知条目", key);
  }
  assertEqual(
    ALMANAC_UNLOCK_SCHEDULE.length,
    ALMANAC_UNLOCK_SCHEDULE_ZH.length,
    "levels",
  );
  ALMANAC_UNLOCK_SCHEDULE.forEach((line, i) =>
    checkLanguages(`Renown ${i + 1}`, line, ALMANAC_UNLOCK_SCHEDULE_ZH[i]),
  );
  assertEqual(
    almanacText("module:obsolete", "zh").name,
    "未知条目",
    "old module",
  );
  assertEqual(almanacText("port:旧港", "en").name, "Unknown entry", "old port");
});

const ok = summary();
process.exit(ok ? 0 : 1);

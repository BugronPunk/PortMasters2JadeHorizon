import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";
import Database from "better-sqlite3";
import nextHeaders from "next/headers";
import { NextRequest } from "next/server";
import { suite, test, assert, assertEqual, summary } from "./e2e/harness";
import { createRng, type Rng } from "../../src/lib/game/rng";
import { ORIGINS } from "../../src/lib/game/constants";
import {
  applyCheckIn,
  checkInStatus,
  utcDayKey,
} from "../../src/lib/game/checkin";
import {
  alignFleetAssessments,
  createFleetState,
  planFleetSettlement,
  startFleetCommissions,
  withFleetVerdict,
} from "../../src/lib/game/fleet";
import {
  beginVoyage,
  finishSettlement,
  skipUpgrade,
} from "../../src/lib/game/engine/lifecycle";
import { createInitialGameState } from "../../src/lib/game/types";
import type { Role } from "../../src/lib/admin/rules";
import type { VoyageStanding } from "../../src/lib/realtimeTypes";

const folder = mkdtempSync(join(tmpdir(), "pm2-records-"));
const file = join(folder, "records.db");
const migrations = join(import.meta.dirname, "../../prisma/migrations");
{
  const raw = new Database(file);
  for (const name of readdirSync(migrations).sort())
    if (!name.endsWith(".toml"))
      raw.exec(readFileSync(join(migrations, name, "migration.sql"), "utf8"));
  raw.close();
}
// Read by src/lib/db.ts as it loads, so everything that touches it is
// imported only after this line.
process.env.DATABASE_URL = `file:${file}`;

const pick = <T>(rng: Rng, xs: readonly T[]) =>
  xs[Math.floor(rng() * xs.length)];
const int = (rng: Rng, lo: number, hi: number) =>
  lo + Math.floor(rng() * (hi - lo + 1));

const TIERS = ["fair_winds", "open_waters", "monsoon"] as const;
const ROUNDS = { fair_winds: 8, open_waters: 12, monsoon: 16 };
// The tier's Renown multiplier, in hundredths.
const WATERS = { fair_winds: 100, open_waters: 125, monsoon: 160 };
const VOYAGES = 260;

type Book = {
  xp: number;
  level: number;
  voyages: number;
  crowns: number;
  best: number;
  solvent: number;
  merits: Set<string>;
  tiers: Record<
    string,
    { crowns: number; best: number; seal: number; ensign: number }
  >;
  records: number;
};

// Each level asks 100 XP more than the one before it.
function levelAt(xp: number): number {
  let level = 1;
  let left = xp;
  while (left >= 100 * level) left -= 100 * level++;
  return level;
}

async function main() {
  const { db } = await import("../../src/lib/db");
  const { createRealtimeShared } =
    await import("../../src/server/realtime/context");
  const { maybeConcludeVoyage } =
    await import("../../src/server/realtime/conclusion");
  const staff = await import("../../src/lib/admin/actions");

  type Emitted = { event: string; payload: Record<string, unknown> };
  let emitted: Emitted[] = [];
  const io = {
    to: () => ({
      emit: (event: string, payload: Record<string, unknown>) =>
        emitted.push({ event, payload }),
    }),
  };
  const shared = createRealtimeShared(io as never);

  process.env.FLEET_ENABLED = "1";
  suite("a voyage's end, as the server writes it down");

  const crew = await Promise.all(
    Array.from({ length: 9 }, (_, i) =>
      db.user.create({
        data: {
          username: `captain_${i}`,
          displayName: `Captain ${i}`,
          passwordHash: "x",
        },
      }),
    ),
  );
  const books = new Map<string, Book>(
    crew.map((c) => [
      c.id,
      {
        xp: 0,
        level: 1,
        voyages: 0,
        crowns: 0,
        best: 0,
        solvent: 0,
        merits: new Set(),
        tiers: {},
        records: 0,
      },
    ]),
  );
  const rivals = new Map<string, { n: number; a: number; b: number }>();
  const seen: Record<string, number> = {};
  const count = (key: string) => (seen[key] = (seen[key] ?? 0) + 1);

  await test(`${VOYAGES} random harbors pay every captain exactly once, exactly as described`, async () => {
    for (let n = 0; n < VOYAGES; n++) {
      const rng = createRng(`records:${n}`);
      const tier = pick(rng, TIERS);
      const horizon = rng() < 0.75;
      const solo = rng() < 0.2;
      const daily = horizon && solo && rng() < 0.4;
      const seal = !daily && rng() < 0.6 ? int(rng, 1, 8) : 0;
      const size = solo ? 1 : int(rng, 2, 5);
      const captains = [...crew].sort(() => rng() - 0.5).slice(0, size);
      const sailsAsFleet = horizon && !solo && size <= 4 && rng() < 0.5;
      const ensign = sailsAsFleet ? int(rng, 0, 8) : 0;
      const triumph = sailsAsFleet && rng() < 0.4;
      // Two origins at most, so that a House Rally is common.
      const houses = [pick(rng, ORIGINS).id, pick(rng, ORIGINS).id];
      const dayKey = daily ? `2026-day-${n}` : null;

      const finish = captains.map((c) => ({
        id: c.id,
        reputation: rng() < 0.1 ? int(rng, -60, 0) : int(rng, 0, 420),
        gold: rng() < 0.1 ? int(rng, -20, 0) : int(rng, 0, 900),
        outcome: pick(rng, [
          "completed",
          "completed",
          "completed",
          "bankrupt",
          "defaulted",
          "impounded",
        ] as const),
        origin: horizon ? pick(rng, houses) : null,
        lender: rng() < 0.3 ? int(rng, 1, 30) : 0,
        // A save the integrity guard marked earlier, or an impossible finish.
        marked: rng() < 0.04,
        absurd: rng() < 0.04,
        legs: int(rng, 0, 3),
      }));
      for (const f of finish) if (f.absurd) f.reputation = 90_000_000;

      const room = await db.room.create({
        data: {
          code: `R${n}`,
          name: `Harbor ${n}`,
          hostId: captains[0].id,
          started: true,
          difficulty: tier,
          mode: horizon ? "horizon" : "classic",
          solo,
          sharedChart: sailsAsFleet,
          seal,
          dailyKey: dayKey,
          members: { create: captains.map((c) => ({ userId: c.id })) },
          gameStates: {
            create: finish.map((f) => ({
              userId: f.id,
              integritySeverity: f.marked ? "impossible" : null,
              data: JSON.stringify({
                origin: f.origin ?? undefined,
                ageLenderRenown: f.lender,
                currentRound: ROUNDS[tier],
                maxRounds: ROUNDS[tier],
                assessments: Array.from({ length: f.legs }, () => ({
                  result: "passed",
                })),
              }),
            })),
          },
        },
      });
      if (dayKey)
        await db.dailyResult.create({
          data: {
            userId: finish[0].id,
            dayKey,
            difficulty: tier,
            origin: finish[0].origin ?? "",
          },
        });
      const top = finish[int(rng, 0, size - 1)].id;
      if (sailsAsFleet) {
        const made = createFleetState(
          tier,
          captains.map((c) => ({ userId: c.id, name: c.displayName })),
          { [captains[0].id]: "warship" },
          ensign,
        );
        assert(made.ok, "the fleet forms");
        startFleetCommissions(made.value, `records:${n}`, 0);
        const commission = made.value.commissions[0];
        commission.deliveries[captains[1].id] = {
          [commission.items[0].item]: 1,
        };
        commission.expired = true;
        made.value.lordWards = [captains[0].id];
        const contributor = made.value.captains.find((c) => c.userId === top)!;
        contributor.deposited = 50;
        contributor.lifeline = true;
        made.value.outcome = triumph ? "triumph" : "impounded";
        await db.fleetVoyage.create({
          data: {
            roomId: room.id,
            voyageEpoch: 0,
            state: JSON.stringify(made.value),
          },
        });
      }

      const statuses = new Map([
        [
          room.id,
          new Map(
            finish.map((f) => [
              f.id,
              {
                userId: f.id,
                user: crew.find((c) => c.id === f.id)!,
                phase: f.outcome === "bankrupt" ? "bankruptcy" : "endgame",
                reputation: f.reputation,
                gold: f.gold,
                outcome: f.outcome,
              },
            ]),
          ),
        ],
      ]);
      emitted = [];
      const concluded = new Set<string>();
      const conclude = () =>
        maybeConcludeVoyage(
          shared,
          room.id,
          statuses as never,
          new Map(),
          concluded,
        );
      // Every captain's last status asks for the conclusion at once, and a
      // server that restarts asks again with nothing remembered.
      await Promise.all([conclude(), conclude(), conclude()]);
      concluded.clear();
      await conclude();

      // The rules' own reading.
      const forged = (f: (typeof finish)[number]) => f.marked || f.absurd;
      const honest = finish.filter(
        (f) => !forged(f) && f.outcome === "completed",
      );
      const best = Math.max(...honest.map((f) => f.reputation));
      const crowned =
        solo || !honest.length
          ? null
          : honest.find((f) => f.reputation === best)!.id;
      const house =
        horizon && !solo
          ? houses.find(
              (h) => finish.filter((f) => f.origin === h).length * 2 > size,
            )
          : undefined;

      const told = emitted.filter((e) => e.event === "room:voyage_complete");
      assertEqual(told.length, 1, `case ${n}: concluded once`);
      const standings = told[0].payload.standings as VoyageStanding[];
      const saved = await db.room.findUniqueOrThrow({
        where: { id: room.id },
        select: { finalStandings: true },
      });
      assertEqual(
        saved.finalStandings,
        JSON.stringify(standings),
        `case ${n}: replayed awards`,
      );
      assertEqual(
        told[0].payload.winnerId as string | null,
        crowned,
        `case ${n}: the crown`,
      );

      for (const f of finish) {
        const label = `case ${n}, ${tier}, ${horizon ? "horizon" : "classic"}, seal ${seal}, ensign ${ensign}`;
        const book = books.get(f.id)!;
        const standing = standings.find((s) => s.userId === f.id)!;
        const bad = forged(f);
        const rallied = !!house && f.origin === house;
        const won = crowned === f.id;

        const points = Math.max(0, f.reputation + (triumph ? 25 : 0));
        const hundredThousandths =
          points *
          WATERS[tier] *
          (10 + (horizon ? seal : 0)) *
          (10 + ensign) *
          (rallied ? 11 : 10);
        const gained = bad
          ? 0
          : Math.floor((hundredThousandths + 50000) / 100000) +
            Math.min(15, f.lender);
        const before = book.level;
        book.xp += gained;
        book.level = levelAt(book.xp);
        if (bad) count("forged");
        else {
          book.voyages += 1;
          book.records += 1;
          book.best = Math.max(book.best, f.reputation);
          book.solvent = f.outcome === "completed" ? book.solvent + 1 : 0;
          if (won) book.crowns += 1;
          const key = horizon ? `horizon:${tier}` : tier;
          const t = (book.tiers[key] ??= {
            crowns: 0,
            best: 0,
            seal: 0,
            ensign: 0,
          });
          if (won) t.crowns += 1;
          t.best = Math.max(t.best, f.reputation);
          if (horizon && !sailsAsFleet && f.outcome === "completed")
            t.seal = Math.max(t.seal, seal);
          if (triumph) t.ensign = Math.max(t.ensign, ensign);
        }
        const solvent = f.outcome === "completed";
        const earned: Record<string, boolean> = {
          first_voyage: book.voyages >= 1,
          first_crown: book.crowns >= 1,
          king_of_silk_road: f.reputation >= 300,
          renown_legend: book.level >= 21,
          iron_hull: book.solvent >= 3,
          century_club: book.voyages >= 10,
          open_water_captain: tier === "open_waters" && solvent,
          storm_sovereign: tier === "monsoon" && won,
          eye_of_the_storm:
            tier === "monsoon" && solvent && f.reputation >= 200,
          one_boat: triumph,
          pillar_of_the_coffers: sailsAsFleet && f.id === top,
          four_seas_trader: sailsAsFleet && f.id === captains[1].id,
          red_sails_struck: sailsAsFleet && f.id === captains[0].id,
          lifeline: sailsAsFleet && f.id === top,
        };
        const fresh = bad
          ? []
          : Object.keys(earned).filter(
              (id) => earned[id] && !book.merits.has(id),
            );
        for (const id of fresh) book.merits.add(id);

        assertEqual(standing.xpGained, gained, `${label}: Renown gained`);
        assertEqual(
          standing.fleetTriumphBonus ?? 0,
          triumph && !bad ? 25 : 0,
          `${label}: Triumph bonus`,
        );
        assertEqual(
          standing.fleetEnsignPercent ?? 0,
          bad ? 0 : ensign * 10,
          `${label}: Ensign bonus`,
        );
        assertEqual(
          standing.ageRenownBonus ?? 0,
          bad ? 0 : Math.min(15, f.lender),
          `${label}: Age bonus`,
        );
        assertEqual(standing.renownLevel, book.level, `${label}: level`);
        assertEqual(standing.leveledUp, book.level > before, `${label}: rise`);
        assertEqual(
          standing.brokersFavorUnlocked,
          before < 5 && book.level >= 5,
          `${label}: Broker's Favor`,
        );
        assertEqual(standing.crowned, won, `${label}: crowned`);
        assertEqual(standing.bankrupt, !solvent, `${label}: solvent`);
        assertEqual(
          !!standing.houseRally,
          rallied && !bad,
          `${label}: House Rally shown`,
        );
        assertEqual(
          [...standing.newMerits].sort().join(),
          fresh.sort().join(),
          `${label}: merits`,
        );

        const row = await db.captainLegacy.findUniqueOrThrow({
          where: { userId: f.id },
        });
        assertEqual(row.renownXP, book.xp, `${label}: XP kept`);
        assertEqual(row.renownLevel, book.level, `${label}: level kept`);
        assertEqual(row.voyagesCompleted, book.voyages, `${label}: voyages`);
        assertEqual(row.seaMasterCrowns, book.crowns, `${label}: crowns`);
        assertEqual(row.bestScore, book.best, `${label}: best`);
        assertEqual(
          row.consecutiveSolventVoyages,
          book.solvent,
          `${label}: solvent run`,
        );
        const kept = JSON.parse(row.statsByDifficulty);
        for (const [key, t] of Object.entries(book.tiers)) {
          assertEqual(kept[key].crowns, t.crowns, `${label}: ${key} crowns`);
          assertEqual(kept[key].bestScore, t.best, `${label}: ${key} best`);
          assertEqual(kept[key].highestSeal, t.seal, `${label}: ${key} Seal`);
          assertEqual(
            kept[key].highestFleetEnsign,
            t.ensign,
            `${label}: ${key} Ensign`,
          );
        }
        const merits = await db.captainMerit.findMany({
          where: { userId: f.id },
        });
        assertEqual(
          merits
            .map((m) => m.meritId)
            .sort()
            .join(),
          [...book.merits].sort().join(),
          `${label}: merits kept`,
        );
        assertEqual(
          await db.voyageRecord.count({ where: { userId: f.id } }),
          Math.min(50, book.records),
          `${label}: the last fifty voyages`,
        );
        const record = await db.voyageRecord.findFirst({
          where: { userId: f.id, roomId: room.id },
        });
        if (bad) assertEqual(record, null, `${label}: disqualified record`);
        else {
          assertEqual(record?.outcome, f.outcome, `${label}: ending`);
          assertEqual(
            record?.seal,
            horizon ? seal : 0,
            `${label}: recorded Seal`,
          );
          assertEqual(record?.origin, f.origin, `${label}: recorded Origin`);
          assertEqual(
            record?.reputation,
            f.reputation,
            `${label}: recorded Reputation`,
          );
          assertEqual(record?.gold, f.gold, `${label}: recorded Gold`);
          assertEqual(record?.legsCleared, f.legs, `${label}: recorded legs`);
        }
        if (dayKey) {
          const day = await db.dailyResult.findFirstOrThrow({
            where: { userId: f.id, dayKey },
          });
          assertEqual(day.completed, true, `${label}: the Daily is closed`);
          assertEqual(
            day.reputation,
            bad ? 0 : f.reputation,
            `${label}: the Daily's Reputation`,
          );
          count("daily");
        }
        if (rallied && !bad) count("rally");
        if (!bad) count(f.outcome);
        if (book.level > before + 1) count("multiple levels");
        if (gained && f.lender > 15) count("lender capped");
      }
      if (crowned) count("crown");
      if (triumph) count("triumph");

      const met = finish.filter((f) => !forged(f));
      for (const a of met)
        for (const b of met) {
          if (a.id >= b.id) continue;
          const key = `${a.id} ${b.id}`;
          const r = rivals.get(key) ?? { n: 0, a: 0, b: 0 };
          r.n += 1;
          if (a.reputation > b.reputation) r.a += 1;
          if (b.reputation > a.reputation) r.b += 1;
          rivals.set(key, r);
        }
    }
  });

  await test("the seeded harbors reached every ending, all 14 merits and multi-level payouts", () => {
    const merits = new Set([...books.values()].flatMap((b) => [...b.merits]));
    assertEqual(merits.size, 14, "all merits actually earned");
    console.log("  Recorded outcomes and bonuses", seen);
    for (const key of [
      "forged",
      "crown",
      "triumph",
      "rally",
      "daily",
      "lender capped",
      "completed",
      "defaulted",
      "bankrupt",
      "impounded",
      "multiple levels",
    ])
      assert((seen[key] ?? 0) >= 5, `${key} came up ${seen[key] ?? 0} times`);
  });

  await test("every pair of captains keeps one true head to head", async () => {
    const rows = await db.captainRival.findMany();
    assertEqual(rows.length, rivals.size, "one row a pair");
    for (const row of rows) {
      const want = rivals.get(`${row.userAId} ${row.userBId}`);
      assertEqual(
        `${row.meetings}/${row.aWins}/${row.bWins}`,
        `${want?.n}/${want?.a}/${want?.b}`,
        "meetings and wins",
      );
    }
  });

  await test("the Emperor's commendation and Fleet Triumph reach different totals", async () => {
    const captains = crew.slice(0, 2);
    const room = await db.room.create({
      data: {
        code: "WON",
        name: "A shared triumph",
        hostId: captains[0].id,
        started: true,
        mode: "horizon",
        difficulty: "open_waters",
        sharedChart: true,
        seal: 1,
        members: { create: captains.map(({ id }) => ({ userId: id })) },
      },
    });
    const made = createFleetState(
      "open_waters",
      captains.map(({ id, displayName }) => ({
        userId: id,
        name: displayName,
      })),
      {},
      1,
    );
    assert(made.ok, "fleet formed");
    const fleet = made.value;
    fleet.leg = 3;
    fleet.treasury = 1000;
    const saves = new Map(
      captains.map(({ id }) => {
        const game = createInitialGameState(0, 1, 0, "open_waters", {
          mode: "horizon",
          seal: 1,
          origin: "free_trader",
        });
        beginVoyage(game, { seedBase: id }, []);
        alignFleetAssessments(game, room.id);
        game.phase = 3;
        game.score = 90;
        game.currentRound = 12;
        return [id, game] as const;
      }),
    );
    const settlement = planFleetSettlement(fleet, 12, saves, new Map());
    assertEqual(settlement?.verdict.outcome, "triumph", "last Tribute paid");
    await db.fleetVoyage.create({
      data: { roomId: room.id, voyageEpoch: 0, state: JSON.stringify(fleet) },
    });
    const statuses = new Map();
    for (const user of captains) {
      const game = saves.get(user.id)!;
      withFleetVerdict(
        finishSettlement,
        settlement!.verdict,
        user.id,
      )(game, []);
      skipUpgrade(game, []);
      assertEqual(game.outcome, "completed", "voyage ends");
      assertEqual(game.score, 115, "commendation adds 25 to the score");
      await db.gameState.create({
        data: { userId: user.id, roomId: room.id, data: JSON.stringify(game) },
      });
      statuses.set(user.id, {
        user,
        phase: game.phase,
        reputation: game.score,
        gold: game.money,
        outcome: game.outcome,
      });
    }
    await maybeConcludeVoyage(
      shared,
      room.id,
      new Map([[room.id, statuses]]),
      new Map(),
      new Set(),
    );
    const saved = await db.room.findUniqueOrThrow({ where: { id: room.id } });
    const standings = JSON.parse(saved.finalStandings!) as VoyageStanding[];
    assertEqual(standings.length, 2, "the whole fleet");
    for (const standing of standings) {
      assertEqual(
        standing.reputation,
        115,
        "Triumph does not inflate the ranking",
      );
      // (115 + 25) × 1.25 tier × 1.1 Seal × 1.1 Ensign × 1.1 Rally = 232.925
      assertEqual(standing.xpGained, 233, "both rewards, one rounding");
      assertEqual(
        standing.fleetTriumphBonus,
        25,
        "Triumph explained on replay",
      );
      assertEqual(
        standing.fleetEnsignPercent,
        10,
        "Ensign explained on replay",
      );
    }
  });

  await test("a stored Fleet row never alters rewards outside a live Fleet harbor", async () => {
    const captains = crew.slice(0, 2);
    const made = createFleetState(
      "fair_winds",
      captains.map(({ id, displayName }) => ({
        userId: id,
        name: displayName,
      })),
      {},
      8,
    );
    assert(made.ok, "fleet fixture");
    made.value.outcome = "triumph";
    for (const kind of ["disabled", "private chart", "solo", "classic"]) {
      const seated = kind === "solo" ? captains.slice(0, 1) : captains;
      const room = await db.room.create({
        data: {
          code: `OFF-${kind}`,
          name: kind,
          hostId: seated[0].id,
          started: true,
          mode: kind === "classic" ? "classic" : "horizon",
          difficulty: "fair_winds",
          solo: kind === "solo",
          sharedChart: kind !== "private chart",
          members: { create: seated.map(({ id }) => ({ userId: id })) },
        },
      });
      await db.fleetVoyage.create({
        data: {
          roomId: room.id,
          voyageEpoch: 0,
          state: JSON.stringify(made.value),
        },
      });
      const statuses = new Map(
        seated.map((user) => [
          user.id,
          {
            user,
            phase: "endgame",
            reputation: 100,
            gold: 5,
            outcome: "completed",
          },
        ]),
      );
      try {
        process.env.FLEET_ENABLED = kind === "disabled" ? "0" : "1";
        await maybeConcludeVoyage(
          shared,
          room.id,
          new Map([[room.id, statuses]]) as never,
          new Map(),
          new Set(),
        );
      } finally {
        process.env.FLEET_ENABLED = "1";
      }
      const saved = await db.room.findUniqueOrThrow({ where: { id: room.id } });
      const standings = JSON.parse(saved.finalStandings!) as VoyageStanding[];
      assertEqual(standings.length, seated.length, kind);
      for (const standing of standings)
        assertEqual(standing.xpGained, 100, `${kind} ignores stale bonuses`);
    }
  });

  await test("a full Daily board keeps the captain alongside all 200 former crewmates", async () => {
    // Fifty voyages with four different peers apiece fill the mate list.
    // The captain posted last but cleared more legs than any of them.
    const mates = Array.from({ length: 200 }, (_, i) => `mate_${i}`);
    const userId = "top_captain";
    const dayKey = "2025-12-31";
    const rooms = Array.from({ length: 50 }, (_, i) => `crew_${i}`);
    const waters = { mode: "horizon", difficulty: "open_waters" };
    await db.user.createMany({
      data: [...mates, userId].map((id) => ({
        id,
        username: id,
        displayName: id,
        passwordHash: "x",
      })),
    });
    await db.voyageRecord.createMany({
      data: [
        ...rooms.map((roomId) => ({ userId, roomId, ...waters })),
        ...mates.map((id, i) => ({
          userId: id,
          roomId: rooms[Math.floor(i / 4)],
          ...waters,
        })),
      ],
    });
    await db.room.create({
      data: {
        name: "The Daily",
        code: "DAY201",
        hostId: userId,
        ...waters,
        solo: true,
        dailyKey: dayKey,
        members: { create: [{ userId }] },
      },
    });
    await db.dailyResult.createMany({
      data: [...mates, userId].map((id) => ({
        userId: id,
        dayKey,
        difficulty: waters.difficulty,
        origin: "free_trader",
        completed: true,
        legsCleared: id === userId ? 3 : 2,
      })),
    });
    const { createSession } = await import("../../src/lib/auth");
    const { token } = await createSession(userId);
    const cookies = mock.method(nextHeaders, "cookies", async () => ({
      get: () => ({ value: token }),
    }));
    try {
      const { GET } = await import("../../src/app/api/daily/route");
      const response = await GET(
        new NextRequest(`http://localhost/api/daily?dayKey=${dayKey}`),
      );
      const { board } = await response.json();
      assertEqual(board.length, 201, "the captain and all crewmates");
      assertEqual(board[0].isMe, true, "the captain has the highest rank");
    } finally {
      cookies.mock.restore();
    }
  });

  await test("a check-in from before midnight cannot reopen a claimed UTC date", () => {
    const before = utcDayKey(new Date("2026-12-31T23:59:59.999Z"));
    const after = utcDayKey(new Date("2027-01-01T00:00:00.000Z"));
    const state = { checkInCount: 5, lastCheckInDate: "2026-12-30" };
    const yesterday = applyCheckIn(state, before)!;
    const today = applyCheckIn(yesterday.next, after)!;
    assertEqual(yesterday.xp, 80, "day six");
    assertEqual(today.xp, 150, "day seven");
    assertEqual(today.next.checkInCount, 0, "cycle wrapped");
    assertEqual(
      checkInStatus(today.next, before).canClaimToday,
      false,
      "stale day",
    );
    assertEqual(applyCheckIn(today.next, before), null, "delayed duplicate");
    assertEqual(applyCheckIn(today.next, after), null, "today stays claimed");
  });

  await test("a check-in reaching Renown 21 awards Silk Road Sovereign once", async () => {
    const user = await db.user.create({
      data: {
        username: "sovereign",
        displayName: "Sovereign",
        passwordHash: "x",
      },
    });
    const userId = user.id;
    await db.captainLegacy.create({
      data: { userId, renownXP: 20_980, renownLevel: 20 },
    });
    const { createSession } = await import("../../src/lib/auth");
    const { token } = await createSession(userId);
    // Supply the request cookie for this disposable captain. The route
    // itself resolves the session and writes to the migrated test database.
    const cookies = mock.method(nextHeaders, "cookies", async () => ({
      get: () => ({ value: token }),
    }));
    try {
      const { POST } = await import("../../src/app/api/checkin/route");
      const results = await Promise.all(
        [POST(), POST()].map(async (r) => (await r).json()),
      );
      assertEqual(results.filter((r) => r.claimed).length, 1, "one claim");
      for (const r of results) {
        assertEqual(r.legacy.renownXP, 21_000, "exact threshold");
        assertEqual(r.legacy.renownLevel, 21, "new level");
        assertEqual(r.legacy.meritIds.join(), "renown_legend", "instant merit");
      }
      const awards = await db.captainMerit.findMany({ where: { userId } });
      assertEqual(
        awards.map((m) => m.meritId).join(),
        "renown_legend",
        "durable merit",
      );
    } finally {
      cookies.mock.restore();
    }
  });

  await test("rewards that land in the same instant are both kept", async () => {
    // A check in and a voyage's end each read the total, then write it.
    const { id } = crew[0];
    const { renownXP } = await db.captainLegacy.findUniqueOrThrow({
      where: { userId: id },
    });
    await Promise.all(
      Array.from({ length: 40 }, () =>
        db.$transaction(async (tx) => {
          const row = await tx.captainLegacy.findUniqueOrThrow({
            where: { userId: id },
          });
          await tx.captainLegacy.update({
            where: { userId: id },
            data: { renownXP: row.renownXP + 1 },
          });
        }),
      ),
    );
    const after = await db.captainLegacy.findUniqueOrThrow({
      where: { userId: id },
    });
    assertEqual(after.renownXP, renownXP + 40, "nothing was overwritten");
  });

  await test("a missed 75 Gold debit leaves just 25 of 100 available to lend", async () => {
    const { createLoan } = await import("../../src/server/realtime/loans");
    const { createPhaseSync } =
      await import("../../src/server/realtime/phases");
    const { createSession } = await import("../../src/lib/auth");
    const { PUT } = await import("../../src/app/api/game/state/route");
    const { grantLoan, receiveLoan } =
      await import("../../src/lib/game/engine/aid");
    const captains = crew.slice(0, 3);
    const [lender, first, second] = captains;
    const game = createInitialGameState();
    game.phase = 3;
    game.money = 100;
    const room = await db.room.create({
      data: {
        code: "DUES",
        name: "Delayed debits",
        hostId: lender.id,
        started: true,
        currentPhase: "3",
        members: { create: captains.map(({ id }) => ({ userId: id })) },
        gameStates: {
          create: captains.map(({ id }) => ({
            userId: id,
            data: JSON.stringify(game),
          })),
        },
      },
    });
    const where = { roomId: room.id };
    const lend = (borrower: typeof first, amount: number) =>
      createLoan(
        shared,
        room.id,
        {
          requestId: `dues-${borrower.id}-${amount}`,
          helperId: lender.id,
          helperName: lender.displayName,
          borrowerId: borrower.id,
          borrowerName: borrower.displayName,
          amount,
          round: 1,
        },
        () => true,
      );
    assert(await lend(first, 75), "the original aid is affordable");
    const overcommitted = await lend(second, 75);
    const sync = createPhaseSync(shared, new Map());
    const cp = await sync.getCheckpoint(room.id);
    for (const c of captains) cp.readyUserIds.add(c.id);
    emitted = [];
    await sync.maybeAdvance(room.id, cp);
    const advances = () =>
      emitted.filter((e) => e.event === "phase:advance").length;
    assertEqual(
      [overcommitted, advances()].join(),
      "false,0",
      "no unfunded loan or early settlement",
    );
    assert(
      await lend(second, 25),
      "exactly the uncommitted balance can be spent",
    );
    assertEqual(await db.loan.count({ where }), 2, "only funded loans persist");
    const save = async (userId: string, data: typeof game) => {
      const { token } = await createSession(userId);
      const cookies = mock.method(nextHeaders, "cookies", async () => ({
        get: () => ({ value: token }),
      }));
      try {
        const result = await PUT(
          new NextRequest("http://localhost/api/game/state", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...where,
              data: { ...data, saveRevision: 1 },
            }),
          }),
        );
        return result.status;
      } finally {
        cookies.mock.restore();
      }
    };
    // A second tab may have spent Gold before learning about either loan.
    // Even one missing Gold would now prevent the last receipt from applying.
    assertEqual(
      await save(lender.id, { ...game, money: 99 }),
      409,
      "committed Gold remains reserved",
    );
    const balances: number[] = [];
    for (const c of captains) {
      const userId_roomId = { ...where, userId: c.id };
      const seat = await db.roomMember.findUniqueOrThrow({
        where: { userId_roomId },
      });
      const saved = structuredClone(game);
      for (const { payload: grant } of JSON.parse(seat.pendingPayments!)) {
        const loan = { ...grant, id: grant.requestId };
        if (c === lender) grantLoan(saved, loan, []);
        else
          receiveLoan(
            saved,
            { ...loan, fromUserId: lender.id, fromName: lender.displayName },
            [],
          );
      }
      balances.push(saved.money);
      assertEqual(
        await save(c.id, saved),
        200,
        "the receipts release their reserved amounts",
      );
      await sync.maybeAdvance(room.id, cp);
      assertEqual(
        advances(),
        c === second ? 1 : 0,
        "wait for each recipient's save",
      );
    }
    assertEqual(balances.join(), "0,175,125", "all 300 Gold accounted for");
    await db.room.delete({ where: { id: room.id } });
  });

  await test("a fifth-order win on the last heartbeat reaches the saved standings once", async () => {
    const { syncHarborMilestones } =
      await import("../../src/server/realtime/harbor");
    const { claimWordOnTheDocksReward } =
      await import("../../src/lib/game/engine/orders");
    const [winner, mate] = crew;
    const game = createInitialGameState();
    game.currentRound = 8;
    game.phase = "endgame";
    game.outcome = "completed";
    game.gameOver = true;
    game.saveRevision = 99;
    game.money = 50;
    game.score = 120;
    game.totalOrdersCompleted = 5;
    game._pendingDocksClaim = { total: 5 };
    const room = await db.room.create({
      data: {
        code: "DOCKS",
        name: "Late award",
        hostId: winner.id,
        started: true,
        currentRound: 8,
        currentPhase: "4",
        mode: "classic",
        members: { create: [winner, mate].map(({ id }) => ({ userId: id })) },
        gameStates: {
          create: [winner, mate].map(({ id }) => ({
            userId: id,
            data: JSON.stringify(game),
          })),
        },
      },
    });
    const where = { roomId: room.id };
    const status = (user: typeof winner) => ({
      user,
      phase: game.phase,
      reputation: 120,
      gold: game.money,
      saveRevision: game.saveRevision,
      outcome: game.outcome,
    });
    const captains = new Map(
      [winner, mate].map((user) => [user.id, status(user)]),
    );
    const concluded = new Set<string>();
    const conclude = () =>
      maybeConcludeVoyage(
        shared,
        room.id,
        new Map([[room.id, captains]]) as never,
        new Map(),
        concluded,
      );
    const socket = {
      ...where,
      user: winner,
      userId: winner.id,
      authed: true,
      supportsPayments: true,
    };
    await syncHarborMilestones(
      shared,
      io.to() as never,
      socket,
      room,
      {
        pendingDocksClaim: 5,
        docksRewardClaimed: false,
      },
      240,
    );
    const saved = () => db.room.findUniqueOrThrow({ where: { id: room.id } });
    assertEqual((await saved()).docksWinnerId, winner.id, "winner fixed");
    await conclude();
    assertEqual(
      await db.voyageRecord.count({ where }),
      0,
      "still waiting for the 25 Gold",
    );
    game._pendingDocksClaim = undefined;
    claimWordOnTheDocksReward(game, []);
    claimWordOnTheDocksReward(game, []);
    game.saveRevision++;
    await db.gameState.updateMany({
      where: { ...where, userId: winner.id },
      data: { data: JSON.stringify(game) },
    });
    await conclude();
    assertEqual(
      (await saved()).finalStandings,
      null,
      "the old heartbeat still shows 50",
    );
    captains.set(winner.id, status(winner));
    await conclude();
    await conclude();
    const standings = JSON.parse(
      (await saved()).finalStandings!,
    ) as VoyageStanding[];
    const records = await db.voyageRecord.findMany({ where });
    assertEqual(records.length, 2, "one record per captain");
    for (const rows of [standings, records]) {
      assertEqual(
        rows.find((r) => r.userId === winner.id)?.gold,
        75,
        "paid once",
      );
      assertEqual(
        rows.find((r) => r.userId === mate.id)?.gold,
        50,
        "a losing claim does not block the ending",
      );
    }
  });

  await test("a newer revision cannot reopen a paid Daily or erase a Docks receipt", async () => {
    const userId = crew[0].id;
    const { createSession } = await import("../../src/lib/auth");
    const { token } = await createSession(userId);
    const cookies = mock.method(nextHeaders, "cookies", async () => ({
      get: () => ({ value: token }),
    }));
    try {
      const { PUT } = await import("../../src/app/api/game/state/route");
      for (const daily of [true, false]) {
        const paid = {
          currentRound: 3,
          phase: "endgame",
          gameOver: true,
          money: 75,
          saveRevision: 9,
          docksRewardClaimed: !daily,
        };
        const room = await db.room.create({
          data: {
            code: daily ? "DAILY9" : "DOCKS9",
            name: "Paid",
            hostId: userId,
            started: true,
            solo: daily,
            currentRound: 3,
            currentPhase: daily ? "concluded" : "4",
            dailyKey: daily ? "2026-12-20" : null,
            mode: daily ? "horizon" : "classic",
            members: { create: { userId } },
            gameStates: { create: { userId, data: JSON.stringify(paid) } },
          },
        });
        const put = async (changes: Partial<typeof paid>) =>
          (
            await PUT(
              new NextRequest("http://localhost/api/game/state", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  roomId: room.id,
                  data: { ...paid, saveRevision: 10, ...changes },
                }),
              }),
            )
          ).status;
        assertEqual(
          await put(
            daily
              ? { phase: "3", gameOver: false }
              : { docksRewardClaimed: false, money: 50 },
          ),
          409,
          daily ? "Daily stays closed" : "winner retains receipt",
        );
        const saved = await db.gameState.findFirstOrThrow({
          where: { roomId: room.id },
        });
        assertEqual(
          saved.data,
          JSON.stringify(paid),
          "rejection preserves the ending",
        );
        assertEqual(await put({}), 200, "a new terminal save remains possible");
      }
    } finally {
      cookies.mock.restore();
    }
  });

  await test("an interrupted conclusion can be retried without paying anyone twice", async () => {
    const pair = await Promise.all(
      ["A", "B"].map((name) =>
        db.user.create({
          data: {
            username: `retry_${name}`,
            displayName: name,
            passwordHash: "x",
          },
        }),
      ),
    );
    const room = await db.room.create({
      data: {
        code: "RETRY",
        name: "Interrupted voyage",
        hostId: pair[0].id,
        started: true,
        difficulty: "fair_winds",
        members: { create: pair.map(({ id }) => ({ userId: id })) },
      },
    });
    const statuses = new Map([
      [
        room.id,
        new Map(
          pair.map((user) => [
            user.id,
            {
              user,
              phase: "endgame",
              reputation: 100,
              gold: 5,
              outcome: "completed",
            },
          ]),
        ),
      ],
    ]);
    const conclude = () =>
      maybeConcludeVoyage(
        shared,
        room.id,
        statuses as never,
        new Map(),
        new Set(),
      );
    emitted = [];
    // Inject an interruption on the second captain, regardless of seat order.
    const raw = new Database(file);
    try {
      raw.exec(`CREATE TRIGGER interrupt BEFORE INSERT ON VoyageRecord
        WHEN EXISTS (SELECT 1 FROM VoyageRecord WHERE roomId = NEW.roomId)
        BEGIN SELECT RAISE(ABORT, 'interrupted payout'); END;`);
      const interrupted = await conclude().then(
        () => false,
        () => true,
      );
      assert(interrupted, "the second record should fail");
    } finally {
      raw.exec("DROP TRIGGER IF EXISTS interrupt");
      raw.close();
    }
    const where = { roomId: room.id };
    assertEqual(
      await db.voyageRecord.count({ where }),
      0,
      "nobody was paid early",
    );
    assertEqual(emitted.length, 0, "no premature reward notices");
    await conclude();
    await conclude();
    assertEqual(
      await db.voyageRecord.count({ where }),
      2,
      "one record per captain",
    );
    for (const { id } of pair) {
      const legacy = await db.captainLegacy.findUniqueOrThrow({
        where: { userId: id },
      });
      assertEqual(legacy.renownXP, 100, "one payout");
      assertEqual(legacy.voyagesCompleted, 1, "one voyage");
    }
  });

  await test("a departure before setting sail frees the role for the rest of the fleet", async () => {
    const { fleetDeparture } = await import("../../src/server/realtime/fleet");
    const [host, guest] = crew;
    const room = await db.room.create({
      data: {
        code: "ROLE",
        name: "Role release",
        hostId: host.id,
        mode: "horizon",
        sharedChart: true,
        members: { create: [{ userId: host.id }] },
      },
    });
    const roles = { [host.id]: "merchantman" };
    const row = await db.fleetVoyage.create({
      data: {
        roomId: room.id,
        voyageEpoch: 0,
        state: JSON.stringify({
          version: 0,
          roles: { ...roles, [guest.id]: "scout" },
          ensign: 1,
        }),
      },
    });
    const previous = process.env.FLEET_ENABLED;
    emitted = [];
    try {
      process.env.FLEET_ENABLED = "1";
      await fleetDeparture(shared, room.id, guest.id);
      await fleetDeparture(shared, room.id, guest.id);
    } finally {
      if (previous === undefined) delete process.env.FLEET_ENABLED;
      else process.env.FLEET_ENABLED = previous;
    }
    const saved = await db.fleetVoyage.findUniqueOrThrow({
      where: { id: row.id },
    });
    const roster = JSON.parse(saved.state!);
    assertEqual(
      JSON.stringify(roster.roles),
      JSON.stringify(roles),
      "only the host remains",
    );
    assertEqual(roster.ensign, 1, "ensign unchanged");
    assertEqual(emitted.length, 1, "one update to the other captains");
    assertEqual(
      JSON.stringify(emitted[0].payload.roles),
      JSON.stringify(roles),
      "picker updated",
    );
  });

  const { peerTransactions } = await import("./peerTransactions");
  await peerTransactions(crew.slice(0, 4));

  const { checkPaymentConclusion } = await import("./paymentConclusion");
  await checkPaymentConclusion(crew.slice(4, 7));

  const { checkFleetTransfers } = await import("./fleet.transfers");
  await checkFleetTransfers();

  suite("the staff tools, as the server writes them down");

  await test("3000 random staff actions leave exactly the accounts, seats and log the rules allow", async () => {
    type Mirror = { role: Role; banned: boolean; gone: boolean };
    const rng = createRng("staff");
    const people = await Promise.all(
      Array.from({ length: 90 }, (_, i) =>
        db.user.create({
          data: {
            username: `person_${i}`,
            displayName: `Person ${i}`,
            passwordHash: "x",
            role: i === 0 ? "admin" : i < 6 ? "moderator" : "player",
          },
        }),
      ),
    );
    const mirror = new Map<string, Mirror>(
      people.map((p, i) => [
        p.id,
        {
          role: i === 0 ? "admin" : i < 6 ? "moderator" : "player",
          banned: false,
          gone: false,
        },
      ]),
    );
    let logged = 0;
    const done: Record<string, number> = {};
    for (let n = 0; n < 3000; n++) {
      const actorRow = rng() < 0.5 ? people[0] : pick(rng, people.slice(1, 12));
      const targetRow = pick(rng, people);
      const a = mirror.get(actorRow.id)!;
      const t = mirror.get(targetRow.id)!;
      // A session never outlives a ban or a deletion.
      if (a.gone || a.banned) continue;
      const action = pick(rng, [
        "ban",
        "ban",
        "unban",
        "unban",
        "unban",
        "promote",
        "promote",
        "demote",
        "demote",
        rng() < 0.25 ? "delete" : "ban",
      ] as const);
      const actor = {
        id: actorRow.id,
        displayName: actorRow.displayName,
        role: a.role,
      };
      if (!t.gone && rng() < 0.3 && !t.banned) {
        await db.session.create({
          data: {
            token: `t${n}`,
            userId: targetRow.id,
            expiresAt: new Date(Date.now() + 1e7),
          },
        });
        await db.room.create({
          data: {
            code: `S${n}`,
            name: "Seat",
            hostId: targetRow.id,
            members: {
              create: [
                { userId: targetRow.id },
                ...(rng() < 0.5 ? [{ userId: crew[0].id }] : []),
              ],
            },
          },
        });
      }
      const may =
        !t.gone &&
        actorRow.id !== targetRow.id &&
        t.role !== "admin" &&
        (action === "ban"
          ? !t.banned &&
            (a.role === "admin" ||
              (a.role === "moderator" && t.role === "player"))
          : action === "unban"
            ? t.banned && a.role !== "player"
            : action === "promote"
              ? a.role === "admin" && t.role === "player" && !t.banned
              : action === "demote"
                ? a.role === "admin" && t.role === "moderator"
                : a.role === "admin");
      let did = true;
      try {
        if (action === "ban")
          await staff.banPlayer(actor, targetRow.id, "Foul winds");
        else if (action === "unban")
          await staff.unbanPlayer(actor, targetRow.id);
        else if (action === "delete")
          await staff.deletePlayer(actor, targetRow.id);
        else
          await staff.setModerator(actor, targetRow.id, action === "promote");
      } catch (err) {
        if (!(err instanceof staff.ModerationError)) throw err;
        did = false;
      }
      assertEqual(
        did,
        may,
        `step ${n}: ${a.role} ${action} ${t.gone ? "deleted" : t.role}${t.banned ? " (banned)" : ""}`,
      );
      if (did) {
        logged++;
        done[action] = (done[action] ?? 0) + 1;
        if (action === "ban")
          Object.assign(t, { banned: true, role: "player" });
        if (action === "unban") t.banned = false;
        if (action === "promote") t.role = "moderator";
        if (action === "demote") t.role = "player";
        if (action === "delete") t.gone = true;
      }
      const row = await db.user.findUnique({
        where: { id: targetRow.id },
        include: { sessions: true, memberships: true, ownedRooms: true },
      });
      assertEqual(!row, t.gone, `step ${n}: the account`);
      if (row) {
        assertEqual(row.role, t.role, `step ${n}: the role`);
        assertEqual(!!row.bannedAt, t.banned, `step ${n}: the ban`);
        assertEqual(!!row.banReason, t.banned, `step ${n}: the reason`);
        if (t.banned)
          assertEqual(
            row.sessions.length +
              row.memberships.length +
              row.ownedRooms.length,
            0,
            `step ${n}: a banned captain keeps no session, seat or harbor`,
          );
      }
    }
    assertEqual(await db.moderationLog.count(), logged, "one entry each");
    for (const action of ["ban", "unban", "promote", "demote", "delete"])
      assert((done[action] ?? 0) >= 5, `${action} happened ${done[action]}`);
    assertEqual(
      await db.user.count({ where: { role: "admin" } }),
      1,
      "one admin, always",
    );
  });

  await db.$disconnect();
}

main()
  .catch(async (err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    rmSync(folder, { recursive: true, force: true });
    if (!summary()) process.exitCode = 1;
  });

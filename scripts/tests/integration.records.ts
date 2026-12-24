// =====================================================================
// Records: what the server writes once a voyage is over, and what the
// staff tools write, against a real database.
//
// The other suites prove the rules. This one proves the rules reach the
// captain: random harbors of every mode, tier, Seal, Ensign, origin and
// ending are concluded through the server's own code, and every row it
// leaves behind (Renown, level, crowns, merits, records, rivals, the Daily)
// is compared with a second set of books kept here in whole numbers. The
// staff tools are then driven the same way, action after random action.
//
// It builds a throwaway SQLite file from the migrations and removes it.
//
// Run with: npx tsx scripts/tests/integration.records.ts
// =====================================================================
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { suite, test, assert, assertEqual, summary } from "./e2e/harness";
import { createRng, type Rng } from "../../src/lib/game/rng";
import { ORIGINS } from "../../src/lib/game/constants";
import { createFleetState } from "../../src/lib/game/fleet/state";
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
          {},
          ensign,
        );
        assert(made.ok, "the fleet forms");
        made.value.outcome = triumph ? "triumph" : "impounded";
        made.value.captains.find((c) => c.userId === top)!.deposited = 50;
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
                phase: f.outcome === "completed" ? "endgame" : "bankruptcy",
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
          if (horizon && (f.outcome === "completed" || triumph))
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
        };
        const fresh = bad
          ? []
          : Object.keys(earned).filter(
              (id) => earned[id] && !book.merits.has(id),
            );
        for (const id of fresh) book.merits.add(id);

        assertEqual(standing.xpGained, gained, `${label}: Renown gained`);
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
        if (rallied) count("rally");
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

  await test("those harbors met every case that matters", () => {
    for (const key of [
      "forged",
      "crown",
      "triumph",
      "rally",
      "daily",
      "lender capped",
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

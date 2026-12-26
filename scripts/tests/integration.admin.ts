// Moderation across requests, durable seats, and the realtime bridge.
// Only the temporary database below is ever opened.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { assert, assertEqual, suite, summary, test } from "./e2e/harness";
import {
  bulkEligibility,
  type ModerationAction,
  type Role,
} from "../../src/lib/admin/rules";

const folder = mkdtempSync(join(tmpdir(), "pm2-office-"));
const file = join(folder, "office.db");
process.env.DATABASE_URL = `file:${file}`;

async function main() {
  const migrations = join(import.meta.dirname, "../../prisma/migrations");
  const raw = new Database(file);
  for (const name of readdirSync(migrations).sort())
    if (!name.endsWith(".toml"))
      raw.exec(readFileSync(join(migrations, name, "migration.sql"), "utf8"));
  raw.close();

  const { db } = await import("../../src/lib/db");
  const staff = await import("../../src/lib/admin/actions");
  const { registerRealtimeModeration } =
    await import("../../src/lib/admin/bridge");
  const ejections: { id: string; rooms: string[] }[] = [];
  registerRealtimeModeration({
    ejectUser(id, _notice, rooms = []) {
      ejections.push({ id, rooms });
    },
    onlineUserIds: () => [],
    leaveRoomsForUser() {},
    roleChanged() {},
  });
  const captain = async (username: string, role: Role = "player") => {
    const { id, displayName } = await db.user.create({
      data: { username, displayName: username, passwordHash: "fixture", role },
    });
    return { id, displayName, role };
  };
  const admin = await captain("admin", "admin");
  const moderator = await captain("moderator", "moderator");
  const player = await captain("player");
  suite("Harbor Office concurrent actions and departures");

  await test("all 70 reachable moderation decisions match the Office rules, including 42 bulk previews", async () => {
    // Expected permissions from README's role table. A ban removes a badge,
    // so the only banned account in the matrix is an ordinary captain.
    const allowed: Record<Role, Partial<Record<string, ModerationAction[]>>> = {
      player: {},
      moderator: { player: ["ban"], banned: ["unban"] },
      admin: {
        player: ["promote", "ban", "delete"],
        moderator: ["demote", "ban", "delete"],
        banned: ["unban", "delete"],
      },
    };
    let decisions = 0;
    let previews = 0;
    let accepted = 0;
    for (const actor of [admin, moderator, player]) {
      for (const kind of [
        "admin",
        "moderator",
        "player",
        "banned",
        "self",
      ] as const) {
        if (actor.id === admin.id && kind === "admin") continue; // one admin, covered by self
        for (const action of [
          "ban",
          "unban",
          "delete",
          "promote",
          "demote",
        ] as const) {
          const subject =
            kind === "self"
              ? actor
              : kind === "admin"
                ? admin
                : await captain(
                    `subject${decisions}`,
                    kind === "moderator" ? kind : "player",
                  );
          const where = { id: subject.id };
          if (kind === "banned")
            await db.user.update({
              where,
              data: { bannedAt: new Date(), banReason: "Prior ban" },
            });
          const before = await db.user.findUniqueOrThrow({ where });
          const logCount = await db.moderationLog.count();
          const permitted =
            allowed[actor.role][kind]?.includes(action) ?? false;
          const label = `${actor.role} ${action} ${kind}`;
          if (action !== "promote" && action !== "demote") {
            const preview = bulkEligibility(actor, action, [
              { ...subject, bannedAt: before.bannedAt?.toISOString() ?? null },
            ]);
            assertEqual(
              preview.eligible.length,
              permitted ? 1 : 0,
              `${label} preview`,
            );
            previews++;
          }
          let done = false;
          try {
            if (action === "ban")
              await staff.banPlayer(actor, subject.id, "Current ban");
            else if (action === "unban")
              await staff.unbanPlayer(actor, subject.id);
            else if (action === "delete")
              await staff.deletePlayer(actor, subject.id);
            else
              await staff.setModerator(actor, subject.id, action === "promote");
            done = true;
          } catch (err) {
            if (!(err instanceof staff.ModerationError)) throw err;
          }
          assertEqual(done, permitted, label);
          assertEqual(
            await db.moderationLog.count(),
            logCount + Number(permitted),
            `${label} history`,
          );
          if (!permitted)
            assertEqual(
              JSON.stringify(await db.user.findUnique({ where })),
              JSON.stringify(before),
              `${label} preserves account`,
            );
          decisions++;
          accepted += Number(done);
        }
      }
    }
    assertEqual(decisions, 70, "all decisions");
    assertEqual(accepted, 10, "allowed decisions");
    assertEqual(previews, 42, "bulk decisions");
  });

  await test("a failed audit write rolls back removal, seat handoff and session revocation", async () => {
    const host = await captain("interrupted");
    const room = await db.room.create({
      data: {
        code: "INTERRUPTED",
        name: "Interrupted",
        hostId: host.id,
        members: { create: [{ userId: host.id }, { userId: moderator.id }] },
      },
    });
    await db.session.create({
      data: {
        userId: host.id,
        token: "session",
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    const fixture = new Database(file);
    fixture.exec(`CREATE TRIGGER unavailable BEFORE INSERT ON ModerationLog
        BEGIN SELECT RAISE(ABORT, 'log unavailable'); END`);
    try {
      const [result] = await Promise.allSettled([
        staff.deletePlayer(admin, host.id),
      ]);
      assertEqual(result.status, "rejected", "operation reports failure");
    } finally {
      fixture.exec("DROP TRIGGER unavailable");
      fixture.close();
    }
    const saved = await db.room.findUniqueOrThrow({
      where: { id: room.id },
      include: { members: true },
    });
    assertEqual(saved.hostId, host.id, "no change of host");
    assertEqual(saved.members.length, 2, "no lost seat");
    assertEqual(
      await db.session.count({ where: { userId: host.id } }),
      1,
      "session preserved",
    );
    assert(!ejections.some((e) => e.id === host.id), "no socket dropped");
  });

  await test("two simultaneous bans produce one reason, one ejection and one log entry", async () => {
    const target = await captain("racing");
    const responses = await Promise.allSettled([
      staff.banPlayer(admin, target.id, "First report"),
      staff.banPlayer(moderator, target.id, "Second report"),
    ]);
    const refused = responses.filter((r) => r.status === "rejected");
    assertEqual(refused.length, 1, "one refusal");
    assert(
      refused[0].reason instanceof staff.ModerationError &&
        refused[0].reason.status === 409,
      "duplicate ban refused",
    );
    const logs = await db.moderationLog.findMany({
      where: { targetId: target.id },
    });
    assertEqual(logs.length, 1, "one ban recorded");
    const row = await db.user.findUniqueOrThrow({ where: { id: target.id } });
    assertEqual(
      row.banReason,
      logs[0].reason,
      "reason matches the winning log",
    );
    assertEqual(
      ejections.filter((e) => e.id === target.id).length,
      1,
      "one ejection",
    );
  });

  await test("a batch carrying a dismissed moderator's old role skips every remaining target", async () => {
    const dismissed = await captain("dismissed", "moderator");
    const target = await captain("untouched");
    await staff.setModerator(admin, dismissed.id, false);
    const outcome = await staff.applyToMany(
      dismissed,
      "ban",
      [target.id],
      "Old selection",
    );
    assertEqual(outcome.done.length, 0, "no action with stale authority");
    assertEqual(
      outcome.skipped[0].id,
      target.id,
      "the batch reports the refusal",
    );
    const row = await db.user.findUniqueOrThrow({ where: { id: target.id } });
    assertEqual(row.bannedAt, null, "target still eligible");
    assertEqual(
      await db.moderationLog.count({ where: { targetId: target.id } }),
      0,
      "no spurious action",
    );
  });

  await test("deleting a host whose seat is already gone preserves the remaining crew's save", async () => {
    // An interrupted departure on an older server could drop the membership
    // before transferring ownership. The room still references the old host.
    const host = await captain("absent_host");
    const mate = await captain("still_aboard");
    const room = await db.room.create({
      data: {
        name: "Interrupted departure",
        code: "ABSENT",
        hostId: host.id,
        started: true,
        members: { create: { userId: mate.id } },
        gameStates: { create: { userId: mate.id, data: '{"money":821}' } },
      },
    });
    await staff.deletePlayer(admin, host.id);
    const after = await db.room.findUnique({
      where: { id: room.id },
      include: { gameStates: true },
    });
    assertEqual(after?.hostId, mate.id, "the remaining captain takes the helm");
    assertEqual(
      after?.gameStates[0]?.data,
      '{"money":821}',
      "crew save intact",
    );
  });

  for (const action of ["ban", "delete"] as const) {
    await test(`${action} hands off all durable seats and preserves the crew's voyage`, async () => {
      const host = await captain(`host_${action}`, "moderator");
      const next = await captain(`next_${action}`);
      const live = await db.room.create({
        data: {
          name: "Shared",
          code: `live_${action}`,
          hostId: host.id,
          started: true,
          currentPhase: "2",
          currentRound: 3,
          members: { create: [{ userId: host.id }, { userId: next.id }] },
          gameStates: { create: { userId: next.id, data: '{"money":617}' } },
        },
      });
      const lone = await db.room.create({
        data: {
          name: "Empty",
          code: `lone_${action}`,
          hostId: host.id,
          members: { create: { userId: host.id } },
        },
      });
      await db.session.createMany({
        data: [1, 2].map((i) => ({
          userId: host.id,
          token: `${action}-${i}`,
          expiresAt: new Date(Date.now() + 60000),
        })),
      });
      if (action === "ban") await staff.banPlayer(admin, host.id, "At sea");
      else await staff.deletePlayer(admin, host.id);
      const room = await db.room.findUniqueOrThrow({
        where: { id: live.id },
        include: { members: true, gameStates: true },
      });
      assertEqual(room.hostId, next.id, "successor");
      assertEqual(room.members.length, 1, "one captain still aboard");
      assertEqual(
        room.gameStates[0].data,
        '{"money":617}',
        "crew save retained",
      );
      assertEqual(
        `${room.currentRound}:${room.currentPhase}`,
        "3:2",
        "current checkpoint retained",
      );
      assertEqual(
        await db.room.count({ where: { id: lone.id } }),
        0,
        "empty room closed",
      );
      assertEqual(
        await db.session.count({ where: { userId: host.id } }),
        0,
        "both sessions revoked",
      );
      const events = ejections.filter((e) => e.id === host.id);
      assertEqual(events.length, 1, "one ejection");
      assertEqual(
        events[0].rooms.sort().join(),
        [live.id, lone.id].sort().join(),
        "bridge sees both rooms even without a socket",
      );
      if (action === "ban") {
        await staff.unbanPlayer(admin, host.id);
        assertEqual(
          (await db.user.findUniqueOrThrow({ where: { id: host.id } })).role,
          "player",
          "unban does not restore badge",
        );
      }
    });
  }

  await db.$disconnect();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    rmSync(folder, { recursive: true, force: true });
    if (!summary()) process.exitCode = 1;
  });

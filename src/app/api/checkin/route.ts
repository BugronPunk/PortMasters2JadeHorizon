// POST /api/checkin: claim today's daily check in reward for the current
// user. One claim per UTC day; grants escalating Renown XP and advances the
// seven day cycle (see src/lib/game/checkin.ts).
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isPrismaUniqueError, requireAuth } from "@/lib/apiAuth";
import { renownMeritForLevel } from "@/lib/game/merits";
import {
  legacySummaryFromRow,
  levelForRenownXP,
  type LegacyRowLike,
} from "@/lib/game/legacy";
import {
  applyCheckIn,
  checkInStatus,
  utcDayKey,
  type CheckInState,
} from "@/lib/game/checkin";

type LegacyRow = LegacyRowLike & {
  checkInCount: number;
  lastCheckInDate: string | null;
};

function stateOf(row: LegacyRow | null): CheckInState {
  return {
    checkInCount: row?.checkInCount ?? 0,
    lastCheckInDate: row?.lastCheckInDate ?? null,
  };
}

export async function POST() {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;

  const today = utcDayKey();

  const runAttempt = () =>
    db.$transaction(async (tx) => {
      const [prior, meritRows] = await Promise.all([
        tx.captainLegacy.findUnique({ where: { userId: user.id } }),
        tx.captainMerit.findMany({
          where: { userId: user.id },
          select: { meritId: true },
        }),
      ]);
      const meritIds = meritRows.map((m) => m.meritId);
      const row = prior as LegacyRow | null;
      const result = applyCheckIn(stateOf(row), today);
      if (!result) {
        return {
          claimed: false as const,
          legacy: legacySummaryFromRow(row, meritIds),
          checkIn: checkInStatus(stateOf(row), today),
        };
      }

      const newXP = (row?.renownXP ?? 0) + result.xp;
      const newLevel = levelForRenownXP(newXP);
      const priorLevel = row?.renownLevel ?? 1;
      const saved = await tx.captainLegacy.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          renownXP: newXP,
          renownLevel: newLevel,
          checkInCount: result.next.checkInCount,
          lastCheckInDate: result.next.lastCheckInDate,
        },
        update: {
          renownXP: newXP,
          renownLevel: newLevel,
          checkInCount: result.next.checkInCount,
          lastCheckInDate: result.next.lastCheckInDate,
        },
      });
      const meritId = renownMeritForLevel(newLevel);
      if (meritId && !meritIds.includes(meritId)) {
        await tx.captainMerit.create({ data: { userId: user.id, meritId } });
        meritIds.push(meritId);
      }
      return {
        claimed: true as const,
        day: result.day,
        xpGained: result.xp,
        leveledUp: newLevel > priorLevel,
        legacy: legacySummaryFromRow(saved as LegacyRow, meritIds),
        checkIn: checkInStatus(result.next, today),
      };
    });

  try {
    return NextResponse.json(await runAttempt());
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      // Retry once if two initial CaptainLegacy creates raced on the user row.
      return NextResponse.json(await runAttempt());
    }
    throw err;
  }
}

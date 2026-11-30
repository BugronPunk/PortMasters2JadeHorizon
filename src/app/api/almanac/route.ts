// [HORIZON 09] GET /api/almanac: the captain's book, every catalogue entry
// with its unlock level and whether it has been seen and used, plus the last
// fifty voyages. POST /api/almanac: merge the discoveries one game state
// produced into the account's stored book.
//
// The catalogue and the merge rules live in src/lib/game/almanac.ts, so this
// route only carries data and never decides what an entry means.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/apiAuth";
import {
  ALMANAC_ENTRIES,
  ALMANAC_UNLOCK_SCHEDULE,
  ALMANAC_UNLOCK_SCHEDULE_ZH,
  almanacProgress,
  mergeAlmanac,
} from "@/lib/game/almanac";

function parseJsonArray(raw: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [legacy, voyages] = await Promise.all([
    db.captainLegacy.findUnique({
      where: { userId: user.id },
      select: { almanac: true, renownLevel: true },
    }),
    db.voyageRecord.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  const renownLevel = legacy?.renownLevel ?? 1;
  const progress = almanacProgress(legacy?.almanac);

  const entries = ALMANAC_ENTRIES.map((entry) => ({
    ...entry,
    // A page behind the captain's Renown is locked and blank. Renown never
    // goes down, so an entry once open stays open.
    unlocked: renownLevel >= entry.unlockLevel,
    seen: progress.seen.has(entry.key),
    used: progress.used.has(entry.key),
  }));

  const seenCount = entries.filter((e) => e.seen).length;
  const usedCount = entries.filter((e) => e.used).length;

  return NextResponse.json({
    renownLevel,
    entries,
    counts: {
      seen: seenCount,
      used: usedCount,
      total: entries.length,
    },
    schedule: ALMANAC_UNLOCK_SCHEDULE,
    scheduleZh: ALMANAC_UNLOCK_SCHEDULE_ZH,
    voyages: voyages.map((v) => ({
      id: v.id,
      mode: v.mode,
      difficulty: v.difficulty,
      seal: v.seal,
      origin: v.origin,
      dayKey: v.dayKey,
      rounds: v.rounds,
      maxRounds: v.maxRounds,
      legsCleared: v.legsCleared,
      reputation: v.reputation,
      gold: v.gold,
      outcome: v.outcome,
      createdAt: v.createdAt,
      route: parseJsonArray(v.route),
      build: parseJsonObject(v.build),
    })),
  });
}

const DiscoverSchema = z.object({
  seen: z.array(z.string().min(1).max(120)).max(2000).optional(),
  used: z.array(z.string().min(1).max(120)).max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = DiscoverSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }

  // Read the prior book, merge, and write. Unknown keys are dropped by
  // mergeAlmanac, so a client cannot stuff the column with arbitrary text.
  const prior = await db.captainLegacy.findUnique({
    where: { userId: user.id },
    select: { almanac: true },
  });
  const almanac = mergeAlmanac(
    prior?.almanac,
    parsed.data.seen ?? [],
    parsed.data.used ?? [],
  );
  await db.captainLegacy.upsert({
    where: { userId: user.id },
    create: { userId: user.id, almanac },
    update: { almanac },
  });

  return NextResponse.json({ ok: true });
}

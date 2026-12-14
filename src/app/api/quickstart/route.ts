// [MANIFEST 17: Quick Start Match] The quick start queue endpoints.
//
// GET    /api/quickstart: poll this captain's queue status (idle, waiting,
//        or matched with the harbor summary to enter).
// POST   /api/quickstart: join the queue. Immediately seats the captain in
//        an open public harbor when one has room, or pairs them with
//        another waiting captain in a fresh public harbor.
// DELETE /api/quickstart: leave the queue.
//
// None of these touch shared code rooms or any existing harbor flow: a
// matched captain enters through the ordinary Lobby enterRoom flow.
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/apiAuth";
import {
  cancelQuickStart,
  enqueueQuickStart,
  pollQuickStart,
} from "@/server/quickStartQueue";

export async function GET() {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  return NextResponse.json(await pollQuickStart(user.id));
}

export async function POST() {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  return NextResponse.json(
    await enqueueQuickStart({ id: user.id, displayName: user.displayName }),
  );
}

export async function DELETE() {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  await cancelQuickStart(user.id);
  return NextResponse.json({ ok: true });
}

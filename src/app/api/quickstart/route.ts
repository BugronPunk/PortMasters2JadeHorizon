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
  return NextResponse.json(await enqueueQuickStart(user.id));
}

export async function DELETE() {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  await cancelQuickStart(user.id);
  return NextResponse.json({ ok: true });
}

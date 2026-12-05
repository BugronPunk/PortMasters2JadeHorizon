// GET /api/admin/players/export: admin only. Every account's captain name,
// display name, password hash and Renown level as one roster file (see
// src/lib/admin/captainFile.ts), recorded in the moderation log.
import { NextResponse } from "next/server";
import { moderationFailure, requireAdmin } from "@/lib/admin/guard";
import { exportCaptains } from "@/lib/admin/actions";

export async function GET() {
  const user = await requireAdmin();
  if (user instanceof NextResponse) return user;
  try {
    // Password hashes have no business in any cache along the way.
    return NextResponse.json(await exportCaptains(user), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return moderationFailure(err);
  }
}

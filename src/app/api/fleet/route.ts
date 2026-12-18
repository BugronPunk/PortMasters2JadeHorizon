// [FLEET 03] GET /api/fleet: whether Fleet Voyage is switched on for this
// server (FLEET_ENABLED). The client asks once and shows no Fleet screen
// unless it is, so with the switch off every screen looks exactly as before.
import { NextResponse } from "next/server";
import { fleetFlagOn } from "@/lib/game/fleet/charter";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    enabled: fleetFlagOn(process.env.FLEET_ENABLED),
  });
}

// POST /api/admin/players/import { file, apply }: admin only. Reads a
// roster file (src/lib/admin/captainFile.ts) and answers with what the
// import does: the captains it creates, the ones it updates, how many
// already match, and the ones it skips because the captain name belongs to
// a different account here. Nothing is written unless apply is true, which
// is how the console previews a file first; with apply true the whole file
// lands in one transaction or not at all.
//
// A file with any invalid entry is refused whole, with its problems listed,
// and nothing is written.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/apiAuth";
import { moderationFailure, requireAdmin } from "@/lib/admin/guard";
import { importCaptains } from "@/lib/admin/actions";
import { readCaptainFile } from "@/lib/admin/captainFile";

const Schema = z.object({
  file: z.unknown(),
  apply: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const user = await requireAdmin();
  if (user instanceof NextResponse) return user;

  const parsed = await parseJsonBody(
    req,
    Schema,
    "The import request was not in the expected form.",
  );
  if (!parsed.ok) return parsed.response;

  const check = readCaptainFile(parsed.data.file);
  if (!check.ok) {
    return NextResponse.json(
      {
        error:
          "That file is not a valid captain roster, so nothing was imported.",
        problems: check.problems,
        problemCount: check.problemCount,
      },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(
      await importCaptains(user, check.captains, parsed.data.apply === true),
    );
  } catch (err) {
    return moderationFailure(err);
  }
}

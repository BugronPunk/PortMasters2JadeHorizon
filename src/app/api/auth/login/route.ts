// POST /api/auth/login
import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword, createSession, sessionCookieMaxAge } from "@/lib/auth";
import { authSessionResponse, jsonError, parseJsonBody } from "@/lib/apiAuth";

const Schema = z.object({
  username: z.string().min(1).max(20),
  password: z.string().min(1).max(72),
});

export async function POST(req: NextRequest) {
  const parsed = await parseJsonBody(req, Schema, "Invalid input");
  if (!parsed.ok) return parsed.response;
  const { username, password } = parsed.data;

  const user = await db.user.findUnique({ where: { username } });
  if (!user) {
    return jsonError(
      "No account found with that captain name. Please check the spelling or register a new account.",
      401,
    );
  }
  if (!verifyPassword(password, user.passwordHash)) {
    return jsonError("The password you entered is incorrect.", 401);
  }
  // Checked after the password on purpose: a ban is told to the account's
  // owner, not to whoever happens to try the name.
  if (user.bannedAt) {
    return jsonError(
      `This account has been banned from the harbor. Reason: ${user.banReason ?? "none given"}.`,
      403,
    );
  }

  await db.session
    .deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } })
    .catch(() => {});

  const { token, expiresAt } = await createSession(user.id);
  return authSessionResponse(user, token, expiresAt, sessionCookieMaxAge);
}

// POST /api/auth/register
import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, createSession, sessionCookieMaxAge } from "@/lib/auth";
import {
  authSessionResponse,
  isPrismaUniqueError,
  jsonError,
  parseJsonBody,
} from "@/lib/apiAuth";
import { hueFromString } from "@/lib/publicUser";

const Schema = z.object({
  username: z
    .string()
    .min(3)
    .max(20)
    .regex(
      /^[a-zA-Z0-9_]+$/,
      "Username may only contain letters, numbers and underscores",
    ),
  password: z.string().min(6).max(72),
  displayName: z.string().trim().min(1).max(24).optional(),
});

export async function POST(req: NextRequest) {
  const parsed = await parseJsonBody(req, Schema);
  if (!parsed.ok) return parsed.response;
  const { username, password, displayName } = parsed.data;
  const name = (displayName ?? username).trim();

  const existing = await db.user.findUnique({ where: { username } });
  if (existing) {
    return jsonError("That captain name is already registered", 409);
  }

  let user;
  try {
    user = await db.user.create({
      data: {
        username,
        passwordHash: hashPassword(password),
        displayName: name,
        avatarHue: hueFromString(username),
      },
    });
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      return jsonError("That captain name is already registered", 409);
    }
    throw err;
  }

  const { token, expiresAt } = await createSession(user.id);
  return authSessionResponse(user, token, expiresAt, sessionCookieMaxAge);
}

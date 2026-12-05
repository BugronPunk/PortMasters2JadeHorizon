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

// Each rule names its own field, so a refusal says which box to fix. The
// sign up form checks none of these itself; this is where they are told.
const NAME_LENGTH = "Captain names need 3 to 20 characters.";
const PASSWORD_LENGTH = "Passwords need 6 to 72 characters.";
const DISPLAY_LENGTH = "Display names need 1 to 24 characters.";

const Schema = z.object({
  username: z
    .string()
    .min(3, NAME_LENGTH)
    .max(20, NAME_LENGTH)
    .regex(
      /^[a-zA-Z0-9_]+$/,
      "Captain names may only contain letters, numbers and underscores.",
    ),
  password: z.string().min(6, PASSWORD_LENGTH).max(72, PASSWORD_LENGTH),
  displayName: z
    .string()
    .trim()
    .min(1, DISPLAY_LENGTH)
    .max(24, DISPLAY_LENGTH)
    .optional(),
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

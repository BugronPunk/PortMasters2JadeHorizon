// =====================================================================
// PortMasters 2: Jade Horizon: request auth helper for API routes
// Reads the session cookie and returns the signed in captain, or null.
// Imports next/headers, so this is for route handlers only; the socket
// server in src/server/realtime.ts reads the cookie off the handshake
// itself and goes straight to getUserFromToken.
// =====================================================================
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import type { z } from "zod";
import { getUserFromToken, SESSION_COOKIE_NAME } from "./auth";
import { normalizeRole, type Role } from "./admin/rules";
import { publicUser, type PublicUser } from "./publicUser";

// The signed in captain's own view of themselves: the public fields plus
// the role, which is only ever shown to its owner and the admin console,
// never to other captains.
export type AuthUser = PublicUser & { role: Role };

export function authUser(user: PublicUser & { role: string }): AuthUser {
  return { ...publicUser(user), role: normalizeRole(user.role) };
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const store = await cookies();
  const user = await getUserFromToken(store.get(SESSION_COOKIE_NAME)?.value);
  return user ? authUser(user) : null;
}

export function jsonError(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export async function requireAuth(): Promise<AuthUser | NextResponse> {
  const user = await getCurrentUser();
  if (!user) return jsonError("Unauthorized", 401);
  return user;
}

export async function parseJsonBody<T>(
  req: NextRequest,
  schema: z.ZodType<T>,
  invalidInputMessage?: string,
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { ok: false, response: jsonError("Invalid JSON body", 400) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonError(
        invalidInputMessage ??
          parsed.error.issues[0]?.message ??
          "Invalid input",
        400,
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

export function isPrismaUniqueError(err: unknown): boolean {
  return Boolean(
    err && typeof err === "object" && "code" in err && err.code === "P2002",
  );
}

export function authSessionResponse(
  user: PublicUser & { role: string },
  token: string,
  expiresAt: Date,
  maxAgeSec: number,
): NextResponse {
  const res = NextResponse.json({ user: authUser(user), expiresAt });
  res.headers.set("Set-Cookie", sessionCookie(token, maxAgeSec));
  return res;
}

export function sessionCookie(token: string, maxAgeSec: number) {
  // Secure only in production: the local server runs on plain HTTP, where a
  // Secure cookie would never be stored and sign in would silently fail.
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

export function clearSessionCookie() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

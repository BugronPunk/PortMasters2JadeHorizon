import { closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";

// The SQLite schema engine can fail before migrating a missing file.
function prepare() {
  if (existsSync(".env")) process.loadEnvFile();
  const url = process.env.DATABASE_URL;
  const path = url?.startsWith("file:") ? url.slice(5).split("?")[0] : "";
  if (!path) throw new Error("Set DATABASE_URL to a SQLite file path.");
  mkdirSync(dirname(path), { recursive: true });
  closeSync(openSync(path, "a"));
}

async function clean(keepUsers: boolean) {
  const { db } = await import("../src/lib/db");
  try {
    await db.$transaction(async (tx) => {
      // Room deletion cascades to saves, memberships, loans and ventures.
      await tx.room.deleteMany();
      await tx.message.deleteMany();
      await tx.moderationLog.deleteMany();
      if (!keepUsers) await tx.user.deleteMany();
    });
    console.log(
      keepUsers
        ? "Cleared rooms, messages and moderation history."
        : "Cleared all game data.",
    );
  } finally {
    await db.$disconnect();
  }
}

async function main() {
  const [, , action, flag, ...extra] = process.argv;
  if (action === "prepare") return prepare();
  if (action !== "clean" || extra.length || (flag && flag !== "--keep-users"))
    throw new Error("Usage: npm run db:clean [-- --keep-users]");
  await clean(flag === "--keep-users");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

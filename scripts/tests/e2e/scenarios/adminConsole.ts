import { readFileSync } from "fs";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, statusOf, uniqueUsername } from "../api";
import {
  atMarket,
  atStep,
  fromMenu,
  lockInBoon,
  openAuthedPage,
} from "../browser";
import { E2E_ADMIN_KEY } from "../server";
import { SESSION_COOKIE_NAME, verifyPassword } from "../../../../src/lib/auth";

type Status = { role: string; configured: boolean; seatTaken: boolean };
type Roster = {
  players: {
    id: string;
    username: string;
    role: string;
    bannedAt: string | null;
  }[];
  total: number;
};
type Log = {
  entries: {
    action: string;
    actorName: string;
    targetName: string;
    reason: string | null;
  }[];
};
type Outcome = {
  done: { id: string }[];
  skipped: { id: string; displayName: string | null; reason: string }[];
};
type RosterEntry = {
  username: string;
  displayName: string;
  passwordHash: string;
  renownLevel: number;
};
type RosterFile = {
  format: string;
  version: number;
  exportedAt: string;
  captains: RosterEntry[];
};
type ImportResult = {
  applied: boolean;
  created: { username: string }[];
  updated: { username: string }[];
  unchanged: number;
  skipped: { username: string }[];
};

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: the admin console");

  // `admin` and `mod` are the two accounts that race for the seat below;
  // whichever wins is the admin for the rest of the scenario, so both are
  // reassignable and the log assertions read names off the clients.
  let admin = new TestClient(baseUrl);
  let mod = new TestClient(baseUrl);
  const player = new TestClient(baseUrl);
  let adminName = uniqueUsername("adm");
  let modName = uniqueUsername("mod");
  const playerName = uniqueUsername("ply");
  await admin.register(adminName, "testpass123", "Harbor Master");
  await mod.register(modName, "testpass123", "Dockmaster");
  await player.register(playerName, "testpass123", "Deckhand");
  let modId = mod.user!.id;
  const playerId = player.user!.id;

  await test("a fresh account sees the claim form, not the console", async () => {
    const status = await admin.get<Status>("/api/admin/status");
    assertEqual(status.role, "player", "role before claiming");
    assert(status.configured, "the test server carries an ADMIN_KEY");
    assert(!status.seatTaken, "nobody holds the seat on a fresh database");
    assertEqual(
      await statusOf(admin.get("/api/admin/players")),
      403,
      "the roster is closed to a player",
    );
  });

  await test("the wrong key is refused, and the seat goes to exactly one of two accounts presenting the right key at the same instant", async () => {
    assertEqual(
      await statusOf(admin.post("/api/admin/claim", { key: "not it" })),
      403,
      "wrong key",
    );
    // Both requests are in flight together; the single UPDATE behind the
    // claim is what guarantees only one of them lands.
    const [first, second] = await Promise.all([
      statusOf(admin.post("/api/admin/claim", { key: E2E_ADMIN_KEY })),
      statusOf(mod.post("/api/admin/claim", { key: E2E_ADMIN_KEY })),
    ]);
    assert(
      [first, second].sort().join(",") === "200,409",
      `expected one claim to succeed and one to be refused, got ${first} and ${second}`,
    );
    const adminRole = (await admin.me()).user?.role;
    const modRole = (await mod.me()).user?.role;
    assert(
      (adminRole === "admin") !== (modRole === "admin"),
      "exactly one of the two accounts holds the seat",
    );
    // Whichever account won is the admin for the rest of the scenario.
    if (modRole === "admin") {
      [admin, mod] = [mod, admin];
      [adminName, modName] = [modName, adminName];
      modId = mod.user!.id;
    }
    assert(
      (await admin.get<Status>("/api/admin/status")).seatTaken,
      "status now reports the seat as taken",
    );
  });

  await test("once taken, the seat is refused to everyone, the admin included, even with the right key", async () => {
    assertEqual(
      await statusOf(mod.post("/api/admin/claim", { key: E2E_ADMIN_KEY })),
      409,
      "another account cannot take the seat",
    );
    assertEqual(
      await statusOf(admin.post("/api/admin/claim", { key: E2E_ADMIN_KEY })),
      409,
      "the admin cannot claim it a second time",
    );
    assertEqual(
      (await admin.me()).user?.role,
      "admin",
      "the admin keeps the seat",
    );
    assertEqual(
      (await mod.me()).user?.role,
      "player",
      "the other account gained nothing",
    );
  });

  await test("the admin can appoint a moderator, and a moderator cannot appoint anyone", async () => {
    await admin.post(`/api/admin/players/${modId}/role`, { role: "moderator" });
    assertEqual((await mod.me()).user?.role, "moderator", "promoted");
    assertEqual(
      await statusOf(
        mod.post(`/api/admin/players/${playerId}/role`, { role: "moderator" }),
      ),
      403,
      "role changes are admin only",
    );
    assertEqual(
      await statusOf(mod.delete(`/api/admin/players/${playerId}`)),
      403,
      "deletions are admin only",
    );
  });

  await test("a moderator can ban a player, and the ban ends their session on the spot", async () => {
    assertEqual(
      await statusOf(mod.post(`/api/admin/players/${playerId}/ban`, {})),
      400,
      "a ban needs a reason",
    );
    await mod.post(`/api/admin/players/${playerId}/ban`, {
      reason: "Testing the ban path",
    });
    assertEqual((await player.me()).user, null, "the banned session is gone");
    assertEqual(
      await statusOf(player.login(playerName, "testpass123")),
      403,
      "a banned captain cannot sign back in",
    );
    const roster = await mod.get<Roster>(`/api/admin/players?q=${playerName}`);
    assert(roster.players[0]?.bannedAt !== null, "the roster shows the ban");
  });

  await test("nobody can moderate the admin, and nobody can act on themselves", async () => {
    const adminId = admin.user!.id;
    assertEqual(
      await statusOf(
        mod.post(`/api/admin/players/${adminId}/ban`, { reason: "no" }),
      ),
      403,
      "a moderator cannot ban the admin",
    );
    assertEqual(
      await statusOf(admin.delete(`/api/admin/players/${adminId}`)),
      403,
      "the admin cannot delete themselves",
    );
    assertEqual(
      await statusOf(
        mod.post(`/api/admin/players/${modId}/ban`, { reason: "no" }),
      ),
      403,
      "a moderator cannot ban themselves",
    );
  });

  await test("lifting the ban lets the captain sign in again", async () => {
    await admin.post(`/api/admin/players/${playerId}/unban`);
    await player.login(playerName, "testpass123");
    assertEqual(
      (await player.me()).user?.username,
      playerName,
      "signed in again",
    );
  });

  await test("deleting an account removes it and the log remembers everything", async () => {
    await admin.delete(`/api/admin/players/${playerId}`);
    assertEqual((await player.me()).user, null, "the deleted session is gone");
    assertEqual(
      await statusOf(player.login(playerName, "testpass123")),
      401,
      "the account no longer exists",
    );
    const log = await admin.get<Log>("/api/admin/log");
    const mine = log.entries.filter((e) => e.targetName === "Deckhand");
    const actions = mine.map((e) => e.action);
    assert(actions.includes("ban"), "ban was logged");
    assert(actions.includes("unban"), "unban was logged");
    assert(actions.includes("delete"), "delete was logged");
    assert(
      mine.some(
        (e) => e.action === "ban" && e.actorName === mod.user!.displayName,
      ),
      "the log names the moderator who banned",
    );
  });

  // Three fresh captains for the selection tests below.
  const crew = [
    new TestClient(baseUrl),
    new TestClient(baseUrl),
    new TestClient(baseUrl),
  ];
  const crewNames = crew.map((_, i) => uniqueUsername(`crew${i}`));
  for (let i = 0; i < crew.length; i++) {
    await crew[i].register(crewNames[i], "testpass123", `Crew ${i}`);
  }
  const crewIds = crew.map((c) => c.user!.id);

  await test("a moderator can ban a selection with one reason, and the reply names who was skipped and why", async () => {
    assertEqual(
      await statusOf(
        mod.post("/api/admin/players/bulk", {
          action: "ban",
          ids: [crewIds[0], crewIds[1]],
        }),
      ),
      400,
      "a batch of bans still needs a reason",
    );
    // The admin is in the selection on purpose: the batch must reach the
    // two captains it can and report the one it cannot, not fail outright.
    const outcome = await mod.post<Outcome>("/api/admin/players/bulk", {
      action: "ban",
      ids: [crewIds[0], crewIds[1], admin.user!.id],
      reason: "Testing the batch path",
    });
    assertEqual(outcome.done.length, 2, "two captains banned");
    assertEqual(outcome.skipped.length, 1, "one skipped");
    assertEqual(
      outcome.skipped[0].id,
      admin.user!.id,
      "the admin was the one skipped",
    );
    assert(
      /admin/i.test(outcome.skipped[0].reason),
      "with the matrix's reason",
    );
    assertEqual(
      (await crew[0].me()).user,
      null,
      "the first banned session is gone",
    );
    assertEqual(
      (await crew[1].me()).user,
      null,
      "the second banned session is gone",
    );
    assertEqual(
      (await admin.me()).user?.role,
      "admin",
      "the admin is untouched",
    );
  });

  await test("lifting bans as a batch skips anyone not actually banned", async () => {
    const outcome = await mod.post<Outcome>("/api/admin/players/bulk", {
      action: "unban",
      ids: crewIds,
    });
    assertEqual(outcome.done.length, 2, "the two bans were lifted");
    assertEqual(
      outcome.skipped.length,
      1,
      "the never banned captain was skipped",
    );
    assertEqual(outcome.skipped[0].id, crewIds[2], "and it was the right one");
    await crew[0].login(crewNames[0], "testpass123");
    assertEqual(
      (await crew[0].me()).user?.username,
      crewNames[0],
      "signed in again",
    );
  });

  await test("deleting a selection is the admin's alone", async () => {
    assertEqual(
      await statusOf(
        mod.post("/api/admin/players/bulk", { action: "delete", ids: crewIds }),
      ),
      403,
      "a moderator cannot delete a selection",
    );
    const outcome = await admin.post<Outcome>("/api/admin/players/bulk", {
      action: "delete",
      ids: [crewIds[0], crewIds[1], "no-such-captain"],
    });
    assertEqual(outcome.done.length, 2, "two accounts deleted");
    assertEqual(
      outcome.skipped.length,
      1,
      "an unknown id is reported, not fatal",
    );
    assertEqual(
      outcome.skipped[0].displayName,
      null,
      "an unknown id has no name to report",
    );
    assertEqual(
      await statusOf(crew[0].login(crewNames[0], "testpass123")),
      401,
      "the deleted account is gone",
    );
    assertEqual(
      (await crew[2].me()).user?.username,
      crewNames[2],
      "the third captain is untouched",
    );
  });

  // The captain roster: export and import
  // Reads an error reply whole. The client above keeps only the message,
  // and a refused import also lists its problems.
  async function postRaw(client: TestClient, path: string, body: unknown) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${SESSION_COOKIE_NAME}=${client.sessionToken}`,
      },
      body: JSON.stringify(body),
    });
    return {
      status: res.status,
      body: (await res.json()) as {
        problems?: { row: number | null; code: string }[];
      },
    };
  }

  let exported: RosterFile | null = null;
  const entryFor = (username: string): RosterEntry => {
    const entry = exported?.captains.find((c) => c.username === username);
    if (!entry) throw new Error(`${username} is missing from the export`);
    return entry;
  };
  const imported = uniqueUsername("imp");
  let importFile: RosterFile | null = null;

  await test("only the admin can export or import the captain roster", async () => {
    assertEqual(
      await statusOf(mod.get("/api/admin/players/export")),
      403,
      "a moderator cannot export",
    );
    assertEqual(
      await statusOf(mod.post("/api/admin/players/import", { file: {} })),
      403,
      "a moderator cannot import",
    );
    assertEqual(
      await statusOf(crew[2].get("/api/admin/players/export")),
      403,
      "a captain cannot export",
    );
  });

  await test("the export carries every captain with a password hash that still signs them in, and is logged", async () => {
    exported = await admin.get<RosterFile>("/api/admin/players/export");
    assertEqual(exported.format, "portmasters_captains", "the format marker");
    assertEqual(exported.version, 1, "the version");
    const names = exported.captains.map((c) => c.username);
    for (const name of [adminName, modName, crewNames[2]]) {
      assert(names.includes(name), `${name} is in the export`);
    }
    assert(!names.includes(crewNames[0]), "a deleted account is not");
    const entry = entryFor(crewNames[2]);
    assertEqual(
      Object.keys(entry).join(","),
      "username,displayName,passwordHash,renownLevel",
      "exactly the four fields",
    );
    assertEqual(entry.displayName, "Crew 2", "the display name");
    assertEqual(entry.renownLevel, 1, "the Renown level");
    assert(
      verifyPassword("testpass123", entry.passwordHash),
      "the hash still matches the captain's password",
    );
    const log = await admin.get<Log>("/api/admin/log");
    assert(
      log.entries.some(
        (e) => e.action === "export" && e.actorName === admin.user!.displayName,
      ),
      "the export is logged with the admin's name",
    );
  });

  await test("a file with any invalid entry is refused whole, and nothing is written", async () => {
    const newcomer = uniqueUsername("bad");
    const hash = entryFor(crewNames[2]).passwordHash;
    const res = await postRaw(admin, "/api/admin/players/import", {
      apply: true,
      file: {
        ...exported,
        captains: [
          {
            username: newcomer,
            displayName: "Newcomer",
            passwordHash: hash,
            renownLevel: 2,
          },
          {
            username: "x",
            displayName: "Nobody",
            passwordHash: hash,
            renownLevel: 1,
          },
        ],
      },
    });
    assertEqual(res.status, 400, "refused");
    assert(
      !!res.body.problems?.some((p) => p.row === 2 && p.code === "username"),
      "the bad entry is named",
    );
    assertEqual(
      await statusOf(new TestClient(baseUrl).login(newcomer, "testpass123")),
      401,
      "the valid entry beside it was not created either",
    );
  });

  await test("a preview writes nothing, and the import then does exactly what it previewed", async () => {
    const crewEntry = entryFor(crewNames[2]);
    importFile = {
      ...exported!,
      captains: [
        // Same password hash, new name and level: updated.
        { ...crewEntry, displayName: "Crew Two", renownLevel: 5 },
        // Exactly as exported: unchanged.
        entryFor(modName),
        // A name this server has never seen: created.
        {
          username: imported,
          displayName: "Imported",
          passwordHash: crewEntry.passwordHash,
          renownLevel: 4,
        },
        // The admin's name under someone else's password: skipped, so a
        // file can never take over an account that already exists here.
        {
          username: adminName,
          displayName: "Usurper",
          passwordHash: crewEntry.passwordHash,
          renownLevel: 99,
        },
      ],
    };
    const preview = await admin.post<ImportResult>(
      "/api/admin/players/import",
      { file: importFile },
    );
    assertEqual(preview.applied, false, "without apply it is a preview");
    assertEqual(preview.created.map((c) => c.username).join(), imported, "new");
    assertEqual(
      preview.updated.map((c) => c.username).join(),
      crewNames[2],
      "updated",
    );
    assertEqual(preview.unchanged, 1, "unchanged");
    assertEqual(
      preview.skipped.map((c) => c.username).join(),
      adminName,
      "skipped",
    );
    assertEqual(
      await statusOf(new TestClient(baseUrl).login(imported, "testpass123")),
      401,
      "the preview created nobody",
    );

    const result = await admin.post<ImportResult>("/api/admin/players/import", {
      file: importFile,
      apply: true,
    });
    assertEqual(result.applied, true, "applied");
    assertEqual(
      JSON.stringify({ ...result, applied: false }),
      JSON.stringify(preview),
      "the import did exactly what the preview showed",
    );

    const newcomer = new TestClient(baseUrl);
    await newcomer.login(imported, "testpass123");
    assertEqual(
      newcomer.user?.displayName,
      "Imported",
      "the new captain signs in with the password behind the hash",
    );
    const { legacy } = await admin.get<{
      legacy: { renownLevel: number; renownXP: number };
    }>(`/api/legacy/${crewIds[2]}`);
    assertEqual(legacy.renownLevel, 5, "the Renown level was updated");
    assertEqual(legacy.renownXP, 1000, "with the XP that holds level 5");
    assertEqual(
      (await crew[2].me()).user?.displayName,
      "Crew Two",
      "the display name was updated, and the session kept",
    );
    const adminAgain = new TestClient(baseUrl);
    await adminAgain.login(adminName, "testpass123");
    const adminMe = (await adminAgain.me()).user;
    assertEqual(
      adminMe?.displayName,
      admin.user!.displayName,
      "the admin's own account is untouched",
    );
    assertEqual(adminMe?.role, "admin", "and still holds the seat");
    const log = await admin.get<Log>("/api/admin/log");
    assertEqual(
      log.entries.find((e) => e.action === "import")?.reason,
      "1 created, 1 updated, 1 unchanged, 1 skipped",
      "the import is logged with its counts",
    );
  });

  await test("importing the same file again changes nothing", async () => {
    const again = await admin.post<ImportResult>("/api/admin/players/import", {
      file: importFile,
      apply: true,
    });
    assertEqual(
      again.created.length + again.updated.length,
      0,
      "nothing left to write",
    );
    assertEqual(again.unchanged, 3, "everything it wrote now matches");
    assertEqual(
      again.skipped.length,
      1,
      "and the admin's name is still skipped",
    );
  });

  await test("an imported Renown unlock survives an interrupted profile request", async () => {
    const newcomer = new TestClient(baseUrl);
    await newcomer.login(imported, "testpass123");
    const { context, page } = await openAuthedPage(baseUrl, newcomer);
    try {
      await page.getByRole("button", { name: /Sail Alone/i }).click();
      await page.locator('[data-origin-id="smuggler"]').click();
      // A slow or failed second profile request used to reset fresh voyages
      // to level 1 and silently substitute the Free Trader.
      await page.route("**/api/legacy", (route) => route.abort());
      await page.getByRole("button", { name: "Begin Voyage" }).click();
      await atStep(page, "The Sea Chart").waitFor({ timeout: 30_000 });
      const { room } = await newcomer.getActiveRoom();
      assertEqual(room?.origin, "smuggler", "the server approved the Origin");
      const game = await newcomer.get<{ renownLevel: number }>(
        `/api/game/state?roomId=${room!.id}`,
      );
      assertEqual(game.renownLevel, 4, "the voyage carries the imported level");
      await fromMenu(page, "Hold");
      await page.locator('[data-origin="smuggler"]').waitFor({ timeout: 5000 });
    } finally {
      await context.close();
    }
  });

  await test("only the admin can clear the log, and the clear leaves its own entry behind", async () => {
    assertEqual(
      await statusOf(mod.delete("/api/admin/log")),
      403,
      "a moderator cannot clear the log",
    );
    const before = (await admin.get<Log>("/api/admin/log")).entries.length;
    assert(before > 5, "the log had a history to clear");
    const { removed } = await admin.delete<{ removed: number }>(
      "/api/admin/log",
    );
    assertEqual(removed, before, "every entry was removed");
    const after = (await admin.get<Log>("/api/admin/log")).entries;
    assertEqual(after.length, 1, "exactly one entry remains");
    assertEqual(after[0].action, "clear_log", "and it is the clear itself");
    assertEqual(
      after[0].actorName,
      admin.user!.displayName,
      "naming who cleared it",
    );
    assert(
      !!after[0].reason && after[0].reason.includes(String(before)),
      "and how many entries went",
    );
  });

  await test("a failed moderation log stays distinct from an empty log after changing languages", async () => {
    const { context, page } = await openAuthedPage(baseUrl, admin);
    try {
      await page.route("**/api/admin/log", (route) => route.abort(), {
        times: 1,
      });
      await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      await page
        .getByRole("heading", { name: "Harbor Office" })
        .waitFor({ timeout: 10_000 });
      await page
        .getByText(mod.user!.displayName)
        .first()
        .waitFor({ timeout: 10_000 });
      const body = await page.textContent("body");
      assert(
        !!body && body.includes("Moderation log"),
        "the log panel renders",
      );
      assert(
        !!body && body.includes("Moderator"),
        "the moderator badge renders",
      );
      const log = page.locator('[data-slot-name="log"]');
      await log
        .getByText("Could not load the moderation log")
        .waitFor({ timeout: 5000 });
      assertEqual(
        await log.getByText("Nothing recorded yet").count(),
        0,
        "no false empty state",
      );
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("radio", { name: "中文" }).check();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await log.getByText("无法载入审核日志").waitFor({ timeout: 5000 });
      await log.getByRole("button", { name: "再试一次" }).click();
      await log
        .getByText(/清空了审核日志.*移除了 \d+ 条记录/)
        .first()
        .waitFor({ timeout: 5000 });
    } finally {
      await context.close();
    }
  });

  await test("the console exports a file and imports one through its preview, in either language", async () => {
    const { context, page } = await openAuthedPage(baseUrl, admin);
    try {
      await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      await page
        .getByRole("heading", { name: "Harbor Office" })
        .waitFor({ timeout: 10_000 });

      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 10_000 }),
        page.getByRole("button", { name: "Export", exact: true }).click(),
      ]);
      assert(
        /^portmasters_captains_\d{8}\.json$/.test(download.suggestedFilename()),
        `the file is named for the day: ${download.suggestedFilename()}`,
      );
      const saved = JSON.parse(
        readFileSync((await download.path())!, "utf8"),
      ) as RosterFile;
      assert(
        saved.captains.some((c) => c.username === imported),
        "the download is the current roster",
      );

      // A broken file is explained in the browser and never sent.
      await page.getByRole("button", { name: "Import", exact: true }).click();
      const input = page.locator('input[type="file"]');
      await input.setInputFiles({
        name: "broken.json",
        mimeType: "application/json",
        buffer: Buffer.from("{ not a roster"),
      });
      await page
        .getByText("This file cannot be imported")
        .waitFor({ timeout: 10_000 });

      // A valid one goes through the preview, then lands.
      const webName = uniqueUsername("web");
      const hash = saved.captains.find(
        (c) => c.username === crewNames[2],
      )!.passwordHash;
      await input.setInputFiles({
        name: "roster.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            ...saved,
            captains: [
              {
                username: webName,
                displayName: "Web Captain",
                passwordHash: hash,
                renownLevel: 2,
              },
            ],
          }),
        ),
      });
      await page.getByText("Review the import").waitFor({ timeout: 10_000 });
      await page.getByRole("button", { name: "Import 1 captain" }).click();
      await page.getByText("Roster imported").waitFor({ timeout: 10_000 });
      const web = new TestClient(baseUrl);
      await web.login(webName, "testpass123");
      assertEqual(
        web.user?.displayName,
        "Web Captain",
        "the captain the browser imported can sign in",
      );

      // The same dialog in Chinese carries no English at all.
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("radio", { name: "中文" }).check();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "导入", exact: true }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByText("导入船长").waitFor({ timeout: 10_000 });
      const text = (await dialog.textContent()) ?? "";
      assert(!/[A-Za-z]/.test(text), `no English in Chinese: ${text}`);
    } finally {
      await context.close();
    }
  });

  await test("a moderator's console offers no export or import", async () => {
    const { context, page } = await openAuthedPage(baseUrl, mod);
    try {
      await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      await page
        .getByRole("heading", { name: "Harbor Office" })
        .waitFor({ timeout: 10_000 });
      await page.getByText("Moderation log").first().waitFor();
      assertEqual(
        await page.getByRole("button", { name: "Export", exact: true }).count(),
        0,
        "no export button",
      );
      assertEqual(
        await page.getByRole("button", { name: "Import", exact: true }).count(),
        0,
        "no import button",
      );
    } finally {
      await context.close();
    }
  });

  await test("the browser shows an ordinary captain a closed door once the seat is taken", async () => {
    const someone = new TestClient(baseUrl);
    await someone.register(uniqueUsername("vis"), "testpass123", "Visitor");
    const { context, page } = await openAuthedPage(baseUrl, someone);
    try {
      await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      await page
        .getByText("already has its admin")
        .waitFor({ timeout: 10_000 });
      const body = await page.textContent("body");
      assert(
        !!body && !body.includes("Take the seat"),
        "no key form once the seat is taken",
      );
      assert(
        !!body && !body.includes("Moderation log"),
        "no console for a player",
      );
    } finally {
      await context.close();
    }
  });

  await test("a bulk confirmation identifies every account, including namesakes, skipped bans and moderators", async () => {
    const captains = Array.from({ length: 8 }, (_, i) => ({
      ...entryFor(crewNames[2]),
      username: uniqueUsername(`pilot${i}`),
      displayName: "Watch Pilot",
    }));
    await admin.post("/api/admin/players/import", {
      file: { ...exported, captains },
      apply: true,
    });
    const { players } = await admin.get<Roster>(
      "/api/admin/players?q=Watch%20Pilot",
    );
    assertEqual(players.length, 8, "all eight namesakes are in the roster");
    await admin.post(`/api/admin/players/${players[0].id}/ban`, {
      reason: "Already banned",
    });
    await admin.post(`/api/admin/players/${players[1].id}/role`, {
      role: "moderator",
    });
    const { context, page } = await openAuthedPage(baseUrl, admin);
    try {
      await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      await page.getByRole("searchbox").fill("Watch Pilot");
      await page
        .locator(".pm-account")
        .filter({ hasText: "Watch Pilot" })
        .nth(7)
        .waitFor({ timeout: 8000 });
      await page
        .locator(".pm-account")
        .nth(8)
        .waitFor({ state: "detached", timeout: 8000 });
      await page
        .getByRole("checkbox", { name: "Select everyone on this page" })
        .check();
      const actions = page.getByRole("group", { name: "Act on the selection" });
      await actions.getByRole("button", { name: "Ban", exact: true }).click();
      const dialog = page.getByRole("dialog");
      await dialog
        .getByRole("button", { name: "Ban 7", exact: true })
        .waitFor({ timeout: 5000 });
      const text = await dialog.innerText();
      for (const p of players)
        assert(text.includes(`@${p.username}`), `preview names @${p.username}`);
      assert(
        text.includes(`@${players[0].username} (Already banned)`),
        "skipped account identified",
      );
      assert(
        text.includes("removes the moderator badge"),
        "loss of moderator role is disclosed",
      );
      await dialog.getByRole("button", { name: "Cancel" }).click();
      const after = await admin.get<Roster>(
        "/api/admin/players?q=Watch%20Pilot",
      );
      assertEqual(
        after.players.filter((p) => p.bannedAt).length,
        1,
        "cancel changes nothing",
      );
    } finally {
      await context.close();
    }
  });

  await test("role changes reach the Lobby and Office, and a ban signs both tabs out with the reason", async () => {
    const watcher = new TestClient(baseUrl);
    const { id } = await watcher.register(
      uniqueUsername("watch"),
      "testpass123",
      "Harbor Watcher",
    );
    const { context, page } = await openAuthedPage(baseUrl, watcher);
    try {
      const office = await context.newPage();
      await office.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      const door = office.getByText("already has its admin");
      await door.waitFor({ timeout: 8000 });
      const link = page.locator('a[href="/admin"]');
      const role = (role: string) =>
        admin.post(`/api/admin/players/${id}/role`, { role });
      await role("moderator");
      await link.waitFor({ timeout: 5000 });
      await office
        .getByText("Moderation log")
        .first()
        .waitFor({ timeout: 5000 });
      await role("player");
      await door.waitFor({ timeout: 5000 });
      await link.waitFor({ state: "detached", timeout: 5000 });
      assertEqual(
        await statusOf(watcher.get("/api/admin/players")),
        403,
        "dismissal revokes roster access",
      );
      await role("moderator");
      await office
        .getByText("Moderation log")
        .first()
        .waitFor({ timeout: 5000 });
      await admin.post(`/api/admin/players/${id}/ban`, {
        reason: "End of watch",
      });
      for (const tab of [page, office]) {
        await tab.getByText(/Reason: End of watch/).waitFor({ timeout: 5000 });
        await tab
          .locator('[autocomplete="username"]')
          .waitFor({ timeout: 5000 });
      }
      assertEqual(
        await statusOf(watcher.get("/api/admin/log")),
        401,
        "revoked session",
      );
    } finally {
      await context.close();
    }
  });

  await test("a missed ban closes the Office on reconnect and a fresh sign-in receives role changes", async () => {
    const watcher = new TestClient(baseUrl);
    const { id, username } = await watcher.register(
      uniqueUsername("ashore"),
      "testpass123",
      "Returning Watcher",
    );
    const { context, page } = await openAuthedPage(baseUrl, watcher);
    try {
      // Drop the connection as the ban arrives. The returning socket must
      // learn the session ended from its own handshake.
      let missed = false;
      await page.routeWebSocket(/\/socket\.io\//, (client) => {
        const server = client.connectToServer();
        let closed = false;
        server.onMessage((message) => {
          if (closed) return;
          if (
            typeof message === "string" &&
            message.startsWith('42["auth:revoked"')
          ) {
            closed = missed = true;
            void client.close();
            return;
          }
          client.send(message);
        });
      });
      await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      const door = page.getByText("already has its admin");
      const log = page.getByText("Moderation log").first();
      const promote = () =>
        admin.post(`/api/admin/players/${id}/role`, { role: "moderator" });
      await door.waitFor({ timeout: 8000 });
      await promote();
      await log.waitFor({ timeout: 5000 });
      await admin.post(`/api/admin/players/${id}/ban`, {
        reason: "Lost signal",
      });
      await page
        .getByText("Invalid or expired session")
        .waitFor({ timeout: 12000 });
      assert(missed, "the live revocation never reached the tab");
      assertEqual(await log.count(), 0, "no stale Office after reconnect");
      await admin.post(`/api/admin/players/${id}/unban`);
      await page.locator('[autocomplete="username"]').fill(username);
      await page
        .locator('[autocomplete="current-password"]')
        .fill("testpass123");
      await page.locator('button[type="submit"]').click();
      await door.waitFor({ timeout: 5000 });
      await promote();
      await log.waitFor({ timeout: 5000 });
    } finally {
      await context.close();
    }
  });

  await test("signing out in the Lobby closes the same session's Office but keeps a separate sign-in live", async () => {
    const watcher = new TestClient(baseUrl);
    const { id, username } = await watcher.register(
      uniqueUsername("relief"),
      "testpass123",
      "Relief Watcher",
    );
    const separate = new TestClient(baseUrl);
    await separate.login(username, "testpass123");
    const lobby = await openAuthedPage(baseUrl, watcher);
    const { room } = await separate.createRoom({
      name: "Relief Watch",
      isPublic: false,
    });
    const mate = new TestClient(baseUrl);
    await mate.register(uniqueUsername("relief"), "testpass123", "Watch Mate");
    await mate.joinRoomByCode(room.code);
    const other = await openAuthedPage(baseUrl, separate);
    try {
      const office = await lobby.context.newPage();
      await office.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      await office
        .getByText("already has its admin")
        .waitFor({ timeout: 8000 });
      await admin.post(`/api/admin/players/${id}/role`, { role: "moderator" });
      const log = office.getByText("Moderation log").first();
      const sail = other.page.getByRole("button", { name: /^Set sail with 2/ });
      await log.waitFor({ timeout: 5000 });
      await sail.waitFor({ timeout: 5000 });

      await office
        .getByRole("button", { name: "Settings", exact: true })
        .click();
      await office.route(
        "**/api/auth/logout",
        (route) => route.fulfill({ status: 503, json: {} }),
        { times: 1 },
      );
      await office.getByRole("button", { name: "Sign out" }).click();
      await office
        .getByText("Could not sign out. Please try again.", { exact: true })
        .waitFor({ timeout: 5000 });
      assertEqual(
        (await watcher.me()).user?.id,
        id,
        "failed request kept the session",
      );

      await lobby.page
        .getByRole("button", { name: "Settings", exact: true })
        .click();
      await lobby.page.getByRole("button", { name: "Sign out" }).click();
      await lobby.page
        .locator('[autocomplete="username"]')
        .waitFor({ timeout: 5000 });
      await office
        .locator('[autocomplete="username"]')
        .waitFor({ timeout: 5000 });
      assertEqual(await log.count(), 0, "no stale roster or log");
      assertEqual((await watcher.me()).user, null, "the shared session ended");
      assertEqual((await separate.me()).user?.id, id, "other session retained");
      assertEqual(
        (await mate.getActiveRoom()).room?.host.id,
        id,
        "other session still hosts",
      );
      await sail.click({ timeout: 5000 });
      await other.page
        .locator("[data-draft]:enabled")
        .first()
        .waitFor({ timeout: 5000 });
    } finally {
      await Promise.all([lobby.context.close(), other.context.close()]);
    }
  });

  await test("removing a host mid-draft releases the ready gate and preserves the successor's voyage", async () => {
    const host = new TestClient(baseUrl);
    const next = new TestClient(baseUrl);
    await host.register(uniqueUsername("host"), "testpass123", "Outgoing Host");
    await next.register(uniqueUsername("next"), "testpass123", "New Host");
    const { room } = await host.createRoom({
      name: "Changing Watch",
      isPublic: false,
    });
    await next.joinRoomByCode(room.code);
    const a = await openAuthedPage(baseUrl, host);
    const b = await openAuthedPage(baseUrl, next);
    try {
      await a.page.getByRole("button", { name: /^Set sail with 2/ }).click();
      await lockInBoon(b.page);
      await b.page
        .getByText("1/2 ready", { exact: true })
        .waitFor({ timeout: 8000 });
      await mod.post(`/api/admin/players/${host.user!.id}/ban`, {
        reason: "Change of watch",
      });
      await a.page
        .getByText(/Reason: Change of watch/)
        .waitFor({ timeout: 8000 });
      await atMarket(b.page).waitFor({ timeout: 8000 });
      const active = (await next.getActiveRoom()).room;
      assertEqual(active?.host.id, next.user!.id, "host handed on");
      assertEqual(active?.id, room.id, "same voyage");
      assertEqual(active?.memberCount, 1, "no stale seat");
    } finally {
      await a.context.close();
      await b.context.close();
    }
  });
}

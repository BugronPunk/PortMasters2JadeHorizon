import Database from "better-sqlite3";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, statusOf, uniqueUsername } from "../api";
import { atStep, fromMenu, openAuthedPage } from "../browser";
import { framesAcrossPages } from "./manuals";

export async function runOff(fleetOffUrl: string): Promise<void> {
  suite("E2E: with Fleet switched off, a shared Harbor shows no Fleet screen");

  const host = new TestClient(fleetOffUrl);
  await host.register(
    uniqueUsername("fleetOff"),
    "testpass123",
    "Harbor Captain",
  );
  await host.createRoom({
    name: "Fleet Off Harbor",
    difficulty: "fair_winds",
    mode: "horizon",
    sharedChart: true,
  });

  const { context, page } = await openAuthedPage(fleetOffUrl, host);
  try {
    await test("the flag is off and no charter is offered", async () => {
      const flag = await host.get<{ enabled?: unknown }>("/api/fleet");
      assert(
        flag.enabled === false,
        "expected /api/fleet to report Fleet switched off on this instance",
      );
      // Wait for the harbor itself to render (its header names the room)
      // before asserting that nothing Fleet related appeared. A shared
      // harbor with one captain cannot sail yet, so the room name is the
      // stable landmark here.
      await page
        .getByText("Fleet Off Harbor", { exact: true })
        .first()
        .waitFor({ state: "visible", timeout: 10_000 });
      // The one off flag check runs after mount; give its reply time to
      // land before declaring that no Fleet screen appeared.
      await page.waitForTimeout(1200);
      assert(
        (await page.locator('[data-fleet="charter"]').count()) === 0,
        "expected no charter card when Fleet is switched off",
      );
      assert(
        (await page
          .getByRole("button", { name: "Charter as a Fleet" })
          .count()) === 0,
        "expected no Charter as a Fleet button when Fleet is switched off",
      );
      await page.getByRole("button", { name: "See all twelve" }).click();
      assertEqual(
        await page.locator('[data-origin-id="dragon_debtor"]').count(),
        1,
        "expected the origin picker to be on screen",
      );
      assertEqual(
        await page.getByText("In a Fleet Voyage").count(),
        0,
        "expected no origin to speak of a Fleet Voyage",
      );
    });
  } finally {
    await context.close();
  }
}

function unlockThinPurses(dbPath: string, userId: string) {
  const db = new Database(dbPath, { fileMustExist: true });
  try {
    db.prepare(
      "INSERT INTO CaptainLegacy (id, userId, statsByDifficulty, updatedAt) VALUES (?, ?, ?, ?)",
    ).run(
      userId,
      userId,
      JSON.stringify({
        "horizon:fair_winds": { highestSeal: 5, highestFleetEnsign: 5 },
      }),
      new Date().toISOString(),
    );
  } finally {
    db.close();
  }
}

async function checkHostTransfer(fleetOnUrl: string, dbPath: string) {
  await test("a new host sees their own Ensign unlocks before sailing", async () => {
    const host = new TestClient(fleetOnUrl);
    const guest = new TestClient(fleetOnUrl);
    const user = await host.register(
      uniqueUsername("oldHost"),
      "testpass123",
      "Admiral",
    );
    await guest.register(uniqueUsername("newHost"), "testpass123", "Mate");
    // Only this isolated server's original host can select Seal and Ensign VI.
    unlockThinPurses(dbPath, user.id);
    const { room } = await host.createRoom({
      name: "Change of Watch",
      difficulty: "fair_winds",
      mode: "horizon",
      seal: 6,
      sharedChart: true,
    });
    await guest.joinRoomByCode(room.code);
    const next = await openAuthedPage(fleetOnUrl, guest);
    const first = await openAuthedPage(fleetOnUrl, host);
    try {
      await first.page
        .getByRole("button", { name: "Charter as a Fleet" })
        .click();
      const setup = { name: /Set up the Fleet/i };
      await first.page.getByRole("button", setup).click();
      // Leave the guest's Origin picker open while the host adds and removes
      // Thin Purses. Each hardship takes 20 from the Free Trader's 100 Gold.
      await next.page.getByRole("button", { name: "See all twelve" }).click();
      const purse = next.page.locator(
        '.pm-origin [data-shown="true"] .pm-origin-purse',
      );
      await purse.getByText("80", { exact: true }).waitFor({ timeout: 5_000 });
      await first.page.locator('[data-fleet-ensign-pick="6"]').click();
      await purse.getByText("60", { exact: true }).waitFor({ timeout: 5_000 });
      await first.page.locator('[data-fleet-ensign-pick="3"]').click();
      await purse.getByText("80", { exact: true }).waitFor({ timeout: 5_000 });
      await next.page.keyboard.press("Escape");
      await next.page.getByRole("dialog").waitFor({ state: "hidden" });
      await next.page.locator('[data-fleet-ensign="3"]').waitFor();
      await first.page.keyboard.press("Escape");
      await first.page.getByRole("dialog").waitFor({ state: "hidden" });
      // Neither captain claimed a role, so there is no role-change event.
      // Leave first flushes the host's save and awaits the membership change.
      // Separate that round trip from the roster update and Ensign refresh.
      const [departure] = await Promise.all([
        first.page.waitForResponse((response) =>
          response.url().endsWith(`/api/rooms/${room.id}/leave`),
        ),
        fromMenu(first.page, "Leave"),
      ]);
      assert(departure.ok(), `leave returned ${departure.status()}`);
      await next.page.getByRole("button", setup).click();
      const picker = next.page.locator("[data-fleet-ensigns]");
      // Only the host sees the picker. Once that authority arrives, their
      // own Ensign unlocks must replace the old host's on the same page.
      await picker.locator('[data-fleet-ensign-pick="1"]').waitFor();
      await picker
        .locator('[data-fleet-ensign-pick="2"]:disabled')
        .waitFor({ timeout: 5_000 });
      await picker
        .locator('[data-fleet-ensign-pick="3"][aria-pressed="true"]:disabled')
        .waitFor();
      await picker.locator('[data-fleet-ensign-pick="1"]').click();
      await next.page.locator('[data-fleet-ensign="1"]').waitFor();
    } finally {
      await next.context.close();
      await first.context.close();
    }
  });
}

async function checkDelayedCharter(url: string, dbPath: string) {
  await test("a missed charter still applies Thin Purses and shows the Fleet's launch bills", async () => {
    const crew = await Promise.all(
      ["Host", "Live", "Catchup"].map(async (name) => {
        const captain = new TestClient(url);
        await captain.register(uniqueUsername("charter"), "testpass123", name);
        return captain;
      }),
    );
    unlockThinPurses(dbPath, crew[0].user!.id);
    const { room } = await crew[0].createRoom({
      name: "Late Dispatch",
      difficulty: "fair_winds",
      mode: "horizon",
      sharedChart: true,
    });
    for (const mate of crew.slice(1)) await mate.joinRoomByCode(room.code);
    const missed = [0, 0, 0];
    const sessions = await Promise.all(
      crew.map((c, i) =>
        openAuthedPage(url, c, undefined, async (page) => {
          if (!i) return;
          await page.routeWebSocket(/\/socket\.io\//, (client) => {
            const upstream = client.connectToServer();
            upstream.onMessage((message) => {
              if (typeof message === "string") {
                if (
                  message.startsWith('42["fleet:state"') &&
                  message.includes('"chartered":true')
                ) {
                  missed[i]++;
                  return;
                }
                // One guest only has the checkpoint, the other only the live start.
                if (i === 2 && message.startsWith('42["room:started"')) return;
                if (i === 1 && message.startsWith('42["phase:ready_update"'))
                  return;
              }
              client.send(message);
            });
          });
        }),
      ),
    );
    try {
      const host = sessions[0].page;
      for (const { page } of sessions.slice(1))
        await page
          .locator('[data-fleet="charter-wait"]')
          .waitFor({ timeout: 12_000 });
      await host.getByRole("button", { name: "Charter as a Fleet" }).click();
      await host
        .locator('[data-fleet="chartered"]')
        .waitFor({ timeout: 12_000 });
      await host.getByRole("button", { name: /Set up the Fleet/i }).click();
      await host.locator('[data-fleet-ensign-pick="6"]').click();
      await host
        .locator('[data-fleet-ensign-pick="6"][aria-pressed="true"]')
        .waitFor();
      await host.keyboard.press("Escape");
      await host.getByRole("dialog").waitFor({ state: "hidden" });
      await host.getByRole("button", { name: /^Set sail with 3/ }).click();
      for (const [i, { page }] of sessions.entries()) {
        await atStep(page, "The Sea Chart").waitFor({ timeout: 12_000 });
        assertEqual(
          await page.locator(".pm-vital-value").first().textContent(),
          "80",
          `captain ${i}: exactly one Ensign penalty before any chart action`,
        );
        if (!i) continue;
        assert(missed[i] > 0, "the guest missed the charter");
        await page.getByRole("button", { name: /^News/ }).click();
        const news = page.getByRole("dialog");
        const text = await news.innerText();
        for (const share of [45, 120])
          assert(
            text.includes(`The Treasury pays your ${share} Gold share`),
            `guest ${i}: ${text}`,
          );
        assert(
          !/Tribute: pay|Levy: deliver|Feat:/.test(text),
          "no personal bill in Fleet news",
        );
      }
    } finally {
      await Promise.all(sessions.map((s) => s.context.close()));
    }
  });
}

async function checkMissedReceipt(url: string, dbPath: string) {
  await test("a missed Fleet receipt reconciles the purse and preserves a pending vote", async () => {
    const host = new TestClient(url);
    const guest = new TestClient(url);
    await host.register(uniqueUsername("treasury"), "testpass123");
    await guest.register(uniqueUsername("mate"), "testpass123");
    const { room } = await host.createRoom({
      name: "Treasury receipts",
      difficulty: "fair_winds",
      mode: "horizon",
      sharedChart: true,
    });
    // This shared chart opens with Yangzhou and Hangzhou, neither with
    // a Tiding. Pin its seed before the browsers connect.
    const roomId = "cfleetreceipts00000000000";
    const db = new Database(dbPath, { fileMustExist: true });
    try {
      db.pragma("foreign_keys = ON");
      assertEqual(
        db.prepare("UPDATE Room SET id = ? WHERE id = ?").run(roomId, room.id)
          .changes,
        1,
        "seed the shared chart",
      );
    } finally {
      db.close();
    }
    await guest.joinRoomByCode(room.code);
    const mate = await openAuthedPage(url, guest);
    let dropped = false;
    const { page, context } = await openAuthedPage(
      url,
      host,
      undefined,
      async (page) => {
        await page.routeWebSocket(/\/socket\.io\//, (client) => {
          const server = client.connectToServer();
          server.onMessage((message) => {
            if (
              !dropped &&
              typeof message === "string" &&
              message.startsWith('42["fleet:deposited"')
            ) {
              dropped = true;
              return;
            }
            client.send(message);
          });
        });
      },
    );
    try {
      await page.getByRole("button", { name: "Charter as a Fleet" }).click();
      await page.locator('[data-fleet="chartered"]').waitFor();
      await page.getByRole("button", { name: /^Set sail with/ }).click();
      await page.locator('[data-fleet="bar"]').waitFor();
      // Resolve the chart choice before depositing. Avoid a Tiding that
      // could spend Gold or lock the course independently of the vote.
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().endsWith("/api/game/state") &&
            r.request().method() === "PUT" &&
            r.ok() &&
            !!r.request().postDataJSON().data.portOfCall,
          { timeout: 8000 },
        ),
        page
          .locator(".pm-port")
          .filter({ hasNotText: "Tiding" })
          .first()
          .click(),
      ]);
      const gold = Number(
        await page.locator(".pm-vital-value").first().textContent(),
      );
      await page.getByRole("button", { name: "Fleet", exact: true }).click();
      const treasury = page.locator(".pm-fleet-treasury");
      await treasury.getByRole("textbox", { name: "Deposit" }).fill("17");
      await treasury.getByRole("button", { name: "Deposit" }).click();
      await treasury
        .getByText("17", { exact: true })
        .waitFor({ timeout: 5000 });
      assert(dropped, "only the private receipt was lost");
      await page.keyboard.press("Escape");

      // The Treasury broadcast contains no private debit. The first save
      // after it must recover the missing receipt without losing the vote.
      const votes: number[] = [];
      page.on("response", (r) => {
        if (
          r.url().endsWith("/api/game/state") &&
          r.request().method() === "PUT" &&
          r.request().postDataJSON().data.pendingReady
        )
          votes.push(r.status());
      });
      await page.getByRole("button", { name: /^Set sail for/ }).click();
      await page
        .getByText("1/2 ready", { exact: true })
        .first()
        .waitFor({ timeout: 8000 });
      assert(
        votes.includes(409) && votes.at(-1) === 200,
        "the rejected vote was saved on retry",
      );
      const saved = JSON.parse((await host.getGameState(roomId)).state!);
      assertEqual(saved.fleetDebits.sequence, 1, "one receipt");
      assertEqual(saved.money, gold - 17, "one debit");
      assertEqual(saved.pendingReady?.phase, "chart", "chart vote retained");
    } finally {
      await context.close();
      await mate.context.close();
    }
  });
}

export async function runOn(fleetOnUrl: string, dbPath: string): Promise<void> {
  suite("E2E: Fleet Voyage charters, sails and keeps its log");
  await checkHostTransfer(fleetOnUrl, dbPath);
  await checkDelayedCharter(fleetOnUrl, dbPath);
  await checkMissedReceipt(fleetOnUrl, dbPath);

  const host = new TestClient(fleetOnUrl);
  await host.register(uniqueUsername("fleetA"), "testpass123", "Fleet Admiral");
  const { room } = await host.createRoom({
    name: "Fleet Harbor",
    difficulty: "fair_winds",
    mode: "horizon",
    // A fleet needs one Sea Chart for the whole harbor, so Rendezvous can
    // name the assessor's port to every captain.
    sharedChart: true,
  });

  const guest = new TestClient(fleetOnUrl);
  await guest.register(uniqueUsername("fleetB"), "testpass123", "Fleet Mate");
  await guest.joinRoomByCode(room.code);

  // The guest's tab opens first, so its Fleet subscription is certainly
  // listening by the time the host's charter card is on screen.
  const { context: ctxB, page: pageB } = await openAuthedPage(
    fleetOnUrl,
    guest,
  );
  const { context: ctxA, page: pageA } = await openAuthedPage(fleetOnUrl, host);
  try {
    await test("Fleet is on, and only the host is offered the charter", async () => {
      const flag = await host.get<{ enabled?: unknown }>("/api/fleet");
      assert(
        flag.enabled === true,
        "expected /api/fleet to report Fleet switched on for this instance",
      );
      await pageA
        .locator('[data-fleet="charter"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      assert(
        (await pageB.locator('[data-fleet="charter"]').count()) === 0,
        "expected the guest not to see the host's charter card",
      );
      // The guest is told the host can charter, without a button of its own.
      await pageB
        .locator('[data-fleet="charter-wait"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      assert(
        (await pageB
          .getByRole("button", { name: "Charter as a Fleet" })
          .count()) === 0,
        "expected no Charter as a Fleet button for a captain who is not the host",
      );
    });

    await test("chartering opens the roster, and the host's Ensign reaches every captain", async () => {
      await pageA.getByRole("button", { name: "Charter as a Fleet" }).click();
      await pageA
        .locator('[data-fleet="chartered"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      // The guest is not the host, but the chartered state and the roster
      // broadcast reach every captain in the harbor.
      await pageB
        .locator('[data-fleet="chartered"]')
        .waitFor({ state: "visible", timeout: 10_000 });

      // A host who has won no Fleet Triumph has only Ensign I open, so the
      // one above it is still locked. The pickers sit in the setup dialog,
      // keeping the card before the voyage a single summary row.
      await pageA.getByRole("button", { name: /Set up the Fleet/i }).click();
      const setup = pageA.getByRole("dialog");
      await setup.waitFor({ state: "visible", timeout: 5000 });
      assert(
        await setup.locator('[data-fleet-ensign-pick="2"]').isDisabled(),
        "expected Ensign II to be locked for a host with no Fleet Triumph yet",
      );
      await setup.locator('[data-fleet-ensign-pick="1"]').click();
      await pageA
        .locator('[data-fleet-ensign="1"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      await pageB
        .locator('[data-fleet-ensign="1"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      assertEqual(
        await setup
          .locator('[data-fleet-ensign-pick="1"]')
          .getAttribute("aria-pressed"),
        "true",
        "expected the chosen Ensign to read as pressed",
      );
      await pageA.keyboard.press("Escape");
      await setup.waitFor({ state: "hidden", timeout: 5000 });
    });

    await test("starting the voyage shows the Fleet bar and the briefing to every captain", async () => {
      await pageA.getByRole("button", { name: /^Set sail with/ }).click();
      await atStep(pageA, "The Sea Chart").waitFor({ timeout: 10_000 });
      await atStep(pageB, "The Sea Chart").waitFor({ timeout: 10_000 });

      await pageA
        .locator('[data-fleet="bar"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      await pageB
        .locator('[data-fleet="bar"]')
        .waitFor({ state: "visible", timeout: 10_000 });

      await pageA.getByRole("button", { name: "Fleet", exact: true }).click();
      const dialog = pageA.getByRole("dialog");
      await dialog.waitFor({ state: "visible", timeout: 5000 });
      await dialog
        .locator('[data-fleet-ensign-state="1"]')
        .waitFor({ state: "visible", timeout: 5000 });
      await dialog.getByRole("tab", { name: "Log" }).click();
      await dialog
        .getByText(/The fleet sails under the Rising Gale Ensign/)
        .waitFor({ timeout: 5000 });
      await pageA.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden", timeout: 5000 });
    });

    await test("the launch announcement quotes the Fleet Treasury's shares", async () => {
      await pageA.getByRole("button", { name: /^News/ }).click();
      const news = pageA.getByRole("dialog");
      await news.waitFor({ state: "visible", timeout: 5000 });
      for (const amount of [45, 120]) {
        await news
          .getByText(`The Treasury pays your ${amount} Gold share`)
          .waitFor({ timeout: 5000 });
      }
      assertEqual(
        await news.getByText(/Tribute: pay|Levy: deliver|Feat:/).count(),
        0,
        "there is no conflicting personal demand",
      );
      await pageA.keyboard.press("Escape");
      await news.waitFor({ state: "hidden", timeout: 5000 });
    });

    await test("the Fleet bar fits a phone in landscape, an iPad and a laptop", async () => {
      const viewports = [
        { name: "phone landscape", width: 844, height: 390 },
        { name: "iPad landscape", width: 1024, height: 768 },
        { name: "laptop", width: 1280, height: 800 },
      ];
      for (const vp of viewports) {
        await pageA.setViewportSize({ width: vp.width, height: vp.height });
        await pageA.waitForTimeout(250);
        const overflow = await pageA.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        assert(
          overflow <= 1,
          `expected no sideways scrolling on ${vp.name}, but the page overflows by ${overflow}px`,
        );
        const box = await pageA.locator('[data-fleet="bar"]').boundingBox();
        assert(
          !!box &&
            box.x >= -1 &&
            box.x + box.width <= vp.width + 1 &&
            box.y >= -1 &&
            box.y + box.height <= vp.height + 1,
          `expected the Fleet bar to fit inside a ${vp.width}x${vp.height} ${vp.name}`,
        );
        // The dock is the header's second line, above the play area, so it
        // never takes height from the phase the way a panel under it would.
        const stage = await atStep(pageA, "The Sea Chart").boundingBox();
        assert(
          !!box && !!stage && box.y + box.height <= stage.y,
          `expected the Fleet dock to sit above the play area on ${vp.name}`,
        );
      }
    });

    await test("the Fleet briefing and guide use the width instead of one tall column", async () => {
      await pageA.setViewportSize({ width: 1280, height: 800 });
      await pageA.waitForTimeout(200);
      await pageA.getByRole("button", { name: "Fleet", exact: true }).click();
      const briefing = pageA.getByRole("dialog", { name: /Fleet Voyage/ });
      await briefing.waitFor({ state: "visible", timeout: 5000 });
      const briefingBox = await briefing.boundingBox();
      assert(
        !!briefingBox && briefingBox.width > 700,
        "expected the Fleet briefing in two columns on a laptop",
      );
      // The glance stays beside every page, and only one page shows.
      const glance = briefing.locator("[data-fleet-status]");
      for (const [name, part] of [
        ["Trade", "[data-fleet-commissions]"],
        ["Council", "[data-fleet-council]"],
        ["Orders", "[data-fleet-red-sails-panel]"],
      ]) {
        await briefing.getByRole("tab", { name }).click();
        await briefing.locator(part).waitFor({ timeout: 5000 });
        assert(await glance.isVisible(), `expected the glance beside ${name}`);
        assertEqual(
          await briefing.getByRole("tabpanel").count(),
          1,
          `expected one page at a time on ${name}`,
        );
      }

      // Upright, the glance is the first page instead.
      await pageA.setViewportSize({ width: 390, height: 844 });
      await briefing.getByRole("tab", { name: "Fleet" }).click();
      await glance.waitFor({ state: "visible", timeout: 5000 });
      await briefing.getByRole("tab", { name: "Orders" }).click();
      await glance.waitFor({ state: "detached", timeout: 5000 });
      await pageA.setViewportSize({ width: 1280, height: 800 });
      await glance.waitFor({ state: "visible", timeout: 5000 });

      // The guide opens over the briefing, from its own button.
      await briefing.getByRole("button", { name: "How a fleet sails" }).click();
      const guide = pageA.getByRole("dialog", { name: "How a fleet sails" });
      await guide.waitFor({ state: "visible", timeout: 5000 });
      const guideBox = await guide.boundingBox();
      assert(
        !!guideBox && guideBox.width > guideBox.height,
        "expected the Fleet guide wider than it is tall",
      );
      const { pages, frames } = await framesAcrossPages(pageA);
      assertEqual(pages, 12, "expected a page per Fleet rule");
      assertEqual(frames, 1, "expected one frame across the Fleet guide");
      await guide
        .locator(".pm-manual-tab", { hasText: "The Fleet Tribute" })
        .click();
      await guide
        .locator(".pm-manual-page")
        .getByText(/before the final.*Jade Curio.*Fallen Prince/i)
        .waitFor({ timeout: 5_000 });
      await pageA.keyboard.press("Escape");
      await guide.waitFor({ state: "hidden", timeout: 5000 });
      await pageA.keyboard.press("Escape");
      await briefing.waitFor({ state: "hidden", timeout: 5000 });
    });

    await test("a Fleet deposit survives a delayed autosave and a reload", async () => {
      const previous = JSON.parse((await host.getGameState(room.id)).state!);
      await pageA.getByRole("button", { name: "Fleet", exact: true }).click();
      const treasury = pageA.locator(".pm-fleet-treasury");
      await treasury.getByRole("textbox", { name: "Deposit" }).fill("17");
      await treasury.getByRole("button", { name: "Deposit" }).click();
      const balance = `${previous.money - 17} Gold`;
      await treasury
        .getByText(balance, { exact: true })
        .waitFor({ timeout: 5000 });
      await treasury
        .getByText("17", { exact: true })
        .waitFor({ timeout: 5000 });
      // Even a later local revision based on the pre-transfer purse
      // cannot undo the committed debit.
      assertEqual(
        await statusOf(
          host.putGameState(room.id, {
            ...previous,
            saveRevision: (previous.saveRevision ?? 0) + 1000,
          }),
        ),
        409,
        "rejected a stale receipt",
      );
      await pageA.reload({ waitUntil: "networkidle" });
      await pageA.getByRole("button", { name: "Fleet", exact: true }).click();
      await treasury
        .getByText(balance, { exact: true })
        .waitFor({ timeout: 5000 });
      await treasury
        .getByText("17", { exact: true })
        .waitFor({ timeout: 5000 });
      await pageA.keyboard.press("Escape");
    });

    await test("the Fleet log is read back from the stored fleet state after a reload", async () => {
      // The first request can reach the socket before room:join has
      // finished. Lose that request and require recovery on this same tab.
      let missed = false;
      await pageB.routeWebSocket(/\/socket\.io\//, (client) => {
        const server = client.connectToServer();
        client.onMessage((message) => {
          if (
            !missed &&
            typeof message === "string" &&
            message.startsWith('42["fleet:state"')
          ) {
            missed = true;
            return;
          }
          server.send(message);
        });
      });
      await pageB.reload({ waitUntil: "networkidle" });
      await atStep(pageB, "The Sea Chart").waitFor({ timeout: 10_000 });
      await pageB
        .locator('[data-fleet="bar"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      assert(missed, "dropped one private Fleet state request");
      await pageB.getByRole("button", { name: "Fleet", exact: true }).click();
      const dialog = pageB.getByRole("dialog");
      await dialog.getByRole("tab", { name: "Log" }).click();
      await dialog
        .getByText(/The fleet sails under the Rising Gale Ensign/)
        .waitFor({ timeout: 5000 });
    });

    await test("a captain who leaves mid voyage is shown as departed, and is not expected back", async () => {
      await pageB.keyboard.press("Escape");
      await pageB.getByRole("dialog").waitFor({ state: "hidden" });
      await fromMenu(pageB, "Leave");
      // The crew has set sail, so leaving is asked about first.
      await pageB.locator("[data-leave-confirm]").click();
      await pageA.getByRole("button", { name: "Fleet", exact: true }).click();
      const dialog = pageA.getByRole("dialog");
      await dialog
        .getByText("Departed", { exact: true })
        .waitFor({ timeout: 10_000 });
      await dialog.getByRole("tab", { name: "Log" }).click();
      await dialog
        .getByText(/Fleet Mate is laid up for the rest of the voyage/)
        .first()
        .waitFor({ timeout: 5000 });
    });

    await test("a delayed Fleet reply cannot charter the next voyage", async () => {
      // Keep a copy of an actual at-sea packet, then deliver it after
      // the server has confirmed that the new voyage is unchartered.
      let previous = "";
      let replayed = false;
      await pageA.routeWebSocket(/\/socket\.io\//, (client) => {
        const server = client.connectToServer();
        server.onMessage((message) => {
          if (
            typeof message === "string" &&
            message.startsWith('42["fleet:state"')
          ) {
            const [, data] = JSON.parse(message.slice(2));
            if (data.chartered && data.state) previous = message;
            if (!data.chartered && data.voyageEpoch === 1 && previous) {
              client.send(message);
              client.send(previous);
              replayed = true;
              return;
            }
          }
          client.send(message);
        });
      });
      await pageA.reload({ waitUntil: "networkidle" });
      await pageA.locator('[data-fleet="bar"]').waitFor({ timeout: 10_000 });
      assert(!!previous, "captured the previous Fleet");
      await pageA.keyboard.press("Control+r");
      await pageA.getByRole("button", { name: "Restart for Everyone" }).click();
      const charter = pageA.locator('[data-fleet="charter"]');
      for (let i = 0; i < 100 && !replayed; i++)
        await pageA.waitForTimeout(100);
      assert(replayed, "replayed the old packet after the unchartered state");
      await pageA.waitForTimeout(350);
      assert(
        await charter.isVisible(),
        "the new voyage still offers a charter",
      );
      assertEqual(
        await pageA.locator('[data-fleet="chartered"]').count(),
        0,
        "old crew is gone",
      );
    });
  } finally {
    await ctxA.close();
    await ctxB.close();
  }

  await test("a harbor without the Shared Sea Chart tells its host why it cannot sail as a fleet", async () => {
    const captain = new TestClient(fleetOnUrl);
    await captain.register(
      uniqueUsername("fleetC"),
      "testpass123",
      "Chart Keeper",
    );
    await captain.createRoom({
      name: "Personal Chart Harbor",
      difficulty: "fair_winds",
      mode: "horizon",
      sharedChart: false,
    });
    const { context, page } = await openAuthedPage(fleetOnUrl, captain);
    try {
      await page
        .locator('[data-fleet="charter-closed"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      assert(
        (await page
          .getByRole("button", { name: "Charter as a Fleet" })
          .count()) === 0,
        "expected no Charter as a Fleet button without the Shared Sea Chart",
      );
      await page.getByRole("button", { name: "See all twelve" }).click();
      assertEqual(
        await page.getByText("In a Fleet Voyage").count(),
        2,
        "expected the two origins a fleet changes to say so",
      );
    } finally {
      await context.close();
    }
  });

  await test("a chartered harbor with five captains stays in harbor", async () => {
    const admiral = new TestClient(fleetOnUrl);
    await admiral.register(
      uniqueUsername("fleetD"),
      "testpass123",
      "Crowded Admiral",
    );
    const { room: crowded } = await admiral.createRoom({
      name: "Crowded Fleet Harbor",
      difficulty: "fair_winds",
      mode: "horizon",
      sharedChart: true,
    });
    for (let i = 1; i <= 4; i++) {
      const mate = new TestClient(fleetOnUrl);
      await mate.register(
        uniqueUsername(`fleetE${i}`),
        "testpass123",
        `Crowded Mate ${i}`,
      );
      await mate.joinRoomByCode(crowded.code);
    }
    const { context, page } = await openAuthedPage(fleetOnUrl, admiral);
    try {
      await page.getByRole("button", { name: "Charter as a Fleet" }).click();
      await page
        .locator('[data-fleet="chartered"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      await page.getByRole("button", { name: /^Set sail with/ }).click();
      await page
        .getByText(
          "A fleet can hold at most four captains. The extra captains must leave the harbor before the fleet sets sail.",
          { exact: true },
        )
        .waitFor({ timeout: 10_000 });
      assert(
        (await atStep(page, "The Sea Chart").count()) === 0,
        "expected the crowded fleet to stay on the Welcome screen",
      );
    } finally {
      await context.close();
    }
  });
}

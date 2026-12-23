// =====================================================================
// [HORIZON 01] The Solo Voyages test list asks for an end to end scenario
// that sails alone into round two. The pure logic suites already prove the
// engine's solo rules; only a real browser can show that the room starts
// itself, the ready bar stays hidden, barter never appears, and the round
// boundary lands back on the boon draft.
// =====================================================================
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername, statusOf } from "../api";
import { openAuthedPage } from "../browser";

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: a solo voyage starts itself and sails into round two");

  const captain = new TestClient(baseUrl);
  await captain.register(uniqueUsername("solo"), "testpass123", "Solo Captain");
  const { room } = await captain.createRoom({
    name: "Solitary Passage",
    difficulty: "fair_winds",
    solo: true,
    // [HORIZON 07] Sail alone as the Silk Heiress: a Renown 1 origin whose
    // loadout a browser can check on the Hold and Ship tabs.
    origin: "silk_heiress",
  });

  await test("a solo room is private, a Horizon Voyage, and turns a second captain away", async () => {
    assert(room.solo, "expected the created room to be a solo voyage");
    assert(
      room.mode === "horizon",
      `expected a solo room to be a Horizon Voyage, got ${room.mode}`,
    );
    assertEqual(
      room.origin,
      "silk_heiress",
      "expected the room to keep the origin it was created with",
    );
    assert(!room.isPublic, "expected a solo room to be created private");
    const active = await captain.getActiveRoom();
    assertEqual(
      active.room?.id,
      room.id,
      "expected the solo room to be the captain's active room",
    );

    const outsider = new TestClient(baseUrl);
    await outsider.register(uniqueUsername("soloX"), "testpass123", "Outsider");
    assertEqual(
      await statusOf(outsider.joinRoomByCode(room.code)),
      403,
      "expected the join to be refused",
    );
    const listed = await outsider.get<{ rooms: { id: string }[] }>(
      "/api/rooms",
    );
    assert(
      !listed.rooms.some((r) => r.id === room.id),
      "expected a solo room never to appear in the public list",
    );
  });

  let session = await openAuthedPage(baseUrl, captain);
  const page = session.page;
  try {
    await test("the voyage starts itself, with no Start button and no ready bar", async () => {
      // [HORIZON 02] A Horizon Voyage opens on the Sea Chart, ahead of the
      // boon draft.
      await page
        .getByText("🧭 The Sea Chart", { exact: true })
        .waitFor({ timeout: 30_000 });
      await page
        .getByText("Solo Voyage", { exact: true })
        .waitFor({ timeout: 5_000 });
      assertEqual(
        await page.getByRole("button", { name: /Start the Voyage/i }).count(),
        0,
        "expected no Start the Voyage button on a solo voyage",
      );
      assertEqual(
        await page.getByText("0/1 ready").count(),
        0,
        "expected the ready bar to stay hidden on a solo voyage",
      );
    });

    await test("the Sea Chart sets a port of call and sails to the boon draft", async () => {
      await page
        .getByRole("button", { name: /Sail Here/i })
        .first()
        .click();
      await page
        .getByRole("button", { name: /Port of Call/i })
        .waitFor({ timeout: 5_000 });
      // [HORIZON 06] The first card may carry a Tiding, which must be
      // answered before the helm is free.
      const tiding = page.locator("[data-tiding-choice]").first();
      if ((await tiding.count()) > 0) await tiding.click();
      await page.getByRole("button", { name: /Set Sail/i }).click();
      await page
        .getByText("🧭 The Navigator's Compass", { exact: true })
        .waitFor({ timeout: 10_000 });
      // [HORIZON 05] Every boon card names its Trade Line, and a fresh
      // voyage holds no pieces yet.
      const lineBadges = page.locator("[data-trade-line]");
      assert(
        (await lineBadges.count()) >= 3,
        "expected every boon card to wear a Trade Line badge",
      );
      for (const badge of await lineBadges.all()) {
        assertEqual(
          await badge.getAttribute("data-trade-line-count"),
          "0",
          "expected an untouched voyage to hold zero pieces of every line",
        );
      }
    });

    await test("locking in a boon advances at once, with no waiting state", async () => {
      await page
        .getByRole("button", { name: /Lock In Boon/i })
        .first()
        .click();
      await page
        .getByText("Port Purchase", { exact: true })
        .waitFor({ timeout: 10_000 });
      await page.waitForTimeout(1000);
      assertEqual(
        await page.getByText("🧭 Boon Locked In", { exact: true }).count(),
        0,
        "expected a solo captain never to sit on a Boon Locked In wait",
      );
      // [HORIZON 05] The drafted boon counts as one piece of its line, and
      // the Ship tab keeps every line on show.
      await page.getByRole("tab", { name: "Ship", exact: true }).click();
      // [HORIZON 07] The Ship tab names the origin the voyage was born with.
      await page
        .locator('[data-origin="silk_heiress"]')
        .waitFor({ timeout: 5_000 });
      await page
        .getByText("Trade Lines", { exact: true })
        .waitFor({ timeout: 5_000 });
      assertEqual(
        await page.locator("[data-trade-line]").count(),
        7,
        "expected the Ship tab to list all seven Trade Lines",
      );
      assertEqual(
        await page.locator('[data-trade-line-count="1"]').count(),
        1,
        "expected exactly the drafted boon's line to hold one piece",
      );
      const shipTab = await page.textContent("body");
      assert(
        !!shipTab && shipTab.includes("/7 lit"),
        "expected the Ship tab to count how many lines are lit",
      );
      await page.getByRole("tab", { name: "Cargo", exact: true }).click();
      // [HORIZON 07] The Silk Heiress opens with one skilled Master Weaver.
      // Her six extra Silk are pinned by unit.horizon, not here: the first
      // chart card may carry a Tiding whose outcome moves cargo before the
      // Cargo tab can be read, so an exact Silk count is not stable.
      assertEqual(
        await page
          .locator('[data-item="Master Weavers"]')
          .getAttribute("data-count"),
        "1",
        "expected a Master Weaver to be aboard from the first round",
      );
    });

    await test("solo skips barter and reaches the artisan table", async () => {
      await page
        .getByRole("button", { name: /Complete Purchase, Continue/i })
        .click();
      await page
        .getByText("👥 Artisan Management", { exact: true })
        .waitFor({ timeout: 10_000 });
      assertEqual(
        await page.getByText("Barter", { exact: true }).count(),
        0,
        "expected barter to be skipped on a solo voyage",
      );
    });

    await test("the round settles and the voyage sails into round two", async () => {
      await page
        .getByRole("button", { name: /Complete Management, Set Sail/i })
        .click();
      await page
        .getByText("Trade Transaction", { exact: true })
        .waitFor({ timeout: 10_000 });
      await page
        .getByRole("button", { name: /Complete Trades, Continue/i })
        .click();
      // Hiring the escort takes the raid roll out of the round, so the
      // settlement below can never be emptied by a lucky pirate roll.
      await page.getByRole("button", { name: /Hire Escort/i }).click();
      await page.getByText("Bills Due This Round").waitFor({ timeout: 10_000 });
      await page.getByRole("button", { name: /Settle Bills/ }).click();
      await page
        .getByText("🚢 Shipyard", { exact: true })
        .waitFor({ timeout: 10_000 });
      await page.getByRole("button", { name: /Continue Voyage/i }).click();
      // [HORIZON 02] Round two opens on the Sea Chart. Pick a port, sail,
      // and the boon draft follows.
      await page
        .getByText("🧭 The Sea Chart", { exact: true })
        .waitFor({ timeout: 10_000 });
      await page
        .getByRole("button", { name: /Sail Here/i })
        .first()
        .click();
      const tiding = page.locator("[data-tiding-choice]").first();
      if ((await tiding.count()) > 0) await tiding.click();
      await page.getByRole("button", { name: /Set Sail/i }).click();
      await page
        .getByText("🧭 The Navigator's Compass", { exact: true })
        .waitFor({ timeout: 10_000 });
      const body = await page.textContent("body");
      assert(
        !!body && body.includes("2/8"),
        "expected the round counter to read 2/8 at the start of round two",
      );
      // [HORIZON 05] The round one boon has expired and no module was taken,
      // so round two opens with every line back at zero.
      const roundTwoBadges = page.locator("[data-trade-line]");
      assert(
        (await roundTwoBadges.count()) >= 3,
        "expected the round two boon cards to wear line badges",
      );
      for (const badge of await roundTwoBadges.all()) {
        assertEqual(
          await badge.getAttribute("data-trade-line-count"),
          "0",
          "expected the previous round's boon to stop counting",
        );
      }
    });

    await test("the solo room outlives a closed tab", async () => {
      // Let the round two state finish its debounced autosave before the tab
      // goes, so a resume can only fail because the room itself did not
      // survive, never because the save was still in flight.
      await session.page.waitForTimeout(1200);
      await session.context.close();
      // The server's departure grace is 30 seconds (see scheduleDeparture in
      // src/server/realtime.ts). Waiting it out means a solo room that failed
      // to be exempt really would be gone by the time the captain returns.
      await new Promise((resolve) => setTimeout(resolve, 35_000));
      session = await openAuthedPage(baseUrl, captain);
      await session.page
        .getByText("🧭 The Navigator's Compass", { exact: true })
        .waitFor({ timeout: 20_000 });
      const body = await session.page.textContent("body");
      assert(
        !!body && body.includes("2/8"),
        "expected the voyage to resume at round two after the tab closed",
      );
    });

    await test("on a phone in landscape the phase keeps most of the screen, with the way forward in sight", async () => {
      await session.page.setViewportSize({ width: 750, height: 342 });
      // Every bar above the play area used to leave it under 100px of a
      // 342px screen. The tabs now stand beside it and take width instead,
      // and a phase too long for the panel scrolls inside it.
      const stage = await session.page.locator(".pm-game-stage").boundingBox();
      assert(
        !!stage && stage.height >= 228 && stage.y + stage.height <= 342,
        `expected the phase to keep two thirds of the screen, got ${JSON.stringify(stage)}`,
      );
      await session.page
        .getByRole("button", { name: /Lock In Boon/i })
        .first()
        .click();
      const next = session.page.getByRole("button", {
        name: /Complete Purchase, Continue/i,
      });
      await next.waitFor({ timeout: 10_000 });
      const box = await next.boundingBox();
      assert(
        !!box && box.y >= 0 && box.y + box.height <= 342,
        `expected the way out of the market in sight, got ${JSON.stringify(box)}`,
      );
    });
  } finally {
    await session.context.close().catch(() => {});
  }

  // =====================================================================
  // [HORIZON 07] The Sail Alone dialog is the solo captain's origin picker.
  // A fresh account opens at Renown 1, so it sees one locked origin, and
  // picks the Silk Heiress from the two origins it can sail.
  // =====================================================================
  suite("E2E: the Sail Alone dialog carries the captain's origin");
  const lone = new TestClient(baseUrl);
  await lone.register(
    uniqueUsername("origin"),
    "testpass123",
    "Origin Captain",
  );
  const lobby = await openAuthedPage(baseUrl, lone);
  try {
    await test("a fresh captain sees the gates and sails as the Silk Heiress", async () => {
      await lobby.page.getByRole("button", { name: /Sail Alone/i }).click();
      const heiress = lobby.page.locator('[data-origin-id="silk_heiress"]');
      await heiress.waitFor({ timeout: 10_000 });
      assertEqual(
        await lobby.page
          .locator('[data-origin-id="free_trader"]')
          .getAttribute("aria-pressed"),
        "true",
        "expected the Free Trader to be the safe default",
      );
      assertEqual(
        await lobby.page
          .locator('[data-origin-id="shipwrights_daughter"]')
          .isDisabled(),
        true,
        "expected a Renown 2 origin to stay locked at Renown 1",
      );
      assertEqual(
        await lobby.page
          .locator("[data-origin-funds]")
          .getAttribute("data-origin-funds"),
        "100",
        "expected the Free Trader to keep the full starting purse",
      );
      await heiress.click();
      assertEqual(
        await heiress.getAttribute("aria-pressed"),
        "true",
        "expected the picked origin to read as chosen",
      );
      assertEqual(
        await lobby.page
          .locator("[data-origin-funds]")
          .getAttribute("data-origin-funds"),
        "70",
        "expected the Heiress card to preview her thirty Gold cost",
      );
      await lobby.page.getByRole("button", { name: /Begin Voyage/i }).click();
      await lobby.page
        .getByText("🧭 The Sea Chart", { exact: true })
        .waitFor({ timeout: 30_000 });
      await lobby.page.getByRole("tab", { name: "Ship", exact: true }).click();
      await lobby.page
        .locator('[data-origin="silk_heiress"]')
        .waitFor({ timeout: 5_000 });
    });
  } finally {
    await lobby.context.close().catch(() => {});
  }
}

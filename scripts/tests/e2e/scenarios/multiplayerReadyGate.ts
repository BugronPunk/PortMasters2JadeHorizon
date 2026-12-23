// =====================================================================
// Every existing pure logic test (unit/effects/integration/harbor/convoy/
// backing) simulates ONE captain's GameState with direct engine function
// calls; none of them run the actual ready check the server owns in
// src/lib/usePhaseSync.ts (backed by src/server/realtime/phases.ts) across two
// independently connected clients. That mechanism is exactly where a real
// desync bug would live (one captain's client racing ahead of, or never
// hearing from, another's), and it's untestable without two real browser
// sessions talking to the same live server. This scenario drives two.
// =====================================================================
import { suite, test, assert } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { openAuthedPage } from "../browser";

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: the room wide ready gate actually waits for every captain");

  const host = new TestClient(baseUrl);
  await host.register(uniqueUsername("mpA"), "testpass123", "Captain Alpha");
  const { room } = await host.createRoom({
    name: "MP Sync Room",
    difficulty: "fair_winds",
  });

  const guest = new TestClient(baseUrl);
  await guest.register(uniqueUsername("mpB"), "testpass123", "Captain Bravo");
  await guest.joinRoomByCode(room.code);

  const { context: ctxA, page: pageA } = await openAuthedPage(baseUrl, host);
  const { context: ctxB, page: pageB } = await openAuthedPage(baseUrl, guest);
  try {
    await test("host's Start the Voyage arms once a second captain has joined", async () => {
      const btn = pageA.getByRole("button", { name: /Start the Voyage/i });
      await btn.waitFor({ state: "visible", timeout: 8000 });
      assert(
        await btn.isEnabled(),
        "expected the host's Start button to be enabled once the room has 2 members",
      );
    });

    await test("the other captain cannot start; sees a waiting state instead", async () => {
      await pageB
        .getByRole("button", { name: /Waiting for host/i })
        .waitFor({ state: "visible", timeout: 8000 });
    });

    await test("starting the voyage moves both captains to the Boon Draft", async () => {
      await pageA.getByRole("button", { name: /Start the Voyage/i }).click();
      await pageA
        .getByText("🧭 The Navigator's Compass", { exact: true })
        .waitFor({ timeout: 8000 });
      await pageB
        .getByText("🧭 The Navigator's Compass", { exact: true })
        .waitFor({ timeout: 8000 });
    });

    await test("one captain locking in a boon does not advance the room alone", async () => {
      await pageA
        .getByRole("button", { name: /Lock In Boon/i })
        .first()
        .click();
      await pageA.getByText("Boon Locked In").waitFor({ timeout: 5000 });
      await pageA
        .getByText("1/2 ready", { exact: true })
        .waitFor({ timeout: 5000 });
      // Give a wrongly premature advance a real chance to happen if the
      // gate were broken, rather than just checking the instant after.
      await pageB.waitForTimeout(1500);
      const stillPicking = await pageB
        .getByText("🧭 The Navigator's Compass", { exact: true })
        .count();
      assert(
        stillPicking > 0,
        "the second captain should still be choosing a boon while only 1 of 2 is ready, meaning the room advanced early",
      );
    });

    await test("the second captain locking in advances both to Phase 1 together", async () => {
      await pageB
        .getByRole("button", { name: /Lock In Boon/i })
        .first()
        .click();
      await pageA
        .getByText("Port Purchase", { exact: true })
        .waitFor({ timeout: 8000 });
      await pageB
        .getByText("Port Purchase", { exact: true })
        .waitFor({ timeout: 8000 });
    });

    await test("Ctrl+Enter moves both captains on, one phase at a time", async () => {
      for (const next of [
        /Finish Barter/i,
        /Complete Management, Set Sail/i,
        /Complete Trades, Continue/i,
        /Set Sail Anyway/i,
      ]) {
        for (const page of [pageA, pageB])
          await page.keyboard.press("Control+Enter");
        for (const page of [pageA, pageB])
          await page
            .getByRole("button", { name: next })
            .waitFor({ timeout: 8000 });
      }
    });

    await test("Ctrl+Enter meets the raid first, and only then settles the bills", async () => {
      const bills = "Bills Due This Round";
      // Pressed on the raid it used to vote ready for all of Settlement, so
      // the harbor could sail on without this captain's bills.
      for (const page of [pageA, pageB]) {
        await page.keyboard.press("Control+Enter");
        await page.getByText(bills).waitFor({ timeout: 8000 });
      }
      for (const page of [pageA, pageB])
        await page.keyboard.press("Control+Enter");
      // A raid that struck may have ended a voyage, so this asks only that
      // Settlement is behind them both.
      for (const page of [pageA, pageB])
        await page.getByText(bills).waitFor({ state: "hidden", timeout: 8000 });
    });
  } finally {
    await ctxA.close();
    await ctxB.close();
  }

  // The start is announced once. A captain whose page was reloading, or
  // whose phone had locked its screen, used to come back to the lobby and
  // stay there, with every other captain waiting on them.
  await test("a captain who was away as the voyage began sails with the rest", async () => {
    const early = new TestClient(baseUrl);
    await early.register(uniqueUsername("mpC"), "testpass123", "Captain Coral");
    const late = new TestClient(baseUrl);
    await late.register(uniqueUsername("mpD"), "testpass123", "Captain Dune");
    const { room: harbor } = await early.createRoom({
      name: "MP Late Room",
      difficulty: "fair_winds",
    });
    await late.joinRoomByCode(harbor.code);
    const here = await openAuthedPage(baseUrl, early);
    const away = await openAuthedPage(baseUrl, late);
    try {
      // Without a save of their own they would be dealt in as a newcomer,
      // which always worked.
      let saved = false;
      for (let i = 0; i < 50 && !saved; i++) {
        saved = Boolean((await late.getGameState(harbor.id)).state);
        await away.page.waitForTimeout(100);
      }
      assert(saved, "expected the lobby to be on record before leaving it");

      await away.page.goto("about:blank");
      await here.page
        .getByRole("button", { name: /Start the Voyage/i })
        .click();
      const compass = "🧭 The Navigator's Compass";
      await here.page
        .getByText(compass, { exact: true })
        .waitFor({ timeout: 8000 });

      await away.page.goto(baseUrl, { waitUntil: "networkidle" });
      await away.page
        .getByText(compass, { exact: true })
        .waitFor({ timeout: 8000 });
      for (const { page } of [here, away]) {
        await page
          .getByRole("button", { name: /Lock In Boon/i })
          .first()
          .click();
      }
      for (const { page } of [here, away]) {
        await page
          .getByText("Port Purchase", { exact: true })
          .waitFor({ timeout: 8000 });
      }
    } finally {
      await here.context.close();
      await away.context.close();
    }
  });
}

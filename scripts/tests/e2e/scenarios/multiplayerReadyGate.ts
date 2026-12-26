import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atMarket, atStep, lockInBoon, openAuthedPage } from "../browser";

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
    await test("host's way to sea opens once a second captain has joined", async () => {
      const btn = pageA.getByRole("button", { name: /^Set sail with 2/ });
      await btn.waitFor({ state: "visible", timeout: 8000 });
      assert(
        await btn.isEnabled(),
        "expected the host's button to be enabled once the room has 2 members",
      );
    });

    await test("the other captain cannot start; sees a waiting state instead", async () => {
      await pageB
        .getByRole("button", { name: /Waiting for the host/ })
        .waitFor({ state: "visible", timeout: 8000 });
    });

    await test("starting the voyage moves both captains to the Boon Draft", async () => {
      await pageA.getByRole("button", { name: /^Set sail with 2/ }).click();
      await atStep(pageA, "The Navigator's Compass").waitFor({ timeout: 8000 });
      await atStep(pageB, "The Navigator's Compass").waitFor({ timeout: 8000 });
    });

    await test("one captain locking in a boon does not advance the room alone", async () => {
      await lockInBoon(pageA);
      await pageA.getByText("Boon Locked In").waitFor({ timeout: 5000 });
      await pageA
        .getByText("1/2 ready", { exact: true })
        .waitFor({ timeout: 5000 });
      // Give a wrongly premature advance a real chance to happen if the
      // gate were broken, rather than just checking the instant after.
      await pageB.waitForTimeout(1500);
      const stillPicking = await atStep(
        pageB,
        "The Navigator's Compass",
      ).count();
      assert(
        stillPicking > 0,
        "the second captain should still be choosing a boon while only 1 of 2 is ready, meaning the room advanced early",
      );
    });

    await test("a reloaded ready vote keeps the selected Boon across a missed advance", async () => {
      const saved = JSON.parse((await host.getGameState(room.id)).state!);
      assertEqual(
        saved.pendingReady.boonId,
        saved.boonChoices[0].id,
        "first Boon locked",
      );
      await pageA.reload({ waitUntil: "networkidle" });
      await pageA.getByText("Boon Locked In").waitFor({ timeout: 5000 });
      await pageA.goto("about:blank");
      await lockInBoon(pageB);
      await atMarket(pageB).waitFor({ timeout: 8000 });
      await pageA.goto(baseUrl, { waitUntil: "networkidle" });
      await atMarket(pageA).waitFor({ timeout: 8000 });
      let current = saved;
      for (let i = 0; i < 50 && current.pendingReady; i++) {
        await pageA.waitForTimeout(100);
        current = JSON.parse((await host.getGameState(room.id)).state!);
      }
      assertEqual(current.phase, 1, "restored captain joined the market");
      assertEqual(
        current.activeBoonId,
        saved.pendingReady.boonId,
        "same Boon activated",
      );
      assert(!current.pendingReady, "vote consumed");
    });

    await test("Ctrl+Enter moves both captains on, one phase at a time", async () => {
      for (const next of [
        /Finish barter/,
        /Continue to trade/,
        /Continue without trading/,
        /Choose how to sail/,
      ]) {
        for (const page of [pageA, pageB])
          await page.keyboard.press("Control+Enter");
        for (const page of [pageA, pageB])
          await page
            .getByRole("button", { name: next })
            .waitFor({ timeout: 8000 });
      }
    });

    await test("Ctrl+Enter waits at the raid for a choice, and does what the button says", async () => {
      const bills = "Bills Due This Round";
      const purse = pageA.locator(".pm-vital-value").first();
      for (const page of [pageA, pageB])
        await page.keyboard.press("Control+Enter");
      await pageA.waitForTimeout(500);
      for (const page of [pageA, pageB])
        assert(
          await atStep(page, "Pirate Waters Ahead").isVisible(),
          "expected the keys to choose nothing by themselves",
        );
      // One hires the escort, and has to be charged for it.
      await pageA.locator('[data-raid="escort"]').click();
      const hire = pageA.getByRole("button", { name: /^Hire Escort/ });
      const fee = Number((await hire.innerText()).match(/\d+/)?.[0]);
      const before = Number(await purse.innerText());
      await pageB.locator('[data-raid="sail"]').click();
      await pageB.getByRole("button", { name: /Set Sail Anyway/ }).waitFor();
      // Pressed on the raid it used to vote ready for all of Settlement, so
      // the harbor could sail on without this captain's bills.
      for (const page of [pageA, pageB]) {
        await page.keyboard.press("Control+Enter");
        await page.getByText(bills).waitFor({ timeout: 8000 });
      }
      assertEqual(
        Number(await purse.innerText()),
        before - fee,
        "the purse after an escort was hired",
      );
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
      await here.page.getByRole("button", { name: /^Set sail with 2/ }).click();
      const compass = "The Navigator's Compass";
      await atStep(here.page, compass).waitFor({ timeout: 8000 });

      await away.page.goto(baseUrl, { waitUntil: "networkidle" });
      await atStep(away.page, compass).waitFor({ timeout: 8000 });
      for (const { page } of [here, away]) await lockInBoon(page);
      for (const { page } of [here, away]) {
        await atMarket(page).waitFor({ timeout: 8000 });
      }
    } finally {
      await here.context.close();
      await away.context.close();
    }
  });
}

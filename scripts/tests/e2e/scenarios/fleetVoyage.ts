// =====================================================================
// Fleet Voyage, end to end. Two real browser sessions in one shared
// Horizon harbor charter a fleet, set an Ensign, start the voyage and see
// the Fleet bar and its log. The mode only exists behind FLEET_ENABLED,
// so a second, switched off instance checks that an ordinary shared
// harbor never shows a Fleet screen.
// The two halves run against different instances because Next's dev
// server allows only one per working directory; index.ts stops the first
// before starting the second. The pure suites cover the rules
// (scripts/tests/unit.fleet.ts); what only a live server can prove is the
// wiring: flag, charter, broadcast, and the stored log surviving a reload.
// =====================================================================
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atStep, openAuthedPage } from "../browser";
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
      // harbor with one captain has no armed Start button, so the room name
      // is the stable landmark here.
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

export async function runOn(fleetOnUrl: string): Promise<void> {
  suite("E2E: Fleet Voyage charters, sails and keeps its log");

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
      await pageA
        .getByRole("button", { name: /Start the Voyage/i })
        .first()
        .click();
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
      await pageA.keyboard.press("Escape");
      await guide.waitFor({ state: "hidden", timeout: 5000 });
      await pageA.keyboard.press("Escape");
      await briefing.waitFor({ state: "hidden", timeout: 5000 });
    });

    await test("the Fleet log is read back from the stored fleet state after a reload", async () => {
      await pageB.reload({ waitUntil: "networkidle" });
      await atStep(pageB, "The Sea Chart").waitFor({ timeout: 10_000 });
      await pageB
        .locator('[data-fleet="bar"]')
        .waitFor({ state: "visible", timeout: 10_000 });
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
      await pageB
        .getByRole("button", { name: "Leave", exact: true })
        .first()
        .click();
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
      await page
        .getByRole("button", { name: /Start the Voyage/i })
        .first()
        .click();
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

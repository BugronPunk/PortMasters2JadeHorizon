// =====================================================================
// [HORIZON 08] Jade Seals: the server's ladder, the classic voyage's zero,
// the shared chart setting, and the picker the captain actually touches.
//
// The pure suite proves each seal's stacking effect. This scenario proves
// the doors: a hand written request cannot skip a rung, a classic voyage
// never carries a seal or a shared chart, a solo voyage never carries a
// shared chart, and the picker locks everything above the captain's record
// while its choice reaches the room it creates.
// =====================================================================
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atStep, openAuthedPage } from "../browser";
import { SEALS, sealName, sealRoman } from "../../../../src/lib/game/seals";

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: Jade Seals unlock one rung at a time");

  const captain = new TestClient(baseUrl);
  await captain.register(
    uniqueUsername("seals"),
    "testpass123",
    "Seal Captain",
  );

  await test("a fresh record opens Seal I and refuses Seal II", async () => {
    let message = "";
    try {
      await captain.createRoom({
        name: "Sealed Too Soon",
        difficulty: "open_waters",
        mode: "horizon",
        solo: true,
        seal: 2,
      });
    } catch (err) {
      message = (err as Error).message;
    }
    assert(message.includes("403"), `expected a 403, got ${message}`);
    assert(
      message.includes(sealName(2)),
      `expected ${sealName(2)} to be named, got ${message}`,
    );
    assert(
      message.includes("not yet unlocked"),
      `expected the refusal to explain the ladder, got ${message}`,
    );
  });

  await test("Seal I is accepted and a shared chart rides a harbor", async () => {
    const { room } = await captain.createRoom({
      name: "Seal Bearing Harbor",
      difficulty: "open_waters",
      mode: "horizon",
      isPublic: true,
      seal: 1,
      sharedChart: true,
    });
    assertEqual(room.mode, "horizon", "expected a Horizon Voyage");
    assertEqual(room.seal, 1, "expected Seal I on the room");
    assertEqual(room.sharedChart, true, "expected a shared Sea Chart");
    assertEqual(room.solo, false, "expected a multiplayer harbor");
  });

  await test("a classic voyage carries no seal and no shared chart", async () => {
    const { room } = await captain.createRoom({
      name: "Classic Seal Harbor",
      difficulty: "open_waters",
      mode: "classic",
      isPublic: true,
      seal: 5,
      sharedChart: true,
    });
    assertEqual(room.mode, "classic", "expected a classic voyage");
    assertEqual(room.seal, 0, "expected no seal on a classic voyage");
    assertEqual(
      room.sharedChart,
      false,
      "expected no chart on a classic voyage",
    );
  });

  await test("a solo voyage keeps its seal but never shares a chart", async () => {
    const { room } = await captain.createRoom({
      name: "Lone Seal Harbor",
      difficulty: "open_waters",
      solo: true,
      seal: 1,
      sharedChart: true,
    });
    assertEqual(room.solo, true, "expected a solo voyage");
    assertEqual(room.seal, 1, "expected its Seal I to survive");
    assertEqual(
      room.sharedChart,
      false,
      "expected no shared chart for one captain",
    );
  });

  suite("E2E: the Jade Seal picker and the harbor card");
  const visitor = new TestClient(baseUrl);
  await visitor.register(
    uniqueUsername("sealview"),
    "testpass123",
    "Seal Visitor",
  );
  const session = await openAuthedPage(baseUrl, visitor);
  try {
    await test("the harbor card names its seal and its shared chart", async () => {
      await session.page
        .getByText("Seal Bearing Harbor", { exact: true })
        .waitFor({ timeout: 15_000 });
      const card = session.page
        .getByText("Seal Bearing Harbor", { exact: true })
        .locator("xpath=ancestor::li[contains(@class, 'pm-harbor')][1]");
      const text = await card.textContent();
      assert(
        !!text && text.includes("Horizon"),
        "expected the harbor to read Horizon",
      );
      assert(
        !!text && text.includes(`Seal ${sealRoman(1)}`),
        "expected the harbor to read Seal I",
      );
      assert(
        !!text && text.includes("shared Sea Chart"),
        "expected the harbor to read its shared chart",
      );
    });

    await test("the picker locks every rung above the record", async () => {
      await session.page.getByRole("button", { name: "Sail Alone" }).click();
      await session.page.locator('[data-seal="0"]').waitFor({ timeout: 5_000 });
      const none = session.page.locator('[data-seal="0"]');
      const first = session.page.locator('[data-seal="1"]');
      const second = session.page.locator('[data-seal="2"]');
      assertEqual(
        await none.getAttribute("aria-pressed"),
        "true",
        "expected no seal to be the default",
      );
      assertEqual(
        await first.getAttribute("data-seal-locked"),
        "false",
        "expected Seal I to be open",
      );
      assert(!(await first.isDisabled()), "expected Seal I to be selectable");
      assertEqual(
        await second.getAttribute("data-seal-locked"),
        "true",
        "expected Seal II to be locked",
      );
      assert(await second.isDisabled(), "expected Seal II to be disabled");

      await first.click();
      assertEqual(
        await first.getAttribute("aria-pressed"),
        "true",
        "expected Seal I to become the choice",
      );
      const dialog = await session.page.textContent("body");
      assert(
        !!dialog && dialog.includes(`Seal ${sealRoman(1)}: ${SEALS[0].name}`),
        "expected the detail card to name the chosen seal",
      );
    });

    await test("the chosen seal reaches the room the picker creates", async () => {
      await session.page.getByRole("button", { name: /Begin Voyage/i }).click();
      await atStep(session.page, "The Sea Chart").waitFor({ timeout: 30_000 });
      const active = await visitor.getActiveRoom();
      assert(!!active.room, "expected an active voyage");
      assertEqual(active.room?.solo, true, "expected a solo voyage");
      assertEqual(active.room?.seal, 1, "expected Seal I on the created room");
      assertEqual(active.room?.sharedChart, false, "expected a personal chart");
    });
  } finally {
    await session.context.close().catch(() => {});
  }
}

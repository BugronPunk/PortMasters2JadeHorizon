// =====================================================================
// [HORIZON 09] The Almanac: the account's book.
//
// The pure suite pins the catalogue, the Renown schedule, discovery
// extraction and merge rules. This scenario drives the real endpoint and
// the real dialog: a fresh book, a merge that drops unknown keys and makes
// a used page count as seen, a refused malformed body, the lock that still
// hides a discovery found on another voyage, and the tabs a captain reads.
// =====================================================================
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername, statusOf } from "../api";
import { openAuthedPage } from "../browser";
import { ALMANAC_ENTRIES } from "../../../../src/lib/game/almanac";

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: the Almanac opens pages as Renown and discoveries arrive");

  const captain = new TestClient(baseUrl);
  await captain.register(
    uniqueUsername("almanac"),
    "testpass123",
    "Book Captain",
  );

  const lockedCurio = ALMANAC_ENTRIES.find(
    (e) => e.type === "curio" && e.unlockLevel > 1,
  );
  const openCurio = ALMANAC_ENTRIES.find(
    (e) => e.type === "curio" && e.unlockLevel === 1,
  );
  const pilgrim = ALMANAC_ENTRIES.find((e) => e.key === "origin:pilgrim");
  assert(!!lockedCurio, "expected a curio held back by Renown");
  assert(!!openCurio, "expected a curio open at Renown 1");
  assert(!!pilgrim, "expected the Pilgrim's page");

  await test("a fresh captain's book is complete but blank", async () => {
    const book = await captain.getAlmanac();
    assertEqual(
      book.renownLevel,
      1,
      "expected a first voyage captain's Renown",
    );
    assertEqual(
      book.entries.length,
      ALMANAC_ENTRIES.length,
      "expected every catalogue entry on a page",
    );
    assertEqual(book.counts.seen, 0, "expected nothing seen yet");
    assertEqual(book.counts.used, 0, "expected nothing used yet");
    assertEqual(
      book.counts.total,
      ALMANAC_ENTRIES.length,
      "expected the full page count",
    );
    assertEqual(book.voyages.length, 0, "expected no finished voyage");
    assert(book.schedule.length > 0, "expected the Renown schedule");
    const locked = book.entries.find((e) => e.key === lockedCurio.key);
    const open = book.entries.find((e) => e.key === openCurio.key);
    assert(!!locked && !locked.unlocked, "expected the locked curio closed");
    assert(!!open && open.unlocked, "expected the entry curio open");
    assertEqual(locked!.seen, false, "expected the locked curio unseen");
    assertEqual(
      locked!.unlockLevel > 1,
      true,
      "expected a Renown price on the locked curio",
    );
  });

  await test("a merge records discoveries, and used implies seen", async () => {
    await captain.post("/api/almanac", {
      seen: [lockedCurio.key, openCurio.key, "curio:not_a_real_page"],
      used: [lockedCurio.key, "curio:not_a_real_page"],
    });
    const book = await captain.getAlmanac();
    assertEqual(book.counts.seen, 2, "expected the two real sightings");
    assertEqual(book.counts.used, 1, "expected the one real use");
    const locked = book.entries.find((e) => e.key === lockedCurio.key);
    const open = book.entries.find((e) => e.key === openCurio.key);
    assertEqual(locked?.seen, true, "expected the locked curio seen");
    assertEqual(locked?.used, true, "expected the locked curio used");
    assertEqual(open?.seen, true, "expected the entry curio seen");
    assertEqual(open?.used, false, "expected the entry curio unused");
  });

  await test("unknown keys are dropped and malformed bodies refused", async () => {
    await captain.post("/api/almanac", {
      seen: ["tiding:not_a_real_page", "boon:also_not_real"],
    });
    const after = await captain.getAlmanac();
    assertEqual(after.counts.seen, 2, "expected the counts to stay put");
    assertEqual(after.counts.used, 1, "expected the uses to stay put");
    assertEqual(
      await statusOf(captain.post("/api/almanac", { seen: "not an array" })),
      400,
      "expected a malformed discovery body to be refused",
    );
    const unchanged = await captain.getAlmanac();
    assertEqual(
      unchanged.counts.seen,
      2,
      "expected a refusal to write nothing",
    );
  });

  suite("E2E: the Almanac dialog");
  const session = await openAuthedPage(baseUrl, captain);
  try {
    await test("the Legacy card opens the book on its Curios page", async () => {
      await session.page
        .getByRole("button", { name: /^Captain's Legacy/ })
        .click();
      await session.page
        .getByText("Captain's Legacy", { exact: true })
        .waitFor({ timeout: 10_000 });
      await session.page
        .getByRole("button", { name: /Open the Almanac/i })
        .click();
      await session.page
        .getByText("The Almanac", { exact: true })
        .waitFor({ timeout: 10_000 });
      // The dialog shell appears before the fetched book arrives, so wait
      // for the header count itself instead of reading the page the moment
      // the title is on screen. The count shares one line with the Renown
      // figure, hence the substring match rather than an exact one.
      const countLine = `2 of ${ALMANAC_ENTRIES.length} pages seen · 1 used`;
      await session.page.getByText(countLine).waitFor({ timeout: 10_000 });
      const body = await session.page.textContent("body");
      assert(
        !!body && body.includes(countLine),
        "expected the header to count the stored discoveries",
      );
      const openCard = session.page.locator(
        `[data-almanac-key="${openCurio.key}"]`,
      );
      assertEqual(
        await openCard.count(),
        1,
        "expected the Curios tab open by default",
      );
      const openText = await openCard.textContent();
      assert(
        !!openText && openText.includes(openCurio.name),
        "expected a seen entry to name itself",
      );
      assert(
        !!openText && openText.includes("Seen"),
        "expected a seen entry's badge",
      );
      const lockedCard = session.page.locator(
        `[data-almanac-key="${lockedCurio.key}"]`,
      );
      const lockedText = await lockedCard.textContent();
      assert(
        !!lockedText &&
          lockedText.includes(`Unlocks at Renown ${lockedCurio.unlockLevel}.`),
        "expected Renown to hide a known but locked page",
      );
      assertEqual(
        await session.page.locator('[data-almanac-key^="origin:"]').count(),
        0,
        "expected the Origins page to wait for its tab",
      );
      assert(
        (await session.page.locator('[data-almanac-key^="curio:"]').count()) >
          0,
        "expected the other Curios pages to be listed",
      );
    });

    await test("the Origins tab shows the Pilgrim still behind Renown 8", async () => {
      await session.page.getByRole("tab", { name: "Captain Origins" }).click();
      const pilgrimCard = session.page.locator(
        '[data-almanac-key="origin:pilgrim"]',
      );
      await pilgrimCard.waitFor({ timeout: 5_000 });
      const text = await pilgrimCard.textContent();
      assert(
        !!text && text.includes("Unlocks at Renown 8."),
        "expected the Pilgrim's page to stay sealed",
      );
    });

    await test("the Voyages tab starts empty before any voyage finishes", async () => {
      await session.page.getByRole("tab", { name: "Voyages" }).click();
      await session.page
        .getByText(
          "No voyage has finished yet. The book remembers the ones that do.",
          { exact: true },
        )
        .waitFor({ timeout: 5_000 });
    });
  } finally {
    await session.context.close().catch(() => {});
  }
}

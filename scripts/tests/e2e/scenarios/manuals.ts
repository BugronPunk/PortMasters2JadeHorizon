// =====================================================================
// The manuals: the tutorial, the Navigation Guide and the Almanac.
//
// Each used to size itself to its page and recentre, so turning a page or
// switching a tab moved the title and the buttons up and down, sometimes
// far enough to slide a button out from under the pointer. These pin the
// frame in place across every page, keep the tutorial's markup on the
// shared reading style, and keep the Daily Check In in the reward gold.
// =====================================================================
import type { Page } from "playwright";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { openAuthedPage } from "../browser";

// The topmost open dialog's frame, its title and its footer, as one
// comparable string. Equal strings mean nothing moved.
export async function dialogFrame(page: Page): Promise<string> {
  return page.evaluate(`(() => {
    const all = document.querySelectorAll('[role="dialog"]');
    const d = all[all.length - 1];
    const r = (el) => {
      if (!el) return "-";
      const b = el.getBoundingClientRect();
      return [b.x, b.y, b.width, b.height].map(Math.round).join(",");
    };
    return [
      r(d),
      r(d.querySelector('[data-slot="dialog-title"]')),
      r(d.querySelector(".pm-dialog-footer")),
    ].join(" | ");
  })()`);
}

// Waits out a dialog's opening zoom: two samples in a row that agree.
export async function settledFrame(page: Page): Promise<string> {
  let last = "";
  for (let i = 0; i < 40; i++) {
    const now = await dialogFrame(page);
    if (now === last) return now;
    last = now;
    await page.waitForTimeout(60);
  }
  return last;
}

// Turns every page of the open manual from its contents list and returns
// how many distinct frames were seen (one means none moved).
export async function framesAcrossPages(page: Page): Promise<{
  pages: number;
  frames: number;
}> {
  const tabs = page.getByRole("dialog").locator(".pm-manual-tab");
  await tabs.first().waitFor({ timeout: 5000 });
  const pages = await tabs.count();
  const seen = new Set<string>([await settledFrame(page)]);
  for (let i = 0; i < pages; i++) {
    await tabs.nth(i).click();
    await page.waitForTimeout(40);
    seen.add(await dialogFrame(page));
  }
  return { pages, frames: seen.size };
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: the manuals hold still from page to page");

  const captain = new TestClient(baseUrl);
  await captain.register(
    uniqueUsername("manuals"),
    "testpass123",
    "Manual Reader",
  );
  const { context, page } = await openAuthedPage(baseUrl, captain);
  try {
    await page.setViewportSize({ width: 1280, height: 800 });

    await test("the Daily Check In claims in the reward gold, not the jade", async () => {
      await page
        .getByRole("button", { name: "Daily Check In" })
        .first()
        .click();
      const claim = page
        .getByRole("dialog")
        .getByRole("button", { name: /Claim Day 1/ });
      await claim.waitFor({ timeout: 5000 });
      const cls = (await claim.getAttribute("class")) ?? "";
      assert(cls.includes("pm-grad-gold"), "expected the gold claim button");
      assert(!cls.includes("pm-grad-primary"), "expected no jade claim button");
      await page.keyboard.press("Escape");
    });

    await test("the Almanac keeps one size on every tab", async () => {
      await page
        .getByRole("button", { name: /^Captain's Legacy/ })
        .first()
        .click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /Open the Almanac/ })
        .click();
      const tabs = page.getByRole("dialog").getByRole("tab");
      await tabs.first().waitFor({ timeout: 10_000 });
      const count = await tabs.count();
      const seen = new Set<string>([await settledFrame(page)]);
      for (let i = 0; i < count; i++) {
        await tabs.nth(i).click();
        await page.waitForTimeout(60);
        seen.add(await dialogFrame(page));
      }
      assertEqual(seen.size, 1, `expected one frame across ${count} tabs`);
      await page.keyboard.press("Escape");
    });

    await captain.createRoom({
      name: "Manual Harbor",
      difficulty: "open_waters",
      mode: "horizon",
    });
    await page.reload({ waitUntil: "networkidle" });
    // A fresh browser opens the tutorial on its own once; set it aside so
    // the test opens it the way a captain would.
    const skip = page.getByRole("button", { name: "Skip tutorial" });
    try {
      await skip.click({ timeout: 2500 });
    } catch {
      // It did not open.
    }

    await test("the tutorial frame stays put on every page, Continue included", async () => {
      await page
        .getByRole("button", { name: "New Player Tutorial" })
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ timeout: 5000 });
      try {
        const seen = new Set<string>([await settledFrame(page)]);
        let pages = 1;
        for (;;) {
          const next = dialog.getByRole("button", { name: /^Continue/ });
          if (!(await next.count())) break;
          // A real click from the same spot each time: a button that moved
          // would leave the pointer on its edge.
          await next.click();
          await page.waitForTimeout(40);
          seen.add(await dialogFrame(page));
          pages += 1;
        }
        assert(pages > 10, `expected the Horizon tutorial, saw ${pages} pages`);
        assertEqual(seen.size, 1, `expected one frame across ${pages} pages`);
        const inline = await dialog.locator(".pm-manual-page [style]").count();
        assertEqual(inline, 0, "expected the tutorial on the shared styles");
        await dialog.getByRole("button", { name: /Set Sail/ }).click();
      } finally {
        if (await dialog.isVisible()) await page.keyboard.press("Escape");
      }
      await dialog.waitFor({ state: "hidden", timeout: 5000 });
    });

    await test("the Navigation Guide turns every section in the same frame", async () => {
      await page.getByRole("button", { name: "Guide", exact: true }).click();
      await page.getByRole("dialog").waitFor({ timeout: 5000 });
      const { pages, frames } = await framesAcrossPages(page);
      assert(pages > 20, `expected a section per rule, saw ${pages}`);
      assertEqual(frames, 1, `expected one frame across ${pages} sections`);
      await page.keyboard.press("Escape");
    });

    await test("on a phone in landscape the manual fits and its buttons stay in reach", async () => {
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForTimeout(200);
      await page.getByRole("button", { name: "Guide", exact: true }).click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ timeout: 5000 });
      const { frames } = await framesAcrossPages(page);
      assertEqual(frames, 1, "expected one frame on a phone too");
      const box = await dialog.boundingBox();
      assert(
        !!box && box.y >= 0 && box.y + box.height <= 390,
        "expected the manual inside the screen",
      );
      const back = await dialog
        .getByRole("button", { name: "Back", exact: true })
        .boundingBox();
      assert(
        !!back && back.y + back.height <= 390,
        "expected the footer buttons on screen",
      );
      await page.keyboard.press("Escape");
    });

    // Under 640px wide a short screen still sets the contents beside the
    // page, so they must read down as a list there too, not as one sideways
    // strip squeezed into the narrow column.
    await test("on a small phone in landscape the contents list sits beside the page", async () => {
      await page.setViewportSize({ width: 568, height: 320 });
      await page.waitForTimeout(200);
      await page.getByRole("button", { name: "Guide", exact: true }).click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ timeout: 5000 });
      const tabs = dialog.locator(".pm-manual-tab");
      const first = await tabs.nth(0).boundingBox();
      const second = await tabs.nth(1).boundingBox();
      assert(
        !!first && !!second && second.y >= first.y + first.height - 1,
        "expected the second section under the first",
      );
      const rail = await dialog.locator(".pm-manual-rail").boundingBox();
      const pageBox = await dialog.locator(".pm-manual-page").boundingBox();
      assert(
        !!rail && !!pageBox && rail.x + rail.width <= pageBox.x,
        "expected the contents beside the page",
      );
      await page.keyboard.press("Escape");
    });
  } finally {
    await context.close();
  }
}

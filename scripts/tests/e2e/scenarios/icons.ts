// The harbor's own icons, as the browser really draws them. unit.icons.ts
// proves that every pictograph has a painting and a drawing in the font. This
// asks Chromium whether each painting on screen arrived, and which font drew
// each pictograph that stands in a sentence, since one that quietly falls back
// to the device's emoji looks right to every other test.
import type { Page } from "playwright";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { openAuthedPage } from "../browser";

// Counts the paintings on screen, and lists any that did not arrive: either
// still blank, or given up on and written as a character instead.
async function paintings(page: Page) {
  const found = page.locator(".pm-picto").filter({ visible: true });
  const missing = () =>
    found.evaluateAll((all) =>
      all
        .filter((el) => {
          const { top, bottom } = el.getBoundingClientRect();
          return bottom > 0 && top < innerHeight;
        })
        .filter((el) => !(el instanceof HTMLImageElement && el.naturalWidth))
        .map((el) => el.getAttribute("src") ?? `written ${el.textContent}`),
    );
  // One further down a page is only fetched as it comes into view.
  for (let i = 0; i < 40 && (await missing()).length > 0; i++)
    await page.waitForTimeout(50);
  return { count: await found.count(), strays: await missing() };
}

// Counts the elements on screen that hold a pictograph, and lists the ones
// painted by any font but our own.
async function writtenIcons(page: Page) {
  await page.evaluate(`(() => {
    for (const e of document.querySelectorAll("[data-pictograph]"))
      e.removeAttribute("data-pictograph");
    const text = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (text.nextNode()) {
      const el = text.currentNode.parentElement;
      if (
        /\\p{Extended_Pictographic}/u.test(text.currentNode.textContent) &&
        el.getClientRects().length > 0
      )
        el.setAttribute("data-pictograph", "");
    }
  })()`);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: "[data-pictograph]",
  });
  const strays: string[] = [];
  for (const nodeId of nodeIds) {
    const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
    const names = fonts.map((font) => font.familyName);
    if (
      !names.some((name) => /harbor/i.test(name)) ||
      names.some((name) => /emoji|symbol|dingbat/i.test(name))
    ) {
      const { outerHTML } = await cdp.send("DOM.getOuterHTML", { nodeId });
      strays.push(
        `${names.join("/")}: ${outerHTML.replace(/<[^>]+>/g, "").slice(0, 60)}`,
      );
    }
  }
  await cdp.detach();
  return { count: nodeIds.length, strays };
}

async function assertOwnIcons(page: Page, where: string) {
  const painted = await paintings(page);
  const written = await writtenIcons(page);
  assert(painted.count + written.count > 0, `expected icons on ${where}`);
  assertEqual(painted.strays.join("; "), "", `paintings missing on ${where}`);
  assertEqual(
    written.strays.join("; "),
    "",
    `icons on ${where} from another font`,
  );
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: every icon on screen is one of our own");

  const captain = new TestClient(baseUrl);
  await captain.register(uniqueUsername("icons"), "testpass123", "Icon Keeper");
  await captain.createRoom({ name: "Icon Room", difficulty: "monsoon" });

  const { context, page } = await openAuthedPage(baseUrl, captain);
  try {
    await test("the harbor before a voyage", async () => {
      assert((await paintings(page)).count > 5, "expected paintings aboard");
      await assertOwnIcons(page, "the welcome screen");
    });

    await test("every page of the Navigation Guide", async () => {
      await page.keyboard.press("F1");
      const tabs = page.getByRole("dialog").locator(".pm-manual-tab");
      await tabs.first().waitFor({ timeout: 5_000 });
      for (let i = 0; i < (await tabs.count()); i++) {
        await tabs.nth(i).click();
        await assertOwnIcons(page, `guide page ${i + 1}`);
      }
    });
  } finally {
    await context.close();
  }
}

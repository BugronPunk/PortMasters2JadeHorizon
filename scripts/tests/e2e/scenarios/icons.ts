// =====================================================================
// The harbor's own icons, as the browser really draws them. unit.icons.ts
// proves that every pictograph has a drawing in the font. This asks Chromium
// which font painted each one on screen, since a pictograph that quietly
// falls back to the device's emoji looks right to every other test.
// =====================================================================
import type { Page } from "playwright";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { openAuthedPage } from "../browser";

// Counts the elements on screen that hold a pictograph, and lists the ones
// painted by any font but our own.
async function paintedIcons(page: Page) {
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
  const { count, strays } = await paintedIcons(page);
  assert(count > 0, `expected icons on ${where}`);
  assertEqual(strays.join("; "), "", `icons on ${where} from another font`);
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: every icon on screen is one of our own");

  const captain = new TestClient(baseUrl);
  await captain.register(uniqueUsername("icons"), "testpass123", "Icon Keeper");
  await captain.createRoom({ name: "Icon Room", difficulty: "monsoon" });

  const { context, page } = await openAuthedPage(baseUrl, captain);
  try {
    await test("the harbor before a voyage", async () => {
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

// Playwright wiring for the E2E scenario suite: one shared Chromium
// instance for the whole run, with a helper that hands a scenario an
// authenticated tab for a given TestClient without repeating the
// cookie injection boilerplate at every call site.
import {
  chromium,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from "playwright";
import { SESSION_COOKIE_NAME } from "../../../src/lib/auth";
import type { TestClient } from "./api";

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browser) browser = await chromium.launch();
  return browser;
}

export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}

// Every captain who hasn't seen the "Welcome aboard" tutorial before (i.e.
// every fresh browser context, since it's gated on a localStorage flag;
// see TUTORIAL_SEEN_KEY in GameRoom.tsx) gets it opened automatically ~600ms after
// mount. It's a Radix Dialog, which applies aria-hidden to the rest of the
// page while open, so every getByRole query against the game underneath
// (Set sail, Lock in, Hire Master Weaver, ...) resolves to nothing
// until it's dismissed, not because those elements are gone but because
// they're outside the accessible tree while the dialog sits on top of
// them. A scenario that doesn't account for this doesn't fail loudly with
// "there's a dialog in the way"; it just times out waiting on an element
// that a screenshot shows is right there. Dismissed here, once, so every
// scenario using openAuthedPage gets a clean slate without repeating this.
async function dismissTutorialIfPresent(page: Page): Promise<void> {
  const skip = page.getByRole("button", { name: "Skip tutorial" });
  try {
    await skip.waitFor({ state: "visible", timeout: 2500 });
    await skip.click();
  } catch {
    // Never appeared in time, so there is nothing to dismiss.
  }
}

// A fresh context + page authenticated as `client`, pointed at the app's
// root. Each scenario gets its own context (not just a new page) so
// captains never share localStorage/sessionStorage by accident the way
// tabs in the same context would.
export async function openAuthedPage(
  baseUrl: string,
  client: TestClient,
  options?: BrowserContextOptions,
): Promise<{ context: BrowserContext; page: Page }> {
  const url = new URL(baseUrl);
  const context = await (await getBrowser()).newContext(options);
  await context.addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: client.sessionToken,
      domain: url.hostname,
      path: "/",
      httpOnly: true,
      secure: false,
    },
  ]);
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await dismissTutorialIfPresent(page);
  return { context, page };
}

// The step of a round the captain stands at. The track along the top names
// every step at once, so only the heading on the stage can say which it is.
export function atStep(page: Page, name: string): Locator {
  return page.getByRole("heading", { name, exact: true });
}

// The market takes its name from the port the captain stands in, or none.
export function atMarket(page: Page): Locator {
  return page.getByRole("heading", { name: /(^The market| market)$/ });
}

// Opens the menu of the masthead and picks one of its entries. An entry may
// say more after its name, a key or a code, so the name only has to begin it.
export async function fromMenu(page: Page, name: string): Promise<void> {
  await page.locator(".pm-menu > button").click();
  await page
    .locator(".pm-menu-sheet")
    .getByRole("button", { name: new RegExp(`^${name}`) })
    .click();
}

// Chooses the first boon on the table and locks it in. A choice is only a
// choice until the button in the dock is pressed.
export async function lockInBoon(page: Page): Promise<void> {
  await page.locator("[data-draft]:enabled").first().click();
  await page.getByRole("button", { name: /^Lock in / }).click();
}

// Picks the first port on the Sea Chart, answers the Tiding it may carry,
// and sails.
export async function sailToFirstPort(page: Page): Promise<void> {
  await page.locator(".pm-port").first().click();
  const sail = page.getByRole("button", { name: /^Set sail for/ });
  const tiding = page.locator("[data-tiding-choice]:enabled").first();
  await sail.waitFor({ timeout: 5000 });
  if (await tiding.isVisible()) await tiding.click();
  await sail.click();
}

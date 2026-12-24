// =====================================================================
// Paints the harbor and strikes the mark of the game, into public/art, after
// the blue and green landscapes of the Song court: ink at the crests, malachite
// and azurite below them, mist at the foot of every fold, and gold where a
// ridge turns.
//
//   npm run art:harbor
//
// The mountains are a real place (harbor/world.ts), carved by water
// (harbor/land.ts) and painted by shaders (harbor/shaders.ts), so both views
// and both times of day show the same harbor. Everything small is drawn on
// afterwards (harbor/scene.ts, harbor/models.ts, harbor/ship.ts), behind any
// rock that stands nearer, and one brush goes over it all (harbor/hand.ts). The work happens in the
// browser that the end to end tests already use, and is seeded, so a picture
// comes out the same every time.
// =====================================================================
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { carve } from "./harbor/land";
import { finish, FLOW, HAND, type Sheet } from "./harbor/hand";
import { models } from "./harbor/models";
import { paint } from "./harbor/scene";
import { DRAG, RELIEF, VERT, VIEW, WASH } from "./harbor/shaders";
import { BOX, FRAMES, GROVES, NEAR, THEMES, type Point } from "./harbor/world";
import { BERTH, cut, launch, SHIP } from "./harbor/ship";

const ROOT = join(import.meta.dirname, "..", "..");
const ART = join(ROOT, "public", "art");

const save = (file: string, dataUrl: string) => {
  const bytes = Buffer.from(dataUrl.split(",")[1], "base64");
  writeFileSync(file, bytes);
  console.log(
    `${file.slice(ROOT.length + 1)} ${Math.round(bytes.length / 1024)} KB`,
  );
};
const packed = (a: Float32Array) => Buffer.from(a.buffer).toString("base64");
const vec3 = (p: Point) => `vec3(${p.map((v) => v.toFixed(3))})`;

async function main() {
  const land = carve();
  const path = `const vec3 PAV=${vec3(land.pavilion)}; const int NPATH=${land.way.length}; const vec3 PATH[NPATH]=vec3[NPATH](${land.way.map(vec3)});`;

  const browser = await chromium.launch({
    args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
  });
  const page = await browser.newPage();
  // The bundler names functions through a helper that the page does not have.
  await page.addInitScript("window.__name = (f) => f");
  await page.goto("about:blank");

  const boats = await page.evaluate(launch, { ship: SHIP, vert: VERT });
  const sheets = await page.evaluate(paint, {
    boats,
    berth: BERTH,
    box: BOX,
    close: NEAR,
    groves: GROVES,
    land: { ...land, ground: packed(land.ground), hue: packed(land.hue) },
    frames: FRAMES,
    themes: THEMES,
    src: {
      VERT,
      RELIEF: RELIEF(path),
      DRAG,
      VIEW,
      WASH,
      MODELS: models.toString(),
    },
  });
  const { mark: sea, ...views } = sheets;
  const { mark } = await page.evaluate(launch, {
    ship: SHIP,
    vert: VERT,
    sea,
  });
  // Every sheet, and the mark with them, is finished by the same hand.
  const plain = (url: string, night: boolean, own?: Partial<Sheet>): Sheet => ({
    url,
    size: 2.9,
    silk: 1,
    tone: night
      ? [THEMES.night.ink, THEMES.night.goldHi]
      : [THEMES.day.ink, THEMES.day.glow],
    quality: 0.9,
    ...own,
  });
  const { mark: struck, ...pages } = await page.evaluate(finish, {
    sheets: {
      ...Object.fromEntries(
        Object.entries(views)
          .filter(([name]) => !name.endsWith("fine"))
          .map(([name, url]) => [
            name,
            plain(url, name.endsWith("night"), { fine: views[`${name}-fine`] }),
          ]),
      ),
      mark: plain(mark!, true, { size: 2, silk: 0.5, quality: null }),
    },
    vert: VERT,
    flow: FLOW,
    hand: HAND,
  });
  const small = await page.evaluate(cut, {
    sheet: struck,
    size: 192,
    view: [0.13, 0.12, 0.79],
  });
  const large = await page.evaluate(cut, {
    sheet: struck,
    size: 1024,
    view: [0, 0, 1],
  });
  await browser.close();

  mkdirSync(ART, { recursive: true });
  for (const [name, url] of Object.entries(pages)) {
    save(join(ART, `harbor-${name}.webp`), url);
  }
  save(join(ART, "crest.webp"), small[0]);
  save(join(ROOT, "src", "app", "icon.png"), small[1]);
  if (process.env.PROOF) save(process.env.PROOF, large[1]);
}

void main();

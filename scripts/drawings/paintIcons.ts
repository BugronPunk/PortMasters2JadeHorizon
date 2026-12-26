// Paints the picture of everything the game names, into public/art/icons.
//
// npm run art:pictures            every picture
// npm run art:pictures 🧶 chart   only these
//
// What the harbor trades and uses is modelled in the round
// (pictures/models.ts). Everything else is raised from the drawing the icon
// font already has (harborIcons.ts), so a name shows the same thing at every
// size. One hand paints them all: matte mineral pigment, brushed ink, and
// gold only as gold leaf (pictures/shaders.ts).
//
// A file is named after the character it stands for, in hexadecimal, and
// Picto.tsx in the game finds it by that name.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { isPictured, pictureName } from "../../src/lib/game/pictures";
import { ICONS } from "./harborIcons";
import { setUp, type Pigment } from "./pictures/easel";
import { MODELS } from "./pictures/models";
import { FLOW, HAND, LINE, RELIEF, SOLID, VERT } from "./pictures/shaders";

const OUT = join(import.meta.dirname, "..", "..", "public", "art", "icons");

// The pigments of the vector drawings. The last number is what they are:
// plain color, wood with a grain, or gold leaf.
const [PLAIN, GRAIN, LEAF] = [0.5, 0.65, 0.8];
const TONES: Record<string, Pigment> = {
  j: [0.129, 0.478, 0.404, PLAIN],
  g: [0.8, 0.604, 0.271, LEAF],
  c: [0.675, 0.228, 0.165, PLAIN],
  s: [0.215, 0.435, 0.573, PLAIN],
  p: [0.463, 0.345, 0.56, PLAIN],
  w: [0.545, 0.365, 0.245, GRAIN],
  l: [0.353, 0.525, 0.29, PLAIN],
  t: [0.612, 0.655, 0.635, PLAIN],
  r: [0.925, 0.863, 0.725, PLAIN],
  k: [0.255, 0.345, 0.384, PLAIN],
  i: [0.105, 0.19, 0.212, PLAIN],
};
// The deep shade of a tone, where it is not simply darker.
const DEEP: Record<string, Pigment> = {
  r: [0.83, 0.735, 0.545, PLAIN],
  i: TONES.i,
};

async function main() {
  // By file name, because a character can be spelled in more than one way. A
  // model stands in front of the drawing of the same thing.
  const byFile = <T>(from: Record<string, T>) =>
    new Map(Object.entries(from).map(([name, of]) => [pictureName(name), of]));
  const models = byFile(MODELS);
  // A numeral in a circle is only ever read inside a sentence.
  const drawings = byFile(
    Object.fromEntries(
      Object.entries(ICONS).filter(([name]) => isPictured(name)),
    ),
  );
  const asked = process.argv.slice(2).map(pictureName);
  const queue = [...new Set([...models.keys(), ...drawings.keys()])].filter(
    (file) => !asked.length || asked.includes(file),
  );
  if (!queue.length) throw new Error("nothing has that name");
  mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({
    args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
  });
  let bytes = 0;
  let count = 0;
  const work = async () => {
    const page = await browser.newPage();
    // The bundler names functions through a helper that the page does not have.
    await page.addInitScript("window.__name = (f) => f");
    await page.goto("about:blank");
    await page.evaluate(setUp, {
      vert: VERT,
      relief: RELIEF,
      line: LINE,
      flow: FLOW,
      hand: HAND,
      tones: TONES,
      deep: DEEP,
      out: 256,
    });
    for (let file = queue.shift(); file; file = queue.shift()) {
      const model = models.get(file);
      const picture = await page
        .evaluate(
          ({ shader, words, shapes }) =>
            shader
              ? window.easel.solid(shader, words)
              : window.easel.drawing(shapes),
          {
            shader: model && SOLID(model),
            words: model?.words,
            shapes: drawings.get(file) ?? [],
          },
        )
        .catch((error: Error) => {
          throw new Error(`${file}: ${error.message}`);
        });
      const painted = Buffer.from(picture.split(",")[1], "base64");
      writeFileSync(join(OUT, `${file}.webp`), painted);
      bytes += painted.length;
      count++;
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, work));
  } finally {
    await browser.close();
  }
  console.log(`painted ${count} pictures, ${Math.round(bytes / 1024)} KB`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

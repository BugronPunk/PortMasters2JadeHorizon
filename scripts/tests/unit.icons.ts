// Every pictograph the game shows is one of the harbor's own icons, drawn for
// a line of text and painted for a card, and every named thing has an icon
// that nothing else shares.
//
// Reads the source for pictographs and the font for the characters it
// draws, so a new emoji without a drawing, or two boons with one picture,
// fails here before anybody sees it. The drawings themselves are in
// scripts/drawings/harborIcons.ts and the paintings in
// scripts/drawings/pictures.
//
// Run with: npx tsx scripts/tests/unit.icons.ts
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { suite, test, assert, assertEqual, summary } from "./harness";
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  ICONS,
  MERCHANT_RATINGS,
  MODULES,
  ORIGINS,
  TRADE_LINES,
  WORKER_TYPES,
} from "../../src/lib/game/constants";
import { AGES } from "../../src/lib/game/ages";
import { DIFFICULTIES } from "../../src/lib/game/difficulty";
import { SEALS } from "../../src/lib/game/seals";
import {
  isPictured,
  isPictureWord,
  pictureName,
} from "../../src/lib/game/pictures";
import { CHART_TRAIT_INFO } from "../../src/lib/game/types";

const ROOT = join(import.meta.dirname, "..", "..");
const FONTS = join(ROOT, "src", "app", "fonts");

// The character map of a WOFF2 font, as code point to glyph number.
function characterMap(file: Buffer): Map<number, number> {
  const tables = file.readUInt16BE(12);
  let at = 48;
  const number = () => {
    let value = 0;
    for (;;) {
      const byte = file[at++];
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
  };
  let offset = 0;
  let cmapAt = -1;
  for (let i = 0; i < tables; i++) {
    const flags = file[at++];
    const tag = flags & 63;
    if (tag === 63) at += 4;
    const size = number();
    // Only the outlines (10 and 11) are packed by default.
    const packed = tag === 10 || tag === 11 ? flags >> 6 === 0 : flags >> 6 > 0;
    if (tag === 0) cmapAt = offset;
    offset += packed ? number() : size;
  }
  const data = brotliDecompressSync(file.subarray(at));
  const map = new Map<number, number>();
  const count = data.readUInt16BE(cmapAt + 2);
  for (let i = 0; i < count; i++) {
    const table = cmapAt + data.readUInt32BE(cmapAt + 8 + i * 8);
    if (data.readUInt16BE(table) !== 12) continue;
    const groups = data.readUInt32BE(table + 12);
    for (let g = 0; g < groups; g++) {
      const entry = table + 16 + g * 12;
      const first = data.readUInt32BE(entry);
      const last = data.readUInt32BE(entry + 4);
      const glyph = data.readUInt32BE(entry + 8);
      for (let c = first; c <= last; c++) map.set(c, glyph + c - first);
    }
  }
  return map;
}

function sources(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => join(folder, name));
}

// A plain arrow or a mathematical sign is type, not a picture.
const PICTURE =
  /[\u{231A}-\u{23FF}\u{2460}-\u{2473}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{21A9}\u{21AA}\u{1F000}-\u{1FAFF}]|[0-9#*]\u{FE0F}?\u{20E3}/gu;

const drawn = characterMap(readFileSync(join(FONTS, "harbor-glyphs.woff2")));
const listed = new Set(
  [
    ...readFileSync(join(FONTS, "harbor-glyphs.css"), "utf8").matchAll(
      /U\+([0-9A-F]+)/g,
    ),
  ].map((m) => parseInt(m[1], 16)),
);
const used = new Map<number, string>();
for (const file of sources(join(ROOT, "src")))
  for (const [picture] of readFileSync(file, "utf8").matchAll(PICTURE))
    if (!used.has(picture.codePointAt(0)!))
      used.set(picture.codePointAt(0)!, file.slice(ROOT.length + 1));
const show = (code: number) =>
  `${String.fromCodePoint(code)} (U+${code.toString(16).toUpperCase()})`;

suite("Harbor icons: every pictograph is drawn");

test("every pictograph in the source has a drawing in the font", () => {
  assert(used.size > 100, `expected to find the pictographs, saw ${used.size}`);
  const missing = [...used].filter(([code]) => !drawn.has(code));
  assertEqual(
    missing.map(([code, file]) => `${show(code)} in ${file}`).join(", "),
    "",
    "pictographs without a drawing",
  );
});

test("the browser is told about every character the font draws", () => {
  assertEqual(
    [...drawn.keys()]
      .filter((code) => !listed.has(code))
      .map(show)
      .join(", "),
    "",
    "drawn but not listed in harbor-glyphs.css",
  );
  assertEqual(
    [...listed]
      .filter((code) => !drawn.has(code))
      .map(show)
      .join(", "),
    "",
    "listed in harbor-glyphs.css but not drawn",
  );
});

test("no two characters share a drawing", () => {
  const byGlyph = new Map<number, number[]>();
  for (const [code, glyph] of drawn)
    byGlyph.set(glyph, [...(byGlyph.get(glyph) ?? []), code]);
  assertEqual(
    [...byGlyph.values()]
      .filter((codes) => codes.length > 1)
      .map((codes) => codes.map(show).join(" and "))
      .join(", "),
    "",
    "characters with the same drawing",
  );
});

test("the font carries no drawing the game never shows", () => {
  // The joiner, the selector and the second half of the pirates' flag only
  // ever stand inside another character.
  const parts = new Set([0x200d, 0xfe0f, 0x2620]);
  assertEqual(
    [...drawn.keys()]
      .filter((code) => !parts.has(code) && !used.has(code))
      .map(show)
      .join(", "),
    "",
    "drawings without a use",
  );
});

suite("Harbor icons: every pictograph is painted");

// A flag with a second character in it is one picture under both of them.
const GLYPH =
  /\p{Extended_Pictographic}\u{FE0F}?(?:\u{200D}\p{Extended_Pictographic}\u{FE0F}?)*/gu;
const painted = new Set(
  readdirSync(join(ROOT, "public", "art", "icons")).map((name) =>
    name.replace(/\.webp$/, ""),
  ),
);
const shown = new Map<string, string>();
for (const file of sources(join(ROOT, "src")))
  for (const [glyph] of readFileSync(file, "utf8").matchAll(GLYPH))
    if (isPictured(glyph)) shown.set(pictureName(glyph), glyph);

test("every pictograph in the source has a painting", () => {
  assert(shown.size > 100, `expected the pictographs, saw ${shown.size}`);
  assertEqual(
    [...shown]
      .filter(([name]) => !painted.has(name))
      .map(([name, glyph]) => `${glyph} (${name})`)
      .join(", "),
    "",
    "pictographs without a painting",
  );
});

test("no painting is left without a use", () => {
  assertEqual(
    [...painted]
      .filter((name) => !shown.has(name) && !isPictureWord(name))
      .join(", "),
    "",
    "paintings nothing shows",
  );
});

test("every word that stands for a picture has its painting", () => {
  for (const word of ["assessment", "chart", "market", "orders", "reputation"])
    assert(
      isPictureWord(word) && painted.has(word),
      `the painting of "${word}"`,
    );
});

suite("Harbor icons: every named thing has its own");

test("no icon stands for two goods, trades, boons, modules or rules", () => {
  const named: [string, string][] = [
    ...Object.entries(ICONS),
    ...WORKER_TYPES.map((w): [string, string] => [w.label, w.icon]),
    ...[
      ...TRADE_LINES,
      ...ORIGINS,
      ...BOONS,
      ...MODULES,
      ...CURIOS,
      ...EDICTS,
      ...BURDENS,
      ...SEALS,
      ...AGES,
      ...Object.values(CHART_TRAIT_INFO),
      ...Object.values(DIFFICULTIES),
    ].map((entry): [string, string] => [entry.name, entry.icon]),
    ...MERCHANT_RATINGS.map((r): [string, string] => [r.label, r.icon]),
  ];
  assert(named.length > 100, `expected every catalog, saw ${named.length}`);
  const owners = new Map<string, string[]>();
  for (const [name, icon] of named)
    owners.set(icon, [...(owners.get(icon) ?? []), name]);
  assertEqual(
    [...owners]
      .filter(([, names]) => names.length > 1)
      .map(([icon, names]) => `${icon} ${names.join(" / ")}`)
      .join(", "),
    "",
    "icons with more than one owner",
  );
});

const ok = summary();
process.exit(ok ? 0 : 1);

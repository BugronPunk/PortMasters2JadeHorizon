// Where the painted picture of a pictograph lives, for the game that shows it
// and for the script that paints it (scripts/drawings/paintIcons.ts).

// The pictures that stand for a place in the voyage rather than for a
// character the game writes.
export type PictureWord =
  "assessment" | "chart" | "market" | "orders" | "reputation";

const WORDS: ReadonlySet<string> = new Set<PictureWord>([
  "assessment",
  "chart",
  "market",
  "orders",
  "reputation",
]);

export const isPictureWord = (name: string): name is PictureWord =>
  WORDS.has(name);

// Whether a mark is something to paint at all. A bullet or an arrow is type.
export const isPictured = (glyph: string): boolean =>
  isPictureWord(glyph) || /\p{Extended_Pictographic}/u.test(glyph);

// "1f9f6" for 🧶. The selector that only asks for color is left out, so both
// spellings of a character find the same file.
export function pictureName(glyph: string): string {
  if (isPictureWord(glyph)) return glyph;
  return [...glyph]
    .map((character) => character.codePointAt(0)!.toString(16))
    .filter((code) => code !== "fe0f")
    .join("-");
}

export const picturePath = (glyph: string) =>
  `/art/icons/${pictureName(glyph)}.webp`;

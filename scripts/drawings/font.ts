// Writes a color font as a WOFF2 file: outlines, the characters and pairs of
// characters that call for them, and the layers each one is painted in.
import { brotliCompressSync, constants } from "node:zlib";
import type { Point } from "./outlines";

// A closed outline: corners the curve passes through, and controls between
// them that it only leans toward.
export type Contour = { at: Point; on: boolean }[];

export type Font = {
  family: string;
  em: number;
  ascent: number;
  descent: number;
  // In glyph order. The first is the one shown for a missing character.
  glyphs: { name: string; width: number; contours: Contour[] }[];
  characters: Map<number, string>;
  ligatures: { parts: string[]; becomes: string }[];
  // Back to front. A color of null is the color of the text.
  layers: Map<string, { glyph: string; color: number | null }[]>;
  palettes: string[][]; // rrggbbaa
};

const u8 = (...v: number[]) => Buffer.from(v.map((n) => n & 255));
const u16 = (...v: number[]) =>
  Buffer.from(v.flatMap((n) => [(n >> 8) & 255, n & 255]));
const u32 = (...v: number[]) =>
  Buffer.from(
    v.flatMap((n) => [
      (n >>> 24) & 255,
      (n >>> 16) & 255,
      (n >>> 8) & 255,
      n & 255,
    ]),
  );
const cat = (...parts: Buffer[]) => Buffer.concat(parts);
const padded = (data: Buffer) =>
  cat(data, Buffer.alloc((4 - (data.length % 4)) % 4));

type Box = [number, number, number, number];

function boxOf(contours: Contour[]): Box {
  const all = contours.flat().map(({ at }) => at);
  if (!all.length) return [0, 0, 0, 0];
  const [x, y] = [all.map((p) => p[0]), all.map((p) => p[1])];
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}

// One outline as the glyf table stores it: a flag for each point, then how
// far each point lies from the one before.
function outline(contours: Contour[]): Buffer {
  if (!contours.length) return Buffer.alloc(0);
  const flags: number[] = [];
  const xs: Buffer[] = [];
  const ys: Buffer[] = [];
  let [px, py] = [0, 0];
  for (const { at, on } of contours.flat()) {
    let flag = on ? 1 : 0;
    const write = (d: number, short: number, same: number, out: Buffer[]) => {
      if (d === 0) flag |= same;
      else if (Math.abs(d) < 256) {
        flag |= short | (d > 0 ? same : 0);
        out.push(u8(Math.abs(d)));
      } else out.push(u16(d));
    };
    write(at[0] - px, 2, 16, xs);
    write(at[1] - py, 4, 32, ys);
    [px, py] = at;
    flags.push(flag);
  }
  let last = -1;
  const ends = contours.map((c) => (last += c.length));
  return padded(
    cat(
      u16(contours.length, ...boxOf(contours)),
      u16(...ends),
      u16(0),
      u8(...flags),
      ...xs,
      ...ys,
    ),
  );
}

// Runs of neighboring characters whose glyphs are neighbors too.
function runs(characters: [number, number][]) {
  const out: { first: number; last: number; glyph: number }[] = [];
  for (const [code, glyph] of characters) {
    const run = out[out.length - 1];
    if (run && code === run.last + 1 && glyph === run.glyph + code - run.first)
      run.last = code;
    else out.push({ first: code, last: code, glyph });
  }
  return out;
}

function characterMap(characters: [number, number][]): Buffer {
  const low = [
    ...runs(characters.filter(([code]) => code < 0xffff)),
    { first: 0xffff, last: 0xffff, glyph: 0 },
  ];
  const span = 2 ** Math.floor(Math.log2(low.length));
  const short = cat(
    u16(4, 16 + low.length * 8, 0, low.length * 2),
    u16(span * 2, Math.log2(span), (low.length - span) * 2),
    u16(...low.map((run) => run.last)),
    u16(0),
    u16(...low.map((run) => run.first)),
    u16(...low.map((run) => (run.glyph - run.first) & 0xffff)),
    u16(...low.map(() => 0)),
  );
  const all = runs(characters);
  const long = cat(
    u16(12, 0),
    u32(16 + all.length * 12, 0, all.length),
    ...all.map((run) => u32(run.first, run.last, run.glyph)),
  );
  const at = 4 + 8 * 4;
  return cat(
    u16(0, 4),
    cat(u16(0, 3), u32(at)),
    cat(u16(0, 4), u32(at + short.length)),
    cat(u16(3, 1), u32(at)),
    cat(u16(3, 10), u32(at + short.length)),
    short,
    long,
  );
}

// The rule that lets several characters in a row show one drawing.
function joining(sets: [number, { parts: number[]; becomes: number }[]][]) {
  const list = (head: Buffer, items: Buffer[], start: number) => {
    let at = start + items.length * 2;
    const offsets = items.map((item) => (at += item.length) - item.length);
    return cat(head, u16(items.length, ...offsets), ...items);
  };
  const ligatures = sets.map(([, rules]) =>
    list(
      Buffer.alloc(0),
      rules.map(({ parts, becomes }) =>
        u16(becomes, parts.length, ...parts.slice(1)),
      ),
      2,
    ),
  );
  const head = 6 + ligatures.length * 2;
  const cover = u16(1, sets.length, ...sets.map(([first]) => first));
  let at = head + cover.length;
  const offsets = ligatures.map((set) => (at += set.length) - set.length);
  const table = cat(u16(1, head, sets.length, ...offsets), cover, ...ligatures);
  const script = cat(
    u16(1),
    Buffer.from("DFLT"),
    u16(8),
    u16(4, 0),
    u16(0, 0xffff, 1, 0),
  );
  const feature = cat(u16(1), Buffer.from("ccmp"), u16(8), u16(0, 1, 0));
  const lookup = cat(u16(1, 4), u16(4, 0, 1, 8), table);
  return cat(
    u16(1, 0, 10, 10 + script.length, 10 + script.length + feature.length),
    script,
    feature,
    lookup,
  );
}

function naming(family: string): Buffer {
  const plain = family.replaceAll(" ", "");
  const names: [number, string][] = [
    [1, family],
    [2, "Regular"],
    [3, `${plain}-Regular`],
    [4, family],
    [5, "Version 1.000"],
    [6, `${plain}-Regular`],
  ];
  const text = names.map(([, value]) => Buffer.from(value, "utf16le").swap16());
  let at = 0;
  return cat(
    u16(0, names.length, 6 + names.length * 12),
    ...names.map(([id], i) => {
      const record = u16(3, 1, 0x409, id, text[i].length, at);
      at += text[i].length;
      return record;
    }),
    ...text,
  );
}

function tablesOf(font: Font): Map<string, Buffer> {
  const { glyphs, em, ascent, descent } = font;
  const index = new Map(glyphs.map((glyph, i) => [glyph.name, i]));
  const find = (name: string) => {
    const i = index.get(name);
    if (i === undefined) throw new Error(`No glyph called ${name}`);
    return i;
  };
  const characters = [...font.characters]
    .map(([code, name]): [number, number] => [code, find(name)])
    .sort((a, b) => a[0] - b[0]);

  const outlines = glyphs.map(({ contours }) => outline(contours));
  let end = 0;
  const places = [0, ...outlines.map((data) => (end += data.length))];
  const boxes = glyphs.map(({ contours }) => boxOf(contours));
  const drawn = boxes.filter((_, i) => glyphs[i].contours.length);
  const low = (k: number) => Math.min(...drawn.map((box) => box[k]));
  const high = (k: number) => Math.max(...drawn.map((box) => box[k]));
  const most = (count: (contours: Contour[]) => number) =>
    Math.max(...glyphs.map(({ contours }) => count(contours)));

  const bases = [...font.layers]
    .map(([name, layers]): [number, typeof layers] => [find(name), layers])
    .sort((a, b) => a[0] - b[0]);
  let first = 0;
  const painted = bases.map(([base, layers]) => {
    const record = u16(base, first, layers.length);
    first += layers.length;
    return record;
  });
  const colors = font.palettes[0].length;

  const sets = new Map<number, { parts: number[]; becomes: number }[]>();
  // The longest run of characters is tried first.
  for (const { parts, becomes } of [...font.ligatures].sort(
    (a, b) => b.parts.length - a.parts.length,
  )) {
    const ids = parts.map(find);
    sets.set(ids[0], [
      ...(sets.get(ids[0]) ?? []),
      { parts: ids, becomes: find(becomes) },
    ]);
  }

  return new Map([
    [
      "head",
      cat(
        u16(1, 0, 1, 0),
        u32(0, 0x5f0f3cf5),
        u16(3, em),
        Buffer.alloc(16),
        u16(low(0), low(1), high(2), high(3)),
        u16(0, 8, 2, 1, 0),
      ),
    ],
    [
      "hhea",
      cat(
        u16(1, 0, ascent, descent, 0),
        u16(Math.max(...glyphs.map((glyph) => glyph.width))),
        u16(low(0), 0, high(2), 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length),
      ),
    ],
    [
      "maxp",
      u16(
        1,
        0,
        glyphs.length,
        most((contours) => contours.flat().length),
        most((contours) => contours.length),
        ...[0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
      ),
    ],
    [
      "OS/2",
      cat(
        u16(4, em, 400, 5, 0),
        u16(...[650, 600, 0, 75, 650, 600, 0, 350, 50, 300], 0),
        Buffer.alloc(10),
        u32(0, 0, 0, 0),
        Buffer.from("NONE"),
        u16(64, Math.min(characters[0][0], 0xffff), 0xffff),
        u16(ascent, descent, 0, ascent, -descent),
        u32(1, 0),
        u16(500, 700, 0, 32, 6),
      ),
    ],
    ["hmtx", cat(...glyphs.map(({ width }, i) => u16(width, boxes[i][0])))],
    ["cmap", characterMap(characters)],
    ["loca", u32(...places)],
    ["glyf", cat(...outlines)],
    ["name", naming(font.family)],
    ["post", cat(u32(0x30000, 0), u16(-100, 50), u32(0, 0, 0, 0, 0))],
    ["GSUB", joining([...sets].sort((a, b) => a[0] - b[0]))],
    [
      "COLR",
      cat(
        u16(0, bases.length),
        u32(14, 14 + bases.length * 6),
        u16(first),
        ...painted,
        ...bases.flatMap(([, layers]) =>
          layers.map(({ glyph, color }) => u16(find(glyph), color ?? 0xffff)),
        ),
      ),
    ],
    [
      "CPAL",
      cat(
        u16(0, colors, font.palettes.length, colors * font.palettes.length),
        u32(12 + font.palettes.length * 2),
        u16(...font.palettes.map((_, i) => i * colors)),
        ...font.palettes.flat().map((hex) => {
          const [r, g, b, a] = Buffer.from(hex, "hex");
          return u8(b, g, r, a);
        }),
      ),
    ],
  ]);
}

const TAGS =
  "cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL".match(
    /.{4} ?/g,
  )!;

// A length in as few bytes as it needs, seven bits to each.
function compact(value: number): Buffer {
  const bytes = [value & 127];
  for (let v = value >>> 7; v; v >>>= 7) bytes.unshift((v & 127) | 128);
  return u8(...bytes);
}

export function woff2(font: Font): Buffer {
  const tables = [...tablesOf(font)].sort(([a], [b]) => (a < b ? -1 : 1));
  const directory = tables.map(([tag, data]) => {
    const known = TAGS.findIndex((name) => name.trim() === tag);
    if (known < 0) throw new Error(`No WOFF2 number for the ${tag} table`);
    // Outlines go in as they are, which the format calls version three.
    const version = tag === "glyf" || tag === "loca" ? 3 : 0;
    return cat(u8(known | (version << 6)), compact(data.length));
  });
  const packed = brotliCompressSync(cat(...tables.map(([, data]) => data)), {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_LGWIN]: 24,
    },
  });
  const whole = tables.reduce(
    (sum, [, data]) => sum + padded(data).length,
    12 + tables.length * 16,
  );
  const body = padded(cat(Buffer.alloc(48), ...directory, packed));
  cat(
    Buffer.from("wOF2"),
    u32(0x00010000, body.length),
    u16(tables.length, 0),
    u32(whole, packed.length),
    u16(1, 0),
    u32(0, 0, 0, 0, 0),
  ).copy(body);
  return body;
}

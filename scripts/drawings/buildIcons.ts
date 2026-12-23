// Builds src/app/fonts/harbor-glyphs.woff2 from the drawings in
// harborIcons.ts, and lists its characters in src/app/fonts/harbor-glyphs.css.
//
//     npm run art:icons
//
// The icons live in a color font because the game writes them inside
// sentences: in the log, the rules, the notices and the buttons. The browser
// then sets them like any other character, in the size of the words around
// them.
//
// Every shape hides what lies behind it. The parts that can still be seen are
// worked out here as exact outlines, so a fill always ends under its own line
// and never shows through or past another shape. The lines themselves are
// left in the color of the text, and the fills come in a day and a night
// palette.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { woff2, type Contour, type Font } from "./font";
import { ICONS, type Shape } from "./harborIcons";
import {
  areaOf,
  arrange,
  combine,
  IDENTITY,
  moved,
  parsePath,
  Region,
  shifted,
  sides,
  type Curve,
  type Matrix,
  type Path,
  type Point,
} from "./outlines";

const OUT = join(import.meta.dirname, "..", "..", "src", "app", "fonts");

const TONES = "jgcspwltrki";
const words = (text: string) => text.split(" ").map((hex) => `${hex}ff`);
const DAY = [
  ...words(
    "8fd8bb fbd079 f7a28b 9ed2f0 c9b4ee e3b888 b6dd8d cdd9dc fff8e6 8b9fae 24414b",
  ),
  // The deep shade of each.
  ...words(
    "2f9f80 e09f31 df644a 3d8dbd 8668c2 a86f3d 6ba63f 7f949d f3e3bd 465c6d 24414b",
  ),
  "5a46322b", // the shaded side of a shape
  "ffffffc7", // and the light on the other
];
const NIGHT = [
  ...words(
    "2c7d66 a87b2a ab503e 34708f 6b5597 85602f 557e37 4c646d 607479 2f4653 e4eee9",
  ),
  ...words(
    "5bc5a3 eebb5c f08b73 72bae0 ad94de cf9c6a 9ccc6e a1b5bc dde5dc 83a0b0 e4eee9",
  ),
  "06141a4d",
  "ffffff3d",
];
const SHADE = TONES.length * 2;
const LIGHT = SHADE + 1;
const INK = -1;

const UNIT = 16; // font units to one step of the 64 grid
const EM = 1200;
const SIDE = (EM - 64 * UNIT) / 2;
const FLOOR = 185; // how far the drawing reaches under the baseline

// ---------- Shapes ----------

function oval(x: number, y: number, rx: number, ry: number) {
  const [i, j] = [rx * 0.5523, ry * 0.5523];
  return (
    `M${x - rx} ${y}C${x - rx} ${y - j} ${x - i} ${y - ry} ${x} ${y - ry}` +
    `C${x + i} ${y - ry} ${x + rx} ${y - j} ${x + rx} ${y}` +
    `C${x + rx} ${y + j} ${x + i} ${y + ry} ${x} ${y + ry}` +
    `C${x - i} ${y + ry} ${x - rx} ${y + j} ${x - rx} ${y}Z`
  );
}

function box(x: number, y: number, w: number, h: number, round = 0) {
  const r = Math.min(round, w / 2, h / 2);
  if (r === 0) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
  const k = r * 0.4477;
  const [x1, y1] = [x + w, y + h];
  return (
    `M${x + r} ${y}H${x1 - r}C${x1 - k} ${y} ${x1} ${y + k} ${x1} ${y + r}` +
    `V${y1 - r}C${x1} ${y1 - k} ${x1 - k} ${y1} ${x1 - r} ${y1}` +
    `H${x + r}C${x + k} ${y1} ${x} ${y1 - k} ${x} ${y1 - r}` +
    `V${y + r}C${x} ${y + k} ${x + k} ${y} ${x + r} ${y}Z`
  );
}

const backwards = (path: Path): Path =>
  path.map(({ curves, closed }) => ({
    curves: curves.map(([p, c, q]): Curve => [q, c, p]).reverse(),
    closed,
  }));

// The outline a path or one of the short forms describes.
function pathOf(data: string): Path {
  const short = /^([cero]) (.+)$/.exec(data);
  if (!short) return parsePath(data);
  const [x, y, a, b, c, d] = short[2].split(" ").map(Number);
  if (short[1] === "c") return parsePath(oval(x, y, a, a));
  if (short[1] === "e") return parsePath(oval(x, y, a, b));
  if (short[1] === "r") return parsePath(box(x, y, a, b, c));
  const hole = box(x + d, y + d, a - 2 * d, b - 2 * d, Math.max(0.1, c - d));
  return [...parsePath(box(x, y, a, b, c)), ...backwards(parsePath(hole))];
}

const placed = (path: Path, matrix: Matrix): Path =>
  path.map(({ curves, closed }) => ({ curves: moved(curves, matrix), closed }));
const flat = (path: Path) => path.flatMap(({ curves }) => curves);

// A path with every overlap resolved, so that its edge is all there is.
function tidy(curves: Curve[], holds: (p: Point) => boolean): Path {
  const loops = arrange(curves, (p) => (holds(p) ? [true] : [])).get(true);
  return (loops ?? []).map((loop) => ({ curves: loop, closed: true }));
}

// ---------- Painting ----------

type Seen = { fill: number; shade: boolean; light: boolean; ink: boolean };
// What a painted shape brings: curves that may bound something, and what it
// does to a point underneath it.
type Coat = { curves: Curve[]; paint: (p: Point, seen: Seen) => void };

const hide = (seen: Seen) => {
  seen.fill = INK;
  seen.shade = seen.light = seen.ink = false;
};

function coats(shape: Shape, matrix: Matrix = IDENTITY): Coat[] {
  if (typeof shape !== "string") {
    if ("flip" in shape)
      return coats(shape.flip, combine(matrix, [-1, 0, 0, 1, 64, 0]));
    const a = (shape.turn * Math.PI) / 180;
    const [x, y] = shape.about;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    return coats(
      shape.shape,
      combine(matrix, [
        cos,
        sin,
        -sin,
        cos,
        x - x * cos + y * sin,
        y - x * sin - y * cos,
      ]),
    );
  }
  const at = shape.indexOf(":");
  const kind = shape.slice(0, at);
  const path = placed(pathOf(shape.slice(at + 1)), matrix);
  const color = (tone: string, deep: boolean) => {
    const i = TONES.indexOf(tone);
    if (i < 0) throw new Error(`Unknown tone in ${shape}`);
    return i + (deep ? TONES.length : 0);
  };
  const alongside = (p: Path, distances: number[]) =>
    p.flatMap((part) => sides(part, distances));

  const line = /^\|([\d.]*)([a-z]?)$/.exec(kind);
  if (line) {
    // A plain line, in ink or in the deep shade of a tone.
    const half = Number(line[1] || 3) / 2;
    const middle = new Region(flat(path));
    const tone = line[2] || "i";
    const fill = tone === "i" ? INK : color(tone, tone !== "r");
    return [
      {
        curves: alongside(path, [half, -half]),
        paint: (p, seen) => {
          if (!middle.within(p, half)) return;
          if (fill === INK) seen.ink = true;
          else {
            hide(seen);
            seen.fill = fill;
          }
        },
      },
    ];
  }

  let area: Path;
  let fill: number;
  let bare = false;
  const tube = /^=([\d.]+)([a-z])$/.exec(kind);
  if (tube) {
    const half = Number(tube[1]) / 2;
    const middle = new Region(flat(path));
    area = tidy(alongside(path, [half, -half]), (p) => middle.within(p, half));
    fill = color(tube[2], false);
  } else {
    const plain = /^([a-z])([!.]*)$/.exec(kind);
    if (!plain) throw new Error(`Cannot read the shape ${shape}`);
    const whole = path.map(({ curves, closed }) => {
      const [from, to] = [curves[0][0], curves[curves.length - 1][2]];
      const gap: Curve[] = closed
        ? []
        : [[to, [(to[0] + from[0]) / 2, (to[1] + from[1]) / 2], from]];
      return { curves: [...curves, ...gap], closed: true };
    });
    const inside = new Region(flat(whole));
    area = tidy(flat(whole), (p) => inside.holds(p));
    fill = color(plain[1], plain[2].includes("!"));
    bare = plain[2].includes(".");
  }

  const edge = new Region(flat(area));
  const size = Math.sqrt(Math.abs(areaOf(flat(area))));
  const drop = !bare && size > 9 ? Math.min(4.2, 1 + size * 0.075) : 0;
  const glint = !bare && size > 13 && shape[0] !== "r" ? 1.7 : 0;
  // How far a point is inside, past the line and past the light's margin.
  const past = (p: Point, depth: number) =>
    edge.holds(p) && !edge.within(p, depth);
  const curves = [...flat(area)];
  if (!bare) curves.push(...alongside(area, [1.5, -1.5]));
  if (drop) curves.push(...shifted(alongside(area, [1.5]), -drop, -drop));
  if (glint) {
    const room = alongside(area, [3.2]);
    curves.push(...room, ...shifted(room, glint, glint));
  }
  return [
    {
      curves,
      paint: (p, seen) => {
        const holds = edge.holds(p);
        const lined = !bare && edge.within(p, 1.5);
        if (!holds && !lined) return;
        hide(seen);
        seen.ink = lined;
        if (!holds) return;
        seen.fill = fill;
        if (lined) return;
        seen.shade = drop > 0 && !past([p[0] + drop, p[1] + drop], 1.5);
        seen.light =
          glint > 0 && past(p, 3.2) && !past([p[0] - glint, p[1] - glint], 3.2);
      },
    },
  ];
}

// The visible parts of an icon, each as an outline: fills by color, then the
// shaded side, the light and the ink.
function paint(shapes: Shape[]): Map<number, Curve[][]> {
  const all = shapes.flatMap((shape) => coats(shape));
  return arrange(
    all.flatMap(({ curves }) => curves),
    (p) => {
      const seen: Seen = { fill: INK, shade: false, light: false, ink: false };
      for (const coat of all) coat.paint(p, seen);
      const parts: number[] = [];
      if (seen.fill !== INK) parts.push(seen.fill);
      if (seen.shade) parts.push(SHADE);
      if (seen.light) parts.push(LIGHT);
      if (seen.ink) parts.push(INK);
      return parts;
    },
  );
}

// An outline on the font's own grid.
function contour(loop: Curve[]): Contour {
  const put = ([x, y]: Point): Point => [
    Math.round(x * UNIT + SIDE),
    Math.round((64 - y) * UNIT - FLOOR),
  ];
  const points: Contour = [];
  for (const [p, c, q] of loop) {
    const [from, lean, to] = [put(p), put(c), put(q)];
    if (from[0] === to[0] && from[1] === to[1]) continue;
    points.push({ at: from, on: true });
    // A curve that never leaves its chord by a unit is a line.
    const off =
      Math.abs(
        (lean[0] - from[0]) * (to[1] - from[1]) -
          (to[0] - from[0]) * (lean[1] - from[1]),
      ) / Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (off > 1) points.push({ at: lean, on: false });
  }
  // A corner exactly between two controls goes without saying, and so does
  // one in the middle of a straight line.
  return points.filter(({ at, on }, i) => {
    if (!on) return true;
    const before = points[(i + points.length - 1) % points.length];
    const after = points[(i + 1) % points.length];
    if (before.on !== after.on) return true;
    const [ax, ay] = [at[0] - before.at[0], at[1] - before.at[1]];
    const [bx, by] = [after.at[0] - at[0], after.at[1] - at[1]];
    return on && before.on
      ? ax * by !== ay * bx || ax * bx + ay * by < 0
      : ax !== bx || ay !== by;
  });
}

function build() {
  const glyphs: Font["glyphs"] = [
    { name: ".notdef", width: EM / 2, contours: [] },
    { name: "joiner", width: 0, contours: [] },
    { name: "selector", width: 0, contours: [] },
  ];
  const characters = new Map([
    [0x200d, "joiner"],
    [0xfe0f, "selector"],
  ]);
  const layers: Font["layers"] = new Map();
  const joined: { codes: number[]; name: string }[] = [];
  for (const [text, shapes] of Object.entries(ICONS)) {
    const codes = [...text]
      .map((c) => c.codePointAt(0)!)
      .filter((code) => code !== 0xfe0f);
    const name = `icon${codes.map((code) => code.toString(16)).join("_")}`;
    const parts = paint(shapes);
    const glyph = (part: number, as: string) => {
      const contours = (parts.get(part) ?? [])
        .map(contour)
        .filter((points) => points.length > 2);
      glyphs.push({ name: as, width: EM, contours });
      return contours.length > 0;
    };
    glyph(INK, name);
    const painted: { glyph: string; color: number | null }[] = [];
    for (const part of [...parts.keys()].sort((a, b) => a - b))
      if (part !== INK && glyph(part, `${name}.${part}`))
        painted.push({ glyph: `${name}.${part}`, color: part });
    layers.set(name, [...painted, { glyph: name, color: null }]);
    if (codes.length === 1) characters.set(codes[0], name);
    else joined.push({ codes, name });
  }
  // A part with no icon of its own shows the whole one.
  for (const { codes, name } of joined)
    for (const code of codes)
      if (!characters.has(code)) characters.set(code, name);

  const file = woff2({
    family: "Harbor Glyphs",
    em: EM,
    ascent: 960,
    descent: -240,
    glyphs,
    characters,
    ligatures: joined.flatMap(({ codes, name }) => {
      const parts = codes.map((code) => characters.get(code)!);
      return [
        { parts: [...parts, "selector"], becomes: name },
        { parts, becomes: name },
      ];
    }),
    layers,
    palettes: [DAY, NIGHT],
  });
  writeFileSync(join(OUT, "harbor-glyphs.woff2"), file);
  const ranges = [...characters.keys()]
    .sort((a, b) => a - b)
    .map((code) => `U+${code.toString(16).toUpperCase()}`);
  writeFileSync(
    join(OUT, "harbor-glyphs.css"),
    `/* Written by scripts/drawings/buildIcons.ts. The harbor's own icons, and the
   characters that call for them. Anything else a captain types keeps the
   look of their own device. */
@font-face {
  font-family: "Harbor Glyphs";
  src: url("./harbor-glyphs.woff2") format("woff2");
  font-display: block;
  unicode-range:
    ${ranges.join(",\n    ")};
}
@font-palette-values --harbor-night {
  font-family: "Harbor Glyphs";
  base-palette: 1;
}
`,
  );
  console.log(
    `${layers.size} icons, ${glyphs.length} shapes, ${Math.round(file.length / 1024)} KB`,
  );
}

build();

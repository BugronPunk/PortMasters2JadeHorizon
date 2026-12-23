// =====================================================================
// Draws the harbor as line art into public/art. One idea carries it: every
// mountain is a family of fine lines, the first tracing its ridge and each
// one after it a little calmer, until the last lie flat and are the sea.
//
//   npm run art:harbor
//
// Seeded, so the drawing is the same every time. The output is plain SVG:
// a few kilobytes on the wire and sharp at any size.
// =====================================================================
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = join(import.meta.dirname, "..", "..", "public", "art");
const W = 1600;
const H = 1000;

type Theme = {
  ink: string;
  far: string;
  // The body of each range, from the far one to the near one, and the water.
  body: Record<"c" | "b" | "a", [string, string]>;
  sun: [string, string];
  ring: string;
  cloud: string;
  wall: string;
  roof: string;
  lamp: string;
  glow: number;
  stars: boolean;
};
const THEMES: Record<string, Theme> = {
  day: {
    ink: "#1f6f60",
    far: "#6fa99b",
    body: {
      c: ["#dcefe4", "#eef7ef"],
      b: ["#b9e0d0", "#e3f3ea"],
      a: ["#9dd3c3", "#cfe9e6"],
    },
    sun: ["#fbbd6f", "#f27d61"],
    ring: "#eeb469",
    cloud: "#fffdf7",
    wall: "#fff8ea",
    roof: "#2f8a75",
    lamp: "#f0755a",
    glow: 0.28,
    stars: false,
  },
  night: {
    ink: "#8ccdb8",
    far: "#4f8a86",
    body: {
      c: ["#1a3a47", "#15303c"],
      b: ["#1d4a50", "#163640"],
      a: ["#205a59", "#14323c"],
    },
    sun: ["#fff3cf", "#f3d793"],
    ring: "#dcbf7c",
    cloud: "#1f3f4b",
    wall: "#2c4c55",
    roof: "#5fb39c",
    lamp: "#ffc266",
    glow: 0.5,
    stars: true,
  },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + s * 974711;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number, s: number) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(0, 1, x - xi);
  const v = smooth(0, 1, y - yi);
  return mix(
    mix(hash(xi, yi, s), hash(xi + 1, yi, s), u),
    mix(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), u),
    v,
  );
};
const fbm = (x: number, y: number, s: number, octaves: number) => {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (noise(x * 2 ** i, y * 2 ** i, s + i * 17) - 0.5);
    amp *= 0.5;
  }
  return sum;
};

// A smooth curve through points, written as short as SVG allows: relative
// steps, one decimal, and the mirrored handle left for the browser to infer.
type Point = [number, number];
const n = (v: number) =>
  String(Math.round(v * 10) / 10).replace(/^(-?)0\./, "$1.");
function curve(points: Point[]): string {
  const pen = [Number(n(points[0][0])), Number(n(points[0][1]))];
  let d = `M${n(pen[0])} ${n(pen[1])}s`;
  for (let i = 1; i < points.length; i++) {
    const before = points[i - 1];
    const here = points[i];
    const after = points[Math.min(points.length - 1, i + 1)];
    const step = [
      here[0] - (after[0] - before[0]) / 6 - pen[0],
      here[1] - (after[1] - before[1]) / 6 - pen[1],
      here[0] - pen[0],
      here[1] - pen[1],
    ].map(n);
    d += (i > 1 && !step[0].startsWith("-") ? " " : "") + step[0];
    for (const v of step.slice(1)) d += (v.startsWith("-") ? "" : " ") + v;
    pen[0] += Number(step[2]);
    pen[1] += Number(step[3]);
  }
  return d;
}

type Peak = { at: number; tall: number; left: number; right: number };
type Range = {
  id: string;
  peaks: Peak[];
  // Where the family starts and ends down the page, and how many lines.
  shore: number;
  depth: number;
  lines: number;
  rough: number;
  seed: number;
  stroke: "ink" | "far";
  width: number;
  strength: number;
};

// A peak leans: one flank falls quickly, the other runs out for miles.
function height(range: Range, x: number, k: number): number {
  const drift = fbm(x / 420, k * 0.9, range.seed + 3, 2) * 90;
  let tall = 0;
  for (const p of range.peaks) {
    const side = x + drift < p.at ? p.left : p.right;
    // A summit is worn round, never drawn to a point.
    const d = Math.hypot(Math.abs(x + drift - p.at) / side, 0.3) - 0.3;
    const v = p.tall * Math.exp(-Math.pow(d, 1.32));
    tall = Math.sqrt(tall * tall + v * v);
  }
  const bite = smooth(20, 240, tall);
  return (
    tall +
    // Spurs and gullies wander sideways as they come down the slope.
    fbm((x + k * 150) / 118, k * 2.4, range.seed, 4) * range.rough * bite +
    (0.5 - Math.abs(fbm((x - k * 210) / 170, k * 1.6, range.seed + 41, 2))) *
      range.rough *
      0.55 *
      bite +
    fbm(x / 700, k * 0.7, range.seed + 9, 2) * 26
  );
}

function family(range: Range): Point[][] {
  const rows: Point[][] = [];
  for (let i = 0; i < range.lines; i++) {
    const k = i / (range.lines - 1);
    const calm = Math.pow(1 - k, 1.55);
    // The lines crowd at the shoreline and open out as they come closer.
    const y = range.shore + range.depth * Math.pow(k, 1.7);
    const row: Point[] = [];
    const step = 16;
    for (let x = -40; x <= W + 40; x += step) {
      const swell =
        Math.sin(
          x / mix(90, 250, k) + i * 0.9 + fbm(x / 300, i * 0.3, 7, 2) * 5,
        ) * mix(0.6, 5.4, k);
      row.push([
        x,
        y - height(range, x, k) * calm + swell * smooth(0.25, 0.8, k),
      ]);
    }
    rows.push(row);
  }
  // A line that would rise past the one before it is held just under it, so
  // the family always reads as one surface.
  for (let i = 1; i < rows.length; i++)
    for (let j = 0; j < rows[i].length; j++)
      rows[i][j][1] = Math.max(rows[i][j][1], rows[i - 1][j][1] + 1.5);
  return rows;
}

const ranges: Range[] = [
  {
    id: "c",
    peaks: [
      { at: 640, tall: 120, left: 240, right: 170 },
      { at: 905, tall: 235, left: 170, right: 200 },
      { at: 1530, tall: 380, left: 230, right: 240 },
    ],
    shore: 640,
    depth: 40,
    lines: 16,
    rough: 95,
    seed: 31,
    stroke: "far",
    width: 0.8,
    strength: 0.6,
  },
  {
    id: "b",
    peaks: [
      { at: 1205, tall: 440, left: 185, right: 150 },
      { at: 1045, tall: 190, left: 130, right: 120 },
      { at: 1420, tall: 270, left: 130, right: 210 },
    ],
    shore: 668,
    depth: 70,
    lines: 40,
    rough: 120,
    seed: 57,
    stroke: "ink",
    width: 0.8,
    strength: 0.62,
  },
  {
    id: "a",
    peaks: [
      { at: 1640, tall: 330, left: 270, right: 200 },
      { at: 1385, tall: 105, left: 150, right: 120 },
      { at: 330, tall: 46, left: 300, right: 240 },
    ],
    shore: 712,
    depth: 330,
    lines: 44,
    rough: 90,
    seed: 83,
    stroke: "ink",
    width: 0.9,
    strength: 0.7,
  },
];

const at = (row: Point[], x: number) => {
  const i = Math.max(
    1,
    row.findIndex((p) => p[0] >= x),
  );
  const [a, b] = [row[i - 1], row[i]];
  return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
};

// Small things, drawn small, so that the mountain is large. Every shape is
// closed and filled before it is outlined, so nothing behind shows through.
const place = (x: number, y: number, s: number, body: string) =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${s})">${body}</g>`;

const pagoda = (t: Theme) => {
  const tier = (i: number) => {
    const w = 15 - i * 2;
    const y = -i * 13;
    return (
      `<path fill="${t.wall}" d="M${-w * 0.58} ${y}V${y - 9}H${w * 0.58}V${y}Z"/>` +
      `<path stroke-width=".8" d="M${-w * 0.2} ${y}V${y - 6}M${w * 0.2} ${y}V${y - 6}"/>` +
      `<path fill="${t.roof}" d="M${-w - 1} ${y - 7}Q${-w * 0.62} ${y - 8.5} ${-w * 0.42} ${y - 13}H${w * 0.42}Q${w * 0.62} ${y - 8.5} ${w + 1} ${y - 7}Q0 ${y - 9.6} ${-w - 1} ${y - 7}Z"/>`
    );
  };
  return `<g stroke="${t.ink}" stroke-width="1.1" stroke-linejoin="round"><path fill="${t.wall}" d="M-13 5V0H13V5Z"/>${[0, 1, 2, 3, 4].map(tier).join("")}<path d="M0-65V-77M-2.4-70H2.4"/><circle cx="0" cy="-78.5" r="1.8" fill="${t.lamp}"/></g>`;
};
const pine = (t: Theme, s: number) =>
  `<g stroke="${t.ink}" stroke-width="${n(0.9 / s)}" stroke-linejoin="round"><path d="M0 1V-5"/><path fill="${t.roof}" fill-opacity=".72" d="M-6-3Q-2.5-5-1.8-8Q-3.5-7.4-4.6-7.3Q-1.8-9.6-1.2-12.2L0-16L1.2-12.2Q1.8-9.6 4.6-7.3Q3.5-7.4 1.8-8Q2.5-5 6-3Q0-1.8-6-3Z"/></g>`;
const bird = (x: number, y: number, s: number) =>
  `M${n(x - 11 * s)} ${n(y - 3 * s)}Q${n(x - 5 * s)} ${n(y - 7 * s)} ${n(x)} ${n(y)}Q${n(x + 4 * s)} ${n(y - 9 * s)} ${n(x + 12 * s)} ${n(y - 7 * s)}`;

// A lantern and the light around it.
const lamp = (t: Theme, x: number, y: number, r = 2.6) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 3.4)}" fill="${t.lamp}" fill-opacity="${t.glow * 0.5}"/><ellipse cx="${n(x)}" cy="${n(y)}" rx="${r}" ry="${n(r * 0.86)}" fill="${t.lamp}" stroke="${t.ink}" stroke-width=".7"/>`;

// A house of the harbor: a wall, a door, a window with a light in it, and a
// roof whose eaves turn up.
const house = (t: Theme, w: number, h: number) =>
  `<g stroke="${t.ink}" stroke-width="1" stroke-linejoin="round"><path fill="${t.wall}" d="M${-w} 12V${-h}H${w}V12Z"/><path fill="${t.lamp}" fill-opacity=".85" d="M${n(-w * 0.62)} ${n(-h * 0.3)}V${n(-h * 0.78)}H${n(-w * 0.12)}V${n(-h * 0.3)}Z"/><path fill="${t.ink}" fill-opacity=".55" d="M${n(w * 0.2)} 0V${n(-h * 0.72)}H${n(w * 0.66)}V0Z"/><path fill="${t.roof}" d="M${-w - 6} ${-h + 1}Q${-w} ${-h - 1} ${n(-w * 0.72)} ${-h - 9}H${n(w * 0.72)}Q${w} ${-h - 1} ${w + 6} ${-h + 1}Q0 ${-h - 2.5} ${-w - 6} ${-h + 1}Z"/><path stroke-width=".7" stroke-opacity=".7" d="M${n(-w * 0.4)} ${-h - 8}L${n(-w * 0.5)} ${-h - 2}M0 ${-h - 8.5}V${-h - 2.5}M${n(w * 0.4)} ${-h - 8}L${n(w * 0.5)} ${-h - 2}"/></g>`;

// An auspicious cloud: a flat keel, three swells and the curl inside each.
const cloud = (t: Theme) =>
  `<g stroke="${t.far}" stroke-width="1.3" stroke-linejoin="round"><path fill="${t.cloud}" d="M14 42H168A13 13 0 0 0 168 16H150A26 26 0 0 0 100 7A20 20 0 0 0 64 15H60A14 14 0 0 0 36 22H14A10 10 0 0 0 14 42Z"/><path stroke-opacity=".75" d="M150 16A14 14 0 1 0 138 31A8 8 0 1 0 132 18M64 15A11 11 0 1 1 73 30A6 6 0 1 1 78 21M36 22A8 8 0 0 1 48 30M22 52H96M112 52H140M52 60H84"/></g>`;

// A fishing boat under one sail, with its own lamp.
const sampan = (t: Theme) =>
  `<g stroke="${t.ink}" stroke-width="1.1" stroke-linejoin="round"><path fill="${t.cloud}" d="M-3-7V-46Q20-38 22-10Q9-6-3-7Z"/><path stroke-width=".7" d="M-3-34Q9-32 16.5-33M-3-21Q12-18 21-20"/><path d="M-3-2V-50"/><path fill="${t.roof}" d="M-30-6Q-18 0 0 0Q20 0 34-7Q28 9 12 10H-12Q-26 8-30-6Z"/><path stroke-width=".8" stroke-opacity=".5" d="M-34 15H36M-20 20H18"/></g>${lamp(t, -20, -9, 2.4)}`;

function scene(name: string): string {
  const t = THEMES[name];
  const parts: string[] = [];
  const sun = { x: 1010, y: 300, r: 66 };
  parts.push(
    `<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${t.sun[0]}"/><stop offset="1" stop-color="${t.sun[1]}"/></linearGradient>`,
  );
  if (t.stars)
    parts.push(
      `<path fill="${t.sun[0]}" d="${Array.from({ length: 64 }, (_, i) => {
        const x = hash(i, 3, 5) * W;
        const y = hash(i, 9, 5) * 420;
        const r = 0.9 + hash(i, 4, 8) * 1.7;
        return `M${n(x)} ${n(y - r * 2)}Q${n(x)} ${n(y)} ${n(x + r * 2)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + r * 2)}Q${n(x)} ${n(y)} ${n(x - r * 2)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y - r * 2)}Z`;
      }).join("")}" fill-opacity=".6"/>`,
    );
  parts.push(
    ...[104, 146, 196, 254].map(
      (r, i) =>
        `<circle cx="${sun.x}" cy="${sun.y}" r="${r}" fill="${t.ring}" fill-opacity="${n(0.09 - i * 0.018)}" stroke="${t.ring}" stroke-opacity="${n(0.5 - i * 0.1)}" stroke-width="1"/>`,
    ),
    `<circle cx="${sun.x}" cy="${sun.y}" r="${sun.r}" fill="url(#sun)"/>`,
    place(640, 128, 0.86, cloud(t)),
    place(1376, 158, 0.86, cloud(t)),
  );
  for (const range of ranges) {
    const rows = family(range);
    const color = range.stroke === "ink" ? t.ink : t.far;
    const crest = curve(rows[0]);
    const fill = `${crest}V${H + 40}H-40Z`;
    const high = Math.min(...rows[0].map((p) => p[1]));
    const [top, foot] = t.body[range.id as "a" | "b" | "c"];
    parts.push(
      `<linearGradient id="w${range.id}" gradientUnits="userSpaceOnUse" x1="0" y1="${n(high)}" x2="0" y2="${range.id === "a" ? H : n(range.shore + range.depth * 0.4)}"><stop stop-color="${top}"/><stop offset="1" stop-color="${foot}"/></linearGradient>`,
      // The open side of the page: the lines grow fainter out to sea.
      `<linearGradient id="s${range.id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0"><stop offset=".04" stop-color="${color}" stop-opacity="${n(range.strength * 0.32)}"/><stop offset=".6" stop-color="${color}" stop-opacity="${n(range.strength * 0.8)}"/><stop offset=".8" stop-color="${color}" stop-opacity="${range.strength}"/></linearGradient>`,
      `<path d="${fill}" fill="url(#w${range.id})"/>`,
      `<g stroke="url(#s${range.id})" stroke-width="${range.width}">`,
      `<path stroke-width="${n(range.width * 2)}" d="${crest}"/>`,
      `<path d="${rows.slice(1).map(curve).join("")}"/></g>`,
    );
    const ground = (x: number) => at(rows[0], x);
    const trees =
      range.id === "b"
        ? [992, 1006, 1019, 1096, 1108, 1326, 1340, 1356, 1370, 1386]
        : range.id === "a"
          ? [1338, 1352, 1366, 1390, 1404, 1418, 1462, 1476, 1492]
          : [];
    trees.forEach((x, i) => {
      const s = 1.05 + ((i * 7) % 5) * 0.13;
      parts.push(place(x, ground(x) + 2, s, pine(t, s)));
    });
    if (range.id === "b") {
      parts.push(place(1058, ground(1058) + 1, 0.78, pagoda(t)));
      // A second cloud drifts in front of the summit.
      parts.push(place(1236, 372, 0.8, cloud(t)));
    }
    if (range.id === "a") {
      // The harbor village on the near shore, and the lanterns along it.
      const homes: [number, number, number, number][] = [
        [1106, 13, 15, 0.94],
        [1144, 16, 19, 1],
        [1190, 14, 16, 1.06],
        [1232, 17, 20, 1.06],
        [1278, 14, 17, 1],
      ];
      for (const [x, w, h, s] of homes)
        parts.push(place(x, ground(x) - 2, s, house(t, w, h)));
      const posts = [1068, 1125, 1168, 1212, 1256].map((x): Point => [
        x,
        ground(x) - 28,
      ]);
      parts.push(
        `<path stroke="${t.ink}" stroke-width="1" d="${posts.map(([x, y]) => `M${x} ${n(y + 32)}V${n(y)}`).join("")}${posts
          .slice(1)
          .map(
            ([x, y], i) =>
              `M${posts[i][0]} ${n(posts[i][1])}Q${(posts[i][0] + x) / 2} ${n(Math.max(posts[i][1], y) + 9)} ${x} ${n(y)}`,
          )
          .join("")}"/>`,
        ...posts
          .slice(1)
          .map(([x, y], i) =>
            lamp(t, (posts[i][0] + x) / 2, (posts[i][1] + y) / 2 + 9, 3),
          ),
      );
      // The jetty, standing in the water at the end of the lane.
      const dock = ground(1050);
      parts.push(
        `<g stroke="${t.ink}" stroke-width="1.1" stroke-linejoin="round"><path d="M986 ${n(dock + 2)}V${n(dock + 19)}M1010 ${n(dock + 2)}V${n(dock + 19)}M1034 ${n(dock + 2)}V${n(dock + 17)}M1058 ${n(dock + 2)}V${n(dock + 13)}"/><path fill="${t.wall}" d="M978 ${n(dock - 3)}H1078V${n(dock + 3)}H978Z"/></g>`,
        lamp(t, 984, dock - 12, 3),
        `<path stroke="${t.ink}" d="M984 ${n(dock - 9)}V${n(dock - 3)}"/>`,
        // The sun on the water, and what sails through it.
        `<path stroke="${t.sun[1]}" stroke-opacity=".5" stroke-width="2.2" d="M968 742H1040M986 757H1052M960 774H1022M992 792H1060M976 812H1026M1000 834H1040"/>`,
        place(742, 742, 0.72, sampan(t)),
        place(1092, 838, 1, sampan(t)),
      );
    }
  }
  parts.push(
    `<path stroke="${t.ink}" stroke-width="1.5" d="${[bird(842, 214, 1), bird(878, 194, 0.72), bird(806, 240, 0.62), bird(904, 228, 0.5)].join("")}"/>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" stroke-linecap="round" preserveAspectRatio="xMaxYMax slice">${parts.join("")}</svg>`;
}

mkdirSync(OUT, { recursive: true });
for (const name of Object.keys(THEMES)) {
  const svg = scene(name);
  writeFileSync(join(OUT, `harbor-${name}.svg`), svg);
  console.log(`harbor-${name}.svg ${(svg.length / 1024).toFixed(0)} KB`);
}

// The harbor as a place: where its ridges run, where the path climbs, and what
// stands on it. One unit is about the height of a storey. X runs to the right,
// Z runs away from the painter, and the sea lies at zero.

export type Point = [number, number, number];
export type Rgb = `#${string}`;

// A ridge is a line of summits, each with its height and how far its slopes
// reach. Hue says what it is painted with: 0 malachite, 1 azurite, 2 ink.
const RIDGES: { hue: number; line: number[][] }[] = [
  {
    hue: 0.0,
    line: [
      [-26, 21, 5.4, 9],
      [-18.6, 20.4, 5.7, 8.5],
      [-12.6, 20.8, 5.5, 7.4],
      [-8, 21.6, 3.6, 6],
      [-4.4, 22.4, 1.2, 4],
    ],
  },
  {
    hue: 1.95,
    line: [
      [-17, 12, 3.4, 5.6],
      [-11.4, 13.4, 4.6, 5.6],
      [-7.4, 13.7, 3.6, 4.6],
      [-4.6, 12.7, 1.9, 3.4],
      [-2.4, 11.4, 0.5, 2.2],
    ],
  },
  {
    hue: 1.2,
    line: [
      [-11, 31, 5.6, 7],
      [-5.4, 31, 6.6, 7.4],
      [0.6, 32, 2.4, 5.4],
    ],
  },
  {
    hue: 0.1,
    line: [
      [28, 25, 8.4, 9],
      [20.5, 24, 8.4, 8.6],
      [14.6, 24.8, 5.0, 7],
      [9.2, 26, 1.8, 5],
    ],
  },
  {
    hue: 1.9,
    line: [
      [23, 15, 5.4, 6.6],
      [16.6, 14.6, 3.8, 5.2],
      [12, 13.4, 1.6, 3.6],
      [9.2, 12.6, 0.4, 2.4],
    ],
  },
  {
    hue: 0.9,
    line: [
      [-48, 43, 11, 12],
      [-36, 42, 8, 12],
      [-26, 42, 9.4, 12],
      [-13, 44, 8, 10],
      [-3, 46, 9, 10],
      [7, 47, 5.5, 9],
      [16, 45, 11, 11],
      [27, 43, 8, 11],
      [36, 42, 12, 12],
      [48, 43, 11, 12],
    ],
  },
];
export type Segment = { a: number[]; b: number[]; hue: number };
export const SEGMENTS: Segment[] = RIDGES.flatMap(({ hue, line }) =>
  line.slice(1).map((b, i) => ({ a: line[i], b, hue })),
);

// Left, near, right and far edge of the land.
export const BOX = [-42, 2, 42, 54];

// The near shore, mapped again up close.
export const NEAR = [-17, 8, 19, 19];

// The path from the landing to the pavilion, smoothed through these turns.
// Heights are filled in once the land is known (see land.ts).
const TURNS: Point[] = [
  [-3.3, 0, 9.6],
  [-3.75, 0, 9.95],
  [-4.35, 0, 10.0],
  [-4.9, 0, 10.3],
  [-5.5, 0, 10.3],
  [-6.0, 0, 10.55],
  [-6.35, 0, 10.9],
  [-6.15, 0, 11.35],
  [-5.5, 0, 11.7],
  [-5.15, 0, 12.1],
  [-5.5, 0, 12.5],
  [-6.35, 0, 12.75],
  [-7.17, 0, 13.12],
];
const smooth = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b +
    (c - a) * t +
    (2 * a - 5 * b + 4 * c - d) * t * t +
    (3 * b - a - 3 * c + d) * t * t * t);
export const WAY: Point[] = [
  ...TURNS.slice(0, -1).flatMap((_, i) =>
    [0, 1, 2, 3, 4].map(
      (k) =>
        [0, 1, 2].map((axis) =>
          smooth(
            TURNS[Math.max(0, i - 1)][axis],
            TURNS[i][axis],
            TURNS[i + 1][axis],
            TURNS[Math.min(TURNS.length - 1, i + 2)][axis],
            k / 5,
          ),
        ) as Point,
    ),
  ),
  TURNS[TURNS.length - 1],
];
export const PAVILION: Point = [-6.8, 0, 13.7];

// Groves, placed by hand: x, z, how wide, how many trees, how tall.
export const GROVES = [
  [-5.75, 13.2, 0.28, 3, 0.62],
  [-7.85, 13.5, 0.3, 3, 0.7],
  [-5.2, 12.9, 0.35, 4, 0.5],
  [-3.9, 11.6, 0.55, 9, 0.52],
  [-3.0, 11.2, 0.4, 6, 0.42],
  [-2.4, 11.2, 0.25, 4, 0.32],
  [-9.4, 10.9, 0.6, 7, 0.58],
  [-10.6, 12.0, 0.5, 5, 0.5],
  [-7.3, 10.4, 0.45, 5, 0.42],
  [9.9, 12.5, 0.5, 8, 0.5],
  [11.0, 12.6, 0.6, 9, 0.56],
  [12.2, 12.2, 0.5, 6, 0.6],
];

// Two views of the one place. The wide one stands behind a page, and the
// square one hangs above a phone's card and in the lobby.
export type Frame = {
  w: number;
  h: number;
  cam: Point;
  pitch: number;
  // Half the width of the view, one unit in front of the painter.
  tan: number;
  yaw: number;
  // Where the sky is lightest.
  glow: [number, number];
  boat: Point;
  // The sun or the moon: where it hangs, and how large it is.
  orb: [number, number, number];
  // Painted by night only, and with nothing on it, to stand behind the mark.
  bare?: boolean;
};
export const FRAMES: Record<"wide" | "tall" | "mark", Frame> = {
  wide: {
    w: 2560,
    h: 1600,
    cam: [0, 3.6, -1.6],
    pitch: 0.075,
    tan: 0.78,
    yaw: 0,
    glow: [0.55, 0.52],
    boat: [1.5, 0, 10.6],
    orb: [0.585, 0.665, 0.052],
  },
  tall: {
    w: 1500,
    h: 1500,
    cam: [-2.85, 3.4, -1.2],
    pitch: 0.05,
    tan: 0.46,
    yaw: 0.02,
    glow: [0.72, 0.5],
    boat: [1.0, 0, 10.8],
    orb: [0.725, 0.605, 0.052],
  },
  mark: {
    w: 1024,
    h: 1024,
    cam: [2.2, 1.3, 11],
    pitch: 0.24,
    tan: 0.82,
    yaw: 0,
    glow: [0.45, 0.55],
    boat: [0, 0, 0],
    orb: [0.4, 0.62, 0.27],
    bare: true,
  },
};

export type Theme = Record<
  | "ink"
  | "mal"
  | "malL"
  | "az"
  | "azL"
  | "stone"
  | "stoneL"
  | "pale"
  | "gold"
  | "goldHi"
  | "mist"
  | "sky0"
  | "sky1"
  | "sky2"
  | "wat0"
  | "wat1"
  | "glow"
  | "bark"
  | "leaf"
  | "barkHi"
  | "leafMid"
  | "leafHi"
  | "flame"
  | "bloom",
  Rgb
> & {
  night: boolean;
  // The color of the sun or the moon, and how much of it the air lets through.
  orb: Rgb;
  shine: number;
  // How heavily the ink, the gold and the mist are laid on.
  inkLoad: number;
  goldLoad: number;
  haze: number;
  // How far the paper shows at the foot of a fold, and along the shore.
  foot: number;
  shore: number;
  // The last pass over the whole sheet.
  chroma: number;
  curve: number;
  glowFall: number;
  // How dark the shade is, how light the sun, and how much the sun tints.
  light: [number, number, number];
};
export const THEMES: Record<"day" | "night", Theme> = {
  day: {
    ink: "#10343c",
    mal: "#247c6b",
    malL: "#93cfb8",
    az: "#235f86",
    azL: "#94bccb",
    stone: "#1f5160",
    stoneL: "#6d9da1",
    pale: "#e4f0e8",
    gold: "#b3842f",
    goldHi: "#eccf86",
    mist: "#eff5ef",
    sky0: "#dfebe6",
    sky1: "#f3f6ef",
    sky2: "#eff4eb",
    wat0: "#dcebe4",
    wat1: "#84b6ab",
    glow: "#fbf1d6",
    inkLoad: 0.95,
    goldLoad: 0.95,
    haze: 1,
    night: false,
    orb: "#fbe6c0",
    shine: 0.66,
    foot: 0.42,
    shore: 0.36,
    chroma: 1.16,
    curve: 0.3,
    glowFall: 9,
    light: [0.74, 1.1, 0.34],
    bark: "#3a2a22",
    barkHi: "#96735a",
    leaf: "#0f3f36",
    leafMid: "#2c7558",
    leafHi: "#84bd86",
    flame: "#97301f",
    bloom: "#d8803c",
  },
  night: {
    ink: "#030c17",
    mal: "#0b7f7c",
    malL: "#4fe3cd",
    az: "#143a63",
    azL: "#3f8fae",
    stone: "#071c30",
    stoneL: "#1f4668",
    pale: "#a9cdd2",
    gold: "#c08a30",
    goldHi: "#ffdf95",
    mist: "#6b97a3",
    sky0: "#071629",
    sky1: "#102c44",
    sky2: "#3d6a7c",
    wat0: "#9cc3c9",
    wat1: "#1f5068",
    glow: "#6f9fa9",
    inkLoad: 1.1,
    goldLoad: 1.25,
    haze: 0.86,
    night: true,
    orb: "#ffe9b8",
    shine: 0.96,
    foot: 0.34,
    shore: 0.2,
    chroma: 1.12,
    curve: 0.3,
    glowFall: 7,
    light: [0.62, 1.16, 0.26],
    bark: "#0a0f12",
    barkHi: "#4a4a44",
    leaf: "#031519",
    leafMid: "#0e4a48",
    leafHi: "#4fae9a",
    flame: "#6e2a16",
    bloom: "#d98b3a",
  },
};

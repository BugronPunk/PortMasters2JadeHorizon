import type { GameState } from "./game/types";

// Which piece of the harbor painting stands behind each step of a voyage.
//
// The painting covers the whole screen, and the panels float over it, so what
// it shows depends on the shape of the screen. Three things in it have an
// outline the eye follows: the moon, the pavilion and the boat. Each of them
// is either wholly in view, clear of every panel, or not in view at all.
// `seaCamera` looks for the zoom and the position that keep to that and come
// closest to what the step would like to show.

type Thing = "moon" | "pavilion" | "boat";
// Left, right, top and bottom, as shares of the painting's width and height.
type Outline = readonly [number, number, number, number];
type Painting = { ratio: number; things: Partial<Record<Thing, Outline>> };

// Measured on the paintings themselves (scripts/drawings/drawHarbor.ts).
const PAINTINGS = {
  wide: {
    ratio: 1.6,
    things: {
      moon: [0.552, 0.618, 0.28, 0.385],
      pavilion: [0.18, 0.25, 0.49, 0.575],
      boat: [0.533, 0.628, 0.71, 0.92],
    },
  },
  tall: {
    ratio: 1,
    things: {
      moon: [0.672, 0.778, 0.34, 0.45],
      pavilion: [0.125, 0.25, 0.45, 0.54],
      boat: [0.75, 0.91, 0.678, 0.9],
    },
  },
  ship: {
    ratio: 1.6,
    things: {
      moon: [0.233, 0.308, 0.09, 0.19],
      boat: [0.477, 0.684, 0.51, 0.925],
    },
  },
} satisfies Record<string, Painting>;

export type PaintingName = keyof typeof PAINTINGS;

// The light over the harbor. It follows the day of a round: bright at the
// chart and the market, gold when the orders go out, dusk when the bills come
// due, night at the shipyard.
export type Sky = "day" | "gold" | "dusk" | "night";

type Place = {
  sky: Sky;
  // The harbor from the shore, or the junk from close by.
  subject: "harbor" | "ship";
  wants: Partial<Record<Thing, "in" | "out">>;
  // Its cards fill the stage, with gaps between them.
  full?: true;
  // The panel along the lower edge, where there is one, reaches the edges of
  // the screen, so the painting may end anywhere behind it.
  foot?: true;
  // The point of the painting to rest on, and how near to stand.
  rest: readonly [number, number];
  near: number;
};

// A step whose cards fill the stage looks at the mountains and the open water.
// The boat and the pavilion would only show in slivers between the cards.
const HARBOR_FULL: Place = {
  sky: "day",
  subject: "harbor",
  wants: { boat: "out", pavilion: "out" },
  full: true,
  rest: [0.64, 0.4],
  near: 1.35,
};

// Where a step looks that has no room for what it would like to show.
const MOUNTAINS: Place = { ...HARBOR_FULL, rest: [0.6, 0.5], near: 1.35 };

const PLACES = {
  // The main screen, with the name of the game in its sky.
  lobby: {
    sky: "day",
    subject: "harbor",
    wants: { boat: "in", moon: "in" },
    foot: true,
    rest: [0.45, 0.55],
    near: 1,
  },
  quay: {
    sky: "day",
    subject: "harbor",
    wants: { boat: "in", pavilion: "in" },
    rest: [0.45, 0.6],
    near: 1,
  },
  chart: {
    sky: "day",
    subject: "harbor",
    wants: { boat: "in" },
    rest: [0.45, 0.6],
    near: 1.2,
  },
  compass: { ...HARBOR_FULL, rest: [0.6, 0.35], near: 1.3 },
  market: HARBOR_FULL,
  exchange: {
    sky: "day",
    subject: "harbor",
    wants: { boat: "in" },
    rest: [0.55, 0.75],
    near: 1.6,
  },
  workshop: { ...HARBOR_FULL, rest: [0.68, 0.42], near: 1.5 },
  orders: { ...HARBOR_FULL, sky: "gold", rest: [0.62, 0.38] },
  raid: { ...HARBOR_FULL, sky: "dusk", rest: [0.66, 0.38], near: 1.4 },
  settlement: {
    sky: "dusk",
    subject: "harbor",
    wants: { boat: "in", moon: "in" },
    rest: [0.4, 0.6],
    near: 1.1,
  },
  shipyard: {
    sky: "night",
    subject: "ship",
    wants: { boat: "in" },
    rest: [0.55, 0.65],
    near: 1,
  },
  fitting: { ...HARBOR_FULL, sky: "night", rest: [0.66, 0.38], near: 1.4 },
  // A voyage ends with one card for a captain alone, and with the standings
  // of the whole crew, or of the day, for everybody else.
  home: {
    sky: "gold",
    subject: "harbor",
    wants: { boat: "in" },
    rest: [0.5, 0.6],
    near: 1,
  },
  standings: { ...HARBOR_FULL, sky: "gold", rest: [0.6, 0.4], near: 1.3 },
  wreck: {
    sky: "night",
    subject: "harbor",
    wants: { boat: "out", pavilion: "out", moon: "in" },
    rest: [0.6, 0.4],
    near: 1.3,
  },
  wreckage: { ...HARBOR_FULL, sky: "night", rest: [0.6, 0.4], near: 1.3 },
} satisfies Record<string, Place>;

export type SeaPlace = keyof typeof PLACES;

const BY_PHASE: Record<string, SeaPlace> = {
  0: "quay",
  chart: "chart",
  5: "compass",
  1: "market",
  barter: "exchange",
  worker_mgmt: "workshop",
  2: "orders",
  3: "settlement",
  4: "shipyard",
  module_draft: "fitting",
  module_swap: "fitting",
  curio_draft: "compass",
};

export const seaPlaceOf = (
  game: Pick<GameState, "phase" | "pirateAttackResolved" | "solo" | "dailyKey">,
): SeaPlace => {
  const alone = game.solo && !game.dailyKey;
  if (game.phase === "endgame") return alone ? "home" : "standings";
  if (game.phase === "bankruptcy") return alone ? "wreck" : "wreckage";
  return game.phase === 3 && !game.pirateAttackResolved
    ? "raid"
    : (BY_PHASE[String(game.phase)] ?? "market");
};

export const skyOver = (place: SeaPlace): Sky => PLACES[place].sky;

export type Rect = { left: number; top: number; right: number; bottom: number };
// A panel in front of the painting. An open one has gaps to see through, like
// the cards of a step or the names on the chart, so nothing hides behind it.
export type Panel = Rect & { open?: boolean };

export type Camera = {
  painting: PaintingName;
  // The painting's own size before zooming, and how it is moved and zoomed.
  width: number;
  height: number;
  x: number;
  y: number;
  zoom: number;
};

const ZOOMS = [1, 1.08, 1.16, 1.25, 1.35, 1.45, 1.55, 1.6, 1.7, 1.85, 2];
const STEPS = 24;
// A thing in view keeps this much sky around it, in pixels.
const CLEAR = 8;
// How much further a view may go than the lower edge of its painting, as a
// share of the water between the boat and that edge. The water goes on there
// as its own mirror image (.pm-sea-day::after in styles/frame.css), which
// must end before the boat comes up in it again, upside down.
const UNDER = 0.95;

// How a thing stands on the screen.
function standing(box: Rect, screen: Rect, front: readonly Panel[]) {
  const apart = (a: Rect, b: Rect) =>
    a.right <= b.left ||
    a.left >= b.right ||
    a.bottom <= b.top ||
    a.top >= b.bottom;
  const inside = (a: Rect, b: Rect) =>
    a.left >= b.left &&
    a.right <= b.right &&
    a.top >= b.top &&
    a.bottom <= b.bottom;
  if (apart(box, screen)) return "out";
  const room = {
    left: box.left - CLEAR,
    right: box.right + CLEAR,
    top: box.top - CLEAR,
    bottom: box.bottom + CLEAR,
  };
  if (!inside(room, screen)) return "cut";
  const behind = front.filter((panel) => !apart(room, panel));
  if (behind.length === 0) return "in";
  return behind.some((panel) => !panel.open && inside(box, panel))
    ? "hidden"
    : "covered";
}

/**
 * Where the painting lies for a step on a screen of this size.
 *
 * `blocks` are the panels in front of it, and `stage` the room between them,
 * which counts as one open panel where the step fills it with cards.
 */
export function seaCamera(
  name: SeaPlace,
  width: number,
  height: number,
  blocks: readonly Panel[],
  stage: Rect | null,
): Camera {
  const place: Place = PLACES[name];
  const view = look(place, width, height, blocks, stage);
  // An upright tablet keeps its room in a column at the left. The boat of the
  // tall painting lies too near the right edge for that, and the boat of the
  // wide one does not.
  if (place.foot && height > width) {
    const other = look(place, width, height, blocks, stage, "wide");
    return other.cost < view.cost ? other.camera : view.camera;
  }
  // No room for any of what the step would like to show: it looks up at the
  // mountains instead, as the steps that fill the screen with their cards do.
  return view.shows || place.foot
    ? view.camera
    : look(MOUNTAINS, width, height, blocks, null).camera;
}

function look(
  place: Place,
  width: number,
  height: number,
  blocks: readonly Panel[],
  stage: Rect | null,
  painting: PaintingName = place.subject === "ship"
    ? "ship"
    : width >= height
      ? "wide"
      : "tall",
): { camera: Camera; shows: boolean; cost: number } {
  const { ratio, things }: Painting = PAINTINGS[painting];
  const w = Math.max(width, height * ratio);
  const h = w / ratio;
  const screen = { left: 0, top: 0, right: width, bottom: height };
  const front: Panel[] = [...blocks];
  if (stage && place.full) front.push({ ...stage, open: true });
  // The panel along the lower edge of the screen, if there is one.
  const dock = blocks.find(
    (block) =>
      block.bottom > 0.9 * height && block.right - block.left > 0.6 * width,
  );
  // A wide painting on an upright screen may go as far under as its water does.
  const lifted = painting === "wide" && height > width;
  const under = dock ? height - dock.top : lifted ? height : 0;

  let best: Camera | null = null;
  let least = Infinity;
  let shows = false;
  for (const zoom of ZOOMS) {
    const spareX = w * zoom - width;
    const below =
      place.foot && !lifted
        ? under
        : Math.min(under, UNDER * (1 - things.boat![3]) * h * zoom);
    const spareY = h * zoom - height + below;
    for (let i = 0; i <= STEPS; i++) {
      const x = (spareX * i) / STEPS;
      for (let j = 0; j <= STEPS; j++) {
        const y = (spareY * j) / STEPS;
        const atX = (x + width / 2) / (w * zoom);
        const atY = (y + height / 2) / (h * zoom);
        let cost =
          Math.abs(zoom - place.near) * 14 +
          Math.hypot(atX - place.rest[0], atY - place.rest[1]) * 24;
        let seen = false;
        for (const [thing, [l, r, t, b]] of Object.entries(things)) {
          const is = standing(
            {
              left: l * w * zoom - x,
              right: r * w * zoom - x,
              top: t * h * zoom - y,
              bottom: b * h * zoom - y,
            },
            screen,
            front,
          );
          const want = place.wants[thing as Thing];
          // The moon is a pale disc of light. Half of it behind a card still
          // reads as a moon, and half of a boat does not read as a boat. Where
          // there is only room for one of them, it is the boat. A step that
          // looks up at the mountains would sooner have them than a clear moon.
          const outline =
            thing !== "moon" ? 1 : place === MOUNTAINS ? 0.05 : 0.35;
          if (is === "cut") cost += 120 * outline;
          if (is === "covered") cost += 80 * outline;
          if (want === "in" && is !== "in") cost += 60 * outline;
          if (want === "in" && is === "in") seen = true;
          if (want === "out" && is !== "out") cost += is === "hidden" ? 6 : 40;
        }
        if (cost < least) {
          least = cost;
          shows = seen;
          best = { painting, width: w, height: h, x, y, zoom };
        }
      }
    }
    // Every wish met: standing nearer would only cost sharpness.
    if (least < 6) break;
  }
  return { camera: best!, shows, cost: least };
}

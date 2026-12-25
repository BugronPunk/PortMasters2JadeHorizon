"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { PORT_NAMES_ZH } from "@/lib/game/constants";
import { chartOptions, chartPreview } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { localeName, useLocale, type Locale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";

type Point = { x: number; y: number };
type Size = { w: number; h: number };
type Box = Point & Size;

// Where the stops of a leg lie on the painting, in percent of it: the last
// port sailed, the ports on offer one above another, and each round after
// that, climbing to the assessor's port in the upper right. A leg has four or
// six rounds, so nothing here counts on how many are left. The ports on offer
// get half a step more room than the rest, since they are the ones to press.
function layOut(
  sailed: boolean,
  options: number,
  ahead: number,
  swapped = false,
) {
  const steps = [
    ...(sailed ? [1.2] : []),
    ...Array.from({ length: ahead }, (_, i) => (i === 0 ? 1.5 : 1)),
  ];
  const total = steps.reduce((s, n) => s + n, 0) || 1;
  const from = sailed || options > 1 ? 13 : 50;
  const xs = [from];
  for (const step of steps)
    xs.push(xs[xs.length - 1] + (step / total) * (87 - from));
  const at = sailed ? 1 : 0;
  const rows = [[], [22], [80, 40], [84, 54, 24]][Math.min(options, 3)];
  return {
    last: sailed ? { x: xs[0], y: 82 } : null,
    offered: rows.map((y): Point => ({ x: xs[at], y })),
    // Stops between here and the assessor stand by turns high and low, so
    // two names side by side never meet.
    coming: Array.from({ length: ahead }, (_, i): Point => {
      const x = xs[at + 1 + i];
      if (i === ahead - 1) return { x, y: 17 };
      return { x, y: (i % 2 === 0) === swapped ? 38 : 67 };
    }),
  };
}

// The room kept free between two names, in percent of the map.
const CLEAR = { x: 1, y: 3 };
// How far a name may slide sideways, nearest first.
const SLIDES = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5];
// What it costs to cover the whole ship, against one for every percent moved.
const OVER_SHIP = 150;

const meet = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + CLEAR.x &&
  Math.abs(a.y - b.y) < (a.h + b.h) / 2 + CLEAR.y;

const shared = (a: number, b: number, reach: number, most: number) =>
  Math.min(most, Math.max(0, reach - Math.abs(a - b)));

// The part of the ship that a name covers, from 0 to 1.
const covers = (name: Box, ship: Box) =>
  (shared(name.x, ship.x, (name.w + ship.w) / 2, ship.w) *
    shared(name.y, ship.y, (name.h + ship.h) / 2, ship.h)) /
  (ship.w * ship.h);

// Where the junk lies on the map, whose lower edge is the painting's lower
// edge and which is as wide as the painting. `shape` is width over height.
function shipOn(shape: number): Box {
  const deep = shape / 1.6;
  return { x: 58, y: 100 - 19.75 * deep, w: 9, h: 18.5 * deep };
}

// Finds every name a place of its own, as near as can be to where it would
// like to stand. How much a name covers depends on the size of the map, the
// language and the size of the text, so all of it is measured. The assessor's
// port is placed first and the port behind last. The ports on offer are
// fixed: they are buttons and hold still.
function settle(
  wanted: Point[],
  sizes: Size[],
  fixed: Box[],
  ship: Box,
): { points: Point[]; cost: number } {
  const taken = [...fixed];
  const points = [...wanted];
  let cost = 0;
  for (let i = wanted.length - 1; i >= 0; i--) {
    const { w, h } = sizes[i];
    let best = { ...wanted[i], w, h };
    let least = 1000;
    for (const slide of SLIDES) {
      const x = wanted[i].x + slide;
      if (x - w / 2 < 0.5 || x + w / 2 > 99.5) continue;
      for (let y = Math.ceil(h / 2) + 1; y + h / 2 <= 99; y++) {
        const box = { x, y, w, h };
        const price =
          Math.abs(y - wanted[i].y) +
          Math.abs(slide) * 2 +
          covers(box, ship) * OVER_SHIP;
        if (price >= least || taken.some((t) => meet(box, t))) continue;
        best = box;
        least = price;
      }
    }
    points[i] = { x: best.x, y: best.y };
    taken.push(best);
    cost += least;
  }
  return { points, cost };
}

// How much of the map each name on it covers, in the order they are drawn.
// Nothing is known before the first look, nor while the map is hidden.
function useNameSizes(names: string) {
  const map = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState<{ sizes: Size[]; shape: number } | null>(
    null,
  );
  useEffect(() => {
    const el = map.current;
    if (!el) return;
    const labels = [...el.querySelectorAll<HTMLElement>("[data-name]")];
    const watch = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      setSeen(
        w && h && labels.every((l) => l.offsetWidth)
          ? {
              shape: w / h,
              sizes: labels.map((l) => ({
                w: (l.offsetWidth / w) * 100,
                h: (l.offsetHeight / h) * 100,
              })),
            }
          : null,
      );
    });
    for (const part of [el, ...labels]) watch.observe(part);
    return () => watch.disconnect();
  }, [names]);
  return { map, seen };
}

const course = (a: Point, b: Point) => {
  const bend = (b.x - a.x) * 0.45;
  return `M${a.x} ${a.y} C${a.x + bend} ${a.y} ${b.x - bend} ${b.y} ${b.x} ${b.y}`;
};

// A port's name as a chart would print it.
function short(port: string, locale: Locale) {
  return localeName(port, PORT_NAMES_ZH, locale).replace(/ Port$/, "");
}

/**
 * The leg drawn on the harbor painting: where the captain has been, the ports
 * on offer this round and the rounds still to come. Pressing a port sets the
 * course for it, the same as pressing its card.
 *
 * It repeats what the cards and the list of stops under it already say, so it
 * is hidden from a screen reader and skipped by the Tab key, and a stage too
 * small to read it on shows the list instead (.pm-map in game.css).
 */
export function SeaChartMap({
  game,
  locked,
  onChoose,
}: {
  game: GameState;
  // The course can no longer be changed this round.
  locked: boolean;
  onChoose: (port: string) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const round = (n: number) => (zh ? `第 ${n} 回合` : `Round ${n}`);
  const options = chartOptions(game).slice(0, 3);
  const stops = chartPreview(game);
  const sailed = game.route.find((r) => r.round === game.currentRound - 1);
  const plans = [false, true].map((swapped) =>
    layOut(Boolean(sailed), options.length, stops.length, swapped),
  );
  const { offered } = plans[0];
  const { map, seen } = useNameSizes(
    [
      locale,
      sailed?.port,
      ...options.map((c) => c.port),
      ...stops.map((s) => s.ports.join()),
    ].join("|"),
  );
  const behind = sailed ? 1 : 0;
  const ports = behind + offered.length;
  const free = plans.map((p) => [...(p.last ? [p.last] : []), ...p.coming]);
  let names = free[0];
  if (seen?.sizes.length === names.length + offered.length) {
    const { sizes, shape } = seen;
    const [asDrawn, swapped] = free.map((wanted) =>
      settle(
        wanted,
        [...sizes.slice(0, behind), ...sizes.slice(ports)],
        offered.map((point, i) => ({ ...point, ...sizes[behind + i] })),
        shipOn(shape),
      ),
    );
    names = (swapped.cost < asDrawn.cost ? swapped : asDrawn).points;
  }
  const last = sailed && names[0];
  const coming = names.slice(behind);
  const chosen = options.findIndex((c) => c.port === game.portOfCall);
  return (
    <div ref={map} className="pm-map" aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
        {last && <path data-way="sailed" d={course({ x: -4, y: 92 }, last)} />}
        {/* The chosen way is drawn last, over the others. */}
        {offered
          .map((point, i) => ({ point, on: i === chosen, i }))
          .sort((a, b) => Number(a.on) - Number(b.on))
          .map(({ point, on, i }) => (
            <g key={options[i].port} data-way={on ? "chosen" : "open"}>
              {last && <path d={course(last, point)} />}
              {coming[0] && <path d={course(point, coming[0])} />}
            </g>
          ))}
        {coming.slice(1).map((point, i) => (
          <path key={i} data-way="open" d={course(coming[i], point)} />
        ))}
      </svg>
      {last && sailed && (
        <span className="pm-map-stop" data-name style={place(last)}>
          <span className="pm-map-done">
            <Check />
          </span>
          <span>
            {round(sailed.round)}
            <strong>{short(sailed.port, locale)}</strong>
          </span>
        </span>
      )}
      {options.map((card, i) => {
        const on = i === chosen;
        return (
          <button
            key={card.port}
            type="button"
            tabIndex={-1}
            className="pm-map-port"
            data-name
            data-on={on || undefined}
            disabled={locked && !on}
            style={place(offered[i])}
            onClick={() => onChoose(card.port)}
          >
            <span className="pm-map-seal">⚓</span>
            <span>
              {round(game.currentRound)}
              <strong>{short(card.port, locale)}</strong>
            </span>
          </button>
        );
      })}
      {stops.map((stop, i) => (
        <span
          key={stop.round}
          className="pm-map-stop"
          data-name
          data-end={i === stops.length - 1 || undefined}
          style={place(coming[i])}
        >
          {i === stops.length - 1 && <span className="pm-map-seal">⚖️</span>}
          <span>
            {round(stop.round)}
            {i === stops.length - 1 &&
              `${zh ? "，" : ", "}${uiString("assessment", locale)}`}
            <strong>
              {stop.ports.map((p) => short(p, locale)).join(zh ? "、" : ", ")}
            </strong>
          </span>
        </span>
      ))}
    </div>
  );
}

function place({ x, y }: Point): React.CSSProperties {
  return { left: `${x}%`, top: `${y}%` };
}

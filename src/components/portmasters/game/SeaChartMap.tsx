"use client";

import { Check } from "lucide-react";
import { PORT_NAMES_ZH } from "@/lib/game/constants";
import { chartOptions, chartPreview } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { localeName, useLocale, type Locale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";

type Point = { x: number; y: number };

// Where the stops of a leg lie on the painting, in percent of it: the last
// port sailed, the ports on offer one above another, and each round after
// that, climbing to the assessor's port in the upper right. A leg has four or
// six rounds, so nothing here counts on how many are left. The ports on offer
// get half a step more room than the rest, since they are the ones to press.
function layOut(sailed: boolean, options: number, ahead: number) {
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
      return { x, y: i % 2 === 0 ? 67 : 38 };
    }),
  };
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
  const { last, offered, coming } = layOut(
    Boolean(sailed),
    options.length,
    stops.length,
  );
  const chosen = options.findIndex((c) => c.port === game.portOfCall);
  return (
    <div className="pm-map" aria-hidden>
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
        <span className="pm-map-stop" style={place(last)}>
          <span className="pm-map-done">
            <Check />
          </span>
          <span>
            {round(sailed.round)}
            <strong>{short(sailed.port, locale)}</strong>
          </span>
        </span>
      )}
      {stops.map((stop, i) => (
        <span
          key={stop.round}
          className="pm-map-stop"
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
      {options.map((card, i) => {
        const on = i === chosen;
        return (
          <button
            key={card.port}
            type="button"
            tabIndex={-1}
            className="pm-map-port"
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
    </div>
  );
}

function place({ x, y }: Point): React.CSSProperties {
  return { left: `${x}%`, top: `${y}%` };
}

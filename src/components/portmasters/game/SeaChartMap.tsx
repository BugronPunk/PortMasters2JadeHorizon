"use client";

import { Check } from "lucide-react";
import { PORT_NAMES_ZH } from "@/lib/game/constants";
import { chartLeads, chartOptions, portGoods } from "@/lib/game/engine";
import type { ChartPort, GameState } from "@/lib/game/types";
import { localeName, useLocale, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GoodTile } from "../shared";

type Stop = { port: string; x: number; y: number; card?: ChartPort };

// Where the ports of one round stand across the map, in percent of its width.
// The far shore lies to the right, so a round with a single port leans there.
const ACROSS = [[], [64], [30, 70], [17, 50, 83]];

// The room between two rounds, which holds every route from one to the other.
const between = (a: Stop[], b: Stop[]) => {
  const across = [...a, ...b].map((stop) => stop.x);
  return {
    "--x": Math.min(...across),
    "--w": Math.max(...across) - Math.min(...across),
    "--y": b[0].y,
    "--h": a[0].y - b[0].y,
  } as React.CSSProperties;
};

// The rounds climb from the harbor at the foot of the map to the assessor's
// port at the top. Every other one leans a little to the side, so the routes
// between them bend like routes and never run as straight as a ladder.
function layOut(columns: { port: string; card?: ChartPort }[][]): Stop[][] {
  const last = Math.max(1, columns.length - 1);
  return columns.map((column, i) => {
    const across = ACROSS[Math.min(column.length, 3)];
    const lean = column.length === 1 && i < last ? 0 : i % 2 === 0 ? -2 : 3;
    return column.slice(0, 3).map((stop, j) => ({
      ...stop,
      x: across[j] + lean,
      y: 93 - (i / last) * 86,
    }));
  });
}

const course = (a: Stop, b: Stop) => {
  const bend = (b.y - a.y) * 0.45;
  return `M${a.x} ${a.y} C${a.x} ${a.y + bend} ${b.x} ${b.y - bend} ${b.x} ${b.y}`;
};

// A port's name as a chart would print it.
export function shortPort(port: string, locale: Locale) {
  return localeName(port, PORT_NAMES_ZH, locale).replace(/ Port$/, "");
}

/**
 * The leg as it lies on the painting: the port sailed last, the ports on offer
 * this round, every port of the rounds to come and the routes between them.
 * What the chosen port still leads to stays bright and the rest falls back.
 * Where there is width for it the whole leg leans to the far shore
 * (.pm-map in styles/steps.css), which leaves the water at its foot open for
 * the boat.
 * Pressing a port on offer sets the course for it, the same as pressing its
 * name on the sheet beside the map.
 *
 * It repeats what that sheet and the list of rounds say, so it is hidden from
 * a screen reader and skipped by the Tab key.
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
  const chart = game.chart;
  if (!chart) return null;
  const from = Math.max(0, game.currentRound - chart.rounds[0]);
  const options = chartOptions(game);
  const sailed = game.route.find((r) => r.round === game.currentRound - 1);
  const ahead = chart.columns.slice(from + 1);
  const rows = layOut([
    ...(sailed ? [[{ port: sailed.port }]] : []),
    options.map((card) => ({ port: card.port, card })),
    ...ahead.map((column) => column.map((card) => ({ port: card.port, card }))),
  ]);
  const at = sailed ? 1 : 0;
  const chosen = game.portOfCall;

  // Every port that can still be reached from the chosen one, or from any on
  // offer while none is chosen, round by round.
  const within: Set<string>[] = [];
  for (let i = at; i < rows.length; i++) {
    const before = within[i - 1];
    within[i] = new Set(
      i === at
        ? options.map((c) => c.port).filter((p) => !chosen || p === chosen)
        : rows[i - 1]
            .filter((stop) => before.has(stop.port))
            .flatMap((stop) =>
              i === at + 1
                ? chartLeads(game, stop.card!)
                : (stop.card?.leads ?? []),
            ),
    );
  }

  const ways: { d: string; way: "sailed" | "chosen" | "open" | "far" }[] = [];
  rows.forEach((row, i) => {
    const next = rows[i + 1];
    if (!next) return;
    for (const a of row)
      for (const b of next) {
        if (i < at) {
          ways.push({
            d: course(a, b),
            way: b.port === chosen ? "chosen" : "open",
          });
          continue;
        }
        const leads =
          i === at ? chartLeads(game, a.card!) : (a.card?.leads ?? []);
        if (!leads.includes(b.port)) continue;
        ways.push({
          d: course(a, b),
          way: !within[i].has(a.port)
            ? "far"
            : i === at && chosen
              ? "chosen"
              : "open",
        });
      }
  });
  const rank = { far: 0, open: 1, sailed: 2, chosen: 3 };
  ways.sort((a, b) => rank[a.way] - rank[b.way]);

  return (
    <div
      className="pm-map"
      style={{ "--rows": rows.length } as React.CSSProperties}
      aria-hidden
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
        <g>
          {ways.map(({ d, way }, i) => (
            <path key={i} data-way={way} d={d} />
          ))}
        </g>
      </svg>
      {rows.slice(1).map((row, i) => (
        <span
          key={i}
          className="pm-map-way"
          data-sea-block="open"
          style={between(rows[i], row)}
        />
      ))}
      {rows.map((row, i) => {
        const round = game.currentRound + i - at;
        const end = i === rows.length - 1;
        return row.map((stop) => {
          const place = {
            "--x": stop.x,
            "--y": stop.y,
          } as React.CSSProperties;
          const name = shortPort(stop.port, locale);
          const when = zh ? `第 ${round} 回合` : `Round ${round}`;
          if (i !== at)
            return (
              <span
                key={`${i}${stop.port}`}
                className="pm-map-stop"
                data-sea-block="open"
                data-end={end || undefined}
                data-done={i < at || undefined}
                data-far={(i > at && !within[i].has(stop.port)) || undefined}
                title={when}
                style={place}
              >
                {i < at && <Check />}
                {name}
              </span>
            );
          const on = stop.port === chosen;
          return (
            <button
              key={stop.port}
              type="button"
              tabIndex={-1}
              className={cn("pm-map-stop", "pm-map-port")}
              data-sea-block="open"
              data-on={on || undefined}
              data-end={(end && !on) || undefined}
              disabled={locked && !on}
              style={place}
              onClick={() => onChoose(stop.port)}
            >
              {name}
              {portGoods(game, stop.port).map((good) => (
                <GoodTile key={good} item={good} />
              ))}
            </button>
          );
        });
      })}
    </div>
  );
}

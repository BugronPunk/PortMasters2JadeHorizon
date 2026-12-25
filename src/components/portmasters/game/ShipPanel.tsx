"use client";

import {
  BOONS,
  PORT_NAMES_ZH,
  TRADE_LINES,
  burdenById,
  curioById,
  originById,
} from "@/lib/game/constants";
import { ageDaysRemaining, currentAgeCycle } from "@/lib/game/ages";
import {
  HOUSE_RALLY_BONUS_PERCENT,
  houseRallyFromStatuses,
} from "@/lib/game/houseRally";
import {
  chartPreview,
  lineCounts,
  lineThresholds,
  maxShipLevel,
  minFreight,
  moduleSlots,
} from "@/lib/game/engine";
import { difficultyConfig } from "@/lib/game/difficulty";
import { sealByLevel, sealRenownMultiplier, sealRoman } from "@/lib/game/seals";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { localeName, tn, useLocale } from "@/lib/i18n";
import { burdenText, originRuleText } from "@/lib/i18n/originText";
import { uiString } from "@/lib/i18n/strings";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SealTooltipContent } from "../SealPicker";
import { Mark } from "../Picto";
import { TERM_LINE, Term } from "../Term";
import { SheetTitle } from "./HoldPanel";
import { TradeLineBadge } from "./TradeLineBadge";

type Standings = Readonly<
  Record<string, { origin?: string | null } | undefined>
>;

/**
 * Where the ship is bound and everything that is working for it or against it:
 * Boons, modules, curios, Burdens, the Age and a House Rally in one list.
 */
export function ShipPanel({
  game,
  myUserId,
  memberIds,
  statuses,
  titled,
}: {
  game: GameState;
  myUserId: string;
  // Who is aboard and the origin each has declared, for the House Rally.
  memberIds: readonly string[];
  statuses: Standings;
  // It lies open beside the hold and says which of the two it is.
  titled: boolean;
}) {
  const { locale } = useLocale();
  return (
    <div className="pm-sheet pm-effects">
      {titled && (
        <SheetTitle glyph="🚢">{locale === "zh" ? "船只" : "Ship"}</SheetTitle>
      )}
      <div className="pm-effects-body pm-scroll pm-fades">
        <ShipFacts game={game} />
        <InEffect
          game={game}
          myUserId={myUserId}
          memberIds={memberIds}
          statuses={statuses}
        />
        {game.chart && <WatersAhead game={game} />}
        {game.mode === "horizon" && <TradeLines game={game} />}
      </div>
    </div>
  );
}

// The rest of the leg, one stop to a round. Its last stop is always the port
// where the Imperial Assessment falls due. While the chart itself is open on
// the stage the stops are drawn there, so this says what the leg amounts to.
function WatersAhead({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const chart = game.chart!;
  const last = chart.rounds[chart.rounds.length - 1];
  if (game.phase === "chart") {
    const trading = last - game.currentRound;
    return (
      <section className="pm-ahead">
        <h3 className="pm-serif">{zh ? "本航段" : "This leg"}</h3>
        <ul className="pm-ahead-facts">
          <li>
            {trading > 0
              ? zh
                ? `再经 ${trading} 个回合便是朝廷考核。`
                : `${trading} ${trading === 1 ? "round" : "rounds"} of trade, then the Assessment.`
              : zh
                ? "本回合便是朝廷考核。"
                : "The Assessment falls this round."}
          </li>
          <li>
            {zh
              ? `迄今已交付 ${game.totalOrdersCompleted} 笔订单。`
              : `${game.totalOrdersCompleted} ${game.totalOrdersCompleted === 1 ? "order" : "orders"} delivered so far.`}
          </li>
          <li>
            {last < game.maxRounds
              ? zh
                ? `第 ${last + 1} 回合会展开新的海图。`
                : `A new chart opens in Round ${last + 1}.`
              : zh
                ? "这是航程的最后一段。"
                : "This is the last leg of the voyage."}
          </li>
        </ul>
      </section>
    );
  }
  const here = game.portOfCall;
  const stops = chartPreview(game);
  if (!here && stops.length === 0) return null;
  const name = (port: string) => localeName(port, PORT_NAMES_ZH, locale);
  return (
    <section className="pm-ahead">
      <h3 className="pm-serif">{zh ? "前方水域" : "Waters ahead"}</h3>
      <ol>
        {here && (
          <li data-now>
            <span className="pm-ahead-when">
              {zh
                ? `第 ${game.currentRound} 回合，此刻`
                : `Round ${game.currentRound}, now`}
            </span>
            <strong>
              <Term term={here}>{name(here)}</Term>
            </strong>
          </li>
        )}
        {stops.map((stop) => (
          <li key={stop.round}>
            <span className="pm-ahead-when">
              {zh ? `第 ${stop.round} 回合` : `Round ${stop.round}`}
              {stop.round === last && (
                <>
                  {zh ? "，" : ", "}
                  <Term term="Imperial Assessment">
                    {uiString("assessment", locale)}
                  </Term>
                </>
              )}
            </span>
            <strong>
              {stop.ports.map((port, i) => (
                <span key={port}>
                  {i > 0 && (zh ? "或" : " or ")}
                  <span className="break-keep">
                    <Term term={port}>{name(port)}</Term>
                  </span>
                </span>
              ))}
            </strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

function InEffect({
  game,
  myUserId,
  memberIds,
  statuses,
}: {
  game: GameState;
  myUserId: string;
  memberIds: readonly string[];
  statuses: Standings;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const horizon = game.mode === "horizon";
  // The Wind Keeper's boon from last round blows on beside this round's.
  const boons = [game.activeBoonId, game.windBoonId].flatMap(
    (id) => BOONS.find((b) => b.id === id) ?? [],
  );
  const curios = game.curios.flatMap((id) => curioById(id) ?? []);
  const burdens = game.burdens.flatMap((id) => burdenById(id) ?? []);
  const origin = horizon && game.origin ? originById(game.origin) : null;
  const rally =
    horizon && !game.solo
      ? houseRallyFromStatuses({
          memberIds,
          myUserId,
          myOrigin: game.origin ?? null,
          statuses,
        })
      : null;
  return (
    <section>
      <h3 className="pm-serif">{zh ? "当前生效" : "In effect now"}</h3>
      <ul className="pm-effect-list">
        {boons.map((boon) => (
          <Effect
            key={boon.id}
            icon={boon.icon}
            name={<Term term={boon.name}>{tn(boon, "name", locale)}</Term>}
            kind={
              boon.id === game.windBoonId
                ? zh
                  ? "福缘，上回合延续"
                  : "Boon, from last round"
                : zh
                  ? "福缘"
                  : "Boon"
            }
            desc={tn(boon, "desc", locale)}
          />
        ))}
        {burdens.map((b) => (
          <Effect
            key={b.id}
            icon={b.icon}
            name={<Term term={b.name}>{tn(b, "name", locale)}</Term>}
            kind={uiString("burden", locale)}
            desc={burdenText(game, b, locale)}
            against
          />
        ))}
        {game.equippedModules.map((m) => (
          <Effect
            key={m.id}
            icon={m.icon}
            name={<Term term={m.name}>{tn(m, "name", locale)}</Term>}
            kind={zh ? "船只模块" : "Module"}
            desc={tn(m, "desc", locale)}
          />
        ))}
        {curios.map((c) => {
          const spent = game.curiosSpent.includes(c.id);
          return (
            <Effect
              key={c.id}
              icon={c.icon}
              name={<Term term={c.name}>{tn(c, "name", locale)}</Term>}
              kind={
                spent
                  ? zh
                    ? "珍玩，已消耗"
                    : "Curio, spent"
                  : zh
                    ? "珍玩"
                    : "Curio"
              }
              desc={tn(c, "desc", locale)}
              faded={spent}
            />
          );
        })}
        {/* Who this captain is, and the one rule the voyage is
            under because of it. */}
        {origin && game.origin && (
          <Effect
            icon={origin.icon}
            name={
              <span data-origin={game.origin}>
                <Term term={origin.name}>{tn(origin, "name", locale)}</Term>
              </span>
            }
            kind={uiString("origin", locale)}
            desc={originRuleText(game, origin, locale)}
          />
        )}
        {/* A strict majority of the captains
            seated share one origin. The bonus is applied at conclusion. */}
        {rally && (
          <Effect
            icon="🤝"
            data-house-rally={rally.origin}
            name={zh ? "同源之盟" : "House Rally"}
            kind={`${rally.supporters}/${rally.total}`}
            desc={
              zh
                ? `${rally.supporters}/${rally.total} 位船长同选${tn(originById(rally.origin), "name", locale)}，航程结束时他们的名望多 ${HOUSE_RALLY_BONUS_PERCENT}%。`
                : `${rally.supporters} of ${rally.total} captains share ${tn(originById(rally.origin), "name", locale)}. They earn ${HOUSE_RALLY_BONUS_PERCENT}% more Renown at the end.`
            }
          />
        )}
        <Age />
      </ul>
    </section>
  );
}

// The current Age, the small bias it puts on
// the tools captains share, and how long it has left. It reads the UTC clock
// through the same helper the server uses, so no stored state is needed.
function Age() {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const cycle = currentAgeCycle();
  const days = ageDaysRemaining(cycle);
  return (
    <Effect
      icon={cycle.age.icon}
      data-age={cycle.age.id}
      name={zh ? cycle.age.nameZh : cycle.age.name}
      kind={
        zh ? `还剩 ${days} 天` : `${days} ${days === 1 ? "day" : "days"} left`
      }
      desc={zh ? cycle.age.summaryZh : cycle.age.summary}
    />
  );
}

// One thing at work: its picture, its name, what kind of thing it is and what
// it does.
function Effect({
  icon,
  name,
  kind,
  desc,
  faded,
  against,
  ...props
}: Omit<React.ComponentProps<"li">, "children"> & {
  icon: React.ReactNode;
  name: React.ReactNode;
  kind: React.ReactNode;
  desc: React.ReactNode;
  faded?: boolean;
  against?: boolean;
}) {
  return (
    <li
      className={cn("pm-effect", faded && "text-muted-foreground")}
      {...props}
    >
      <span className="pm-effect-mark" aria-hidden>
        <Mark of={icon} />
      </span>
      <div className="min-w-0">
        <div className="pm-effect-name">
          <strong className={cn("pm-wrap", against && "text-vermilion-ink")}>
            {name}
          </strong>
          <span>{kind}</span>
        </div>
        <p
          className="pm-effect-does pm-wrap"
          title={typeof desc === "string" ? desc : undefined}
        >
          {desc}
        </p>
      </div>
    </li>
  );
}

// The ship and the voyage it is on, one fact to a line.
function ShipFacts({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const top = maxShipLevel(game);
  const cfg = difficultyConfig(game.difficulty);
  const [raidStart, raidLate] = cfg.pirateChance;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const odds =
    raidLate !== undefined && raidLate !== raidStart
      ? zh
        ? `${pct(raidStart)} 至 ${pct(raidLate)}`
        : `${pct(raidStart)} to ${pct(raidLate)}`
      : pct(raidStart);
  const seal =
    game.mode === "horizon" && game.seal > 0
      ? sealByLevel(game.seal)
      : undefined;
  return (
    <section>
      <h3 className="pm-hull-title">
        <Term term="Ship Level">
          {zh
            ? `船身 ${game.shipLevel} / ${top} 级`
            : `Hull, Level ${game.shipLevel} of ${top}`}
        </Term>
      </h3>
      <div className="pm-levels" aria-hidden>
        <div>
          {Array.from({ length: top }, (_, i) => i + 1).map((level) => (
            <span
              key={level}
              data-level={level <= game.shipLevel ? "built" : undefined}
            />
          ))}
        </div>
      </div>
      <div className="pm-kv">
        <span>{uiString("module_slots", locale)}</span>
        <span className="pm-num">
          {zh
            ? `${game.equippedModules.length} / ${moduleSlots(game)}`
            : `${game.equippedModules.length} of ${moduleSlots(game)}`}
        </span>
      </div>
      <div className="pm-kv">
        <Term term="Freight">{zh ? "运费" : "Freight"}</Term>
        <span className="pm-num">
          {zh
            ? `取 ${minFreight(game)} 与 n×2 − ${game.shipLevel * 5} 中较大者`
            : `max(${minFreight(game)}, n×2 − ${game.shipLevel * 5})`}
        </span>
      </div>
      <div className="pm-kv">
        <span>{zh ? "难度" : "Waters"}</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={cn("cursor-help", TERM_LINE)}>
              {cfg.icon} {tn(cfg, "name", locale)}
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <div>{tn(cfg, "tagline", locale)}</div>
            <div className="text-muted-foreground">
              {zh
                ? `${cfg.rounds} 回合 · 基础袭扰概率 ${odds}`
                : `${cfg.rounds} rounds · Base raid odds ${odds}`}
            </div>
          </TooltipContent>
        </Tooltip>
      </div>
      {seal && (
        <div className="pm-kv">
          <span>{uiString("seal", locale)}</span>
          <Tooltip>
            <TooltipTrigger asChild>
              <span data-seal-status className={cn("cursor-help", TERM_LINE)}>
                {sealRoman(game.seal)} · {tn(seal, "name", locale)} ×
                {sealRenownMultiplier(game.seal).toFixed(1)}
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <SealTooltipContent seal={game.seal} />
            </TooltipContent>
          </Tooltip>
        </div>
      )}
    </section>
  );
}

// Every Trade Line, lit at two pieces and again at three, with
// the bonus each threshold is actually applying named underneath.
function TradeLines({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const pieces = lineCounts(game);
  const lit = TRADE_LINES.filter(
    (l) => (pieces[l.id] ?? 0) >= lineThresholds(game, l.id).first,
  );
  return (
    <section>
      <h3 className="pm-serif pm-effects-title">
        <Term term="Trade Line">{uiString("trade_line", locale)}</Term>
        <span className="pm-num">
          {lit.length}/{TRADE_LINES.length} {zh ? "已点亮" : "lit"}
        </span>
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {TRADE_LINES.map((l) => (
          <TradeLineBadge key={l.id} game={game} line={l.id} />
        ))}
      </div>
      {lit.map((l) => (
        <p key={l.id} className="pm-wrap pt-1 text-xs text-muted-foreground">
          {l.icon} {tn(l, "light", locale)}
          {(pieces[l.id] ?? 0) >= lineThresholds(game, l.id).capstone &&
            ` ${zh ? "封顶：" : "Capstone: "}${tn(l, "capstone", locale)}`}
        </p>
      ))}
    </section>
  );
}

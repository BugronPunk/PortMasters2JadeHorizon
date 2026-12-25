"use client";

import type { Act } from "@/lib/useGameSession";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  canPay,
  chartLeads,
  chartOptions,
  chartPreview,
  choosePortOfCall,
  chooseTerms,
  courseLockedThisRound,
  describeDemand,
  hasOrigin,
  isAssessmentChartRound,
  pendingTerms,
  pendingTiding,
  portGoods,
  resolveTiding,
  setSail,
  shedBurdenAtTemple,
  takeTempleCurio,
  templeCurioCost,
  templeShedCost,
  termsOffered,
  tidingChoicesFor,
  tidingDraws,
} from "@/lib/game/engine";
import {
  burdenById,
  curioById,
  ITEM_NAMES_ZH,
  originById,
  PORT_NAMES_ZH,
  type Burden,
  type Curio,
} from "@/lib/game/constants";
import {
  describeTidingChoice,
  tidingById,
  tidingChoiceCost,
  tidingChoiceLabel,
  tidingOutcomeZh,
  tidingText,
  tidingTitle,
} from "@/lib/game/tidings";
import {
  CHART_TRAIT_INFO,
  type ChartPort,
  type GameContext,
  type GameState,
} from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { useLocale, tn, localeName } from "@/lib/i18n";
import { burdenText } from "@/lib/i18n/originText";
import { uiString } from "@/lib/i18n/strings";
import { Term } from "../../Term";
import { Picto } from "../../Picto";
import { EmptyState, GoodTile } from "../../shared";
import { ReadyBar } from "../ReadyBar";
import { SeaChartMap, shortPort } from "../SeaChartMap";
import {
  ActionBar,
  ForwardButton,
  PhaseHeader,
  PhaseWaiting,
  type PhaseSync,
} from "./PhaseShared";

// The Sea Chart: the first screen of every Horizon round. The leg is drawn on
// the harbor painting itself, one row of ports to a round, and the sheet
// beside it names the ports on offer and tells about the chosen one. The
// chart itself is personal (each captain charts their own seeded leg), but
// leaving the screen is a room checkpoint like every other phase boundary,
// so Set Sail files the same ready vote BoonDraft does.
export function SeaChart({
  game,
  ctx,
  act,
  phaseSync,
  members,
}: {
  game: GameState;
  ctx: GameContext;
  act: Act;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const options = chartOptions(game);
  const selected = game.portOfCall;
  const assessment = isAssessmentChartRound(game);
  // The stop's story. Pending means the card is still open;
  // resolved means this round has its record and the course is locked.
  const story = pendingTiding(game);
  const courseLocked = courseLockedThisRound(game);
  // The Uncrowned Emperor settles the leg's demand before
  // anything else on it.
  const terms = pendingTerms(game);

  if (phaseSync.waiting) {
    return (
      <PhaseWaiting
        icon="⚓"
        title={zh ? "航向已定" : "Course Set"}
        lead={
          selected
            ? zh
              ? `船头已对准${localeName(selected, PORT_NAMES_ZH, locale)}。${uiString("leg_begins_all", locale)}`
              : `The helm is set for ${selected}. ${uiString("leg_begins_all", locale)}`
            : uiString("leg_begins_all", locale)
        }
        phaseSync={phaseSync}
        members={members}
        backLabel={
          courseLocked
            ? zh
              ? "返回海图"
              : "Return to the Sea Chart"
            : zh
              ? "更换停靠港"
              : "Change the port of call"
        }
      />
    );
  }

  const heading = (
    <PhaseHeader
      title={uiString("sea_chart", locale)}
      lead={
        options.length === 1
          ? uiString(
              assessment ? "chart_assessor_only" : "chart_one_port",
              locale,
            )
          : zh
            ? `为第 ${game.currentRound} 回合选择停靠港。`
            : `Choose your port of call for Round ${game.currentRound}.`
      }
    />
  );
  const choose = (port: string) => act((g, l) => choosePortOfCall(g, port, l));

  if (options.length === 0) {
    // A save that lost its chart must not strand the captain. Sailing on
    // without a choice is exactly what the engine fallback does.
    return (
      <div className="pm-phase">
        {heading}
        <EmptyState
          icon={Compass}
          className="flex-1"
          title={zh ? "海图空白" : "The chart is blank"}
          hint={
            zh
              ? "继续前行，领航员将接管航向。"
              : "Sail on and the Navigator will take the helm."
          }
        />
        <ActionBar>
          <ForwardButton
            onClick={() => phaseSync.markReady((g, l) => setSail(g, l))}
          >
            {uiString("set_sail", locale)}
          </ForwardButton>
        </ActionBar>
      </div>
    );
  }

  return (
    <div
      className="pm-phase pm-chart"
      style={
        { "--rounds": chartPreview(game).length + 2 } as React.CSSProperties
      }
    >
      {heading}

      <SeaChartMap game={game} locked={courseLocked} onChoose={choose} />

      <div
        className="pm-sheet pm-chart-sheet pm-scroll"
        data-sea-block="column"
      >
        {terms && (
          <section className="pm-chart-part">
            <h3 className="pm-serif">
              {zh
                ? `选定第 ${terms.round} 回合朝廷考核的要求`
                : `Choose what the Round ${terms.round} Assessment demands`}
            </h3>
            <div className="grid gap-2">
              {termsOffered(game, terms).map((demand, i) => (
                <button
                  key={i}
                  type="button"
                  data-terms-choice={i}
                  onClick={() => act((g, l) => chooseTerms(g, i as 0 | 1, l))}
                  className="pm-pick"
                >
                  <strong className="pm-wrap">
                    {describeDemand(demand, locale)}
                  </strong>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="pm-chart-part">
          <p className="pm-chart-when">
            {zh
              ? `第 ${game.currentRound} 回合停靠港`
              : `Round ${game.currentRound}, port of call`}
          </p>
          <ul className="pm-ports">
            {options.map((card) => (
              <li key={card.port}>
                <PortName
                  game={game}
                  card={card}
                  selected={selected === card.port}
                  locked={courseLocked}
                  onChoose={choose}
                />
              </li>
            ))}
          </ul>
        </section>

        {story ? (
          <Tiding game={game} ctx={ctx} act={act} story={story} />
        ) : (
          <PortDetails game={game} act={act} assessment={assessment} />
        )}
      </div>

      <WatersAhead game={game} />

      <ActionBar
        note={
          terms
            ? zh
              ? "请先选定考核要求"
              : "Choose the Assessment's demand first"
            : story
              ? zh
                ? "请先回应见闻"
                : "Answer the Tiding first"
              : selected
                ? undefined
                : uiString("choose_port", locale)
        }
      >
        <ReadyBar ready={phaseSync.ready} members={members} />
        <ForwardButton
          disabled={!selected || !!story || !!terms}
          onClick={() => phaseSync.markReady((g, l) => setSail(g, l))}
        >
          {selected
            ? zh
              ? `启航前往${localeName(selected, PORT_NAMES_ZH, locale)}`
              : `Set sail for ${shortPort(selected, locale)}`
            : uiString("set_sail", locale)}
        </ForwardButton>
      </ActionBar>
    </div>
  );
}

// One port on offer, by its name and by what is cheaper there. Pressing it
// sets the course.
function PortName({
  game,
  card,
  selected,
  locked,
  onChoose,
}: {
  game: GameState;
  card: ChartPort;
  selected: boolean;
  locked: boolean;
  onChoose: (port: string) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const trait = game.chart?.traits[card.port];
  const goods = portGoods(game, card.port);
  const open = selected || !locked;
  return (
    <button
      type="button"
      className="pm-port"
      aria-pressed={selected}
      aria-disabled={!open || undefined}
      onClick={() => open && !selected && onChoose(card.port)}
    >
      <strong className="pm-serif">{shortPort(card.port, locale)}</strong>
      <span className="pm-port-marks">
        {goods.length > 0 && (
          <span className="sr-only">
            {zh ? "，此处更便宜：" : ", cheaper here: "}
            {goods
              .map((g) => localeName(g, ITEM_NAMES_ZH, locale))
              .join(zh ? "、" : ", ")}
          </span>
        )}
        {goods.map((g) => (
          <GoodTile key={g} item={g} />
        ))}
        {trait && <Picto glyph={CHART_TRAIT_INFO[trait].icon} />}
        {card.tiding && <Picto glyph="📜" />}
      </span>
    </button>
  );
}

// What waits at the chosen port, in a line each: what its market leans toward,
// what else it holds, the story already told there and where it leads.
function PortDetails({
  game,
  act,
  assessment,
}: {
  game: GameState;
  act: Act;
  assessment: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const card = chartOptions(game).find((c) => c.port === game.portOfCall);
  if (!card)
    return (
      <p className="pm-chart-hint">
        {zh
          ? "点选一个港口，看看那里有什么。启航之前都可以更换。"
          : "Press a port to see what waits there. You can change your mind until you set sail."}
      </p>
    );
  const goods = portGoods(game, card.port);
  const trait = game.chart?.traits[card.port];
  const info = trait ? CHART_TRAIT_INFO[trait] : null;
  const leads = chartLeads(game, card);
  const record = game.tidingHistory.find((r) => r.round === game.currentRound);
  const told = record && tidingById(record.tiding);
  return (
    <section className="pm-chart-part">
      <ul className="pm-facts">
        {goods.length > 0 && (
          <li>
            <Picto glyph="market" />
            <span>
              <strong>
                {goods.map((g, i) => (
                  <span key={g}>
                    {i > 0 && (zh ? "与" : " and ")}
                    <Term term={g}>{localeName(g, ITEM_NAMES_ZH, locale)}</Term>
                  </span>
                ))}
              </strong>{" "}
              {zh ? "在此更便宜。" : "cheaper here."}
            </span>
          </li>
        )}
        {info && (
          <li>
            <Picto glyph={info.icon} />
            <span>
              <strong>
                <Term term={info.name}>{tn(info, "name", locale)}</Term>
                {zh ? "。" : "."}
              </strong>{" "}
              {tn(info, "desc", locale)}
            </span>
          </li>
        )}
        {record && (
          <li>
            <Picto glyph="📜" />
            <span>
              <strong>
                {told ? tidingTitle(told, locale) : record.tiding}
                {zh ? "。" : "."}
              </strong>{" "}
              {zh
                ? (record.resultZh ??
                  tidingOutcomeZh(
                    record.tiding,
                    record.choice,
                    record.outcome,
                  ) ??
                  record.result)
                : record.result}{" "}
              {zh ? "航向已锁。" : "The course is set."}
            </span>
          </li>
        )}
        {assessment && (
          <li>
            <Picto glyph="assessment" />
            <span>
              {zh
                ? "本航段末港有朝廷考核。考核将在本回合结算时进行。"
                : "The Emperor's assessor waits at this port. The Assessment falls at this round's Settlement."}
            </span>
          </li>
        )}
      </ul>
      {trait === "temple" && <TempleShop game={game} act={act} />}
      {leads.length > 0 && (
        <p className="pm-chart-leads">
          <span>{zh ? "前方可达" : "Leads on to"}</span>
          {leads.map((port) => (
            <span key={port} className="pm-chart-lead">
              <Term term={port}>{shortPort(port, locale)}</Term>
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

// The story waiting at the chosen port. It is the one thing standing between
// the captain and open water, so it takes the place of everything else that
// could be said of the port and brings itself into view.
function Tiding({
  game,
  ctx,
  act,
  story,
}: {
  game: GameState;
  ctx: GameContext;
  act: Act;
  story: NonNullable<ReturnType<typeof pendingTiding>>;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  // The Pilgrim reads every share exactly, including the draws
  // inside an outcome, which depend on this captain's hold, Burdens and
  // curios.
  const pilgrimOdds = hasOrigin(game, "pilgrim");
  const draws = pilgrimOdds ? tidingDraws(game) : undefined;
  return (
    <section
      className="pm-chart-part"
      ref={bringIntoView}
      aria-label={tidingTitle(story, locale)}
    >
      <h3 className="pm-serif pm-chart-story">
        <Picto glyph="📜" /> {tidingTitle(story, locale)}
      </h3>
      <p className="pm-wrap">{tidingText(story, locale)}</p>
      {pilgrimOdds && (
        <p className="text-sm font-semibold text-teal-ink">
          {zh
            ? "🏺 朝圣香客的目光能读出确切的概率。"
            : "🏺 Your Pilgrim's eye reads the exact odds."}
        </p>
      )}
      <div className="grid gap-2">
        {tidingChoicesFor(game, story).map((c) => {
          const affordable = canPay(game, tidingChoiceCost(c));
          return (
            <button
              key={c.id}
              type="button"
              data-tiding-choice={c.id}
              disabled={!affordable}
              onClick={() => act((g, l) => resolveTiding(g, ctx, c.id, l))}
              className="pm-pick"
            >
              <strong>
                {tidingChoiceLabel(story, c, locale)}
                {c.origin && (
                  <span className="text-sm text-gold-ink">
                    {originById(c.origin).icon}{" "}
                    {tn(originById(c.origin), "name", locale)}
                  </span>
                )}
              </strong>
              <span className="pm-wrap">
                {describeTidingChoice(c, pilgrimOdds, locale, draws)}
              </span>
              {!affordable && (
                <span className="font-semibold text-vermilion-ink">
                  {zh
                    ? "金币不足，无法选择。"
                    : "Not enough Gold for this choice."}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

// The rounds still to come, for a reader who cannot see the map.
function WatersAhead({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const stops = chartPreview(game);
  if (stops.length === 0) return null;
  return (
    <section className="sr-only">
      <h3>{zh ? "前方水域" : "The waters ahead"}</h3>
      <ol>
        {stops.map((stop, i) => (
          <li key={stop.round}>
            {zh ? `第 ${stop.round} 回合` : `Round ${stop.round}`}
            {i === stops.length - 1 &&
              `${zh ? "，" : ", "}${uiString("assessment", locale)}`}
            {zh ? "：" : ": "}
            {stop.ports
              .map((port) => localeName(port, PORT_NAMES_ZH, locale))
              .join(zh ? "、" : ", ")}
          </li>
        ))}
      </ol>
    </section>
  );
}

function bringIntoView(el: HTMLElement | null) {
  el?.scrollIntoView({ block: "nearest" });
}

// The Temple port's two services: buy one of the two jade
// pieces the keeper sets out, or pay a rite to lift a Burden. Both prices
// come from the engine, so the button never quotes one figure and charges
// another, and both are personal like the rest of the chart screen.
function TempleShop({ game, act }: { game: GameState; act: Act }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const curios = game.templeCurioChoices
    .map((id) => curioById(id))
    .filter((c): c is Curio => Boolean(c));
  const burdens = game.burdens
    .map((id) => burdenById(id))
    .filter((b): b is Burden => Boolean(b));
  if (curios.length === 0 && burdens.length === 0) return null;
  const curioCost = templeCurioCost(game);
  const shedCost = templeShedCost(game);
  return (
    <div className="pm-temple">
      {curios.length > 0 && (
        <section>
          <h4 className="pm-serif">
            {zh ? "庙祝的供品盘" : "The keeper's tray"}
          </h4>
          <ul>
            {curios.map((c) => (
              <Offering
                key={c.id}
                icon={c.icon}
                name={<Term term={c.name}>{tn(c, "name", locale)}</Term>}
                does={tn(c, "desc", locale)}
                disabled={!canPay(game, curioCost)}
                onTake={() => act((g, l) => takeTempleCurio(g, c.id, l))}
              >
                {zh
                  ? `花费 ${curioCost} 金币获取`
                  : `Take it for ${curioCost} Gold`}
              </Offering>
            ))}
          </ul>
        </section>
      )}
      {burdens.length > 0 && (
        <section>
          <h4 className="pm-serif">
            {zh ? "祈福卸下负担" : "Rites to lift a Burden"}
          </h4>
          <ul>
            {burdens.map((b) => (
              <Offering
                key={b.id}
                icon={b.icon}
                name={<Term term={b.name}>{tn(b, "name", locale)}</Term>}
                does={burdenText(game, b, locale)}
                disabled={!canPay(game, shedCost)}
                onTake={() => act((g, l) => shedBurdenAtTemple(g, b.id, l))}
              >
                {shedCost === 0
                  ? zh
                    ? "免费消除"
                    : "Lift it, free"
                  : zh
                    ? `花费 ${shedCost} 金币消除`
                    : `Lift it for ${shedCost} Gold`}
              </Offering>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// One thing the temple offers, and what it takes to have it.
function Offering({
  icon,
  name,
  does,
  disabled,
  onTake,
  children,
}: {
  icon: string;
  name: React.ReactNode;
  does: string;
  disabled: boolean;
  onTake: () => void;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Picto glyph={icon} />
      <div className="pm-wrap">
        <strong>{name}</strong>
        <p>{does}</p>
      </div>
      <Button
        size="sm"
        variant="secondary"
        disabled={disabled}
        onClick={onTake}
      >
        {children}
      </Button>
    </li>
  );
}

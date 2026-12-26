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
import { TradeLineBadge } from "../TradeLineBadge";
import {
  ActionBar,
  ForwardButton,
  PhaseHeader,
  PhaseWaiting,
  type PhaseSync,
} from "./PhaseShared";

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
  const story = pendingTiding(game);
  const courseLocked = courseLockedThisRound(game);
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

        <PortDetails game={game} act={act} assessment={assessment} />
        {story && <Tiding game={game} ctx={ctx} act={act} story={story} />}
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
        {trait && (
          <>
            <Picto glyph={CHART_TRAIT_INFO[trait].icon} />
            <span className="sr-only">
              {tn(CHART_TRAIT_INFO[trait], "name", locale)}
            </span>
          </>
        )}
        {card.tiding && (
          <>
            <Picto glyph="📜" />
            <span className="sr-only">{zh ? "见闻" : "Tiding"}</span>
          </>
        )}
      </span>
    </button>
  );
}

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
  const record = game.tidingHistory.find((r) => r.round === game.currentRound);
  if (!card && (record || game.templeUsedRound === game.currentRound))
    return (
      <p className="pm-chart-hint">
        {zh
          ? "原定航向已关闭。请选择另一停靠港，选定即锁定。本回合已回应的见闻和已用的庙宇服务仍然生效。"
          : "Your port is closed. Choose a replacement to lock your course. Your Tiding and Temple decisions still count."}
      </p>
    );
  if (!card)
    return (
      <p className="pm-chart-hint">
        {zh
          ? "点选港口查看详情。回应见闻、在庙宇祈福或购物，或启航后，航向即锁定。"
          : "Press a port to explore. Answering a Tiding, using the Temple or setting sail locks your course."}
      </p>
    );
  const goods = portGoods(game, card.port);
  const trait = game.chart?.traits[card.port];
  const info = trait ? CHART_TRAIT_INFO[trait] : null;
  const leads = chartLeads(game, card);
  const told = record && tidingById(record.tiding);
  return (
    <section
      className="pm-chart-part"
      ref={card.tiding ? bringIntoView : undefined}
    >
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
                {told ? tidingTitle(told, locale) : zh ? "见闻" : "Tiding"}
                {zh ? "。" : "."}
              </strong>{" "}
              {zh
                ? (record.resultZh ??
                  tidingOutcomeZh(
                    record.tiding,
                    record.choice,
                    record.outcome,
                  ) ??
                  "该见闻已结束。")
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
      {trait === "temple" && !pendingTiding(game) && (
        <TempleShop game={game} act={act} />
      )}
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

// Keep the port's risks and onward routes above the answers. Choosing an
// answer locks this course, even before the captain presses Set Sail.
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
  const pilgrimOdds = hasOrigin(game, "pilgrim");
  const draws = tidingDraws(game);
  return (
    <section className="pm-chart-part" aria-label={tidingTitle(story, locale)}>
      <h3 className="pm-serif pm-chart-story">
        <Picto glyph="📜" /> {tidingTitle(story, locale)}
      </h3>
      <p className="pm-wrap">{tidingText(story, locale)}</p>
      <p className="text-sm font-semibold text-teal-ink">
        {zh
          ? "回应这则见闻后航向即锁定。"
          : "Answering this Tiding locks your course."}
      </p>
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
  el?.scrollIntoView({ block: "start" });
}

function TempleShop({ game, act }: { game: GameState; act: Act }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const curios = game.templeCurioChoices
    .map((id) => curioById(id))
    .filter((c): c is Curio => Boolean(c));
  const burdens = game.burdens
    .map((id) => burdenById(id))
    .filter((b): b is Burden => Boolean(b));
  const riteUsed = game.templeRiteRound === game.currentRound;
  if (curios.length === 0 && burdens.length === 0 && !riteUsed) return null;
  const curioCost = templeCurioCost(game);
  const shedCost = templeShedCost(game);
  return (
    <div className="pm-temple">
      {!courseLockedThisRound(game) && (
        <p className="pm-wrap">
          {zh
            ? "祈福或购买玉制珍玩后航向即锁定。"
            : "A rite or a purchase locks your course."}
        </p>
      )}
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
                name={
                  <span className="flex flex-wrap items-center gap-1">
                    <Term term={c.name}>{tn(c, "name", locale)}</Term>
                    <TradeLineBadge game={game} line={c.line} />
                  </span>
                }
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
      {riteUsed && (
        <p className="pm-wrap">
          {zh ? "本次停靠已祈福。" : "Rite used for this visit."}
        </p>
      )}
      {!riteUsed && burdens.length > 0 && (
        <section>
          <h4 className="pm-serif">
            {zh ? "每次停靠可祈福卸下一重负担" : "Lift one Burden per visit"}
          </h4>
          <ul>
            {burdens.map((b) => (
              <Offering
                key={b.id}
                icon={b.icon}
                name={
                  <Term content={burdenText(game, b, locale)}>
                    {tn(b, "name", locale)}
                  </Term>
                }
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

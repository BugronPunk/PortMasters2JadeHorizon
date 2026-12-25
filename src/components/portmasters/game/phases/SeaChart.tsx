"use client";

import type { Act } from "@/lib/useGameSession";
import { Check, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  activeChartTrait,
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
import { EmptyState, GoodTile, Grid, Notice, SectionLabel } from "../../shared";
import { ReadyBar } from "../ReadyBar";
import { SeaChartMap } from "../SeaChartMap";
import {
  ActionBar,
  ForwardButton,
  PhaseHeader,
  PhaseWaiting,
  type PhaseSync,
} from "./PhaseShared";

// Joins a list of port names with hoverable specialty tooltips.
function renderPortList(ports: string[], sep: string, locale: "en" | "zh") {
  return ports.map((port, idx) => (
    <span key={port}>
      {idx > 0 && sep}
      {/* A Chinese port name never splits across two lines. */}
      <span className="break-keep">
        <Term term={port}>{localeName(port, PORT_NAMES_ZH, locale)}</Term>
      </span>
    </span>
  ));
}

// The rest of the leg, one stop per round. Its last stop is always the port
// where the Imperial Assessment falls due. The chart above draws the same
// stops, so this is only on screen where the chart has no room for names.
function WatersAhead({
  stops,
}: {
  stops: { round: number; ports: string[] }[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <section className="pm-route-list">
      <SectionLabel>{zh ? "前方水域" : "The waters ahead"}</SectionLabel>
      <ol className="pm-route">
        {stops.map((stop, i) => (
          <li key={stop.round}>
            <span className="pm-route-round">
              {zh ? `第 ${stop.round} 回合` : `Round ${stop.round}`}
              {i === stops.length - 1 && (
                <>
                  {zh ? "，" : ", "}
                  <Term term="Imperial Assessment">
                    {uiString("assessment", locale)}
                  </Term>
                </>
              )}
            </span>
            <span className="pm-wrap">
              {renderPortList(stop.ports, zh ? "、" : ", ", locale)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// [HORIZON 02] The Sea Chart: the first screen of every Horizon round. The
// leg is drawn on the harbor painting, one stop to a round, with a card under
// it for each port on offer, and the captain picks the round's port of call
// before the Boon draft opens. The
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
  const trait = activeChartTrait(game);
  const traitInfo = trait ? CHART_TRAIT_INFO[trait] : null;
  const preview = chartPreview(game);
  const assessment = isAssessmentChartRound(game);
  // [HORIZON 06] The stop's story. Pending means the card is still open;
  // resolved means this round has its record and the course is locked.
  const story = pendingTiding(game);
  // [HORIZON 07] The Pilgrim reads every share exactly, including the draws
  // inside an outcome, which depend on this captain's hold, Burdens and
  // curios.
  const pilgrimOdds = hasOrigin(game, "pilgrim");
  const draws = pilgrimOdds ? tidingDraws(game) : undefined;
  const storyRecord = game.tidingHistory.find(
    (r) => r.round === game.currentRound,
  );
  const courseLocked = courseLockedThisRound(game);
  // [HORIZON 07] The Uncrowned Emperor settles the leg's demand before
  // anything else on it, so its card stands above the chart.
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
              ? "↩️ 返回海图"
              : "↩️ Return to the Sea Chart"
            : zh
              ? "↩️ 更换停靠港"
              : "↩️ Change the port of call"
        }
      />
    );
  }

  const heading = (
    <PhaseHeader
      plain
      icon="🧭"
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
    <div className="pm-phase">
      {heading}

      {terms && (
        <section className="pm-card" data-tone="gold">
          <h3 className="text-base font-bold">
            {zh
              ? `⚖️ 选定第 ${terms.round} 回合朝廷考核的要求`
              : `⚖️ Choose what the Round ${terms.round} Assessment demands`}
          </h3>
          <Grid min="15rem" className="gap-2">
            {termsOffered(game, terms).map((demand, i) => (
              <button
                key={i}
                type="button"
                data-terms-choice={i}
                data-tone="gold"
                onClick={() => act((g, l) => chooseTerms(g, i as 0 | 1, l))}
                className="pm-card px-3 py-2 text-sm font-bold"
              >
                <span className="pm-wrap">
                  {describeDemand(demand, locale)}
                </span>
              </button>
            ))}
          </Grid>
        </section>
      )}

      <SeaChartMap game={game} locked={courseLocked} onChoose={choose} />

      <ul className="pm-ports">
        {options.map((card) => (
          <li key={card.port}>
            <PortCard
              game={game}
              card={card}
              selected={selected === card.port}
              locked={courseLocked}
              onChoose={choose}
            />
          </li>
        ))}
      </ul>

      {assessment && (
        <Notice tone="amber" icon="⚖️">
          {zh ? (
            "本航段末港有朝廷考核。考核将在本回合结算时进行。"
          ) : (
            <>
              The Emperor&apos;s assessor waits at this leg&apos;s final port.
              The Assessment falls at this round&apos;s settlement.
            </>
          )}
        </Notice>
      )}

      {selected && (story || storyRecord || traitInfo) && (
        <Grid min="19rem" className="items-start">
          {story && (
            // The one thing standing between the captain and open water, so
            // it brings itself into view when it opens below the cards.
            <section
              className="pm-card"
              data-tone="amber"
              ref={bringIntoView}
              aria-label={tidingTitle(story, locale)}
            >
              <h3 className="text-base font-bold">
                📜 {tidingTitle(story, locale)}
              </h3>
              <p className="pm-wrap text-sm leading-relaxed text-muted-foreground">
                {tidingText(story, locale)}
              </p>
              {pilgrimOdds && (
                <p className="text-xs font-semibold text-teal-ink">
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
                      data-tone={c.origin ? "gold" : "amber"}
                      disabled={!affordable}
                      onClick={() =>
                        act((g, l) => resolveTiding(g, ctx, c.id, l))
                      }
                      className="pm-card gap-0.5 px-3 py-2"
                    >
                      <span className="flex flex-wrap items-center justify-between gap-x-3 text-sm font-bold">
                        {tidingChoiceLabel(story, c, locale)}
                        {c.origin && (
                          <span className="text-xs text-gold-ink">
                            {originById(c.origin).icon}{" "}
                            {tn(originById(c.origin), "name", locale)}
                          </span>
                        )}
                      </span>
                      <span className="pm-wrap text-xs text-muted-foreground">
                        {describeTidingChoice(c, pilgrimOdds, locale, draws)}
                      </span>
                      {!affordable && (
                        <span className="text-xs font-semibold text-amber-ink">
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
          )}

          {!story && storyRecord && (
            <section className="pm-card" data-tone="amber">
              <h3 className="text-base font-bold">
                📜{" "}
                {(() => {
                  const resolved = tidingById(storyRecord.tiding);
                  return resolved
                    ? tidingTitle(resolved, locale)
                    : storyRecord.tiding;
                })()}
              </h3>
              <p className="pm-wrap text-sm leading-relaxed">
                {zh
                  ? (storyRecord.resultZh ??
                    tidingOutcomeZh(
                      storyRecord.tiding,
                      storyRecord.choice,
                      storyRecord.outcome,
                    ) ??
                    storyRecord.result)
                  : storyRecord.result}
              </p>
              <p className="text-xs text-muted-foreground">
                {zh
                  ? "见闻已定。航向已锁。"
                  : "The Tiding is answered. The course is set."}
              </p>
            </section>
          )}

          {traitInfo && (
            <section className="pm-card" data-tone="teal">
              <h3 className="text-base font-bold">
                {traitInfo.icon}{" "}
                <Term term={traitInfo.name}>
                  {tn(traitInfo, "name", locale)}
                </Term>
              </h3>
              <p className="pm-wrap text-sm text-muted-foreground">
                {tn(traitInfo, "desc", locale)}
              </p>
              {trait === "temple" && <TempleShop game={game} act={act} />}
            </section>
          )}
        </Grid>
      )}

      {preview.length > 0 && <WatersAhead stops={preview} />}

      <ActionBar
        note={
          terms ? (
            <strong className="text-amber-ink">
              {zh
                ? "先选定考核要求，方可启航。"
                : "Choose the Assessment's demand before setting sail."}
            </strong>
          ) : story ? (
            <strong className="text-amber-ink">
              {zh
                ? "先回应见闻，方可启航。"
                : "Answer the Tiding before setting sail."}
            </strong>
          ) : selected ? (
            <Onward game={game} />
          ) : (
            // The heading beside the button on a phone already says it.
            <span className="short:hidden">
              {uiString("choose_port", locale)}
            </span>
          )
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
              : `Set sail for ${selected}`
            : uiString("set_sail", locale)}
        </ForwardButton>
      </ActionBar>
    </div>
  );
}

// Where the chosen course leads after this round, in one sentence.
function Onward({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const name = (port: string) => localeName(port, PORT_NAMES_ZH, locale);
  const card = chartOptions(game).find((c) => c.port === game.portOfCall);
  const stops = chartPreview(game);
  if (!card) return null;
  const here = <strong className="text-foreground">{name(card.port)}</strong>;
  if (stops.length === 0)
    return zh ? (
      <>{here}，本回合结算时进行朝廷考核。</>
    ) : (
      <>{here}, and the Assessment at this round&apos;s Settlement.</>
    );
  if (stops.length === 1) {
    const end = name(stops[0].ports[0]);
    return zh ? (
      <>
        {here}，随后前往{end}，第 {stops[0].round} 回合朝廷考核。
      </>
    ) : (
      <>
        {here}, then on to {end} for the Assessment in Round {stops[0].round}.
      </>
    );
  }
  const next = chartLeads(game, card)
    .map(name)
    .join(zh ? "或" : " or ");
  return zh ? (
    <>
      {here}，随后可前往{next}。
    </>
  ) : (
    <>
      {here}, then on to {next}.
    </>
  );
}

// One port on offer: what its market leans toward, what else it holds and
// where it leads. The whole card sets the course, and a Tiding or a trait is
// told in a sentence, so nothing on it has to be opened first.
function PortCard({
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
  const info = trait ? CHART_TRAIT_INFO[trait] : null;
  const goods = portGoods(game, card.port);
  const leads = chartLeads(game, card);
  const open = selected || !locked;
  return (
    <button
      type="button"
      className="pm-port"
      aria-pressed={selected}
      aria-disabled={!open || undefined}
      onClick={(e) => {
        if (open && !selected && !e.defaultPrevented) onChoose(card.port);
      }}
    >
      <span className="pm-port-head">
        <strong>{localeName(card.port, PORT_NAMES_ZH, locale)}</strong>
        <span className="pm-port-state">
          {selected ? (
            <>
              <Check aria-hidden /> {zh ? "航向已定" : "Course set"}
            </>
          ) : open ? (
            zh ? (
              "选择"
            ) : (
              "Choose"
            )
          ) : null}
        </span>
      </span>
      {goods.length > 0 && (
        <span className="pm-port-goods">
          <span>{zh ? "此处更便宜" : "Cheaper here"}</span>
          {goods.map((g) => (
            <span key={g}>
              <GoodTile item={g} size={28} />
              <Term term={g}>{localeName(g, ITEM_NAMES_ZH, locale)}</Term>
            </span>
          ))}
        </span>
      )}
      {info && (
        <span>
          <b>{tn(info, "name", locale)}</b>
          {zh ? "：" : ": "}
          {tn(info, "desc", locale)}
        </span>
      )}
      {card.tiding && (
        <span>
          <b>{zh ? "此处有见闻" : "A Tiding waits here"}</b>
          {zh
            ? "：一件需要你作出选择的事。"
            : ": an event with a choice to make."}
        </span>
      )}
      <span className="pm-port-leads">
        {leads.length > 0 ? (
          <>
            {zh ? "前方可达" : "Leads on to "}
            {renderPortList(leads, zh ? "或" : " or ", locale)}
          </>
        ) : (
          uiString("final_port", locale)
        )}
      </span>
    </button>
  );
}

function bringIntoView(el: HTMLElement | null) {
  el?.scrollIntoView({ block: "nearest" });
}

// [HORIZON 02] The Temple port's two services: buy one of the two jade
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
    <div className="grid gap-3 border-t border-border pt-2.5">
      {curios.length > 0 && (
        <div className="grid gap-1.5">
          <h4 className="text-sm font-bold">
            {zh ? (
              `⛩️ 庙宇供品（每件 ${curioCost} ${uiString("gold", locale)}）`
            ) : (
              <>⛩️ The keeper&apos;s tray ({curioCost} Gold each)</>
            )}
          </h4>
          {/* Buying a piece takes it off the tray, and the one left behind
              spreads over the row instead of leaving a gap. */}
          <Grid min="11rem">
            {curios.map((c) => (
              <div key={c.id} className="pm-inset flex flex-col gap-1.5 p-2.5">
                <div className="text-sm font-bold">
                  {c.icon} <Term term={c.name}>{tn(c, "name", locale)}</Term>
                </div>
                <p className="pm-wrap flex-1 text-xs text-muted-foreground">
                  {tn(c, "desc", locale)}
                </p>
                <Button
                  size="sm"
                  variant="gold"
                  disabled={!canPay(game, curioCost)}
                  onClick={() => act((g, l) => takeTempleCurio(g, c.id, l))}
                >
                  {zh
                    ? `花费 ${curioCost} 金币获取`
                    : `Take it for ${curioCost} Gold`}
                </Button>
              </div>
            ))}
          </Grid>
        </div>
      )}
      {burdens.length > 0 && (
        <div className="grid gap-1.5">
          <h4 className="text-sm font-bold">
            {zh
              ? `⛩️ 祈福卸下负担（${shedCost === 0 ? "香客免费" : `${shedCost} 金币`}）`
              : `⛩️ Rites to lift a Burden (${shedCost === 0 ? "free for the Pilgrim" : `${shedCost} Gold`})`}
          </h4>
          {burdens.map((b) => (
            <div key={b.id} className="pm-row">
              <div>
                <div className="text-sm font-bold">
                  {b.icon} <Term term={b.name}>{tn(b, "name", locale)}</Term>
                </div>
                <div className="pm-wrap text-xs text-muted-foreground">
                  {burdenText(game, b, locale)}
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={!canPay(game, shedCost)}
                onClick={() => act((g, l) => shedBurdenAtTemple(g, b.id, l))}
              >
                {shedCost === 0
                  ? zh
                    ? "免费消除"
                    : "Lift it, free"
                  : zh
                    ? `花费 ${shedCost} 金币消除`
                    : `Lift it for ${shedCost} Gold`}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

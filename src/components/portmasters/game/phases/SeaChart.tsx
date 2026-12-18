"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  activeChartTrait,
  canPay,
  chartOptions,
  chartPreview,
  choosePortOfCall,
  courseLockedThisRound,
  isAssessmentChartRound,
  pendingTiding,
  portGoods,
  resolveTiding,
  setSail,
  shedBurdenAtTemple,
  takeTempleCurio,
  templeCurioCost,
  templeShedCost,
  tidingDraws,
} from "@/lib/game/engine";
import {
  burdenById,
  curioById,
  ICONS,
  ITEM_NAMES_ZH,
  PORT_NAMES_ZH,
  type Burden,
  type Curio,
} from "@/lib/game/constants";
import {
  describeTidingChoice,
  tidingById,
  tidingChoiceCost,
  tidingChoiceLabel,
  tidingText,
  tidingTitle,
} from "@/lib/game/tidings";
import { TIDINGS_ZH } from "@/lib/game/tidings.zh";
import {
  CHART_TRAIT_INFO,
  type GameContext,
  type GameState,
} from "@/lib/game/types";
import { cn } from "@/lib/utils";
import type { PublicUser } from "@/lib/api";
import { useLocale, tn, localeName } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Term } from "../../Term";
import { ReadyBar } from "../ReadyBar";
import type { PhaseSync } from "./PhaseShared";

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

// [HORIZON 02] The Sea Chart: the first screen of every Horizon round. A
// leg is charted as columns of port cards, one column per round, and the
// captain picks the round's port of call before the Boon draft opens. The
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
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  const { locale } = useLocale();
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
  const pilgrimOdds = game.origin === "pilgrim";
  const draws = pilgrimOdds ? tidingDraws(game) : undefined;
  const storyRecord = game.tidingHistory.find(
    (r) => r.round === game.currentRound,
  );
  const courseLocked = courseLockedThisRound(game);

  if (phaseSync.waiting) {
    return (
      <div className="max-w-md mx-auto text-center py-10">
        <div className="text-2xl font-bold mb-1 pm-text-gold">
          {locale === "zh" ? "⚓ 航向已定" : "⚓ Course Set"}
        </div>
        <p className="text-sm text-muted-foreground mb-5">
          {selected
            ? locale === "zh"
              ? `船头已对准${localeName(selected, PORT_NAMES_ZH, locale)}。${uiString("leg_begins_all", locale)}`
              : `The helm is set for ${selected}. ${uiString("leg_begins_all", locale)}`
            : uiString("leg_begins_all", locale)}
        </p>
        <ReadyBar
          ready={phaseSync.ready}
          members={members}
          className="justify-center mb-5"
        />
        <Button
          variant="secondary"
          className="rounded-xl"
          onClick={phaseSync.cancelReady}
        >
          {courseLocked
            ? locale === "zh"
              ? "↩️ 返回海图"
              : "↩️ Return to the Sea Chart"
            : locale === "zh"
              ? "↩️ 更换停靠港"
              : "↩️ Change the port of call"}
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto text-center py-2">
      <div className="text-2xl font-bold mb-1 pm-text-gold">
        🧭 {uiString("sea_chart", locale)}
      </div>
      <p className="text-sm text-muted-foreground mb-2">
        {locale === "zh"
          ? `第 ${game.currentRound} 回合${
              game.chart ? ` · 第 ${game.chart.leg} 航段` : ""
            }。`
          : `${uiString("round", locale)} ${game.currentRound}${
              game.chart
                ? ` · ${uiString("leg", locale)} ${game.chart.leg}`
                : ""
            }.`}{" "}
        {options.length === 1
          ? uiString(
              assessment ? "chart_assessor_only" : "chart_one_port",
              locale,
            )
          : uiString("choose_port", locale)}
      </p>
      {!game.solo && (
        <ReadyBar
          ready={phaseSync.ready}
          members={members}
          className="justify-center mb-3"
        />
      )}

      {options.length === 0 ? (
        // A save that lost its chart must not strand the captain. Sailing
        // on without a choice is exactly what the engine fallback does.
        <div className="py-8">
          <p className="text-sm text-muted-foreground mb-4">
            {locale === "zh"
              ? "海图空白。继续前行，领航员将接管航向。"
              : "The chart is blank. Sail on and the Navigator will take the helm."}
          </p>
          <Button
            className="pm-grad-emerald text-white rounded-xl"
            onClick={() => phaseSync.markReady((g, l) => setSail(g, l))}
          >
            🚢 {uiString("set_sail", locale)}
          </Button>
        </div>
      ) : (
        <>
          {/* A chosen port prunes the next round's options, so a column can
              hold fewer than three cards. The row centers whatever remains
              rather than leaving holes at the end of a fixed grid. */}
          <motion.div
            className="flex flex-wrap justify-center gap-4"
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.06 } },
            }}
          >
            {options.map((card) => {
              const cardTrait = game.chart?.traits[card.port];
              const info = cardTrait ? CHART_TRAIT_INFO[cardTrait] : null;
              const isSelected = selected === card.port;
              // What this port's market leans toward, so cards differ by
              // more than their names.
              const goods = portGoods(game, card.port);
              return (
                <motion.div
                  key={card.port}
                  variants={{
                    hidden: { opacity: 0, y: 16 },
                    visible: {
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.22, ease: "easeOut" },
                    },
                  }}
                  whileHover={{ y: -6 }}
                  className={cn(
                    "pm-glass rounded-2xl p-5 flex flex-col items-center text-center border w-full sm:w-[calc((100%_-_2rem)/3)]",
                    isSelected
                      ? "border-teal-500/60 bg-teal-500/[0.08]"
                      : "border-amber-500/20",
                  )}
                >
                  <div className="text-5xl mb-2">⚓</div>
                  <div className="font-semibold text-foreground mb-2">
                    {localeName(card.port, PORT_NAMES_ZH, locale)}
                  </div>
                  {goods.length > 0 && (
                    <div className="text-[11px] text-muted-foreground mb-2">
                      {locale === "zh"
                        ? "特产（此处更多也更便宜）："
                        : "Known for (more of it, and cheaper): "}
                      {goods.map((g, idx) => (
                        <span key={g}>
                          {idx > 0 && (locale === "zh" ? "、" : ", ")}
                          {ICONS[g] ?? ""}
                          <Term term={g}>
                            {localeName(g, ITEM_NAMES_ZH, locale)}
                          </Term>
                        </span>
                      ))}
                    </div>
                  )}
                  {info && (
                    <div className="rounded-lg border border-teal-500/25 bg-teal-500/[0.06] px-2.5 py-1.5 mb-2 text-[11px] leading-relaxed">
                      <div className="font-semibold">
                        {info.icon}{" "}
                        <Term term={info.name}>{tn(info, "name", locale)}</Term>
                      </div>
                      <div className="text-muted-foreground">
                        {tn(info, "desc", locale)}
                      </div>
                    </div>
                  )}
                  <div className="text-[11px] text-muted-foreground leading-relaxed flex-1 mb-4">
                    {card.tiding && (
                      <div className="mb-1 font-semibold text-amber-700 dark:text-amber-300">
                        {locale === "zh"
                          ? "📜 此处有见闻"
                          : "📜 A Tiding waits here"}
                      </div>
                    )}
                    {card.leads.length > 0 ? (
                      locale === "zh" ? (
                        <>
                          前方可达 {renderPortList(card.leads, "、", locale)}。
                        </>
                      ) : (
                        <>
                          Leads onward to{" "}
                          {renderPortList(card.leads, ", ", locale)}.
                        </>
                      )
                    ) : (
                      uiString("final_port", locale)
                    )}
                  </div>
                  <Button
                    className={cn(
                      "rounded-xl w-full h-auto min-h-10 px-1 py-1.5 whitespace-normal break-keep",
                      isSelected
                        ? "pm-grad-emerald text-white"
                        : "pm-grad-gold text-amber-950 font-semibold",
                    )}
                    disabled={courseLocked && !isSelected}
                    onClick={() =>
                      act((g, l) => choosePortOfCall(g, card.port, l))
                    }
                  >
                    {isSelected
                      ? locale === "zh"
                        ? "✅ 本回合港口"
                        : "✅ Port of Call"
                      : locale === "zh"
                        ? "🧭 驶向此港"
                        : "🧭 Sail Here"}
                  </Button>
                </motion.div>
              );
            })}
          </motion.div>

          {assessment && (
            <p className="text-xs text-amber-700 dark:text-amber-300 mt-3">
              {locale === "zh" ? (
                "⚖️ 本航段末港有朝廷考核。考核将在本回合结算时进行。"
              ) : (
                <>
                  ⚖️ The Emperor&apos;s assessor waits at this leg&apos;s final
                  port. The Assessment falls at this round&apos;s settlement.
                </>
              )}
            </p>
          )}

          {selected && traitInfo && (
            <div className="pm-glass rounded-xl border border-teal-500/25 p-4 mt-4 text-left">
              <div className="text-sm font-semibold mb-1">
                {traitInfo.icon}{" "}
                <Term term={traitInfo.name}>
                  {tn(traitInfo, "name", locale)}
                </Term>
              </div>
              <div className="text-xs text-muted-foreground">
                {tn(traitInfo, "desc", locale)}
              </div>
              {trait === "temple" && <TempleShop game={game} act={act} />}
            </div>
          )}

          {selected && story && (
            <div className="pm-glass rounded-xl border border-amber-500/30 p-4 mt-4 text-left">
              <div className="text-sm font-semibold mb-1">
                📜 {tidingTitle(story, locale)}
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mb-3">
                {tidingText(story, locale)}
              </p>
              {pilgrimOdds && (
                <p className="text-[11px] text-teal-700 dark:text-teal-300 mb-2">
                  {locale === "zh"
                    ? "🏺 朝圣者的目光能读出确切的概率。"
                    : "🏺 Your Pilgrim's eye reads the exact odds."}
                </p>
              )}
              <div className="space-y-2">
                {story.choices.map((c) => {
                  const affordable = canPay(game, tidingChoiceCost(c));
                  return (
                    <button
                      key={c.id}
                      type="button"
                      data-tiding-choice={c.id}
                      disabled={!affordable}
                      onClick={() =>
                        act((g, l) => resolveTiding(g, ctx, c.id, l))
                      }
                      className={cn(
                        "w-full rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-left transition-colors hover:bg-amber-500/[0.12]",
                        !affordable &&
                          "cursor-not-allowed opacity-45 hover:bg-amber-500/[0.06]",
                      )}
                    >
                      <div className="text-xs font-semibold">
                        {tidingChoiceLabel(story, c, locale)}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {describeTidingChoice(c, pilgrimOdds, locale, draws)}
                      </div>
                      {!affordable && (
                        <div className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                          {locale === "zh"
                            ? "金币不足，无法选择。"
                            : "Not enough Gold for this choice."}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selected && !story && storyRecord && (
            <div className="pm-glass rounded-xl border border-amber-500/25 p-4 mt-4 text-left">
              <div className="text-sm font-semibold mb-1">
                📜{" "}
                {(() => {
                  const resolved = tidingById(storyRecord.tiding);
                  return resolved
                    ? tidingTitle(resolved, locale)
                    : storyRecord.tiding;
                })()}
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {locale === "zh"
                  ? (storyRecord.resultZh ??
                    TIDINGS_ZH[storyRecord.tiding]?.choices[storyRecord.choice]
                      ?.outcomes[storyRecord.outcome] ??
                    storyRecord.result)
                  : storyRecord.result}
              </p>
              <p className="text-[11px] text-muted-foreground/80 mt-2">
                {locale === "zh"
                  ? "见闻已定。航向已锁。"
                  : "The Tiding is answered. The course is set."}
              </p>
            </div>
          )}

          {preview.length > 0 && (
            <div className="mt-4 text-[11px] text-muted-foreground">
              <span className="font-semibold">
                {locale === "zh" ? "前方水域：" : "The waters ahead: "}
              </span>
              {preview.map((p, idx) => (
                <span key={p.round}>
                  {idx > 0 && " · "}
                  {locale === "zh" ? `第 ${p.round} 回合 ` : `R${p.round} `}
                  {renderPortList(
                    p.ports,
                    locale === "zh" ? " 或 " : " or ",
                    locale,
                  )}
                </span>
              ))}
            </div>
          )}

          <div className="mt-5">
            {story ? (
              <p className="text-xs text-muted-foreground mb-2">
                {locale === "zh"
                  ? "回答见闻后方可启航。"
                  : "Answer the Tiding before setting sail."}
              </p>
            ) : (
              !selected && (
                <p className="text-xs text-muted-foreground mb-2">
                  {uiString("choose_port", locale)}
                </p>
              )
            )}
            <Button
              size="lg"
              className={cn(
                "rounded-xl px-8",
                selected && !story
                  ? "pm-grad-emerald text-white"
                  : "pm-grad-primary text-white",
              )}
              disabled={!selected || !!story}
              onClick={() => phaseSync.markReady((g, l) => setSail(g, l))}
            >
              🚢 {uiString("set_sail", locale)}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

// [HORIZON 02] The Temple port's two services: buy one of the two jade
// pieces the keeper sets out, or pay a rite to lift a Burden. Both prices
// come from the engine, so the button never quotes one figure and charges
// another, and both are personal like the rest of the chart screen.
function TempleShop({
  game,
  act,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
}) {
  const { locale } = useLocale();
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
    <div className="mt-3 space-y-3">
      {curios.length > 0 && (
        <div>
          <div className="text-xs font-semibold mb-1.5">
            {locale === "zh" ? (
              `⛩️ 庙宇供品（每件 ${curioCost} ${uiString("gold", locale)}）`
            ) : (
              <>⛩️ The keeper&apos;s tray ({curioCost} Gold each)</>
            )}
          </div>
          {/* Buying a piece takes it off the tray, so the row centers what
              is left instead of leaving a gap where the sale was made. */}
          <div className="flex flex-wrap justify-center gap-2">
            {curios.map((c) => (
              <div
                key={c.id}
                className="rounded-lg border border-teal-500/20 bg-background/50 p-2.5 w-full sm:w-[calc((100%_-_0.5rem)/2)]"
              >
                <div className="text-xs font-semibold">
                  {c.icon} <Term term={c.name}>{tn(c, "name", locale)}</Term>
                </div>
                <div className="text-[11px] text-muted-foreground mb-2">
                  {tn(c, "desc", locale)}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="rounded-lg"
                  disabled={!canPay(game, curioCost)}
                  onClick={() => act((g, l) => takeTempleCurio(g, c.id, l))}
                >
                  {locale === "zh"
                    ? `花费 ${curioCost} 金币获取`
                    : `Take it for ${curioCost} Gold`}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
      {burdens.length > 0 && (
        <div>
          <div className="text-xs font-semibold mb-1.5">
            {locale === "zh"
              ? `⛩️ 祈福卸下负担（${shedCost === 0 ? "香客免费" : `${shedCost} 金币`}）`
              : `⛩️ Rites to lift a Burden (${shedCost === 0 ? "free for the Pilgrim" : `${shedCost} Gold`})`}
          </div>
          <div className="space-y-2">
            {burdens.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/20 bg-rose-500/[0.04] p-2.5"
              >
                <div className="text-left">
                  <div className="text-xs font-semibold">
                    {b.icon} <Term term={b.name}>{tn(b, "name", locale)}</Term>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {tn(b, "desc", locale)}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="rounded-lg"
                  disabled={!canPay(game, shedCost)}
                  onClick={() => act((g, l) => shedBurdenAtTemple(g, b.id, l))}
                >
                  {shedCost === 0
                    ? locale === "zh"
                      ? "免费消除"
                      : "Lift it, free"
                    : locale === "zh"
                      ? `花费 ${shedCost} 金币消除`
                      : `Lift it for ${shedCost} Gold`}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { useState } from "react";
import {
  BOONS,
  CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
  CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  CONVOY_VENTURE_MAX_TARGET,
  CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
  CONVOY_VENTURE_MIN_TARGET,
  ITEM_NAMES_ZH,
  TRADE_LINES,
  burdenById,
  curioById,
  edictById,
  originById,
} from "@/lib/game/constants";
import {
  arrearsDue,
  describeArrears,
  describeDemand,
  getHireCost,
  lineCounts,
  lineThresholds,
  maintenanceDue,
  minFreight,
  nextAssessment,
  scaledDemand,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { difficultyConfig } from "@/lib/game/difficulty";
import { sealByLevel, sealRenownMultiplier, sealRoman } from "@/lib/game/seals";
import {
  unlockedProducts,
  unlockedResources,
  unlockedWorkerTypes,
} from "@/lib/game/pools";
import type { ConvoyVenture } from "@/lib/useConvoy";
import { cn } from "@/lib/utils";
import { useLocale, tn, localeName } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { itemColorResolver } from "@/lib/useColorPreference";
import { Term } from "../Term";
import { SealTooltipContent } from "../SealPicker";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { priceAwareTermContent } from "./PriceTooltips";
import { GameLogPanel } from "./GameLogPanel";
import { TradeLineBadge } from "./TradeLineBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ItemIcon } from "../shared";

/**
 * The captain's own rail.
 *
 * This used to be five sections stacked in a single narrow column (Captain's
 * Log, Vessel Status, Cargo Hold, Outstanding Loans, Round End Obligations)
 * with the ledger dropped underneath all of it. In a rail roughly 260px wide
 * that is unavoidably a long vertical scroll, and the ledger, which a captain
 * consults constantly, sat furthest from the eye.
 *
 * So the handful of numbers that are checked every few seconds (round, waters,
 * funds, reputation, and what is owed at round end) are pinned at the top and
 * never scroll, and everything else is a tab. Each tab is short enough to read
 * without scrolling in the common case and scrolls inside its own box when it
 * is not, so the page itself never grows. The ledger becomes a peer tab rather
 * than a footnote below the fold.
 *
 * The pinned "Due" figure carries the safe/short tone, because that is the one
 * number that decides whether a captain is about to go bankrupt, and it should
 * be readable without opening anything.
 */
export function GameStatusPanel({
  game,
  logs,
  onRepayLoan,
  convoy,
  myUserId,
  colorFor,
}: {
  game: GameState;
  logs: LogLine[];
  onRepayLoan?: (debtId: string) => void;
  // [MANIFEST 04: Convoy Ventures] Optional so any other caller of this
  // panel (there is currently only one, GameRoom.tsx) keeps compiling
  // unchanged if it doesn't wire the board through.
  convoy?: {
    ventures: ConvoyVenture[];
    // [MANIFEST 04 fix] True once this room has already used its one
    // Convoy Venture chance for the current voyage; posting is disabled
    // until a fresh voyage, since a second fill is never allowed.
    locked: boolean;
    error: string | null;
    clearError: () => void;
    post: (targetGold: number, deadlineRound: number) => void;
    contribute: (ventureId: string, amount: number) => void;
  };
  myUserId?: string;
  // [MANIFEST 16: Colorblind Safe Palette] Optional, like convoy above, so
  // a caller that hasn't wired in useColorPreference yet still compiles
  // unchanged; falls back to the plain COLORS lookup this panel always
  // used before the palette became player selectable.
  colorFor?: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
  const resolveColor = itemColorResolver(colorFor);
  const discount = game.shipLevel * 5;
  const showObligations = ![0, 5, "endgame", "bankruptcy"].includes(game.phase);

  // Summed across the whole unlocked roster, not the three founding types.
  // Hardcoding those three meant a captain who hired a charter artisan was
  // shown a wages figure that omitted them, understating the round end bill
  // and therefore the bankruptcy risk this panel exists to warn about.
  // [HORIZON 01] Pass the whole voyage key, not just the difficulty: a
  // Horizon Voyage opens its pools on its own leg schedule, so the rail has
  // to list the same goods and artisans the boards actually offer.
  const roster = unlockedWorkerTypes(game, game.currentRound).map((w) => {
    const list = game.workers[w.id] ?? [];
    return { ...w, list, due: list.length * getHireCost(game, w.id) };
  });
  const pendWages = roster.reduce((sum, r) => sum + r.due, 0);
  // [HORIZON 04] The Lacquered Hull curio lowers what the round actually
  // charges; the pinned Due figure has to follow it or it would overstate
  // the bill every round.
  const pendMaint = maintenanceDue(game);
  const pendTotal = pendWages + pendMaint;
  const safe = game.money >= pendTotal;
  const nW = roster.reduce((sum, r) => sum + r.list.length, 0);
  const cfg = difficultyConfig(game.difficulty);
  // [HORIZON 01] A solo voyage has no harbor to lend to or borrow from, so
  // the loan book and the Convoy board are not merely empty, they are not
  // part of the voyage at all.
  const hasLoans =
    !game.solo && (game.debts.length > 0 || game.loansGiven.length > 0);
  const duesAlert = (showObligations && !safe) || hasLoans;

  // [HORIZON 03] The next Imperial Assessment, every adjustment already
  // applied: the figure here is the figure the assessor will hold the
  // captain to, since both read scaledDemand.
  const upcoming = game.mode === "horizon" ? nextAssessment(game) : undefined;
  const upcomingDemand = upcoming ? scaledDemand(game, upcoming) : undefined;
  const upcomingEdict = upcoming ? edictById(upcoming.edict) : undefined;
  const watch = game.burdens.includes("under_watch")
    ? burdenById("under_watch")
    : undefined;
  // [HORIZON 05] Every line's piece count, computed once for the ship tab.
  const lines = game.mode === "horizon" ? lineCounts(game) : null;
  const activeBoon = game.activeBoonId
    ? BOONS.find((b) => b.id === game.activeBoonId)
    : undefined;
  const [raidStart, raidLate] = cfg.pirateChance;
  const pct = (n: number) => `${Math.round(n * 100)}%`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Pinned: never scrolls, so the numbers a captain checks constantly
          are always in the same place. */}
      <div className="shrink-0">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-muted-foreground">
            {locale === "zh" ? (
              <>
                🌊 第{" "}
                <b className="text-foreground">
                  {game.currentRound}/{game.maxRounds}
                </b>{" "}
                回合
              </>
            ) : (
              <>
                🌊 {uiString("round", locale)}{" "}
                <b className="text-foreground">
                  {game.currentRound}/{game.maxRounds}
                </b>
              </>
            )}
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="cursor-help truncate text-foreground/80">
                {cfg.icon} {tn(cfg, "name", locale)}
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <div className="space-y-0.5">
                <div className="font-semibold">
                  {cfg.icon} {tn(cfg, "name", locale)}
                </div>
                <div className="opacity-85">{tn(cfg, "tagline", locale)}</div>
                <div className="text-[11px] opacity-75">
                  {locale === "zh"
                    ? `${cfg.rounds} 回合 · 基础袭扰概率 ${raidLate !== undefined && raidLate !== raidStart ? `${pct(raidStart)} 至 ${pct(raidLate)}` : pct(raidStart)}`
                    : `${cfg.rounds} rounds · Base raid odds ${raidLate !== undefined && raidLate !== raidStart ? `${pct(raidStart)} to ${pct(raidLate)}` : pct(raidStart)}`}
                </div>
              </div>
            </TooltipContent>
          </Tooltip>
        </div>
        {game.mode === "horizon" && game.seal > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                data-seal-status
                className="mb-1.5 flex cursor-help items-center justify-between gap-2 rounded-md border border-amber-500/25 bg-amber-500/[0.06] px-2 py-1 text-[10px] leading-snug"
              >
                <span className="min-w-0 truncate font-semibold text-amber-700 dark:text-amber-300">
                  🪙 {uiString("seal", locale)} {sealRoman(game.seal)} ·{" "}
                  {(() => {
                    const s = sealByLevel(game.seal);
                    return s ? tn(s, "name", locale) : uiString("seal", locale);
                  })()}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  {uiString("renown", locale)} ×
                  {sealRenownMultiplier(game.seal).toFixed(1)}
                </span>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <SealTooltipContent seal={game.seal} />
            </TooltipContent>
          </Tooltip>
        )}
        <div className="grid grid-cols-3 gap-1.5">
          <Stat
            label={uiString("gold", locale)}
            value={`${game.money}`}
            className="text-emerald-600 dark:text-emerald-400"
          />
          <Stat
            label={uiString("reputation", locale)}
            value={`${game.score}`}
            className="text-amber-600 dark:text-amber-400"
          />
          {showObligations ? (
            <Stat
              label={locale === "zh" ? "应付" : "Due"}
              value={`${pendTotal}`}
              className={cn(
                safe
                  ? "text-foreground/80"
                  : "text-rose-600 dark:text-rose-400",
              )}
            />
          ) : (
            <Stat
              label={uiString("ship_tab", locale)}
              value={
                locale === "zh" ? `${game.shipLevel}级` : `Lv ${game.shipLevel}`
              }
              className="text-teal-600 dark:text-teal-400"
            />
          )}
        </div>
        {upcoming && upcomingDemand && (
          <div className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-2.5 py-1.5 text-[10.5px] leading-snug">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-amber-700 dark:text-amber-300">
                ⚖️{" "}
                {upcoming.round === game.currentRound
                  ? locale === "zh"
                    ? "本回合朝廷考核"
                    : "Assessment due now"
                  : locale === "zh"
                    ? `第${upcoming.round}回合朝廷考核`
                    : `Assessment in Round ${upcoming.round}`}
              </span>
              <span className="shrink-0 text-muted-foreground">
                {locale === "zh"
                  ? `第 ${upcoming.leg} 航段`
                  : `${uiString("leg", locale)} ${upcoming.leg}`}
              </span>
            </div>
            <div className="mt-0.5 text-foreground/85">
              {describeDemand(upcomingDemand, locale)}
            </div>
            {arrearsDue(game) > 0 && (
              <div className="mt-0.5 text-rose-700 dark:text-rose-300">
                {describeArrears(arrearsDue(game), locale)}
              </div>
            )}
            {upcomingEdict && (
              <div className="mt-0.5 text-muted-foreground">
                {upcomingEdict.icon}{" "}
                <Term term={upcomingEdict.name}>
                  {tn(upcomingEdict, "name", locale)}
                </Term>
                : {tn(upcomingEdict, "desc", locale)}
              </div>
            )}
          </div>
        )}
        {watch && (
          <div className="mt-1.5 rounded-md bg-amber-500/10 px-2 py-1 text-[10px] text-amber-700 dark:text-amber-300">
            {watch.icon}{" "}
            <Term term={watch.name}>{tn(watch, "name", locale)}</Term>:{" "}
            {tn(watch, "desc", locale)}
          </div>
        )}
      </div>

      <Tabs
        defaultValue="hold"
        className="mt-2.5 flex min-h-0 flex-1 flex-col gap-2"
      >
        <TabsList className="grid w-full shrink-0 grid-cols-4">
          <TabsTrigger value="hold" className="text-[11px]">
            {uiString("cargo_tab", locale)}
          </TabsTrigger>
          <TabsTrigger value="ship" className="text-[11px]">
            {uiString("ship_tab", locale)}
          </TabsTrigger>
          <TabsTrigger value="dues" className="text-[11px]">
            {locale === "zh" ? "费用" : "Dues"}
            {duesAlert && (
              <span
                className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-rose-500"
                aria-label={locale === "zh" ? "需要注意" : "attention needed"}
              />
            )}
          </TabsTrigger>
          <TabsTrigger value="log" className="text-[11px]">
            {uiString("log_tab", locale)}
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="hold"
          className="pm-scroll min-h-0 flex-1 overflow-y-auto"
        >
          <div className="text-[10px] font-semibold tracking-wide text-muted-foreground/80 mb-0.5">
            {uiString("raw_materials", locale)}
          </div>
          {unlockedResources(game, game.currentRound).map((r) => (
            <InvItem
              key={r}
              icon={<ItemIcon item={r} className="h-3.5 w-3.5" />}
              name={localeName(r, ITEM_NAMES_ZH, locale)}
              term={r}
              color={resolveColor(r)}
              count={game.inventory[r] || 0}
              priceContent={priceAwareTermContent(game, r, locale)}
            />
          ))}
          <div className="text-[10px] font-semibold tracking-wide text-muted-foreground/80 mt-2 mb-0.5">
            {uiString("finished_goods", locale)}
          </div>
          {unlockedProducts(game, game.currentRound).map((r) => (
            <InvItem
              key={r}
              icon={<ItemIcon item={r} className="h-3.5 w-3.5" />}
              name={localeName(r, ITEM_NAMES_ZH, locale)}
              term={r}
              color={resolveColor(r)}
              count={game.inventory[r] || 0}
              priceContent={priceAwareTermContent(game, r, locale)}
            />
          ))}
          {nW > 0 ? (
            <>
              <div className="text-[10px] font-semibold tracking-wide text-muted-foreground/80 mt-2 mb-0.5">
                {uiString("artisans", locale)}
              </div>
              {/* Each row reports how many are trained. A skilled artisan
                  produces two items per round instead of one (see
                  processProduction), which was invisible everywhere before. */}
              {roster
                .filter((r) => r.list.length > 0)
                .map((r) => (
                  <InvItem
                    key={r.id}
                    icon={r.icon}
                    name={tn(r, "plural", locale)}
                    term={r.label}
                    count={r.list.length}
                    skilled={r.list.filter((x) => x.isSkilled).length}
                    muted
                  />
                ))}
            </>
          ) : null}
        </TabsContent>

        <TabsContent
          value="ship"
          className="pm-scroll min-h-0 flex-1 overflow-y-auto"
        >
          {/* [HORIZON 07] Who this captain is, and the one rule the voyage
              is under because of it. */}
          {game.mode === "horizon" &&
            game.origin &&
            (() => {
              const origin = originById(game.origin);
              return (
                <Row
                  label={
                    <Term term="Captain Origin">
                      {uiString("origin", locale)}
                    </Term>
                  }
                >
                  <span data-origin={game.origin}>
                    {origin.icon}{" "}
                    <Term term={origin.name}>{tn(origin, "name", locale)}</Term>
                  </span>
                </Row>
              );
            })()}
          {activeBoon && (
            <div className="py-0.5">
              <Row
                label={
                  <Term term="Boon">
                    {locale === "zh" ? "当回合福缘" : "Active Boon"}
                  </Term>
                }
              >
                <span className="font-medium">
                  {activeBoon.icon}{" "}
                  <Term term={activeBoon.name}>
                    {tn(activeBoon, "name", locale)}
                  </Term>
                </span>
              </Row>
              <div className="pl-1 text-[10px] text-muted-foreground">
                {tn(activeBoon, "desc", locale)}
              </div>
            </div>
          )}
          <Row
            label={
              <Term term="Ship Level">{uiString("ship_level", locale)}</Term>
            }
          >
            <b>
              {locale === "zh"
                ? `${game.shipLevel}级`
                : `Level ${game.shipLevel}`}
            </b>
          </Row>
          <Row
            label={
              <Term term="Freight">{locale === "zh" ? "运费" : "Freight"}</Term>
            }
          >
            <span className="text-[10px] text-muted-foreground">
              {locale === "zh"
                ? `取 ${minFreight(game)} 与 n×2 − ${discount} 中较大者`
                : `max(${minFreight(game)}, n×2 − ${discount})`}
            </span>
          </Row>
          <Row label={uiString("equipped_modules", locale)}>
            <b>
              {game.equippedModules.length}/{game.shipLevel}
            </b>
          </Row>
          {game.equippedModules.length === 0 ? (
            <p className="pt-1 text-[10px] text-muted-foreground/80">
              {uiString("no_modules", locale)}
            </p>
          ) : (
            game.equippedModules.map((m) => (
              <div key={m.id} className="py-0.5 text-[11px]">
                <span className="mr-1">{m.icon}</span>
                <span className="text-foreground/90">
                  <Term term={m.name}>{tn(m, "name", locale)}</Term>
                </span>
                <div className="pl-5 text-[10px] text-muted-foreground">
                  {tn(m, "desc", locale)}
                </div>
              </div>
            ))
          )}
          {/* [HORIZON 04] The curio shelf sits directly under the modules:
              both are permanent fittings the captain sails with, and a spent
              curio stays visible so its loss is never a mystery. */}
          {game.mode === "horizon" && (
            <>
              {/* [HORIZON 05] The captain's Trade Lines: one row per line,
                  lit at two pieces and again at three, with the bonus each
                  threshold is actually applying named underneath. */}
              <Row
                label={
                  <Term term="Trade Line">
                    {uiString("trade_line", locale)}
                  </Term>
                }
              >
                <b>
                  {lines
                    ? TRADE_LINES.filter(
                        (l) =>
                          (lines[l.id] ?? 0) >=
                          lineThresholds(game, l.id).first,
                      ).length
                    : 0}
                  /7 {locale === "zh" ? "已点亮" : "lit"}
                </b>
              </Row>
              <div className="pt-1">
                {TRADE_LINES.map((l) => {
                  const n = lines?.[l.id] ?? 0;
                  const need = lineThresholds(game, l.id);
                  return (
                    <div
                      key={l.id}
                      className={cn(
                        "py-0.5 text-[11px]",
                        n < need.first && "opacity-60",
                      )}
                    >
                      <TradeLineBadge game={game} line={l.id} />
                      {n >= need.first && (
                        <div className="pl-1 text-[10px] text-muted-foreground">
                          {tn(l, "light", locale)}
                        </div>
                      )}
                      {n >= need.capstone && (
                        <div className="pl-1 text-[10px] text-muted-foreground">
                          {locale === "zh" ? "封顶" : "Capstone"}:{" "}
                          {tn(l, "capstone", locale)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <Row
                label={
                  <Term term="Jade Curios">
                    {uiString("jade_curios_held", locale)}
                  </Term>
                }
              >
                <b>{game.curios.length}</b>
              </Row>
              {game.curios.length === 0 ? (
                <p className="pt-1 text-[10px] text-muted-foreground/80">
                  {uiString("no_curios", locale)}
                </p>
              ) : (
                game.curios.map((id) => {
                  const c = curioById(id);
                  if (!c) return null;
                  const spent = game.curiosSpent.includes(id);
                  return (
                    <div
                      key={id}
                      className={cn(
                        "py-0.5 text-[11px]",
                        spent && "opacity-50",
                      )}
                    >
                      <span className="mr-1">{c.icon}</span>
                      <span className="text-foreground/90">
                        <Term term={c.name}>{tn(c, "name", locale)}</Term>
                      </span>
                      {spent && (
                        <span className="ml-1 text-[9px] uppercase tracking-wide text-muted-foreground">
                          {locale === "zh" ? "已消耗" : "spent"}
                        </span>
                      )}
                      <div className="pl-5 text-[10px] text-muted-foreground">
                        {tn(c, "desc", locale)}
                      </div>
                    </div>
                  );
                })
              )}
              {/* [HORIZON 06] Burdens are the other side of the ledger: a
                  Tiding's price or a failed Assessment's weight, listed
                  beside the curios until something lifts it. */}
              {game.burdens.length > 0 && (
                <>
                  <Row
                    label={
                      <Term term="Burden">{uiString("burden", locale)}</Term>
                    }
                  >
                    <b>{game.burdens.length}</b>
                  </Row>
                  {game.burdens.map((id) => {
                    const b = burdenById(id);
                    if (!b) return null;
                    return (
                      <div key={id} className="py-0.5 text-[11px]">
                        <span className="mr-1">{b.icon}</span>
                        <span className="text-foreground/90">
                          <Term term={b.name}>{tn(b, "name", locale)}</Term>
                        </span>
                        <div className="pl-5 text-[10px] text-muted-foreground">
                          {tn(b, "desc", locale)}
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent
          value="dues"
          className="pm-scroll min-h-0 flex-1 overflow-y-auto"
        >
          {showObligations ? (
            <>
              <Row
                label={
                  <Term term="Maintenance">
                    🔧 {uiString("maintenance", locale)}
                  </Term>
                }
              >
                <b>
                  {pendMaint} {uiString("gold", locale)}
                </b>
              </Row>
              <Row
                label={
                  <Term term="Wages">
                    👥 {uiString("wages", locale)}
                    {nW > 0
                      ? locale === "zh"
                        ? `（${nW} 名匠人）`
                        : ` (${nW} ${nW === 1 ? "Artisan" : "Artisans"})`
                      : ""}
                  </Term>
                }
              >
                <b>
                  {nW > 0 ? `${pendWages} ${uiString("gold", locale)}` : "…"}
                </b>
              </Row>
              {roster
                .filter((r) => r.due > 0)
                .map((r) => (
                  <SubRow
                    key={r.id}
                    label={`↳ ${r.list.length}× ${tn(r, "label", locale)}`}
                    value={`${r.due} ${uiString("gold", locale)}`}
                  />
                ))}
              <div
                className={cn(
                  "mt-1 flex items-center justify-between border-t pt-2",
                  safe ? "border-teal-500/20" : "border-rose-500/30",
                )}
              >
                <span className="text-xs font-semibold">
                  💸 {locale === "zh" ? "应付合计" : "Total Due"}
                </span>
                <span
                  className={cn(
                    "font-bold",
                    safe
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400",
                  )}
                >
                  {pendTotal} {uiString("gold", locale)}
                </span>
              </div>
              {safe ? (
                <div className="mt-1.5 text-center text-[10px] text-emerald-600 dark:text-emerald-400">
                  {locale === "zh"
                    ? "✅ 资金充足"
                    : "✅ Funds sufficient for round end"}
                </div>
              ) : (
                <div className="mt-1.5 rounded-md bg-rose-500/15 py-1 text-center text-[10px] text-rose-600 dark:text-rose-300">
                  {locale === "zh"
                    ? "🚨 警告：资金可能不足！"
                    : "🚨 Risk: Funds may fall short at round end!"}
                </div>
              )}
            </>
          ) : (
            <p className="py-2 text-[11px] text-muted-foreground/80">
              {locale === "zh"
                ? "航程启航前无需缴费。"
                : "Nothing is owed until the voyage is under way."}
            </p>
          )}

          {hasLoans && (
            <div className="mt-3 border-t border-black/5 pt-2 dark:border-white/10">
              <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted-foreground/80">
                {locale === "zh" ? "未偿借款" : "Outstanding Loans"}
              </div>
              {game.debts.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-1.5 py-0.5"
                >
                  <span className="text-[12px] text-muted-foreground">
                    {locale === "zh" ? "欠" : "You owe"}{" "}
                    <b className="text-foreground/90">{d.counterpartyName}</b>
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-[12px] font-bold text-rose-600 dark:text-rose-400">
                      {d.amount} {uiString("gold", locale)}
                    </span>
                    {onRepayLoan && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 rounded px-2 text-[10px]"
                        disabled={game.money < d.amount}
                        onClick={() => onRepayLoan(d.id)}
                      >
                        {locale === "zh" ? "偿还" : "Repay"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {game.loansGiven.map((l) => (
                <Row
                  key={l.id}
                  label={
                    <span>
                      {locale === "zh" ? "应收" : "Owed by"}{" "}
                      <b>{l.counterpartyName}</b>
                    </span>
                  }
                >
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {l.amount} {uiString("gold", locale)}
                  </span>
                </Row>
              ))}
              <p className="pt-1 text-[10px] text-muted-foreground/80">
                {locale === "zh"
                  ? `未偿借款将在第${game.maxRounds}回合结束时自动清算。`
                  : `Unpaid loans settle automatically at the end of Round ${game.maxRounds}.`}
              </p>
            </div>
          )}

          {!game.solo && convoy && myUserId && (
            <ConvoyVenturesSection
              game={game}
              convoy={convoy}
              myUserId={myUserId}
            />
          )}
        </TabsContent>

        <TabsContent value="log" className="min-h-0 flex-1">
          <GameLogPanel logs={logs} embedded />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="rounded-lg bg-black/[0.03] px-2 py-1.5 text-center dark:bg-white/[0.05]">
      <div className={cn("text-[15px] font-bold leading-tight", className)}>
        {value}
      </div>
      <div className="text-[9px] text-muted-foreground">{label}</div>
    </div>
  );
}

function Row({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-0.5 text-[12px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground/90">{children}</span>
    </div>
  );
}

function SubRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-0.5 pl-3 text-[10px] text-muted-foreground">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

// [MANIFEST 04: Convoy Ventures] Lives in the Dues tab, right beside
// Outstanding Loans, since both are peer to peer Gold commitments a captain
// is tracking against the rest of the harbor. Deliberately compact: a two
// field post form, then one card per open venture with its own progress bar
// and a one field contribute control, matching the density the rest of this
// tab already keeps to.
function ConvoyVenturesSection({
  game,
  convoy,
  myUserId,
}: {
  game: GameState;
  convoy: {
    ventures: ConvoyVenture[];
    locked: boolean;
    error: string | null;
    clearError: () => void;
    post: (targetGold: number, deadlineRound: number) => void;
    contribute: (ventureId: string, amount: number) => void;
  };
  myUserId: string;
}) {
  const { locale } = useLocale();
  const [target, setTarget] = useState("");
  const [roundsAhead, setRoundsAhead] = useState(
    String(CONVOY_VENTURE_MIN_ROUNDS_AHEAD),
  );
  const [contributions, setContributions] = useState<Record<string, string>>(
    {},
  );

  // [MANIFEST 04 fix] Mirrors the server's own cap (see venture:post in
  // src/server/realtime.ts): the deadline can never land on, or past, this
  // voyage's actual final round, so whoever contributes always has at
  // least one full round left to spend whatever they're paid. Computed
  // client side purely so the form can't even offer an option the server
  // would reject; the server enforces this for real regardless.
  const maxRoundsAhead = Math.min(
    CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
    game.maxRounds - 1 - game.currentRound,
  );
  const tooLateToPost = maxRoundsAhead < CONVOY_VENTURE_MIN_ROUNDS_AHEAD;

  function submitPost() {
    const t = Math.floor(Number(target));
    const r = Math.floor(Number(roundsAhead));
    if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(r) || r <= 0) return;
    convoy.clearError();
    convoy.post(t, game.currentRound + r);
    if (
      t >= CONVOY_VENTURE_MIN_TARGET &&
      t <= CONVOY_VENTURE_MAX_TARGET &&
      r >= CONVOY_VENTURE_MIN_ROUNDS_AHEAD &&
      r <= maxRoundsAhead
    ) {
      setTarget("");
      setRoundsAhead(String(CONVOY_VENTURE_MIN_ROUNDS_AHEAD));
    }
  }

  function submitContribute(ventureId: string) {
    const raw = contributions[ventureId];
    const amount = Math.floor(Number(raw));
    if (!Number.isFinite(amount) || amount <= 0) return;
    convoy.clearError();
    convoy.contribute(ventureId, amount);
    setContributions((c) => ({ ...c, [ventureId]: "" }));
  }

  return (
    <div className="mt-3 border-t border-black/5 pt-2 dark:border-white/10">
      <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted-foreground/80">
        {locale === "zh" ? "同舟投资" : "Convoy Ventures"}
      </div>

      {convoy.error && (
        <div className="mb-1.5 flex items-center justify-between gap-2 rounded bg-rose-500/10 px-2 py-1 text-[10px] text-rose-600 dark:text-rose-300">
          <span>{localizeServerText(convoy.error, locale)}</span>
          <button
            type="button"
            onClick={convoy.clearError}
            aria-label={locale === "zh" ? "关闭提示" : "Dismiss error"}
            className="shrink-0 opacity-75 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {convoy.locked ? (
        // [MANIFEST 04 fix] This harbor's one Convoy Venture chance for
        // this voyage is already spent (a venture somewhere in this room
        // has already filled). Explaining why, rather than just hiding the
        // form, is what actually stops a captain from wondering why
        // posting silently does nothing.
        <p className="mb-2 rounded bg-black/[0.03] px-2 py-1.5 text-[10px] text-muted-foreground/80 dark:bg-white/[0.04]">
          {locale === "zh"
            ? "此港本航程的同舟投资机会已用尽，重新开始航程后方可再次发起。"
            : "This harbor has already used its one Convoy Venture for this voyage. It opens again on a fresh voyage or a restart."}
        </p>
      ) : tooLateToPost ? (
        // [MANIFEST 04 fix] Too close to the voyage's own final round for
        // any deadline to leave a full round free to spend the reward in.
        <p className="mb-2 rounded bg-black/[0.03] px-2 py-1.5 text-[10px] text-muted-foreground/80 dark:bg-white/[0.04]">
          {locale === "zh"
            ? "航程尾声已至，无法再发起同舟投资：没有剩余回合来使用收益。"
            : "Too late in this voyage to post a new Convoy Venture: there's no round left that would leave time to spend the reward."}
        </p>
      ) : (
        <>
          <div className="mb-2 flex items-end gap-1.5">
            <div className="flex-1">
              <label className="mb-0.5 block text-[9px] text-muted-foreground/80">
                {locale === "zh" ? "目标金额" : "Target Gold"}
              </label>
              <Input
                type="number"
                min={CONVOY_VENTURE_MIN_TARGET}
                max={CONVOY_VENTURE_MAX_TARGET}
                value={target}
                onChange={(e) => {
                  convoy.clearError();
                  setTarget(e.target.value);
                }}
                placeholder={`${CONVOY_VENTURE_MIN_TARGET}+`}
                className="h-7 text-[11px]"
              />
            </div>
            <div className="flex-1">
              <label className="mb-0.5 block text-[9px] text-muted-foreground/80">
                {locale === "zh" ? "填满期限" : "Rounds to fill"}
              </label>
              <Input
                type="number"
                min={CONVOY_VENTURE_MIN_ROUNDS_AHEAD}
                max={maxRoundsAhead}
                value={roundsAhead}
                onChange={(e) => setRoundsAhead(e.target.value)}
                className="h-7 text-[11px]"
              />
            </div>
            <Button
              size="sm"
              className="h-7 rounded px-2 text-[10px]"
              onClick={submitPost}
            >
              {locale === "zh" ? "发起" : "Post"}
            </Button>
          </div>

          {game.currentRound + Number(roundsAhead || 0) > 0 && (
            <p className="mb-2 text-[9px] text-muted-foreground/70">
              {locale === "zh"
                ? `须在第${game.currentRound + (Math.floor(Number(roundsAhead)) || 0)}回合前填满。若未达标，所有出资人仅获部分退还。此港每航程仅有一次同舟机会，务必慎重。`
                : `Fills by Round ${game.currentRound + (Math.floor(Number(roundsAhead)) || 0)}. Miss it and every contributor only gets back a partial refund. This harbor only gets one venture per voyage, so make it count.`}
            </p>
          )}
        </>
      )}

      {convoy.ventures.length === 0 ? (
        <p className="py-1 text-[11px] text-muted-foreground/80">
          {convoy.locked
            ? locale === "zh"
              ? "暂无同舟。本航程的机会已被使用。"
              : "No ventures open. This voyage's one chance has already been used."
            : locale === "zh"
              ? "暂无同舟。可自行发起，或等待其他船长。"
              : "No ventures open right now. Post one, or wait for another captain to."}
        </p>
      ) : (
        <div className="space-y-2">
          {convoy.ventures.map((v) => {
            const pct = Math.min(
              100,
              Math.round((v.total / v.targetGold) * 100),
            );
            const mine = v.contributions.find((c) => c.userId === myUserId);
            // [MANIFEST 04 fix] Mirrors the server's own per contributor cap
            // (see computeAcceptedContribution in src/lib/game/convoy.ts):
            // no single captain may ever hold more than
            // CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE of a venture's target, so
            // it can never fill from one captain's own Gold alone.
            const myShareCap = Math.ceil(
              v.targetGold * CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
            );
            const myRemainingShare = myShareCap - (mine?.amount ?? 0);
            const atMyShareCap = myRemainingShare <= 0;
            return (
              <div
                key={v.id}
                className="rounded-lg border border-black/5 bg-black/[0.02] p-2 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">
                    {v.posterId === myUserId
                      ? locale === "zh"
                        ? "你的同舟"
                        : "Your venture"
                      : v.posterName}
                  </span>
                  <span className="font-semibold">
                    {v.total} / {v.targetGold} {uiString("gold", locale)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-teal-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[9px] text-muted-foreground/80">
                  <span>
                    {locale === "zh"
                      ? `第${v.deadlineRound}回合截止`
                      : `By Round ${v.deadlineRound}`}
                  </span>
                  {mine && (
                    <span>
                      {locale === "zh"
                        ? `已投入 ${mine.amount} 金币`
                        : `You've backed ${mine.amount} Gold`}
                    </span>
                  )}
                </div>
                {atMyShareCap ? (
                  <p className="mt-1.5 text-[9px] text-muted-foreground/70">
                    {locale === "zh"
                      ? "你的出资已达单人上限，需要其他船长共同出资。"
                      : "You've backed this as much as any single captain can. It needs another captain to fund the rest."}
                  </p>
                ) : (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={1}
                      max={myRemainingShare}
                      value={contributions[v.id] ?? ""}
                      onChange={(e) =>
                        setContributions((c) => ({
                          ...c,
                          [v.id]: e.target.value,
                        }))
                      }
                      placeholder={locale === "zh" ? "金额" : "Gold"}
                      className="h-6 text-[10px]"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-6 shrink-0 rounded px-2 text-[10px]"
                      onClick={() => submitContribute(v.id)}
                    >
                      {locale === "zh" ? "出资" : "Back it"}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function InvItem({
  icon,
  name,
  term,
  color,
  count,
  muted,
  skilled,
  priceContent,
}: {
  icon: React.ReactNode;
  name: string;
  term?: string;
  color?: string;
  count: number;
  muted?: boolean;
  // Artisan rows only: how many of this type have been promoted. Rendered as
  // a star tally beside the head count rather than a second row, so the
  // hold stays scannable.
  skilled?: number;
  priceContent?: React.ReactNode;
}) {
  const { locale } = useLocale();
  return (
    <div
      data-item={name}
      data-count={count}
      className="flex items-center py-0.5 text-[11px]"
    >
      <span className="mr-1.5 inline-flex items-center text-[14px]">
        {icon}
      </span>
      <span className="flex-1" style={{ color: muted ? undefined : color }}>
        <Term term={term ?? name} content={priceContent}>
          {name}
        </Term>
      </span>
      {skilled !== undefined && skilled > 0 && (
        <span
          className="mr-1.5 text-[10px] text-amber-600 dark:text-amber-400"
          title={
            locale === "zh"
              ? `${count} 位中有 ${skilled} 位熟练：每回合各制作 2 件`
              : `${skilled} of ${count} trained: each produces 2 per round`
          }
        >
          ⭐{skilled}
        </span>
      )}
      <span
        className="min-w-[30px] text-right font-bold"
        style={{ color: muted ? undefined : color }}
      >
        {count}
      </span>
    </div>
  );
}

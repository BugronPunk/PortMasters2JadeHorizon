"use client";

import { Progress } from "@/components/ui/progress";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { BookOpen, Crown, Trophy, Ship, Star, Swords } from "lucide-react";
import {
  highestSealFor,
  renownProgress,
  renownTitleForLevel,
  sealsUnlockedFor,
  type CaptainLegacySummary,
} from "@/lib/game/legacy";
import { BROKERS_FAVOR_UNLOCK_LEVEL } from "@/lib/game/constants";
import { MAX_SEAL, sealRoman } from "@/lib/game/seals";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "@/lib/game/difficulty";
import { MERITS } from "@/lib/game/merits";
import { MeritIcon } from "./shared";
import { cn } from "@/lib/utils";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import type { RivalStanding } from "@/lib/game/rivalry";

// Shown both in the Lobby (a captain's standing account of who they are
// across every voyage they've ever sailed) and on the Endgame screen
// right after a voyage concludes (see GamePhasePanel.tsx), where it
// reflects the account *after* this voyage's Renown XP was applied.
export function CaptainLegacyCard({
  legacy,
  className,
  compact,
  onOpenAlmanac,
  rival,
}: {
  legacy: CaptainLegacySummary;
  className?: string;
  compact?: boolean;
  // [HORIZON 09] Shown where the card opens from the Lobby; the Endgame
  // screen's compact copy leaves it out.
  onOpenAlmanac?: () => void;
  // [MANIFEST 11: Captain's Rival] The viewer's head to head record with
  // this captain, only supplied while both are seated in the same harbor.
  rival?: RivalStanding | null;
}) {
  const { locale } = useLocale();
  const t = (k: string) => uiString(k, locale);
  const { level, xpIntoLevel, xpForNextLevel } = renownProgress(
    legacy.renownXP,
  );
  const title = renownTitleForLevel(level, locale);
  const pct =
    xpForNextLevel > 0
      ? Math.min(100, Math.round((xpIntoLevel / xpForNextLevel) * 100))
      : 100;
  const favorUnlocked = level >= BROKERS_FAVOR_UNLOCK_LEVEL;
  const favorLevelsToGo = BROKERS_FAVOR_UNLOCK_LEVEL - level;
  // Crowns and best score split by waters (classic and Horizon separately).
  const perTier = DIFFICULTY_ORDER.flatMap((key) => [
    {
      statKey: key,
      horizon: false,
      cfg: DIFFICULTIES[key],
      stats: legacy.statsByDifficulty?.[key],
    },
    {
      statKey: `horizon:${key}`,
      horizon: true,
      cfg: DIFFICULTIES[key],
      stats: legacy.statsByDifficulty?.[`horizon:${key}`],
    },
  ]).filter((t) => t.stats && (t.stats.crowns > 0 || t.stats.bestScore > 0));
  // [HORIZON 08] The seal ladder per tier. The highest completed seal and the
  // next one it opens, read from the Horizon records so a classic voyage on
  // the same tier never touches this row.
  const sealTiers = DIFFICULTY_ORDER.map((key) => ({
    key,
    cfg: DIFFICULTIES[key],
    done: highestSealFor(legacy.statsByDifficulty ?? {}, key),
    next: sealsUnlockedFor(legacy.statsByDifficulty ?? {}, key),
  }));

  return (
    <div
      className={cn(
        "pm-note rounded-2xl border border-amber-700/15 p-3.5",
        className,
      )}
    >
      <div className="mb-2.5 flex min-w-0 items-center gap-2.5">
        <div className="pm-grad-amber flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_6px_14px_-8px_oklch(0.45_0.11_60)]">
          <Star className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0">
          <div className="pm-serif text-[15px] leading-tight font-semibold pm-wrap">
            {t("renown")} {level} · {title}
          </div>
          <div className="mt-0.5 text-[10px] text-[oklch(0.42_0.04_210_/_0.9)] dark:text-muted-foreground">
            {legacy.renownXP}{" "}
            {locale === "zh" ? "名望经验总计" : "XP earned in total"}
          </div>
        </div>
      </div>
      <Progress value={pct} className="mb-1 h-1.5" />
      <div className="mb-1.5 text-[10px] text-[oklch(0.42_0.04_210_/_0.9)] dark:text-muted-foreground">
        {xpIntoLevel} / {xpForNextLevel}{" "}
        {locale === "zh"
          ? `名望经验，距 ${level + 1} 级`
          : `XP to Renown ${level + 1}`}
      </div>
      <div
        className={cn(
          "mb-2.5 text-[10px] leading-relaxed pm-wrap",
          favorUnlocked
            ? "font-semibold text-violet-700 dark:text-violet-300"
            : "text-[oklch(0.42_0.04_210_/_0.9)] dark:text-muted-foreground",
        )}
      >
        {favorUnlocked
          ? locale === "zh"
            ? "🤝 牙行恩惠已解锁"
            : "🤝 Broker's Favor unlocked"
          : locale === "zh"
            ? `🔒 牙行恩惠在名望 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级解锁（还差 ${favorLevelsToGo} 级）`
            : `🔒 Broker's Favor unlocks at Renown ${BROKERS_FAVOR_UNLOCK_LEVEL}, ${renownTitleForLevel(BROKERS_FAVOR_UNLOCK_LEVEL)} (${favorLevelsToGo} level${favorLevelsToGo === 1 ? "" : "s"} to go)`}
      </div>
      {rival && rival.meetings > 0 && (
        <div
          data-rival-line
          className="mb-2.5 flex items-start gap-1.5 rounded-xl border border-rose-500/20 bg-rose-500/[0.05] px-2.5 py-1.5 text-[10.5px] leading-snug text-rose-800 dark:text-rose-300 pm-wrap"
        >
          <Swords className="mt-0.5 h-3 w-3 shrink-0" />
          <span>
            <strong className="font-semibold">
              {locale === "zh" ? "船长宿敌" : "Captain's Rival"}
            </strong>
            {" · "}
            {locale === "zh"
              ? `同航 ${rival.meetings} 次：你领先 ${rival.myWins} 次，对方领先 ${rival.theirWins} 次${rival.ties > 0 ? `，平分 ${rival.ties} 次` : ""}。`
              : `${rival.meetings} voyage${rival.meetings === 1 ? "" : "s"} sailed together: you led ${rival.myWins}, they led ${rival.theirWins}${rival.ties > 0 ? `, tied ${rival.ties}` : ""}.`}
          </span>
        </div>
      )}
      <div className="mb-2.5 flex flex-wrap gap-1.5">
        {MERITS.map((m) => {
          const earned = legacy.meritIds.includes(m.id);
          return (
            <Tooltip key={m.id}>
              <TooltipTrigger asChild>
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 cursor-default items-center justify-center rounded-full border",
                    earned
                      ? "border-amber-600/35 bg-amber-500/[0.16]"
                      : "border-foreground/10 bg-card/50 opacity-35 grayscale",
                  )}
                >
                  <MeritIcon
                    id={m.id}
                    className={cn(
                      "h-3.5 w-3.5",
                      earned
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-muted-foreground",
                    )}
                  />
                </span>
              </TooltipTrigger>
              <TooltipContent>
                <div className="flex items-center gap-1.5 font-semibold">
                  <MeritIcon id={m.id} className="h-3.5 w-3.5" />{" "}
                  {tn(m, "name", locale)}
                </div>
                <div className="text-muted-foreground">
                  {tn(m, "desc", locale)}
                </div>
                {!earned && (
                  <div className="mt-1 text-muted-foreground">
                    {locale === "zh" ? "尚未获得" : "Not yet earned"}
                  </div>
                )}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      {!compact && (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-foreground/[0.06] bg-card/50 py-1.5">
              <div className="flex items-center justify-center gap-1 text-sm font-bold">
                <Ship className="h-3.5 w-3.5 text-primary" />{" "}
                {legacy.voyagesCompleted}
              </div>
              <div className="text-[9px] text-muted-foreground">
                {locale === "zh" ? "航程" : "Voyages"}
              </div>
            </div>
            <div className="rounded-xl border border-foreground/[0.06] bg-card/50 py-1.5">
              <div className="flex items-center justify-center gap-1 text-sm font-bold">
                <Crown className="h-3.5 w-3.5 text-amber-600" />{" "}
                {legacy.seaMasterCrowns}
              </div>
              <div className="text-[9px] text-muted-foreground">
                {locale === "zh" ? "海上霸主" : "Sea Master"}
              </div>
            </div>
            <div className="rounded-xl border border-foreground/[0.06] bg-card/50 py-1.5">
              <div className="flex items-center justify-center gap-1 text-sm font-bold">
                <Trophy className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />{" "}
                {legacy.bestScore}
              </div>
              <div className="text-[9px] text-muted-foreground">
                {locale === "zh" ? "最高声望" : "Best Rep."}
              </div>
            </div>
          </div>
          {perTier.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {perTier.map(({ statKey, horizon, cfg, stats }) => (
                <Tooltip key={statKey}>
                  <TooltipTrigger asChild>
                    <span className="inline-flex max-w-full cursor-default items-center gap-1 rounded-full border border-foreground/[0.06] bg-card/50 px-2 py-0.5 text-[10px] pm-wrap">
                      <span>{cfg.icon}</span>
                      <span className="text-muted-foreground">
                        {tn(cfg, "badge", locale)}
                        {horizon
                          ? locale === "zh"
                            ? " · 天涯"
                            : " · Horizon"
                          : ""}
                      </span>
                      {stats!.crowns > 0 && (
                        <span className="inline-flex items-center gap-0.5 font-semibold">
                          <Crown className="h-2.5 w-2.5 text-amber-500" />
                          {stats!.crowns}
                        </span>
                      )}
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {stats!.bestScore}
                      </span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    <div className="font-semibold">
                      {tn(cfg, "name", locale)}
                      {horizon
                        ? locale === "zh"
                          ? "（天涯海角）"
                          : " (Horizon)"
                        : ""}
                    </div>
                    <div className="text-muted-foreground">
                      {locale === "zh"
                        ? `${stats!.crowns} 次海上霸主 · 最高声望 ${stats!.bestScore}`
                        : `${stats!.crowns} Sea Master crown${stats!.crowns === 1 ? "" : "s"} · best Reputation ${stats!.bestScore}`}
                    </div>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          )}
          <div
            data-seal-ladder
            className="mt-2 rounded-xl border border-amber-600/20 bg-amber-500/[0.05] px-2.5 py-2"
          >
            <div className="text-[9px] font-semibold tracking-wide text-amber-800 uppercase dark:text-amber-300">
              {locale === "zh" ? "玉印" : "Jade Seals"}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {sealTiers.map(({ key, cfg, done, next }) => (
                <span key={key} className="text-[10px] pm-wrap">
                  <span className="text-muted-foreground">
                    {tn(cfg, "badge", locale)}
                  </span>{" "}
                  <span className="font-semibold">
                    {done > 0
                      ? locale === "zh"
                        ? `玉印 ${sealRoman(done)} 通关`
                        : `Seal ${sealRoman(done)} cleared`
                      : locale === "zh"
                        ? "未通关"
                        : "No seal cleared"}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    ·{" "}
                    {done >= MAX_SEAL
                      ? locale === "zh"
                        ? "全印通关"
                        : "All seals cleared"
                      : locale === "zh"
                        ? `玉印 ${sealRoman(next)} 可选`
                        : `Seal ${sealRoman(next)} open`}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </>
      )}
      {onOpenAlmanac && (
        <button
          type="button"
          onClick={onOpenAlmanac}
          className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-teal-600/25 bg-teal-500/[0.08] px-3 py-2 text-[12px] font-semibold text-teal-800 transition-colors hover:bg-teal-500/[0.14] dark:text-teal-300"
        >
          <BookOpen className="h-3.5 w-3.5" />
          {t("view_almanac")}
        </button>
      )}
    </div>
  );
}

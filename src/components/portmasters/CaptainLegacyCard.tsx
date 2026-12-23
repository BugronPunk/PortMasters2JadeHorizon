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
import { Button } from "@/components/ui/button";
import { Grid, MeritIcon, Notice, StatTile } from "./shared";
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
  const zh = locale === "zh";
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
        "pm-note flex min-w-0 flex-col gap-2.5 rounded-2xl p-3.5",
        className,
      )}
    >
      <div className="grid gap-1.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="pm-grad-gold grid size-10 shrink-0 place-items-center rounded-xl text-[oklch(0.27_0.055_70)] shadow-[inset_0_1px_0_oklch(1_0_0/0.5)]">
            <Star aria-hidden className="size-[1.3rem]" />
          </span>
          <div className="min-w-0">
            <div className="pm-serif pm-wrap text-lg leading-tight font-semibold">
              {t("renown")} {level} · {title}
            </div>
            <div className="pm-num text-xs text-muted-foreground">
              {legacy.renownXP} {zh ? "名望经验总计" : "XP earned in total"}
            </div>
          </div>
        </div>
        <Progress
          value={pct}
          data-tone="gold"
          aria-label={zh ? "名望进度" : "Renown progress"}
        />
        <div className="pm-num text-xs text-muted-foreground">
          {xpIntoLevel} / {xpForNextLevel}{" "}
          {zh ? `名望经验，距 ${level + 1} 级` : `XP to Renown ${level + 1}`}
        </div>
      </div>
      <p
        className={cn(
          "pm-wrap text-xs",
          favorUnlocked ? "font-bold text-violet-ink" : "text-muted-foreground",
        )}
      >
        {favorUnlocked
          ? zh
            ? "🤝 牙行恩惠已解锁"
            : "🤝 Broker's Favor unlocked"
          : zh
            ? `🔒 牙行恩惠在名望 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级解锁（还差 ${favorLevelsToGo} 级）`
            : `🔒 Broker's Favor unlocks at Renown ${BROKERS_FAVOR_UNLOCK_LEVEL}, ${renownTitleForLevel(BROKERS_FAVOR_UNLOCK_LEVEL)} (${favorLevelsToGo} level${favorLevelsToGo === 1 ? "" : "s"} to go)`}
      </p>
      {rival && rival.meetings > 0 && (
        <Notice
          data-rival-line
          tone="amber"
          icon={<Swords />}
          title={zh ? "船长宿敌" : "Captain's Rival"}
          className="text-xs"
        >
          {zh
            ? `同航 ${rival.meetings} 次：你领先 ${rival.myWins} 次，对方领先 ${rival.theirWins} 次${rival.ties > 0 ? `，平分 ${rival.ties} 次` : ""}。`
            : `${rival.meetings} voyage${rival.meetings === 1 ? "" : "s"} sailed together: you led ${rival.myWins}, they led ${rival.theirWins}${rival.ties > 0 ? `, tied ${rival.ties}` : ""}.`}
        </Notice>
      )}
      <ul className="flex flex-wrap gap-1.5">
        {MERITS.map((m) => {
          const earned = legacy.meritIds.includes(m.id);
          return (
            <li key={m.id}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    role="img"
                    aria-label={`${tn(m, "name", locale)}${earned ? "" : zh ? "（尚未获得）" : " (not yet earned)"}`}
                    className={cn(
                      "grid size-9 place-items-center rounded-full border",
                      earned
                        ? "border-gold bg-gold/25 text-gold-ink"
                        : "border-dashed border-foreground/25 text-muted-foreground/60",
                    )}
                  >
                    <MeritIcon id={m.id} className="size-[1.1rem]" />
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  <div className="flex items-center gap-1.5 font-bold">
                    <MeritIcon id={m.id} className="size-[1.1em]" />{" "}
                    {tn(m, "name", locale)}
                  </div>
                  <div className="text-muted-foreground">
                    {tn(m, "desc", locale)}
                  </div>
                  {!earned && (
                    <div className="mt-1 text-muted-foreground">
                      {zh ? "尚未获得" : "Not yet earned"}
                    </div>
                  )}
                </TooltipContent>
              </Tooltip>
            </li>
          );
        })}
      </ul>
      {!compact && (
        <>
          <Grid min="5.5rem" className="gap-2">
            <StatTile
              tone="jade"
              icon={<Ship />}
              label={zh ? "航程" : "Voyages"}
              value={legacy.voyagesCompleted}
            />
            <StatTile
              tone="gold"
              icon={<Crown />}
              label={zh ? "海上霸主" : "Sea Master"}
              value={legacy.seaMasterCrowns}
            />
            <StatTile
              tone="teal"
              icon={<Trophy />}
              label={zh ? "最高声望" : "Best Rep."}
              value={legacy.bestScore}
            />
          </Grid>
          {perTier.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {perTier.map(({ statKey, horizon, cfg, stats }) => (
                <Tooltip key={statKey}>
                  <TooltipTrigger asChild>
                    <span className="pm-chip cursor-help bg-card">
                      <span aria-hidden>{cfg.icon}</span>
                      <span className="pm-chip-text">
                        {tn(cfg, "badge", locale)}
                        {horizon ? (zh ? " · 远洋" : " · Horizon") : ""}
                      </span>
                      {stats!.crowns > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-gold-ink">
                          <Crown aria-hidden />
                          {stats!.crowns}
                        </span>
                      )}
                      <span className="pm-num text-jade-ink">
                        {stats!.bestScore}
                      </span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    <div className="font-bold">
                      {tn(cfg, "name", locale)}
                      {horizon ? (zh ? "（远洋航程）" : " (Horizon)") : ""}
                    </div>
                    <div className="text-muted-foreground">
                      {zh
                        ? `${stats!.crowns} 次海上霸主 · 最高声望 ${stats!.bestScore}`
                        : `${stats!.crowns} Sea Master crown${stats!.crowns === 1 ? "" : "s"} · best Reputation ${stats!.bestScore}`}
                    </div>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          )}
          <div data-seal-ladder className="grid gap-1">
            <span className="pm-kicker" data-tone="gold">
              {zh ? "玉印" : "Jade Seals"}
            </span>
            {sealTiers.map(({ key, cfg, done, next }) => (
              <div key={key} className="pm-kv py-1 text-xs">
                <span>
                  {cfg.icon} {tn(cfg, "badge", locale)}
                </span>
                <span>
                  {done > 0
                    ? zh
                      ? `玉印 ${sealRoman(done)} 通关`
                      : `Seal ${sealRoman(done)} cleared`
                    : zh
                      ? "未通关"
                      : "No seal cleared"}{" "}
                  <span className="font-normal text-muted-foreground">
                    ·{" "}
                    {done >= MAX_SEAL
                      ? zh
                        ? "全印通关"
                        : "All seals cleared"
                      : zh
                        ? `玉印 ${sealRoman(next)} 可选`
                        : `Seal ${sealRoman(next)} open`}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      {onOpenAlmanac && (
        <Button variant="secondary" className="w-full" onClick={onOpenAlmanac}>
          <BookOpen />
          {t("view_almanac")}
        </Button>
      )}
    </div>
  );
}

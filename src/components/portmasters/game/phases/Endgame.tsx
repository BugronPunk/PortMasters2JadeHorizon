"use client";

import { Trophy, Coins, Crown, Skull } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BROKERS_FAVOR_UNLOCK_LEVEL } from "@/lib/game/constants";
import { merchantRatingForScore } from "@/lib/game/engine";
import { meritById } from "@/lib/game/merits";
import { sealByLevel, sealRenownMultiplier, sealRoman } from "@/lib/game/seals";
import type { GameState } from "@/lib/game/types";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import type { VoyageCompleteEvent } from "@/lib/realtime";
import { cn } from "@/lib/utils";
import { useLocale, tn } from "@/lib/i18n";
import { colon, uiString } from "@/lib/i18n/strings";
import { Avatar, MeritIcon } from "../../shared";
import { CaptainLegacyCard } from "../../CaptainLegacyCard";
import { SealTooltipContent } from "../../SealPicker";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DailyResultPanel } from "../DailyResultPanel";

export function Endgame({
  game,
  isHost,
  onRestart,
  voyageResult,
  myLegacy,
  myUserId,
}: {
  game: GameState;
  isHost: boolean;
  onRestart: () => void;
  voyageResult: VoyageCompleteEvent | null;
  myLegacy: CaptainLegacySummary | null;
  myUserId: string;
}) {
  const { locale } = useLocale();
  // Mirrors the same rank shown in the Captain's Ledger (see
  // merchantRatingForScore in engine.ts). [HORIZON 03] An impounded ship has
  // no rank at all, and a default is checked next since it is the one case a
  // plain score lookup cannot capture on its own.
  let rating: string;
  if (game.outcome === "impounded") {
    rating = `⛓️ ${uiString("impounded", locale)}`;
  } else if (game.defaultedDebt || game.outcome === "defaulted") {
    rating = `💥 ${uiString("defaulted", locale)}`;
  } else {
    const r = merchantRatingForScore(game.score);
    rating = `${r.icon} ${tn(r, "label", locale)}`;
  }
  const mine = voyageResult?.standings.find((s) => s.userId === myUserId);
  return (
    <div className="max-w-md mx-auto text-center py-4">
      <div className="text-2xl font-bold mb-4">
        {game.outcome === "impounded"
          ? `⛓️ ${uiString("impounded", locale)}`
          : `🎮 ${uiString("voyage_complete", locale)}`}
      </div>
      <div className="text-xl font-bold text-teal-700 dark:text-teal-300 my-3 flex items-center justify-center gap-2">
        <Trophy className="h-5 w-5" />
        {uiString("final_reputation", locale)}
        {colon(locale)}
        {game.score}
      </div>
      <div className="text-lg text-emerald-600 dark:text-emerald-400 my-2 flex items-center justify-center gap-2">
        <Coins className="h-5 w-5" />
        {uiString("final_gold", locale)}
        {colon(locale)}
        {game.money}
      </div>
      <div className="text-lg text-amber-600 dark:text-amber-400 my-4">
        📈 {uiString("rating", locale)}
        {colon(locale)}
        {rating}
      </div>
      {game.mode === "horizon" && game.seal > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <div
              data-seal-endgame
              className="mx-auto mb-4 max-w-sm cursor-help rounded-xl border border-amber-600/25 bg-amber-500/[0.06] px-3 py-2 text-[12px] leading-snug"
            >
              🪙 {uiString("seal", locale)} {sealRoman(game.seal)} ·{" "}
              {(() => {
                const s = sealByLevel(game.seal);
                return s ? tn(s, "name", locale) : uiString("seal", locale);
              })()}{" "}
              · {uiString("renown", locale)} ×
              {sealRenownMultiplier(game.seal).toFixed(1)}
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <SealTooltipContent seal={game.seal} />
          </TooltipContent>
        </Tooltip>
      )}

      {voyageResult ? (
        <div className="space-y-3 mb-5 text-left">
          {mine?.crowned && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-400/10 px-4 py-3 text-center">
              <div className="text-lg font-bold text-amber-600 dark:text-amber-300 flex items-center justify-center gap-2">
                <Crown className="h-5 w-5" />{" "}
                {uiString("become_sea_master", locale)}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {locale === "zh"
                  ? "本港航程中声望最高的船长。"
                  : "Highest Reputation in this harbor's voyage."}
              </div>
            </div>
          )}
          {mine?.brokersFavorUnlocked && (
            <div className="rounded-xl border-2 border-violet-400 bg-violet-400/10 px-4 py-3 text-center">
              <div className="text-lg font-bold text-violet-600 dark:text-violet-300 flex items-center justify-center gap-2">
                🤝{" "}
                {locale === "zh"
                  ? "牙行恩惠已解锁！"
                  : "Broker's Favor Unlocked!"}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {locale === "zh"
                  ? `名望已达到 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级。从下一段航程起，你可以在交易阶段调用一次牙行恩惠，召来一位确定的买家。`
                  : `Renown Level ${BROKERS_FAVOR_UNLOCK_LEVEL} reached. Starting next voyage, call one in during the Trade Transaction to summon a guaranteed buyer.`}
              </div>
            </div>
          )}
          {mine?.newMerits.map((meritId) => {
            const merit = meritById(meritId);
            if (!merit) return null;
            return (
              <div
                key={meritId}
                className="rounded-xl border-2 border-amber-400 bg-amber-400/10 px-4 py-3 text-center"
              >
                <div className="text-lg font-bold text-amber-600 dark:text-amber-300 flex items-center justify-center gap-2">
                  <MeritIcon id={merit.id} className="h-5 w-5" />{" "}
                  {locale === "zh"
                    ? `船长功绩：${tn(merit, "name", locale)}`
                    : `Captain's Merit: ${merit.name}`}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {tn(merit, "desc", locale)}
                </div>
              </div>
            );
          })}
          <div className="rounded-xl border border-black/5 dark:border-white/10 overflow-hidden">
            <div className="px-3 py-2 text-xs font-semibold bg-black/[0.03] dark:bg-white/[0.05]">
              🏁 {uiString("final_score", locale)}
            </div>
            <div className="divide-y divide-black/5 dark:divide-white/10">
              {voyageResult.standings.map((s, i) => (
                <div
                  key={s.userId}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2 text-sm",
                    s.userId === myUserId && "bg-teal-500/[0.06]",
                  )}
                >
                  <span className="text-xs text-muted-foreground w-4 shrink-0">
                    {i + 1}
                  </span>
                  <Avatar hue={s.avatarHue} name={s.displayName} size={22} />
                  <span className="flex-1 truncate font-medium">
                    {s.displayName}
                  </span>
                  {s.crowned && (
                    <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  )}
                  {s.bankrupt && (
                    <Skull className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                  )}
                  <span className="text-xs text-muted-foreground shrink-0">
                    {s.reputation} {locale === "zh" ? "声望" : "Rep."}
                  </span>
                </div>
              ))}
            </div>
          </div>
          {myLegacy && (
            <div>
              {mine && (
                <div className="text-xs text-center text-muted-foreground mb-1.5">
                  {locale === "zh"
                    ? `+${mine.xpGained} 名望经验`
                    : `+${mine.xpGained} Renown XP`}
                  {mine.houseRally && (
                    <span
                      data-house-rally-bonus
                      className="ml-1.5 rounded-md border border-amber-600/25 bg-amber-500/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                    >
                      {locale === "zh" ? "同源之盟 +10%" : "House Rally +10%"}
                    </span>
                  )}
                  {mine.ageRenownBonus !== undefined &&
                    mine.ageRenownBonus > 0 && (
                      <span
                        data-age-renown-bonus
                        className="ml-1.5 rounded-md border border-teal-600/25 bg-teal-500/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-300"
                      >
                        {locale === "zh"
                          ? `借贷时代 +${mine.ageRenownBonus}`
                          : `Age of the Lender +${mine.ageRenownBonus}`}
                      </span>
                    )}
                  {mine.leveledUp
                    ? locale === "zh"
                      ? " · 名望提升！"
                      : " · Renown level up!"
                    : ""}
                </div>
              )}
              <CaptainLegacyCard legacy={myLegacy} />
            </div>
          )}
        </div>
      ) : game.solo ? (
        <div className="text-sm text-muted-foreground mb-5">
          {locale === "zh"
            ? "⚓ 独航不评海上霸主。名望和功绩照常记录。"
            : "⚓ A solo voyage crowns no one. Your Renown and merits are recorded all the same."}
        </div>
      ) : (
        <div className="text-sm text-muted-foreground mb-5">
          {locale === "zh"
            ? "⏳ 等待港内其他船长完成航程后评选海上霸主..."
            : "⏳ Waiting on the rest of the harbor to finish their voyage before Sea Master is crowned..."}
        </div>
      )}

      {game.dailyKey && (
        <div className="mb-4">
          <DailyResultPanel />
        </div>
      )}

      {game.dailyKey ? (
        <p className="text-sm text-muted-foreground">
          {locale === "zh"
            ? "🗓️ 每日航程只有一次机会。明天再来挑战新航程。"
            : "🗓️ A Daily Voyage is one attempt. Come back tomorrow for a new one."}
        </p>
      ) : isHost ? (
        <Button
          className="pm-grad-primary text-white rounded-xl px-8"
          onClick={onRestart}
        >
          🔄 {uiString("restart", locale)}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">
          {locale === "zh"
            ? "等待房主重新开始航程..."
            : "Waiting for the host to restart the voyage..."}
        </p>
      )}
    </div>
  );
}

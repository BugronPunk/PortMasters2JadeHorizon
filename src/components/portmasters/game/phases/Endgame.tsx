"use client";

import { Crown, Lightbulb, Skull } from "lucide-react";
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
import { uiString } from "@/lib/i18n/strings";
import {
  Avatar,
  Grid,
  MeritIcon,
  Notice,
  Pill,
  StatTile,
  type Tone,
} from "../../shared";
import { CaptainLegacyCard } from "../../CaptainLegacyCard";
import { SealTooltipContent } from "../../SealPicker";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DailyResultPanel } from "../DailyResultPanel";
import { ActionBar, PhaseHeader } from "./PhaseShared";

export function Endgame({
  game,
  isHost,
  onRestart,
  onShowTips,
  voyageResult,
  myLegacy,
  myUserId,
}: {
  game: GameState;
  isHost: boolean;
  onRestart: () => void;
  onShowTips: () => void;
  voyageResult: VoyageCompleteEvent | null;
  myLegacy: CaptainLegacySummary | null;
  myUserId: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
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
  const impounded = game.outcome === "impounded";
  const mine = voyageResult?.standings.find((s) => s.userId === myUserId);
  const seal = game.seal > 0 ? sealByLevel(game.seal) : undefined;
  return (
    <div className="pm-phase">
      <PhaseHeader
        hero
        icon={impounded ? "⛓️" : "🎮"}
        tone={impounded ? "rose" : "gold"}
        title={
          impounded
            ? uiString("impounded", locale)
            : uiString("voyage_complete", locale)
        }
        hint={
          voyageResult
            ? undefined
            : game.solo
              ? zh
                ? "⚓ 独航不评海上霸主。名望和功绩照常记录。"
                : "⚓ A solo voyage crowns no one. Your Renown and merits are recorded all the same."
              : zh
                ? "⏳ 等待港内其他船长完成航程后评选海上霸主…"
                : "⏳ Waiting on the rest of the harbor to finish their voyage before Sea Master is crowned…"
        }
      />
      <div className="grid gap-4">
        <Grid min="9rem" className="gap-2" data-flow>
          <StatTile
            tone="jade"
            icon="🏆"
            label={uiString("final_reputation", locale)}
            value={game.score}
          />
          <StatTile
            tone="gold"
            icon="💰"
            label={uiString("final_gold", locale)}
            value={game.money}
          />
          <StatTile
            tone="violet"
            icon="📈"
            label={uiString("rating", locale)}
            value={rating}
          />
          {game.mode === "horizon" && seal && (
            <Tooltip>
              <TooltipTrigger asChild>
                <StatTile
                  data-seal-endgame
                  className="cursor-help"
                  tone="amber"
                  icon="🪙"
                  label={`${uiString("seal", locale)} ${sealRoman(game.seal)} · ${uiString("renown", locale)} ×${sealRenownMultiplier(game.seal).toFixed(1)}`}
                  value={tn(seal, "name", locale)}
                />
              </TooltipTrigger>
              <TooltipContent>
                <SealTooltipContent seal={game.seal} />
              </TooltipContent>
            </Tooltip>
          )}
        </Grid>

        {voyageResult && (
          <>
            {/* Everything this voyage earned, one banner each. */}
            {mine &&
              (mine.crowned ||
                mine.brokersFavorUnlocked ||
                mine.newMerits.length > 0) && (
                <Grid min="16rem">
                  {mine.crowned && (
                    <Award
                      tone="gold"
                      icon={<Crown />}
                      title={uiString("become_sea_master", locale)}
                    >
                      {zh
                        ? "本港航程中声望最高的船长。"
                        : "Highest Reputation in this harbor's voyage."}
                    </Award>
                  )}
                  {mine.brokersFavorUnlocked && (
                    <Award
                      tone="violet"
                      icon="🤝"
                      title={
                        zh ? "牙行恩惠已解锁！" : "Broker's Favor Unlocked!"
                      }
                    >
                      {zh
                        ? `名望已达到 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级。从下一段航程起，你可以在交易阶段调用一次牙行恩惠，召来一位确定的买家。`
                        : `Renown Level ${BROKERS_FAVOR_UNLOCK_LEVEL} reached. Starting next voyage, call one in during the Trade Transaction to summon a guaranteed buyer.`}
                    </Award>
                  )}
                  {mine.newMerits.map((meritId) => {
                    const merit = meritById(meritId);
                    if (!merit) return null;
                    return (
                      <Award
                        key={meritId}
                        tone="gold"
                        icon={<MeritIcon id={merit.id} />}
                        title={
                          zh
                            ? `船长功绩：${tn(merit, "name", locale)}`
                            : `Captain's Merit: ${merit.name}`
                        }
                      >
                        {tn(merit, "desc", locale)}
                      </Award>
                    );
                  })}
                </Grid>
              )}

            <Grid min="18rem" className="items-start">
              <section className="pm-card">
                <h3 className="text-base font-bold">
                  🏁 {uiString("final_score", locale)}
                </h3>
                <ol className="pm-inset divide-y divide-border overflow-hidden">
                  {voyageResult.standings.map((s, i) => (
                    <li
                      key={s.userId}
                      className={cn(
                        "flex min-w-0 items-center gap-2.5 px-2.5 py-2 text-sm",
                        s.userId === myUserId && "bg-jade/10",
                      )}
                    >
                      <span className="pm-num w-[1.4em] shrink-0 text-right text-xs font-bold text-muted-foreground">
                        {i + 1}
                      </span>
                      <Avatar
                        hue={s.avatarHue}
                        name={s.displayName}
                        size={28}
                      />
                      <span className="pm-wrap min-w-0 flex-1 leading-tight font-bold">
                        {s.displayName}
                      </span>
                      {s.crowned && (
                        <Crown
                          aria-label={uiString("become_sea_master", locale)}
                          className="size-[1.2em] shrink-0 text-gold"
                        />
                      )}
                      {s.bankrupt && (
                        <Skull
                          aria-label={uiString("bankrupt_title", locale)}
                          className="size-[1.2em] shrink-0 text-vermilion"
                        />
                      )}
                      <span className="pm-num shrink-0 text-xs text-muted-foreground">
                        {s.reputation} {zh ? "声望" : "Rep."}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
              {myLegacy && (
                <div className="grid gap-2">
                  {mine && (
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                      <span>
                        {zh
                          ? `+${mine.xpGained} 名望经验`
                          : `+${mine.xpGained} Renown XP`}
                      </span>
                      {mine.houseRally && (
                        <Pill tone="amber" data-house-rally-bonus>
                          {zh ? "同源之盟 +10%" : "House Rally +10%"}
                        </Pill>
                      )}
                      {mine.ageRenownBonus !== undefined &&
                        mine.ageRenownBonus > 0 && (
                          <Pill tone="teal" data-age-renown-bonus>
                            {zh
                              ? `借贷时代 +${mine.ageRenownBonus}`
                              : `Age of the Lender +${mine.ageRenownBonus}`}
                          </Pill>
                        )}
                      {mine.leveledUp && (
                        <Pill tone="gold" data-solid>
                          {zh ? "名望提升！" : "Renown level up!"}
                        </Pill>
                      )}
                    </div>
                  )}
                  <CaptainLegacyCard legacy={myLegacy} />
                </div>
              )}
            </Grid>
          </>
        )}

        {game.dailyKey && <DailyResultPanel />}
      </div>

      <ActionBar
        note={
          game.dailyKey
            ? zh
              ? "🗓️ 每日航程只有一次机会。明天再来挑战新航程。"
              : "🗓️ A Daily Voyage is one attempt. Come back tomorrow for a new one."
            : !isHost
              ? zh
                ? "等待房主重新开始航程…"
                : "Waiting for the host to restart the voyage…"
              : undefined
        }
      >
        <Button variant="secondary" className="mr-auto" onClick={onShowTips}>
          <Lightbulb /> {zh ? "交易策略建议" : "Trade Strategy Advice"}
        </Button>
        {!game.dailyKey && isHost && (
          <Button size="lg" onClick={onRestart}>
            🔄 {uiString("restart", locale)}
          </Button>
        )}
      </ActionBar>
    </div>
  );
}

function Award({
  tone,
  icon,
  title,
  children,
}: {
  tone: Tone;
  icon: React.ReactNode;
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Notice tone={tone} icon={icon} title={title}>
      <span className="text-sm text-muted-foreground">{children}</span>
    </Notice>
  );
}

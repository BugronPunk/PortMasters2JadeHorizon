"use client";

import { Crown, Skull } from "lucide-react";
import { BROKERS_FAVOR_UNLOCK_LEVEL } from "@/lib/game/constants";
import { merchantRatingForScore } from "@/lib/game/engine";
import { meritById } from "@/lib/game/merits";
import { sealByLevel, sealRenownMultiplier, sealRoman } from "@/lib/game/seals";
import type { GameState } from "@/lib/game/types";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import type { VoyageCompleteEvent } from "@/lib/realtime";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Avatar, Grid, MeritIcon, Notice, Pill, type Tone } from "../../shared";
import { CaptainLegacyCard } from "../../CaptainLegacyCard";
import { SealTooltipContent } from "../../SealPicker";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DailyResultPanel } from "../DailyResultPanel";
import {
  ActionBar,
  AdviceButton,
  FinalFigure,
  ForwardButton,
  PhaseHeader,
} from "./PhaseShared";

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
  // merchantRatingForScore in engine.ts). An impounded ship has
  // no rank at all, and a default is checked next since it is the one case a
  // plain score lookup cannot capture on its own.
  const rank = merchantRatingForScore(game.score);
  const rating =
    game.outcome === "impounded"
      ? { icon: "⛓️", name: uiString("impounded", locale) }
      : game.defaultedDebt || game.outcome === "defaulted"
        ? { icon: "💥", name: uiString("defaulted", locale) }
        : { icon: rank.icon, name: tn(rank, "label", locale) };
  const impounded = game.outcome === "impounded";
  const mine = voyageResult?.standings.find((s) => s.userId === myUserId);
  const seal = game.seal > 0 ? sealByLevel(game.seal) : undefined;
  return (
    <div className="pm-phase pm-ending">
      <PhaseHeader
        title={
          impounded
            ? uiString("impounded", locale)
            : uiString("voyage_complete", locale)
        }
        lead={
          voyageResult
            ? undefined
            : game.dailyKey
              ? uiString("daily_one_attempt", locale)
              : game.solo
                ? zh
                  ? "独航不评海上霸主。名望和功绩照常记录。"
                  : "A solo voyage crowns no one. Your Renown and merits are recorded all the same."
                : zh
                  ? "等待港内其他船长完成航程后评选海上霸主…"
                  : "Waiting on the rest of the harbor to finish their voyage before Sea Master is crowned…"
        }
      />
      <section className="pm-sheet pm-final" data-sea-block>
        <FinalFigure
          mark="reputation"
          label={uiString("final_reputation", locale)}
          value={game.score}
        />
        <FinalFigure
          mark="💰"
          label={uiString("final_gold", locale)}
          value={game.money}
        />
        <FinalFigure
          mark={rating.icon}
          label={uiString("rating", locale)}
          value={rating.name}
        />
        {game.mode === "horizon" && seal && (
          <Tooltip>
            <TooltipTrigger asChild>
              <FinalFigure
                data-seal-endgame
                className="cursor-help"
                mark="🪙"
                label={`${uiString("seal", locale)} ${sealRoman(game.seal)}, ${uiString("renown", locale)} ×${sealRenownMultiplier(game.seal).toFixed(1)}`}
                value={tn(seal, "name", locale)}
              />
            </TooltipTrigger>
            <TooltipContent>
              <SealTooltipContent seal={game.seal} />
            </TooltipContent>
          </Tooltip>
        )}
      </section>

      {/* Everything this voyage earned, one banner each. */}
      {mine &&
        (mine.crowned ||
          mine.brokersFavorUnlocked ||
          mine.newMerits.length > 0) && (
          <Grid min="17rem">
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
                title={zh ? "牙行恩惠已解锁！" : "Broker's Favor Unlocked!"}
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

      {voyageResult && (
        <Grid min="19rem" className="items-start">
          <section className="pm-sheet pm-standings">
            <h3 className="pm-serif">{uiString("final_score", locale)}</h3>
            <ol>
              {voyageResult.standings.map((s, i) => (
                <li key={s.userId} data-me={s.userId === myUserId || undefined}>
                  <span className="pm-num">{i + 1}</span>
                  <Avatar hue={s.avatarHue} name={s.displayName} size={40} />
                  <strong className="pm-wrap">{s.displayName}</strong>
                  {s.crowned && (
                    <Crown
                      aria-label={uiString("become_sea_master", locale)}
                      className="text-gold"
                    />
                  )}
                  {s.bankrupt && (
                    <Skull
                      aria-label={uiString("bankrupt_title", locale)}
                      className="text-vermilion"
                    />
                  )}
                  <span className="pm-num">
                    <b>{s.reputation}</b> {zh ? "声望" : "Rep."}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          {myLegacy && (
            <section className="pm-sheet pm-legacy">
              {mine && (
                <div className="flex flex-wrap items-center gap-1.5 font-bold">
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
            </section>
          )}
        </Grid>
      )}

      {game.dailyKey && <DailyResultPanel />}

      <ActionBar
        note={
          isHost
            ? undefined
            : zh
              ? "等待房主重新开始航程…"
              : "Waiting for the host to restart the voyage…"
        }
      >
        <AdviceButton onClick={onShowTips} />
        {!game.dailyKey && (
          <ForwardButton
            disabled={!isHost}
            next={zh ? "同一港口，新的航程" : "The same harbor, a new voyage"}
            onClick={onRestart}
          >
            {uiString("restart", locale)}
          </ForwardButton>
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

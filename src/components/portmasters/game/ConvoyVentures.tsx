"use client";

import { useState } from "react";
import {
  CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
  CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  CONVOY_VENTURE_MAX_TARGET,
  CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
  CONVOY_VENTURE_MIN_TARGET,
} from "@/lib/game/constants";
import type { GameState } from "@/lib/game/types";
import {
  computeAcceptedContribution,
  computeVentureDeadlineBounds,
} from "@/lib/game/convoy";
import type { ConvoyVenture } from "@/lib/useConvoy";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Grid } from "../shared";
import { BoardError } from "./phases/PhaseShared";

export type ConvoyBoard = {
  ventures: ConvoyVenture[];
  locked: boolean;
  error: string | null;
  clearError: () => void;
  post: (targetGold: number, deadlineRound: number) => void;
  contribute: (ventureId: string, amount: number) => void;
};

export function ConvoyVenturesSection({
  game,
  convoy,
  myUserId,
}: {
  game: GameState;
  convoy: ConvoyBoard;
  myUserId: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [target, setTarget] = useState("");
  const [roundsAhead, setRoundsAhead] = useState(
    String(CONVOY_VENTURE_MIN_ROUNDS_AHEAD),
  );
  const [contributions, setContributions] = useState<Record<string, string>>(
    {},
  );

  const sailing = game.phase !== 0 && !game.gameOver;
  const bounds = computeVentureDeadlineBounds(
    game.currentRound,
    game.maxRounds,
    CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
    CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  );
  const maxRoundsAhead = bounds ? bounds.maxRound - game.currentRound : 0;
  const gold = Number(target);
  const rounds = Number(roundsAhead);
  const deadline = game.currentRound + rounds;
  const validTarget =
    Number.isSafeInteger(gold) &&
    gold >= CONVOY_VENTURE_MIN_TARGET &&
    gold <= CONVOY_VENTURE_MAX_TARGET;
  const validRounds =
    Number.isSafeInteger(rounds) &&
    rounds >= CONVOY_VENTURE_MIN_ROUNDS_AHEAD &&
    rounds <= maxRoundsAhead;

  function submitPost() {
    if (!validTarget || !validRounds) return;
    convoy.clearError();
    convoy.post(gold, deadline);
    setTarget("");
    setRoundsAhead(String(CONVOY_VENTURE_MIN_ROUNDS_AHEAD));
  }

  function submitContribute(ventureId: string, amount: number) {
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > game.money)
      return;
    convoy.clearError();
    convoy.contribute(ventureId, amount);
    setContributions((c) => ({ ...c, [ventureId]: "" }));
  }

  return (
    <section className="grid gap-2">
      <h3 className="pm-serif pm-hold-title">
        {zh ? "同舟投资" : "Convoy Ventures"}
      </h3>

      {convoy.error && (
        <BoardError
          text={localizeServerText(convoy.error, locale)}
          onClear={convoy.clearError}
        />
      )}

      {!sailing ? (
        <p className="text-sm text-muted-foreground">
          {game.gameOver
            ? zh
              ? "只有仍在航行的船长才能发起投资或出资。"
              : "Only captains still sailing can post or contribute."
            : zh
              ? "启航后即可发起投资或出资。"
              : "You can post or contribute once the voyage starts."}
        </p>
      ) : convoy.locked ? (
        <p className="text-sm text-muted-foreground">
          {zh
            ? "此港本航程的同舟投资机会已用尽，重新开始航程后方可再次发起。"
            : "This harbor has already used its one Convoy Venture for this voyage. It opens again on a fresh voyage or a restart."}
        </p>
      ) : !bounds ? (
        <p className="text-sm text-muted-foreground">
          {zh
            ? "航程尾声已至，无法再发起同舟投资：没有剩余回合来使用收益。"
            : "Too late in this voyage to post a new Convoy Venture: there's no round left that would leave time to spend the reward."}
        </p>
      ) : (
        <div className="pm-inset grid gap-3 p-4">
          <Grid min="6.5rem" className="items-end gap-2">
            <Field label={zh ? "目标金额" : "Target Gold"}>
              <Input
                type="number"
                min={CONVOY_VENTURE_MIN_TARGET}
                max={CONVOY_VENTURE_MAX_TARGET}
                value={target}
                onChange={(e) => {
                  convoy.clearError();
                  setTarget(e.target.value);
                }}
                placeholder={`${CONVOY_VENTURE_MIN_TARGET} ${zh ? "至" : "to"} ${CONVOY_VENTURE_MAX_TARGET}`}
              />
            </Field>
            <Field label={zh ? "填满期限" : "Rounds to fill"}>
              <Input
                type="number"
                min={CONVOY_VENTURE_MIN_ROUNDS_AHEAD}
                max={maxRoundsAhead}
                value={roundsAhead}
                onChange={(e) => setRoundsAhead(e.target.value)}
              />
            </Field>
            <Button
              disabled={!validTarget || !validRounds}
              onClick={submitPost}
            >
              {zh ? "发起" : "Post"}
            </Button>
          </Grid>
          {target && !validTarget && (
            <p className="text-sm text-muted-foreground">
              {zh
                ? `请输入 ${CONVOY_VENTURE_MIN_TARGET} 至 ${CONVOY_VENTURE_MAX_TARGET} 之间的整数金额。`
                : `Enter a whole amount from ${CONVOY_VENTURE_MIN_TARGET} to ${CONVOY_VENTURE_MAX_TARGET} Gold.`}
            </p>
          )}
          {validRounds ? (
            <p className="text-sm text-muted-foreground">
              {zh
                ? `须在第${deadline}回合结束前填满。若未达标，每人拿回一半出资，不足一金币的部分向上取整。此港每航程只能有一桩投资成功。`
                : `Fill by the end of Round ${deadline}. Miss it and each captain gets half their stake back, rounded up to the next whole Gold. Only one venture can fill per voyage.`}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {zh
                ? `请输入 ${CONVOY_VENTURE_MIN_ROUNDS_AHEAD} 至 ${maxRoundsAhead} 之间的整数回合数。`
                : `Enter a whole number of rounds from ${CONVOY_VENTURE_MIN_ROUNDS_AHEAD} to ${maxRoundsAhead}.`}
            </p>
          )}
        </div>
      )}

      {sailing && bounds && !convoy.locked && !convoy.ventures.length && (
        <p className="text-sm text-muted-foreground">
          {zh
            ? "暂无同舟投资。可自行发起，或等待其他船长。"
            : "No ventures are open. Post one or wait for another captain."}
        </p>
      )}
      {convoy.ventures.length > 0 &&
        convoy.ventures.map((v) => {
          const pct = Math.floor((v.total * 100) / v.targetGold);
          const mine = v.contributions.find((c) => c.userId === myUserId);
          const myRemainingShare = computeAcceptedContribution(
            v.total,
            v.targetGold,
            v.targetGold,
            mine?.amount ?? 0,
            CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
          );
          const atMyShareCap = myRemainingShare <= 0;
          const amount = Number(contributions[v.id] ?? 0);
          const short = amount > game.money;
          const open =
            sailing && !convoy.locked && game.currentRound <= v.deadlineRound;
          return (
            <div key={v.id} className="pm-inset grid gap-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <strong className="pm-wrap">
                  {v.posterId === myUserId
                    ? zh
                      ? "你的同舟投资"
                      : "Your venture"
                    : v.posterName}
                </strong>
                <span className="pm-num font-bold">
                  {v.total} / {v.targetGold} {uiString("gold", locale)}
                </span>
              </div>
              <Progress
                value={pct}
                data-tone="tide"
                aria-label={zh ? "筹资进度" : "Funding progress"}
              />
              <div className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
                <span>
                  {zh
                    ? `第${v.deadlineRound}回合结束时截止`
                    : `By the end of Round ${v.deadlineRound}`}
                </span>
                {mine && (
                  <span>
                    {zh
                      ? `已投入 ${mine.amount} 金币`
                      : `You've backed ${mine.amount} Gold`}
                  </span>
                )}
              </div>
              {open &&
                (atMyShareCap ? (
                  <p className="text-sm text-muted-foreground">
                    {zh
                      ? "你的出资已达单人上限，需要其他船长共同出资。"
                      : "You've backed this as much as any single captain can. It needs another captain to fund the rest."}
                  </p>
                ) : (
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={1}
                      max={Math.min(myRemainingShare, Math.max(1, game.money))}
                      value={contributions[v.id] ?? ""}
                      onChange={(e) =>
                        setContributions((c) => ({
                          ...c,
                          [v.id]: e.target.value,
                        }))
                      }
                      placeholder={uiString("gold", locale)}
                      aria-label={zh ? "出资金额" : "Gold to back it with"}
                    />
                    <Button
                      variant="secondary"
                      disabled={
                        short || !Number.isSafeInteger(amount) || amount < 1
                      }
                      onClick={() =>
                        submitContribute(
                          v.id,
                          Math.min(amount, myRemainingShare),
                        )
                      }
                    >
                      {zh ? "出资" : "Back it"}
                    </Button>
                  </div>
                ))}
              {open && short && !atMyShareCap && (
                <p className="text-xs font-semibold text-vermilion-ink">
                  {zh
                    ? `你只有 ${game.money} 金币。`
                    : `You only have ${game.money} Gold.`}
                </p>
              )}
              {open && !short && !atMyShareCap && amount > myRemainingShare && (
                <p className="text-xs font-semibold text-amber-ink">
                  {zh
                    ? `按剩余目标与个人上限，本次最多出资 ${myRemainingShare} 金币。`
                    : `The remaining target and your share limit this contribution to ${myRemainingShare} Gold.`}
                </p>
              )}
            </div>
          );
        })}
    </section>
  );
}

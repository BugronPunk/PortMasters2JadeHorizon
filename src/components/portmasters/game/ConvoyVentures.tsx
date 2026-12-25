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
import type { ConvoyVenture } from "@/lib/useConvoy";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Grid, SectionLabel } from "../shared";
import { BoardError } from "./phases/PhaseShared";

export type ConvoyBoard = {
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

// [MANIFEST 04: Convoy Ventures] Lives in the Dues tab, right beside
// Outstanding Loans, since both are peer to peer Gold commitments a captain
// is tracking against the rest of the harbor. Deliberately compact: a two
// field post form, then one card per open venture with its own progress bar
// and a one field contribute control, matching the density the rest of this
// tab already keeps to.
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

  // [MANIFEST 04 fix] Mirrors the server's own cap (see venture:post in
  // src/server/realtime/ventures.ts): the deadline can never land on, or past, this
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
    // The server records a contribution without seeing the purse, so one this
    // captain cannot pay must never leave here.
    if (amount > game.money) return;
    convoy.clearError();
    convoy.contribute(ventureId, amount);
    setContributions((c) => ({ ...c, [ventureId]: "" }));
  }

  const deadline = game.currentRound + (Math.floor(Number(roundsAhead)) || 0);

  return (
    <section className="grid gap-2">
      <SectionLabel>{zh ? "同舟投资" : "Convoy Ventures"}</SectionLabel>

      {convoy.error && (
        <BoardError
          text={localizeServerText(convoy.error, locale)}
          onClear={convoy.clearError}
        />
      )}

      {convoy.locked ? (
        // [MANIFEST 04 fix] This harbor's one Convoy Venture chance for
        // this voyage is already spent (a venture somewhere in this room
        // has already filled). Explaining why, rather than just hiding the
        // form, is what actually stops a captain from wondering why
        // posting silently does nothing.
        <p className="text-xs text-muted-foreground">
          {zh
            ? "此港本航程的同舟投资机会已用尽，重新开始航程后方可再次发起。"
            : "This harbor has already used its one Convoy Venture for this voyage. It opens again on a fresh voyage or a restart."}
        </p>
      ) : tooLateToPost ? (
        // [MANIFEST 04 fix] Too close to the voyage's own final round for
        // any deadline to leave a full round free to spend the reward in.
        <p className="text-xs text-muted-foreground">
          {zh
            ? "航程尾声已至，无法再发起同舟投资：没有剩余回合来使用收益。"
            : "Too late in this voyage to post a new Convoy Venture: there's no round left that would leave time to spend the reward."}
        </p>
      ) : (
        <div className="pm-inset grid gap-2 p-2.5">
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
                placeholder={`${CONVOY_VENTURE_MIN_TARGET}+`}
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
            <Button onClick={submitPost}>{zh ? "发起" : "Post"}</Button>
          </Grid>
          {deadline > 0 && (
            <p className="text-xs text-muted-foreground">
              {zh
                ? `须在第${deadline}回合前填满。若未达标，所有出资人仅获部分退还。此港每航程仅有一次同舟机会，务必慎重。`
                : `Fills by Round ${deadline}. Miss it and every contributor only gets back a partial refund. This harbor only gets one venture per voyage, so make it count.`}
            </p>
          )}
        </div>
      )}

      {convoy.ventures.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {convoy.locked
            ? zh
              ? "暂无同舟。本航程的机会已被使用。"
              : "No ventures open. This voyage's one chance has already been used."
            : zh
              ? "暂无同舟。可自行发起，或等待其他船长。"
              : "No ventures open right now. Post one, or wait for another captain to."}
        </p>
      ) : (
        convoy.ventures.map((v) => {
          const pct = Math.min(100, Math.round((v.total / v.targetGold) * 100));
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
          const short =
            Math.floor(Number(contributions[v.id] ?? 0)) > game.money;
          return (
            <div key={v.id} className="pm-inset grid gap-1.5 p-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <strong className="pm-wrap">
                  {v.posterId === myUserId
                    ? zh
                      ? "你的同舟"
                      : "Your venture"
                    : v.posterName}
                </strong>
                <span className="pm-num font-bold">
                  {v.total} / {v.targetGold} {uiString("gold", locale)}
                </span>
              </div>
              <Progress value={pct} data-tone="tide" />
              <div className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
                <span>
                  {zh
                    ? `第${v.deadlineRound}回合截止`
                    : `By Round ${v.deadlineRound}`}
                </span>
                {mine && (
                  <span>
                    {zh
                      ? `已投入 ${mine.amount} 金币`
                      : `You've backed ${mine.amount} Gold`}
                  </span>
                )}
              </div>
              {atMyShareCap ? (
                <p className="text-xs text-muted-foreground">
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
                    disabled={short}
                    onClick={() => submitContribute(v.id)}
                  >
                    {zh ? "出资" : "Back it"}
                  </Button>
                </div>
              )}
              {short && !atMyShareCap && (
                <p className="text-xs font-semibold text-vermilion-ink">
                  {zh
                    ? `你只有 ${game.money} 金币。`
                    : `You only have ${game.money} Gold.`}
                </p>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}

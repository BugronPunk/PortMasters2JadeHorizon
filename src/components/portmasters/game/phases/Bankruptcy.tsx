"use client";

import { Lightbulb } from "lucide-react";
import type { GameState } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Grid, Notice, StatTile } from "../../shared";
import { PhaseMark, type Backing } from "./PhaseShared";

// [MANIFEST 07: Bequest Routing] Extends the already shipped Silent
// Partner panel below: at the moment bankruptcy is reached, a captain
// with open loans still owed to them can designate one still active
// captain in the room to receive future repayments instead of an inert
// number nobody can spend. Both props are optional so any other future
// caller of this screen (there is currently only one, GamePhasePanel.tsx)
// keeps compiling unchanged if it doesn't wire the board through.
export function Bankruptcy({
  game,
  members,
  backing,
  myUserId,
  onShowTips,
}: {
  game: GameState;
  members?: PublicUser[];
  backing?: Backing;
  myUserId?: string;
  onShowTips: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const gold = uiString("gold", locale);
  return (
    <div className="pm-phase pm-phase-center">
      <PhaseMark
        icon="💥"
        tone="rose"
        title={uiString("bankrupt_title", locale)}
        lead={
          game.money <= 0
            ? uiString("bankrupt_body_solo", locale)
            : uiString("bankrupt_body", locale)
        }
      />
      <div className="grid w-full max-w-[46rem] gap-3 text-left">
        <Grid min="8rem" className="gap-2" data-flow>
          <StatTile
            icon="🌊"
            label={zh ? "已完成回合" : "Rounds Completed"}
            value={`${game.currentRound - 1}/${game.maxRounds}`}
          />
          <StatTile
            tone="gold"
            icon="💰"
            label={uiString("final_gold", locale)}
            value={game.money}
          />
          <StatTile
            tone="jade"
            icon="🏆"
            label={uiString("final_reputation", locale)}
            value={game.score}
          />
          <StatTile
            icon="🚢"
            label={uiString("ship_level", locale)}
            value={game.shipLevel}
          />
          <StatTile
            icon="🧾"
            label={zh ? "已缴税额" : "Taxes Paid"}
            value={game.vatPaid + game.incomeTaxPaid}
          />
        </Grid>
        {!game.solo && game.loansGiven.length > 0 && (
          <section className="pm-card" data-tone="jade">
            <h3 className="text-base font-bold">
              🤝 {zh ? "幕后债主" : "Silent Partner"}
            </h3>
            <p className="pm-wrap text-sm text-muted-foreground">
              {zh
                ? "你在破产前借出的金币仍在流通，待对方偿还后会立即到账。"
                : "Gold you lent before the wreck is still out there, and it lands the moment each captain repays it."}
            </p>
            <ul className="grid gap-2">
              {game.loansGiven.map((l) => {
                const live = backing?.loans.find((o) => o.debtId === l.id);
                // Neither the borrower (they owe it) nor myself (the "myself
                // (default)" option below already covers that, and the server
                // rejects a redirect to the lender of record anyway, so
                // listing my own name would be a dead choice that silently
                // snaps back).
                const candidates = (members ?? []).filter(
                  (m) => m.id !== l.counterpartyId && m.id !== myUserId,
                );
                return (
                  <li key={l.id} className="pm-row">
                    <span className="pm-wrap text-sm">
                      <span className="text-muted-foreground">
                        {zh ? "欠款人" : "Owed by"}
                      </span>{" "}
                      <b>{l.counterpartyName}</b>{" "}
                      <b className="pm-num whitespace-nowrap text-jade-ink">
                        {l.amount} {gold}
                      </b>
                    </span>
                    {backing && candidates.length > 0 && (
                      <label className="flex flex-[1_1_15rem] items-center gap-2 text-xs text-muted-foreground">
                        <span className="shrink-0">
                          {uiString("send_repayment", locale)}
                        </span>
                        <Select
                          className="flex-1"
                          value={live?.redirectToUserId ?? ""}
                          onChange={(e) =>
                            backing.redirect(l.id, e.target.value)
                          }
                        >
                          <option value="">
                            {zh ? "我自己（默认）" : "myself (default)"}
                          </option>
                          {candidates.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.displayName}
                            </option>
                          ))}
                        </Select>
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <Notice tone="tide">
          {game.solo
            ? uiString("bankrupt_ended_solo", locale)
            : uiString("bankrupt_ended", locale)}
        </Notice>
      </div>
      <Button variant="secondary" onClick={onShowTips}>
        <Lightbulb /> {zh ? "交易策略建议" : "Trade Strategy Advice"}
      </Button>
    </div>
  );
}

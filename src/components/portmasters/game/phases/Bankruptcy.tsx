"use client";

import type { GameState } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { Select } from "@/components/ui/select";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Notice } from "../../shared";
import { DailyResultPanel } from "../DailyResultPanel";
import {
  ActionBar,
  AdviceButton,
  FinalFigure,
  ForwardButton,
  PhaseHeader,
  type Backing,
} from "./PhaseShared";

// Extends the already shipped Silent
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
  onRestart,
  onShowTips,
}: {
  game: GameState;
  members?: PublicUser[];
  backing?: Backing;
  myUserId?: string;
  onRestart: () => void;
  onShowTips: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const gold = uiString("gold", locale);
  return (
    <div className="pm-phase pm-ending">
      <PhaseHeader
        title={uiString("bankrupt_title", locale)}
        lead={
          game.money <= 0
            ? uiString("bankrupt_body_solo", locale)
            : uiString("bankrupt_body", locale)
        }
      />
      <section className="pm-sheet pm-final" data-sea-block>
        <FinalFigure
          mark="🌊"
          label={zh ? "已完成回合" : "Rounds Completed"}
          value={`${game.currentRound - 1} / ${game.maxRounds}`}
        />
        <FinalFigure
          mark="💰"
          label={uiString("final_gold", locale)}
          value={game.money}
        />
        <FinalFigure
          mark="reputation"
          label={uiString("final_reputation", locale)}
          value={game.score}
        />
        <FinalFigure
          mark="🚢"
          label={uiString("ship_level", locale)}
          value={game.shipLevel}
        />
        <FinalFigure
          mark="🧾"
          label={zh ? "已缴税额" : "Taxes Paid"}
          value={game.vatPaid + game.incomeTaxPaid}
        />
      </section>
      {!game.solo && game.loansGiven.length > 0 && (
        <section className="pm-sheet pm-help">
          <h3 className="pm-serif">{zh ? "幕后债主" : "Silent Partner"}</h3>
          <p className="pm-help-note">
            {zh
              ? "你在破产前借出的金币仍在流通，待对方偿还后会立即到账。"
              : "Gold you lent before the wreck is still out there, and it lands the moment each captain repays it."}
          </p>
          <ul>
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
                <li key={l.id} className="pm-help-row">
                  <span className="pm-wrap">
                    <span className="text-muted-foreground">
                      {zh ? "欠款人" : "Owed by"}
                    </span>{" "}
                    <b>{l.counterpartyName}</b>{" "}
                    <b className="pm-num whitespace-nowrap text-jade-ink">
                      {l.amount} {gold}
                    </b>
                  </span>
                  {backing && candidates.length > 0 && (
                    <label className="flex flex-[1_1_15rem] items-center gap-2 text-muted-foreground">
                      <span className="shrink-0">
                        {uiString("send_repayment", locale)}
                      </span>
                      <Select
                        className="flex-1"
                        value={live?.redirectToUserId ?? ""}
                        onChange={(e) => backing.redirect(l.id, e.target.value)}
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
      {!game.solo && (
        <Notice tone="tide">{uiString("bankrupt_ended", locale)}</Notice>
      )}
      {game.dailyKey && <DailyResultPanel />}
      <ActionBar>
        <AdviceButton onClick={onShowTips} />
        {/* A crew's host finds Restart in Settings: it would also call back
            the captains still at sea. */}
        {game.solo && !game.dailyKey && (
          <ForwardButton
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

"use client";

import type { GameState } from "@/lib/game/types";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import type { VoyageCompleteEvent } from "@/lib/realtime";
import type { PublicUser } from "@/lib/api";
import { Select } from "@/components/ui/select";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Notice } from "../../shared";
import { VoyageRewards } from "./Endgame";
import { DailyResultPanel } from "../DailyResultPanel";
import {
  ActionBar,
  AdviceButton,
  FinalFigure,
  ForwardButton,
  PhaseHeader,
  type Backing,
} from "./PhaseShared";

export function Bankruptcy({
  game,
  members,
  backing,
  myUserId,
  myLegacy,
  voyageResult,
  onRestart,
  onShowTips,
}: {
  game: GameState;
  members?: PublicUser[];
  backing?: Backing;
  myUserId: string;
  myLegacy: CaptainLegacySummary | null;
  voyageResult: VoyageCompleteEvent | null;
  onRestart: () => void;
  onShowTips: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const gold = uiString("gold", locale);
  // A Fleet layup uses the bankruptcy phase while the other ships sail on.
  // The saved balance can be zero. The next leg opens at the Shipyard.
  const laidUp = game.fleetLayupPurse !== undefined && !voyageResult;
  const anotherLeg = game.assessments.some(
    (a) => !a.final && a.round >= game.currentRound,
  );
  return (
    <div className="pm-phase pm-ending">
      <PhaseHeader
        title={
          laidUp
            ? zh
              ? "靠港休整"
              : "Laid Up"
            : uiString("bankrupt_title", locale)
        }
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
          label={laidUp ? gold : uiString("final_gold", locale)}
          value={game.money}
        />
        <FinalFigure
          mark="reputation"
          label={uiString(laidUp ? "reputation" : "final_reputation", locale)}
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
      {!game.solo && !voyageResult && game.loansGiven.length > 0 && (
        <section className="pm-sheet pm-help">
          <h3 className="pm-serif">{zh ? "幕后债主" : "Silent Partner"}</h3>
          <p className="pm-help-note">
            {zh
              ? "你借出的金币仍在流通，待对方偿还后会立即到账。"
              : "Gold you lent is still out there, and it lands the moment each captain repays it."}
          </p>
          <ul>
            {game.loansGiven.map((l) => {
              const live = backing?.loans.find((o) => o.debtId === l.id);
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
      {!game.solo && !voyageResult && (
        <Notice tone="tide">
          {!laidUp
            ? uiString("bankrupt_ended", locale)
            : anotherLeg
              ? zh
                ? "请留在港内。若船队进入下一航段，你的船将在船坞自动归队。"
                : "Stay in the harbor. If the fleet reaches the next leg, your ship rejoins automatically at the Shipyard."
              : zh
                ? "这是最后一个航段。你的船将休整到航程结束，船队结算后公布最终排名。"
                : "This is the final leg. Your ship sits out the rest of the voyage. Standings follow when the fleet finishes."}
        </Notice>
      )}
      <VoyageRewards
        voyageResult={voyageResult}
        myLegacy={myLegacy}
        myUserId={myUserId}
      />
      {game.dailyKey && <DailyResultPanel dayKey={game.dailyKey} />}
      <ActionBar>
        <AdviceButton onClick={onShowTips} />
        {game.solo && !game.dailyKey && (
          <ForwardButton
            next={
              voyageResult
                ? zh
                  ? "同一港口，新的航程"
                  : "The same harbor, a new voyage"
                : zh
                  ? "等待最终排名公布"
                  : "Final standings pending"
            }
            onClick={onRestart}
          >
            {uiString("restart", locale)}
          </ForwardButton>
        )}
      </ActionBar>
    </div>
  );
}

"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityInput } from "@/components/ui/quantityInput";
import { WORKER_TYPES, edictById } from "@/lib/game/constants";
import { useLocale, tn } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { bracketed, uiString } from "@/lib/i18n/strings";
import { roundsFor } from "@/lib/game/difficulty";
import {
  arrearsDue,
  assessmentGoldNeeded,
  currentAssessment,
  describeArrears,
  describeDemand,
  escortAvailable,
  escortCost as escortCostFor,
  finishSettlement,
  getHireCost,
  hireEscort,
  maintenanceDue,
  raidChance,
  resolvePirateAttack,
  scaledDemand,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { HandCoins, ShieldCheck, Skull, X } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import { Term } from "../../Term";
import {
  ReadyFooter,
  type Aid,
  type Backing,
  type PhaseSync,
} from "./PhaseShared";

function PirateAttack({
  game,
  act,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
}) {
  // Both figures come from the engine functions the roll and the escort
  // themselves use, so the tier, a corrupt broker's leak, the Deep Sea Escort
  // Pact and the Persian Dome Compass are all in the numbers shown.
  const { locale } = useLocale();
  const escortCost = escortCostFor(game);
  const raidPct = Math.round(raidChance(game) * 100);
  const leak = game.brokerTippedPirates;
  // [HORIZON 03] The Admiralty Envoy closes the harbor to escorts this round.
  const canEscort = escortAvailable(game);
  // [HORIZON 03] The escort is paid from the same purse the Assessment checks
  // once wages and maintenance are paid. Say so when the fee would decide the
  // result, or when the captain is short of it either way.
  const goldNeeded = assessmentGoldNeeded(game);
  const bills =
    WORKER_TYPES.reduce(
      (sum, w) =>
        sum + (game.workers[w.id] ?? []).length * getHireCost(game, w.id),
      0,
    ) + maintenanceDue(game);
  const leftWithout = game.money - bills;
  const leftWith = leftWithout - escortCost;
  const assessmentNote =
    goldNeeded <= 0
      ? null
      : leftWithout < goldNeeded
        ? locale === "zh"
          ? `⚖️ 即使不雇护航，付完工钱和维护费后你也只剩 ${leftWithout} 金币，不够本回合考核所需的 ${goldNeeded} 金币。`
          : `⚖️ Even without an escort you would hold ${leftWithout} Gold after wages and maintenance, short of the ${goldNeeded} Gold this round's Assessment needs.`
        : canEscort && leftWith < goldNeeded
          ? locale === "zh"
            ? `⚖️ 雇了护航，付完工钱和维护费后你只剩 ${leftWith} 金币，不够本回合考核所需的 ${goldNeeded} 金币。`
            : `⚖️ With an escort you would hold ${leftWith} Gold after wages and maintenance, short of the ${goldNeeded} Gold this round's Assessment needs.`
          : null;
  return (
    <div className="max-w-xl mx-auto text-center py-4">
      <div className="text-5xl mb-2">🏴‍☠️</div>
      <div className="text-2xl font-bold mb-1">
        {locale === "zh" ? "前方海盗出没" : "Pirate Waters Ahead"}
      </div>
      <div className="mb-5 space-y-2">
        <p className="text-sm text-muted-foreground">
          {locale === "zh"
            ? `本回合费用结算前，你的船队需要穿越险域。海盗发现你的概率为${raidPct}%，一旦得手将夺走你全部金币。雇佣护航可确保安全通过，或冒险省下这笔钱。`
            : `Before this round's bills come due, your ship has to clear open water. There's a ${raidPct}% chance pirates find you and take all your Gold aboard. Hire an escort to sail through safely, or risk it and save the Gold.`}
        </p>
        {leak && (
          <p className="text-sm text-amber-600 dark:text-amber-400">
            🕵️{" "}
            {locale === "zh"
              ? "有牙行暗通海盗泄露了你的位置，袭扰概率已计入。"
              : "A corrupt broker leaked your position this round, so the odds above are already raised."}
          </p>
        )}
        {assessmentNote && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            {assessmentNote}
          </p>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto">
        <Button
          size="lg"
          className={cn(
            "rounded-xl h-14",
            canEscort && "pm-grad-primary text-white",
          )}
          variant={canEscort ? "default" : "secondary"}
          disabled={!canEscort}
          onClick={() => act((g, l) => hireEscort(g, l))}
        >
          <ShieldCheck className="h-5 w-5 mr-2" />{" "}
          {canEscort
            ? `${uiString("hire_escort", locale)}${bracketed(`${escortCost} ${uiString("gold", locale)}`, locale)}`
            : uiString("escorts_forbidden", locale)}
        </Button>
        <Button
          size="lg"
          variant="secondary"
          className="rounded-xl h-14"
          onClick={() => act((g, l) => resolvePirateAttack(g, l))}
        >
          <Skull className="h-5 w-5 mr-2" />{" "}
          {locale === "zh" ? "冒险出航" : "Set Sail Anyway"}
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground mt-3">
        {canEscort
          ? locale === "zh"
            ? `护航费按当前金币（${game.money}）的比例计算，金币越少费用越低。`
            : `Escort cost scales with your current Gold (${game.money}), so it's cheapest exactly when you have the least to lose.`
          : uiString("admiralty_forbids", locale)}
      </p>
    </div>
  );
}

function SettlementBills({
  game,
  aid,
  backing,
  myUserId,
  phaseSync,
  members,
}: {
  game: GameState;
  aid: Aid;
  backing: Backing;
  myUserId: string;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  // One pass over the whole roster, deliberately mirroring payWages in
  // engine.ts rather than listing artisans by hand. This screen used to total
  // only the three founding types, so once a charter opened a Coppersmith,
  // Potter, Perfumer or Jeweler, the bill shown here was lower than the bill
  // actually charged a moment later. That also silently gated the aid request
  // below, since canAfford decides whether it appears at all: a captain who
  // genuinely could not pay was told they could, never got the chance to ask
  // the harbor for help, and went bankrupt anyway.
  const { locale } = useLocale();
  const roster = WORKER_TYPES.map((w) => (game.workers[w.id] ?? []).length);
  const wagesDue = WORKER_TYPES.reduce(
    (sum, w, i) => sum + roster[i] * getHireCost(game, w.id),
    0,
  );
  const nWorkers = roster.reduce((sum, n) => sum + n, 0);
  // [HORIZON 04] The figure the round actually charges: the Lacquered Hull
  // curio lowers maintenance, and the bill shown has to match the bill paid.
  const maintCost = maintenanceDue(game);
  const totalDue = wagesDue + maintCost;
  const canAfford = game.money >= totalDue;
  const balanceAfter = game.money - totalDue;

  // [HORIZON 03] The Imperial Assessment falls due after these bills, so the
  // demand is shown here, where the captain can still do something about it.
  const assessment = currentAssessment(game);
  const assessmentDemand = assessment ? scaledDemand(game, assessment) : null;
  const assessmentEdict = assessment ? edictById(assessment.edict) : undefined;

  const myRequest = aid.requests.find((r) => r.fromUserId === myUserId);
  const otherRequests = aid.requests.filter((r) => r.fromUserId !== myUserId);
  const shortfall = Math.max(1, totalDue - game.money);
  const [requestAmount, setRequestAmount] = useState(shortfall);

  // [MANIFEST 05: Backing] Only a loan neither side of, and not already
  // backed by someone else, is actually mine to back.
  const backableLoans = backing.loans.filter(
    (l) => l.borrowerId !== myUserId && l.lenderId !== myUserId && !l.backerId,
  );
  const [backAmounts, setBackAmounts] = useState<Record<string, number>>({});

  return (
    <div className="max-w-2xl mx-auto">
      <div className="text-2xl font-bold text-center mb-4">
        🔧 {uiString("phase_settlement", locale)}
      </div>

      {game.pirateAttackResolved && (
        <div
          className={cn(
            "rounded-xl border p-3 my-3.5 text-center text-sm",
            game.escortHired
              ? "border-teal-500/20 bg-teal-500/[0.04]"
              : "border-black/10 dark:border-white/10 bg-background/40",
          )}
        >
          {game.escortHired
            ? locale === "zh"
              ? "🛡️ 已雇佣护航，本回合安全通过。"
              : "🛡️ Escort hired, you sailed through safely this round."
            : locale === "zh"
              ? "🌊 本回合未雇佣护航。"
              : "🌊 You sailed without an escort this round."}
        </div>
      )}

      <div className="rounded-xl bg-amber-500/[0.06] border border-amber-500/20 p-3.5 my-3.5">
        <h3 className="font-semibold text-orange-700 dark:text-orange-300 mb-2">
          ⏳ {locale === "zh" ? "本回合应付费用" : "Bills Due This Round"}
        </h3>
        <div className="flex justify-between text-[13px] py-0.5">
          <span>
            👥 <Term term="Wages">{uiString("wages", locale)}</Term> ({nWorkers}{" "}
            {locale === "zh" ? "位匠人" : `artisan${nWorkers !== 1 ? "s" : ""}`}
            )
          </span>
          <span className="font-bold">
            {wagesDue} {uiString("gold", locale)}
          </span>
        </div>
        <div className="flex justify-between text-sm py-0.5">
          <span>
            🔧 <Term term="Maintenance">{uiString("maintenance", locale)}</Term>
          </span>
          <span className="font-bold">
            {maintCost} {uiString("gold", locale)}
          </span>
        </div>
        {game.maintenancePenalty > 0 && (
          <div className="text-[11px] text-muted-foreground pl-2.5">
            {locale === "zh" ? (
              <>
                ↳ 基础 {game.fixedCost} 金币 +{" "}
                <Term term="Overdrive Engine">超载引擎</Term>罚金{" "}
                {game.maintenancePenalty} 金币
              </>
            ) : (
              <>
                ↳ Base {game.fixedCost} Gold +{" "}
                <Term term="Overdrive Engine">Overdrive Engine</Term> penalty{" "}
                {game.maintenancePenalty} Gold
              </>
            )}
          </div>
        )}
        <div className="flex justify-between text-sm py-0.5 border-t border-orange-500/20 pt-1.5 mt-1.5 font-bold">
          <span>💸 {locale === "zh" ? "应付总计" : "Total Due"}</span>
          <span className="text-orange-600 dark:text-orange-400">
            {totalDue} {uiString("gold", locale)}
          </span>
        </div>
      </div>

      {assessment && assessmentDemand && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3.5 my-3.5">
          <h3 className="font-semibold text-amber-700 dark:text-amber-300 mb-1.5">
            ⚖️{" "}
            <Term term="Imperial Assessment">
              {uiString("assessment", locale)}
            </Term>{" "}
            ·{" "}
            {locale === "zh"
              ? `第 ${assessment.leg} 航段`
              : `${uiString("leg", locale)} ${assessment.leg}`}
            {assessment.final
              ? locale === "zh"
                ? "（终审）"
                : " (final)"
              : ""}
          </h3>
          <div className="text-sm">
            {describeDemand(assessmentDemand, locale)}
          </div>
          {arrearsDue(game) > 0 && (
            <div className="text-sm text-rose-700 dark:text-rose-300">
              {describeArrears(arrearsDue(game), locale)}
            </div>
          )}
          <p className="text-[11px] text-muted-foreground mt-1">
            {locale === "zh"
              ? "在工钱和维护费结算后检查。"
              : "Checked after the wages and maintenance above are paid."}
            {assessmentEdict && (
              <>
                {" "}
                {assessmentEdict.icon}{" "}
                <Term term={assessmentEdict.name}>
                  {tn(assessmentEdict, "name", locale)}
                </Term>
                : {tn(assessmentEdict, "desc", locale)}
              </>
            )}
          </p>
        </div>
      )}

      <div className="rounded-xl bg-teal-500/[0.04] border border-teal-500/15 p-3.5 my-3.5">
        <h3 className="font-semibold mb-2">
          💹 {locale === "zh" ? "资金概况" : "Balance Summary"}
        </h3>
        <div className="flex justify-between text-[13px] py-0.5">
          <span>{locale === "zh" ? "当前资金" : "Current Funds"}</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
            {game.money} {uiString("gold", locale)}
          </span>
        </div>
        <div className="flex justify-between text-[13px] py-0.5">
          <span>{locale === "zh" ? "结算后" : "After Settlement"}</span>
          <span
            className={cn(
              "font-bold",
              balanceAfter >= 0
                ? "text-teal-700 dark:text-teal-300"
                : "text-rose-600 dark:text-rose-400",
            )}
          >
            {balanceAfter} {uiString("gold", locale)}
          </span>
        </div>
        <div className="flex justify-between text-[13px] py-0.5">
          <span>{uiString("round_revenue", locale)}</span>
          <span className="text-emerald-600 dark:text-emerald-400">
            +{game.roundRevenue} {uiString("gold", locale)}
          </span>
        </div>
      </div>

      {/* [HORIZON 01] A solo voyage has no harbor to ask for aid, and nobody
          to back or be backed by, so none of these boards exist there. */}
      {!game.solo && !canAfford && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.04] p-3.5 my-3.5">
          <h3 className="font-semibold text-rose-700 dark:text-rose-300 mb-2 flex items-center gap-1.5">
            <HandCoins className="h-4 w-4" />{" "}
            {locale === "zh"
              ? "金币不够？向港内求助"
              : "Short on Gold? Ask the Harbor for Help"}
          </h3>
          {myRequest ? (
            <div className="flex items-center justify-between text-sm bg-background/50 rounded-lg px-3 py-2">
              <span>
                {locale === "zh" ? (
                  <>
                    🆘 正在等待船长借你 <b>{myRequest.amount} 金币</b>…
                  </>
                ) : (
                  <>
                    🆘 Waiting for a captain to lend you{" "}
                    <b>{myRequest.amount} Gold</b>…
                  </>
                )}
              </span>
              <Button
                size="sm"
                variant="destructive"
                className="h-7 px-2.5 text-[10px] rounded shrink-0"
                onClick={() => aid.cancel()}
              >
                {locale === "zh" ? "取消" : "Cancel"}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">
                {locale === "zh" ? "请求" : "Request"}
              </span>
              <QuantityInput
                value={requestAmount}
                onCommit={setRequestAmount}
                min={1}
                aria-label={
                  locale === "zh" ? "请求的借款金额" : "Loan amount to request"
                }
                className="w-20 h-9"
              />
              <span className="text-muted-foreground">
                {locale === "zh"
                  ? "金币，向另一位船长借入"
                  : "Gold from another captain"}
              </span>
              <Button
                size="sm"
                className="pm-grad-primary text-white rounded-lg"
                onClick={() => aid.post(requestAmount)}
              >
                {locale === "zh" ? "🆘 请求援助" : "🆘 Request Help"}
              </Button>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground mt-2">
            {locale === "zh"
              ? `若有人相助，借款会立即到账。你可以在航程结束前随时偿还，否则会在第 ${roundsFor(game.difficulty)} 回合自动扣除并转交给对方。`
              : `A loan transfers instantly if someone helps. Repay it any time before the voyage ends, or it's deducted automatically at Round ${roundsFor(game.difficulty)} and handed to them.`}
          </p>
        </div>
      )}

      {!game.solo && otherRequests.length > 0 && (
        <div className="rounded-xl border border-black/10 dark:border-white/10 bg-background/50 p-3.5 my-3.5">
          <h3 className="font-semibold mb-2 text-sm">
            {locale === "zh"
              ? "🆘 求助中的船长"
              : "🆘 Captains Asking for Help"}
          </h3>
          <div className="space-y-1.5">
            {otherRequests.map((r) => {
              const canHelp = game.money >= r.amount;
              return (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-md px-3 py-2 text-xs border border-black/5 dark:border-white/10 bg-background/60 gap-2"
                >
                  <span>
                    <b>{r.fromName}</b> {locale === "zh" ? "需要" : "needs"}{" "}
                    <span className="text-rose-600 dark:text-rose-400 font-semibold">
                      {r.amount} {uiString("gold", locale)}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    className={cn(
                      "h-7 px-2.5 text-[10px] rounded shrink-0",
                      canHelp && "pm-grad-emerald text-white",
                    )}
                    variant={canHelp ? "default" : "secondary"}
                    disabled={!canHelp}
                    onClick={() => aid.help(r.id)}
                  >
                    {locale === "zh"
                      ? `🤝 借出 ${r.amount} 金币`
                      : `🤝 Lend ${r.amount} Gold`}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!game.solo && backableLoans.length > 0 && (
        <div className="rounded-xl border border-black/10 dark:border-white/10 bg-background/50 p-3.5 my-3.5">
          <h3 className="font-semibold mb-2 text-sm">
            {locale === "zh" ? "🛡️ 可担保的借款" : "🛡️ Loans You Could Back"}
          </h3>
          <div className="space-y-1.5">
            {backableLoans.map((l) => {
              const pledge = Math.min(
                backAmounts[l.debtId] ?? l.amount,
                l.amount,
              );
              const canBack = game.money >= pledge && pledge >= 1;
              return (
                <div
                  key={l.debtId}
                  className="flex flex-wrap items-center justify-between rounded-md px-3 py-2 text-xs border border-black/5 dark:border-white/10 bg-background/60 gap-2"
                >
                  <span>
                    {locale === "zh" ? (
                      <>
                        <b>{l.lenderName}</b> 借给 <b>{l.borrowerName}</b>{" "}
                      </>
                    ) : (
                      <>
                        <b>{l.lenderName}</b> lent <b>{l.borrowerName}</b>{" "}
                      </>
                    )}
                    <span className="text-rose-600 dark:text-rose-400 font-semibold">
                      {l.amount} {uiString("gold", locale)}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <QuantityInput
                      value={pledge}
                      onCommit={(v) =>
                        setBackAmounts((prev) => ({
                          ...prev,
                          [l.debtId]: Math.min(v, l.amount),
                        }))
                      }
                      min={1}
                      max={l.amount}
                      aria-label={
                        locale === "zh"
                          ? `为${l.lenderName}借给${l.borrowerName}的借款担保多少金币`
                          : `Gold to pledge backing ${l.lenderName}'s loan to ${l.borrowerName}`
                      }
                      className="w-16 h-7"
                    />
                    <Button
                      size="sm"
                      className={cn(
                        "h-7 px-2.5 text-[10px] rounded shrink-0",
                        canBack && "pm-grad-emerald text-white",
                      )}
                      variant={canBack ? "default" : "secondary"}
                      disabled={!canBack}
                      onClick={() => backing.offer(l.debtId, pledge)}
                    >
                      {locale === "zh"
                        ? `🛡️ 担保 ${pledge} 金币`
                        : `🛡️ Back ${pledge} Gold`}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            {locale === "zh"
              ? "担保的金币会立即托管，仅在借款真正违约时动用，且以你的担保额为限。若始终无需动用，金币会全额退回，并附上一笔声望奖励。"
              : "Pledged Gold is escrowed now, only spent if the loan actually defaults, up to what you pledged. Never called on? It all comes back, plus a small Reputation bonus."}
          </p>
        </div>
      )}

      {!game.solo && backing.error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3.5 py-2 mb-3.5 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between">
          <span>⚠️ {localizeServerText(backing.error, locale)}</span>
          <button onClick={backing.clearError}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!game.solo && aid.error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3.5 py-2 mb-3.5 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between">
          <span>⚠️ {localizeServerText(aid.error, locale)}</span>
          <button onClick={aid.clearError}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          canAfford
            ? `💸 ${locale === "zh" ? "结算费用：" : "Settle Bills: "}${totalDue} ${uiString("gold", locale)}`
            : `⚠️ ${locale === "zh" ? "强制支付" : "Force Pay"} (${game.money}/${totalDue} ${uiString("gold", locale)})`
        }
        idleClassName="pm-grad-amber text-white h-12 px-8"
        onConfirm={() => phaseSync.markReady((g, l) => finishSettlement(g, l))}
      />
    </div>
  );
}

export function Settlement({
  game,
  act,
  aid,
  backing,
  myUserId,
  phaseSync,
  members,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  aid: Aid;
  backing: Backing;
  myUserId: string;
  phaseSync: PhaseSync;
  members: PublicUser[];
}) {
  if (!game.pirateAttackResolved) return <PirateAttack game={game} act={act} />;
  return (
    <SettlementBills
      game={game}
      aid={aid}
      backing={backing}
      myUserId={myUserId}
      phaseSync={phaseSync}
      members={members}
    />
  );
}

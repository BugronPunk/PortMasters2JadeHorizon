"use client";

import type { Act } from "@/lib/useGameSession";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityInput } from "@/components/ui/quantityInput";
import { WORKER_TYPES, edictById } from "@/lib/game/constants";
import { useLocale, tn } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { entityNameZh } from "@/lib/i18n/pricingText";
import { uiString } from "@/lib/i18n/strings";
import { roundsFor } from "@/lib/game/difficulty";
import {
  assessmentGoldNeeded,
  currentAssessment,
  activeChartTrait,
  activeEdict,
  describeDemand,
  describeDues,
  escortAvailable,
  escortCost as escortCostFor,
  finishSettlement,
  fleetEscortCoversPort,
  fleetEscortNear,
  getHireCost,
  hasModule,
  hireEscort,
  maintenanceDue,
  maintenanceExtras,
  raidChance,
  raidOutcome,
  resolvePirateAttack,
  scaledDemand,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { HandCoins, ShieldCheck, Skull } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import { Term } from "../../Term";
import { Grid, Notice, StatTile } from "../../shared";
import {
  BoardError,
  PhaseHeader,
  PhaseMark,
  ReadyFooter,
  type Aid,
  type Backing,
  type PhaseSync,
} from "./PhaseShared";

function PirateAttack({ game, act }: { game: GameState; act: Act }) {
  // Both figures come from the engine functions the roll and the escort
  // themselves use, so the tier, a corrupt broker's leak, the Deep Sea Escort
  // Pact and the Persian Dome Compass are all in the numbers shown.
  const { locale } = useLocale();
  const zh = locale === "zh";
  const escortCost = escortCostFor(game);
  const raidPct = Math.round(raidChance(game) * 100);
  // With no raid to fear, sailing on is the plain choice and says so.
  const safe = raidChance(game) === 0;
  const raid = raidOutcome(game);
  const windGuards = activeChartTrait(game) === "divine_wind";
  const leak = game.brokerTippedPirates;
  // [HORIZON 03] The Admiralty Envoy closes the harbor to escorts this round.
  const canEscort = escortAvailable(game);
  // [FLEET 07] A Warship's escort covers the ships still in port when it is
  // hired, so a fleetmate beside it is told to wait for it, or that it is done.
  const fleetCover = fleetEscortCoversPort(game)
    ? uiString("fleet_escort_covers", locale)
    : canEscort && fleetEscortNear(game)
      ? uiString("fleet_escort_near", locale)
      : null;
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
    <div className="pm-phase pm-phase-center">
      <PhaseMark
        icon="🏴‍☠️"
        tone="rose"
        title={zh ? "前方海盗出没" : "Pirate Waters Ahead"}
        lead={
          zh
            ? safe
              ? "本回合费用结算前，你的船队需要穿越险域。"
              : "本回合费用结算前，你的船队需要穿越险域。雇佣护航可确保安全通过，或冒险省下这笔钱。"
            : safe
              ? "Before this round's bills come due, your ship has to clear open water."
              : "Before this round's bills come due, your ship has to clear open water. Hire an escort to sail through safely, or risk it and save the Gold."
        }
      />
      {(leak || assessmentNote || fleetCover || windGuards) && (
        <div className="grid w-full max-w-[44rem] gap-2 text-left">
          {fleetCover && (
            <Notice tone="jade" icon="🛡️" data-fleet-escort>
              {fleetCover}
            </Notice>
          )}
          {windGuards && (
            <Notice tone="jade" icon="🌪️">
              {zh
                ? "神风守着这片海湾，本回合海盗袭扰不到此处，无需雇佣护航。"
                : "The Divine Wind guards this bay. No raid can reach you this round, so there is no need for an escort."}
            </Notice>
          )}
          {leak && !windGuards && (
            <Notice tone="amber" icon="🕵️">
              {zh
                ? "有牙行暗通海盗泄露了你的位置，袭扰概率已计入。"
                : "A corrupt broker leaked your position this round, so the odds below are already raised."}
            </Notice>
          )}
          {assessmentNote && (
            <Notice tone="amber" icon="⚖️">
              {assessmentNote}
            </Notice>
          )}
        </div>
      )}
      <Grid min="14rem" className="w-full max-w-[44rem] text-left">
        <div className="pm-card" data-tone={canEscort ? "jade" : undefined}>
          <StatTile
            tone={canEscort ? "jade" : "ink"}
            icon={<ShieldCheck />}
            label={
              canEscort
                ? zh
                  ? "安全通过，费用"
                  : "Safe passage for"
                : zh
                  ? "本回合护航"
                  : "Escorts this round"
            }
            value={
              canEscort
                ? `${escortCost} ${uiString("gold", locale)}`
                : zh
                  ? "无"
                  : "None"
            }
          />
          <p className="pm-wrap flex-1 text-xs text-muted-foreground">
            {canEscort
              ? zh
                ? `护航费按当前金币（${game.money}）的比例计算，金币越少费用越低。`
                : `Escort cost scales with your current Gold (${game.money}), so it's cheapest exactly when you have the least to lose.`
              : uiString("admiralty_forbids", locale)}
          </p>
          <Button
            size="lg"
            className="w-full"
            variant={canEscort && !safe ? "default" : "secondary"}
            disabled={!canEscort}
            onClick={() => act((g, l) => hireEscort(g, l))}
          >
            <ShieldCheck />
            {canEscort
              ? `${uiString("hire_escort", locale)}${zh ? "，" : ", "}${escortCost} ${uiString("gold", locale)}`
              : uiString("escorts_forbidden", locale)}
          </Button>
        </div>
        <div className="pm-card" data-tone={safe ? "jade" : "rose"}>
          <StatTile
            tone={safe ? "jade" : "rose"}
            icon={safe ? <ShieldCheck /> : <Skull />}
            label={zh ? "海盗发现你的概率" : "Chance pirates find you"}
            value={`${raidPct}%`}
          />
          <p className="pm-wrap flex-1 text-xs text-muted-foreground">
            {safe
              ? zh
                ? "本回合没有海盗能找到你，金币分文无忧。"
                : "No pirates can find you this round, so your Gold is safe."
              : raid.left > 0
                ? zh
                  ? `草船借箭：海盗若来，分文夺不走，留下的箭还能卖得 ${raid.left} 金币。`
                  : `Borrowed Arrows: if they do, they take nothing, and their arrows sell for ${raid.left} Gold.`
                : hasModule(game, "watertight_bulkheads")
                  ? zh
                    ? `一旦被发现，水密隔舱只容海盗夺走你一半的金币，即 ${raid.taken} 金币。`
                    : `If they do, your Watertight Bulkheads hold them to half your Gold: ${raid.taken}.`
                  : zh
                    ? "一旦被发现，海盗会夺走你船上的全部金币。"
                    : "If they do, they take all the Gold you have aboard."}
          </p>
          <Button
            size="lg"
            className="w-full"
            variant={safe ? "default" : "secondary"}
            onClick={() => act((g, l) => resolvePirateAttack(g, l))}
          >
            {safe ? <ShieldCheck /> : <Skull />}
            {safe
              ? zh
                ? "扬帆启航"
                : "Set Sail"
              : zh
                ? "冒险出航"
                : "Set Sail Anyway"}
          </Button>
        </div>
      </Grid>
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
  const zh = locale === "zh";
  const roster = WORKER_TYPES.map((w) => (game.workers[w.id] ?? []).length);
  const wagesDue = WORKER_TYPES.reduce(
    (sum, w, i) => sum + roster[i] * getHireCost(game, w.id),
    0,
  );
  const nWorkers = roster.reduce((sum, n) => sum + n, 0);
  // [HORIZON 04] The figure the round actually charges: the Lacquered Hull
  // curio lowers maintenance, and the bill shown has to match the bill paid.
  const maintCost = maintenanceDue(game);
  const extras = maintenanceExtras(game);
  const totalDue = wagesDue + maintCost;
  const canAfford = game.money >= totalDue;
  const balanceAfter = game.money - totalDue;

  // [HORIZON 03] The Imperial Assessment falls due after these bills, so the
  // demand is shown here, where the captain can still do something about it.
  const assessment = currentAssessment(game);
  const assessmentDemand = assessment ? scaledDemand(game, assessment) : null;
  const assessmentEdict = edictById(activeEdict(game));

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
    <div className="pm-phase">
      <PhaseHeader
        icon="🔧"
        tone="amber"
        title={uiString("phase_settlement", locale)}
        lead={
          game.pirateAttackResolved
            ? game.escortHired
              ? zh
                ? "🛡️ 已雇佣护航，本回合安全通过。"
                : "🛡️ Escort hired, you sailed through safely this round."
              : zh
                ? "🌊 本回合未雇佣护航。"
                : "🌊 You sailed without an escort this round."
            : undefined
        }
      />

      {!game.solo && backing.error && (
        <BoardError
          text={localizeServerText(backing.error, locale)}
          onClear={backing.clearError}
        />
      )}
      {!game.solo && aid.error && (
        <BoardError
          text={localizeServerText(aid.error, locale)}
          onClear={aid.clearError}
        />
      )}

      <Grid min="18rem" data-flow>
        <section className="pm-card gap-1" data-tone="amber">
          <h3 className="text-base font-bold">
            ⏳ {zh ? "本回合应付费用" : "Bills Due This Round"}
          </h3>
          <div className="pm-kv">
            <span>
              👥 <Term term="Wages">{uiString("wages", locale)}</Term> (
              {nWorkers} {zh ? "位匠人" : `artisan${nWorkers !== 1 ? "s" : ""}`}
              )
            </span>
            <span className="pm-num">
              {wagesDue} {uiString("gold", locale)}
            </span>
          </div>
          <div className="pm-kv">
            <span>
              🔧{" "}
              <Term term="Maintenance">{uiString("maintenance", locale)}</Term>
              {extras.map((extra) => (
                <span key={extra.name} className="block text-xs">
                  ↳{" "}
                  <Term term={extra.name}>
                    {zh ? (entityNameZh(extra.name) ?? extra.name) : extra.name}
                  </Term>{" "}
                  {extra.gold > 0 ? `+${extra.gold}` : `−${-extra.gold}`}{" "}
                  {uiString("gold", locale)}
                </span>
              ))}
            </span>
            <span className="pm-num">
              {maintCost} {uiString("gold", locale)}
            </span>
          </div>
          <div className="pm-kv text-base">
            <strong className="text-foreground">
              💸 {zh ? "应付总计" : "Total Due"}
            </strong>
            <span className="pm-num text-amber-ink">
              {totalDue} {uiString("gold", locale)}
            </span>
          </div>
        </section>

        <section className="pm-card gap-1">
          <h3 className="text-base font-bold">
            💹 {zh ? "资金概况" : "Balance Summary"}
          </h3>
          <div className="pm-kv">
            <span>{uiString("round_revenue", locale)}</span>
            <span className="pm-num text-jade-ink">
              +{game.roundRevenue} {uiString("gold", locale)}
            </span>
          </div>
          <div className="pm-kv">
            <span>{zh ? "当前资金" : "Current Funds"}</span>
            <span className="pm-num">
              {game.money} {uiString("gold", locale)}
            </span>
          </div>
          <div className="pm-kv text-base">
            <strong className="text-foreground">
              {zh ? "结算后" : "After Settlement"}
            </strong>
            <span
              className={cn(
                "pm-num",
                balanceAfter >= 0 ? "text-jade-ink" : "text-vermilion-ink",
              )}
            >
              {balanceAfter} {uiString("gold", locale)}
            </span>
          </div>
        </section>

        {assessment && assessmentDemand && (
          <section className="pm-card gap-1" data-tone="gold">
            <h3 className="text-base font-bold">
              ⚖️{" "}
              <Term term="Imperial Assessment">
                {uiString("assessment", locale)}
              </Term>{" "}
              ·{" "}
              {zh
                ? `第 ${assessment.leg} 航段`
                : `${uiString("leg", locale)} ${assessment.leg}`}
              {assessment.final ? (zh ? "（终审）" : " (final)") : ""}
            </h3>
            <p className="pm-wrap text-sm font-semibold">
              {describeDemand(assessmentDemand, locale)}
            </p>
            {describeDues(game, locale).map((line) => (
              <p
                key={line}
                className="pm-wrap text-sm font-semibold text-vermilion-ink"
              >
                {line}
              </p>
            ))}
            <p className="pm-wrap text-xs text-muted-foreground">
              {zh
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
          </section>
        )}

        {/* [HORIZON 01] A solo voyage has no harbor to ask for aid, and
            nobody to back or be backed by, so none of these boards exist
            there. */}
        {!game.solo && !canAfford && (
          <section className="pm-card" data-tone="rose">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <HandCoins aria-hidden className="size-[1.2em] shrink-0" />
              {zh
                ? "金币不够？向港内求助"
                : "Short on Gold? Ask the Harbor for Help"}
            </h3>
            {myRequest ? (
              <div className="pm-row">
                <span className="text-sm">
                  {zh ? (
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
                  variant="outline"
                  className="text-vermilion-ink"
                  onClick={() => aid.cancel()}
                >
                  {zh ? "取消" : "Cancel"}
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <QuantityInput
                  value={requestAmount}
                  onCommit={setRequestAmount}
                  min={1}
                  aria-label={zh ? "请求的借款金额" : "Loan amount to request"}
                  className="w-24"
                />
                <span className="min-w-0 flex-[1_1_7rem] text-muted-foreground">
                  {zh ? "金币，向另一位船长借入" : "Gold from another captain"}
                </span>
                <Button onClick={() => aid.post(requestAmount)}>
                  {zh ? "请求援助" : "Request Help"}
                </Button>
              </div>
            )}
            <p className="pm-wrap text-xs text-muted-foreground">
              {zh
                ? `若有人相助，借款会立即到账。你可以在航程结束前随时偿还，否则会在第 ${roundsFor(game.difficulty)} 回合自动扣除并转交给对方。`
                : `A loan transfers instantly if someone helps. Repay it any time before the voyage ends, or it's deducted automatically at Round ${roundsFor(game.difficulty)} and handed to them.`}
            </p>
          </section>
        )}

        {!game.solo && otherRequests.length > 0 && (
          <section className="pm-card" data-tone="tide">
            <h3 className="text-base font-bold">
              {zh ? "🆘 求助中的船长" : "🆘 Captains Asking for Help"}
            </h3>
            <ul className="grid gap-2">
              {otherRequests.map((r) => {
                const canHelp = game.money >= r.amount;
                return (
                  <li key={r.id} className="pm-row">
                    <span className="pm-wrap text-sm">
                      <b>{r.fromName}</b> {zh ? "需要" : "needs"}{" "}
                      <b className="pm-num text-vermilion-ink">
                        {r.amount} {uiString("gold", locale)}
                      </b>
                    </span>
                    <Button
                      size="sm"
                      variant={canHelp ? "default" : "secondary"}
                      disabled={!canHelp}
                      onClick={() => aid.help(r.id)}
                    >
                      {zh ? `借出 ${r.amount} 金币` : `Lend ${r.amount} Gold`}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {!game.solo && backableLoans.length > 0 && (
          <section className="pm-card" data-tone="tide">
            <h3 className="text-base font-bold">
              {zh ? "🛡️ 可担保的借款" : "🛡️ Loans You Could Back"}
            </h3>
            <ul className="grid gap-2">
              {backableLoans.map((l) => {
                const pledge = Math.min(
                  backAmounts[l.debtId] ?? l.amount,
                  l.amount,
                );
                const canBack = game.money >= pledge && pledge >= 1;
                return (
                  <li key={l.debtId} className="pm-row">
                    <span className="pm-wrap text-sm">
                      <b>{l.lenderName}</b> {zh ? "借给" : "lent"}{" "}
                      <b>{l.borrowerName}</b>{" "}
                      <b className="pm-num text-vermilion-ink">
                        {l.amount} {uiString("gold", locale)}
                      </b>
                    </span>
                    <div className="flex items-center gap-2">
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
                          zh
                            ? `为${l.lenderName}借给${l.borrowerName}的借款担保多少金币`
                            : `Gold to pledge backing ${l.lenderName}'s loan to ${l.borrowerName}`
                        }
                        className="h-(--control-h-sm) w-20"
                      />
                      <Button
                        size="sm"
                        variant={canBack ? "default" : "secondary"}
                        disabled={!canBack}
                        onClick={() => backing.offer(l.debtId, pledge)}
                      >
                        {zh ? `担保 ${pledge} 金币` : `Back ${pledge} Gold`}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="pm-wrap text-xs text-muted-foreground">
              {zh
                ? "担保的金币会立即托管，仅在借款真正违约时动用，且以你的担保额为限。若始终无需动用，金币会全额退回，并附上一笔声望奖励。"
                : "Pledged Gold is escrowed now, only spent if the loan actually defaults, up to what you pledged. Never called on? It all comes back, plus a small Reputation bonus."}
            </p>
          </section>
        )}
      </Grid>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          canAfford
            ? `${zh ? "结算费用：" : "Settle Bills, "}${totalDue} ${uiString("gold", locale)}`
            : zh
              ? `强制支付（有 ${game.money} 金币，应付 ${totalDue}）`
              : `Force Pay, ${game.money} of ${totalDue} Gold`
        }
        idleVariant="gold"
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
  act: Act;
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

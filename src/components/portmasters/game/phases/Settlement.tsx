"use client";

import type { Act } from "@/lib/useGameSession";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ITEM_NAMES_ZH, WORKER_TYPES, edictById } from "@/lib/game/constants";
import { useLocale, localeName, tn } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { entityNameZh } from "@/lib/i18n/pricingText";
import { uiString } from "@/lib/i18n/strings";
import { roundsFor } from "@/lib/game/difficulty";
import {
  assessmentGoldNeeded,
  currentAssessment,
  activeChartTrait,
  activeEdict,
  batchSize,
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
  raidOutcome,
  raidRisk,
  raidsTwice,
  resolvePirateAttack,
  scaledDemand,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { Picto } from "../../Picto";
import { Term } from "../../Term";
import { GoodTile, Notice } from "../../shared";
import { Stepper } from "../GoodPicker";
import {
  ActionBar,
  BoardError,
  DraftCard,
  DraftRow,
  ForwardButton,
  PhaseHeader,
  ReadyFooter,
  Sum,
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
  const risk = raidRisk(game);
  const raidPct = Math.round(risk * 100);
  // With no raid to fear, sailing on is the plain choice and says so.
  const safe = risk === 0;
  // Under Twice Woken the pirates look a second time.
  const twice = !safe && raidsTwice(game);
  const raid = raidOutcome(game);
  const windGuards = activeChartTrait(game) === "divine_wind";
  const leak = game.brokerTippedPirates;
  // The Admiralty Envoy closes the harbor to escorts this round.
  const canEscort = escortAvailable(game);
  // A Warship's escort covers the ships still in port when it is
  // hired, so a fleetmate beside it is told to wait for it, or that it is done.
  const fleetCover = fleetEscortCoversPort(game)
    ? uiString("fleet_escort_covers", locale)
    : canEscort && fleetEscortNear(game)
      ? uiString("fleet_escort_near", locale)
      : null;
  // The escort is paid from the same purse the Assessment checks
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
  // Neither way is taken before the captain has seen both. With one of them
  // closed, or nothing to fear, the other is plainly the way.
  const [picked, setPicked] = useState<"escort" | "sail" | null>(null);
  const way = !canEscort || (safe && picked === null) ? "sail" : picked;
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={zh ? "前方海盗出没" : "Pirate Waters Ahead"}
        lead={
          zh
            ? safe
              ? "本回合费用结算前，你的船队需要穿越险域。"
              : "本回合费用结算前，你的船队需要穿越险域。雇佣护航可确保安全通过，或冒险省下这笔钱。"
            : safe
              ? "Before this round's bills come due, your ship has to clear open water."
              : "Before the bills come due, your ship has to clear open water. Hire an escort, or risk it and save the Gold."
        }
      />
      {(leak || assessmentNote || fleetCover || windGuards) && (
        <div className="pm-notices">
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
      <DraftRow>
        <DraftCard
          icon="🛡️"
          data-raid="escort"
          title={zh ? "护航同行" : "Sail with an escort"}
          figure={
            canEscort
              ? `${escortCost} ${uiString("gold", locale)}`
              : zh
                ? "本回合无护航"
                : "None this round"
          }
          selected={way === "escort"}
          disabled={!canEscort}
          onSelect={() => setPicked("escort")}
        >
          {canEscort
            ? zh
              ? `必定安全通过。护航费按当前金币（${game.money}）的比例计算，金币越少费用越低。`
              : `Safe passage for certain. The fee scales with your current Gold (${game.money}), so it's cheapest exactly when you have the least to lose.`
            : uiString("admiralty_forbids", locale)}
        </DraftCard>
        <DraftCard
          icon="🏴‍☠️"
          data-raid="sail"
          title={zh ? "独自出航" : "Sail alone"}
          figure={zh ? `${raidPct}% 遇袭` : `${raidPct}% raid`}
          selected={way === "sail"}
          onSelect={() => setPicked("sail")}
        >
          {twice &&
            (zh
              ? "海寇再袭：海盗会搜寻两次，两次均已计入。"
              : "Twice Woken: they look twice, and both looks are counted. ")}
          {safe
            ? zh
              ? "本回合没有海盗能找到你，金币分文无忧。"
              : "No pirates can find you this round, so your Gold is safe."
            : raid.left > 0
              ? zh
                ? `草船借箭：海盗若来，分文夺不走，留下的箭还能卖得 ${raid.left} 金币。`
                : `Borrowed Arrows: if they find you, they take nothing, and their arrows sell for ${raid.left} Gold.`
              : hasModule(game, "watertight_bulkheads")
                ? zh
                  ? `一旦被发现，水密隔舱只容海盗夺走你一半的金币，即 ${raid.taken} 金币。`
                  : `If they find you, your Watertight Bulkheads hold them to half your Gold: ${raid.taken}.`
                : zh
                  ? "一旦被发现，海盗会夺走你船上的全部金币。"
                  : "If they find you, they take all the Gold you have aboard."}
        </DraftCard>
      </DraftRow>
      <ActionBar
        note={way ? undefined : zh ? "请先选择一种" : "Choose how to sail"}
      >
        <ForwardButton
          disabled={!way}
          next={zh ? "接下来结算费用" : "The bills come next"}
          aria-keyshortcuts="Control+Enter"
          onClick={() =>
            act((g, l) =>
              way === "escort" ? hireEscort(g, l) : resolvePirateAttack(g, l),
            )
          }
        >
          {way === "escort"
            ? `${uiString("hire_escort", locale)}${zh ? "，" : ", "}${escortCost} ${uiString("gold", locale)}`
            : way === "sail" && !safe
              ? zh
                ? "冒险出航"
                : "Set Sail Anyway"
              : uiString("set_sail", locale)}
        </ForwardButton>
      </ActionBar>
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
  // One pass over the whole roster, mirroring payWages in engine.ts rather
  // than listing artisans by hand. canAfford below decides whether the aid
  // request appears, so the total must include every artisan type.
  const { locale } = useLocale();
  const zh = locale === "zh";
  const roster = WORKER_TYPES.map((w) => (game.workers[w.id] ?? []).length);
  const wagesDue = WORKER_TYPES.reduce(
    (sum, w, i) => sum + roster[i] * getHireCost(game, w.id),
    0,
  );
  const nWorkers = roster.reduce((sum, n) => sum + n, 0);
  // The figure the round actually charges: the Lacquered Hull
  // curio lowers maintenance, and the bill shown has to match the bill paid.
  const maintCost = maintenanceDue(game);
  const extras = maintenanceExtras(game);
  const totalDue = wagesDue + maintCost;
  const canAfford = game.money >= totalDue;
  const balanceAfter = game.money - totalDue;

  // The Imperial Assessment falls due after these bills, so the
  // demand is shown here, where the captain can still do something about it.
  const assessment = currentAssessment(game);
  const assessmentDemand = assessment ? scaledDemand(game, assessment) : null;
  const assessmentEdict = edictById(activeEdict(game));

  const myRequest = aid.requests.find((r) => r.fromUserId === myUserId);
  const otherRequests = aid.requests.filter((r) => r.fromUserId !== myUserId);
  const shortfall = Math.max(1, totalDue - game.money);
  const [requestAmount, setRequestAmount] = useState(shortfall);

  // Only a loan neither side of, and not already
  // backed by someone else, is actually mine to back.
  const backableLoans = backing.loans.filter(
    (l) => l.borrowerId !== myUserId && l.lenderId !== myUserId && !l.backerId,
  );
  const [backAmounts, setBackAmounts] = useState<Record<string, number>>({});

  const gold = uiString("gold", locale);
  // What the day brought, told as it happened: the goods the looms finish
  // tonight, how the ship came through, what the orders paid.
  const arriving = new Map<string, number>();
  for (const w of WORKER_TYPES)
    for (const artisan of game.workers[w.id] ?? [])
      if (artisan.task)
        arriving.set(
          artisan.task,
          (arriving.get(artisan.task) ?? 0) + batchSize(game, artisan),
        );
  const delivered = game.completedOrders.length;

  return (
    <div className="pm-phase pm-settle">
      <PhaseHeader
        title={uiString("phase_settlement", locale)}
        lead={
          zh
            ? "一日将尽，成品入舱，费用到期。"
            : "The day is done. The goods come in and the bills come due."
        }
      />

      <section
        className="pm-sheet pm-ledger pm-scroll"
        aria-label={zh ? "账目" : "The ledger"}
        data-sea-block
      >
        <h3 className="pm-serif">
          {zh
            ? `第 ${game.currentRound} 回合账目`
            : `The ledger, Round ${game.currentRound}`}
        </h3>
        <dl className="pm-sums">
          <Sum
            label={
              delivered > 0 ? (
                <>
                  {zh ? "钱袋" : "In the purse"}
                  <small>
                    {zh
                      ? `其中 ${game.roundRevenue} 来自今日订单`
                      : `${game.roundRevenue} of it from today's orders`}
                  </small>
                </>
              ) : zh ? (
                "钱袋"
              ) : (
                "In the purse"
              )
            }
            value={game.money}
          />
          <div className="pm-sums-title">
            {zh ? "本回合应付费用" : "Bills Due This Round"}
          </div>
          <Sum
            label={
              <>
                <Term term="Wages">{uiString("wages", locale)}</Term>
                {zh
                  ? `，${nWorkers} 位匠人`
                  : `, ${nWorkers} ${nWorkers === 1 ? "artisan" : "artisans"}`}
              </>
            }
            value={-wagesDue}
          />
          <Sum
            label={
              <>
                <Term term="Maintenance">
                  {uiString("maintenance", locale)}
                </Term>
                {extras.map((extra) => (
                  <small key={extra.name}>
                    <Term term={extra.name}>
                      {zh
                        ? (entityNameZh(extra.name) ?? extra.name)
                        : extra.name}
                    </Term>{" "}
                    {extra.gold > 0 ? `+${extra.gold}` : `−${-extra.gold}`}{" "}
                    {gold}
                  </small>
                ))}
              </>
            }
            value={-maintCost}
          />
          <Sum
            total
            label={zh ? "结算后" : "After Settlement"}
            value={balanceAfter}
          />
        </dl>
        {assessment && assessmentDemand && (
          <div className="pm-ledger-court">
            <Picto glyph="assessment" />
            <div>
              <p>
                <strong>
                  <Term term="Imperial Assessment">
                    {uiString("assessment", locale)}
                  </Term>
                  {zh
                    ? `，第 ${assessment.leg} 航段`
                    : `, ${uiString("leg", locale)} ${assessment.leg}`}
                  {assessment.final ? (zh ? "（终审）" : " (final)") : ""}
                  {zh ? "：" : ": "}
                </strong>
                {describeDemand(assessmentDemand, locale)}
              </p>
              {describeDues(game, locale).map((line) => (
                <p key={line} className="font-semibold text-vermilion-ink">
                  {line}
                </p>
              ))}
              <p>
                {zh
                  ? "在工钱和维护费结算后检查。"
                  : "Checked after the wages and maintenance above are paid."}
                {assessmentEdict && (
                  <>
                    {" "}
                    <Term term={assessmentEdict.name}>
                      {tn(assessmentEdict, "name", locale)}
                    </Term>
                    {zh ? "：" : ": "}
                    {tn(assessmentEdict, "desc", locale)}
                  </>
                )}
              </p>
            </div>
          </div>
        )}
      </section>

      <div className="pm-settle-side">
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

        {/* A solo voyage has no harbor to ask for aid, and nobody to back or
            be backed by, so none of these boards exist there. */}
        {!game.solo && !canAfford && (
          <section className="pm-sheet pm-help" data-sea-block>
            <h3 className="pm-serif">
              {zh
                ? "金币不够？向港内求助"
                : "Short on Gold? Ask the harbor for help"}
            </h3>
            {myRequest ? (
              <div className="pm-help-row">
                <span>
                  {zh ? (
                    <>
                      正在等待船长借你 <b>{myRequest.amount} 金币</b>…
                    </>
                  ) : (
                    <>
                      Waiting for a captain to lend you{" "}
                      <b>{myRequest.amount} Gold</b>…
                    </>
                  )}
                </span>
                <Button variant="secondary" onClick={() => aid.cancel()}>
                  {zh ? "取消" : "Cancel"}
                </Button>
              </div>
            ) : (
              <div className="pm-help-row">
                <Stepper
                  value={requestAmount}
                  onChange={setRequestAmount}
                  label={zh ? "请求的借款金额" : "Loan amount to request"}
                />
                <Button onClick={() => aid.post(requestAmount)}>
                  {zh ? "请求援助" : "Request Help"}
                </Button>
              </div>
            )}
            <p className="pm-help-note">
              {zh
                ? `若有人相助，借款会立即到账。你可以在航程结束前随时偿还，否则会在第 ${roundsFor(game.difficulty)} 回合自动扣除并转交给对方。`
                : `A loan transfers instantly if someone helps. Repay it any time before the voyage ends, or it's deducted automatically at Round ${roundsFor(game.difficulty)} and handed to them.`}
            </p>
          </section>
        )}

        {!game.solo && otherRequests.length > 0 && (
          <section className="pm-sheet pm-help" data-sea-block>
            <h3 className="pm-serif">
              {zh ? "求助中的船长" : "Captains asking for help"}
            </h3>
            <ul>
              {otherRequests.map((r) => (
                <li key={r.id} className="pm-help-row">
                  <span className="pm-wrap">
                    <b>{r.fromName}</b> {zh ? "需要" : "needs"}{" "}
                    <b className="pm-num text-vermilion-ink">
                      {r.amount} {gold}
                    </b>
                  </span>
                  <Button
                    disabled={game.money < r.amount}
                    onClick={() => aid.help(r.id)}
                  >
                    {zh ? `借出 ${r.amount} 金币` : `Lend ${r.amount} Gold`}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!game.solo && backableLoans.length > 0 && (
          <section className="pm-sheet pm-help" data-sea-block>
            <h3 className="pm-serif">
              {zh ? "可担保的借款" : "Loans you could back"}
            </h3>
            <ul>
              {backableLoans.map((l) => {
                const pledge = Math.min(
                  backAmounts[l.debtId] ?? l.amount,
                  l.amount,
                );
                return (
                  <li key={l.debtId} className="pm-help-row">
                    <span className="pm-wrap">
                      <b>{l.lenderName}</b> {zh ? "借给" : "lent"}{" "}
                      <b>{l.borrowerName}</b>{" "}
                      <b className="pm-num text-vermilion-ink">
                        {l.amount} {gold}
                      </b>
                    </span>
                    <Stepper
                      value={pledge}
                      onChange={(v) =>
                        setBackAmounts((prev) => ({
                          ...prev,
                          [l.debtId]: Math.min(v, l.amount),
                        }))
                      }
                      max={l.amount}
                      label={
                        zh
                          ? `为${l.lenderName}借给${l.borrowerName}的借款担保多少金币`
                          : `Gold to pledge backing ${l.lenderName}'s loan to ${l.borrowerName}`
                      }
                    />
                    <Button
                      disabled={game.money < pledge || pledge < 1}
                      onClick={() => backing.offer(l.debtId, pledge)}
                    >
                      {zh ? `担保 ${pledge} 金币` : `Back ${pledge} Gold`}
                    </Button>
                  </li>
                );
              })}
            </ul>
            <p className="pm-help-note">
              {zh
                ? "担保的金币会立即托管，仅在借款真正违约时动用，且以你的担保额为限。若始终无需动用，金币会全额退回，并附上一笔声望奖励。"
                : "Pledged Gold is escrowed now, only spent if the loan actually defaults, up to what you pledged. Never called on? It all comes back, plus a small Reputation bonus."}
            </p>
          </section>
        )}

        <ul className="pm-day">
          {[...arriving].map(([good, n]) => (
            <li key={good} className="pm-ink" data-sea-block>
              <GoodTile item={good} />
              <span>
                <strong>
                  {localeName(good, ITEM_NAMES_ZH, locale)} ×{n}
                </strong>
                <span>
                  {zh ? "今晚完工入舱" : "Finished tonight, into the hold"}
                </span>
              </span>
            </li>
          ))}
          {game.pirateAttackResolved && (
            <li className="pm-ink" data-sea-block>
              <span className="pm-tracker-mark" aria-hidden>
                <Picto glyph={game.escortHired ? "🛡️" : "🌊"} />
              </span>
              <span>
                <strong>
                  {game.escortHired
                    ? zh
                      ? "护航同行"
                      : "Escort hired"
                    : zh
                      ? "独自出航"
                      : "No escort"}
                </strong>
                <span>
                  {game.escortHired
                    ? zh
                      ? "本回合安全通过"
                      : "You sailed through safely"
                    : zh
                      ? "本回合未雇佣护航"
                      : "You sailed alone this round"}
                </span>
              </span>
            </li>
          )}
          {delivered > 0 && (
            <li className="pm-ink" data-sea-block>
              <span className="pm-tracker-mark" aria-hidden>
                <Picto glyph="orders" />
              </span>
              <span>
                <strong>
                  {zh
                    ? `交付 ${delivered} 笔订单`
                    : `${delivered} ${delivered === 1 ? "order" : "orders"} delivered`}
                </strong>
                <span>
                  {zh
                    ? `收入 ${game.roundRevenue} 金币`
                    : `They paid ${game.roundRevenue} Gold`}
                </span>
              </span>
            </li>
          )}
        </ul>
      </div>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        idleLabel={
          canAfford
            ? zh
              ? `结算费用，${totalDue} 金币`
              : `Settle bills, ${totalDue} Gold`
            : zh
              ? `强制支付，${game.money} / ${totalDue}`
              : `Force Pay, ${game.money} of ${totalDue}`
        }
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

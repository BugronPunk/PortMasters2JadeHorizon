"use client";

import type { Act } from "@/lib/useGameSession";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  ITEM_NAMES_ZH,
  edictById,
  helperReputationCapFor,
} from "@/lib/game/constants";
import { useLocale, localeName, tn, type Locale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { entityNameZh } from "@/lib/i18n/pricingText";
import { uiString } from "@/lib/i18n/strings";
import {
  FINAL_ASSESSMENT_REPUTATION,
  assessmentGoldNeeded,
  assessmentPreview,
  currentAssessment,
  activeEdict,
  describeDemand,
  describeDues,
  describeEdict,
  escortAvailable,
  escortCost as escortCostFor,
  finishSettlement,
  fleetEscortCoversPort,
  fleetEscortNear,
  hasCurio,
  hasModule,
  hireEscort,
  impoundsOnFail,
  maintenanceExtras,
  quietCrossingGold,
  raidOutcome,
  raidProtection,
  raidRisk,
  raidsTwice,
  resolvePirateAttack,
  sailsInFleet,
  scaledDemand,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import type { PublicUser } from "@/lib/api";
import { Picto } from "../../Picto";
import { Term } from "../../Term";
import { GoodTile, Notice } from "../../shared";
import { Stepper } from "../GoodPicker";
import { roundDues } from "../roundDues";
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
  const { locale } = useLocale();
  const zh = locale === "zh";
  const escortCost = escortCostFor(game);
  const risk = raidRisk(game);
  const percent = Math.round(risk * 10_000) / 100;
  const raidPct =
    Math.abs(risk * 100 - percent) > 1e-9 ? `≈${percent}` : percent;
  const safe = risk === 0;
  const twice = !safe && raidsTwice(game);
  const raid = raidOutcome(game);
  const protection = raidProtection(game);
  const windGuards = protection === "wind";
  const safePassage =
    protection === "quiet"
      ? zh
        ? "赤帆处于海上太平阶段，本回合海盗不会出没。"
        : "The Red Sails are at Quiet Seas. No raids this round."
      : protection === "ward"
        ? zh
          ? "逢凶化吉会击退每个航段第一回合的海盗。"
          : "Fortune Turns drives off raids on the first round of each leg."
        : zh
          ? "本回合没有海盗能找到你。"
          : "No pirates can find you this round.";
  const leak = game.brokerTippedPirates && !safe;
  // Cover may arrive while a captain is choosing. Drop any pending paid
  // selection as soon as their Warship has paid on behalf of the port.
  const covered = protection === "warship";
  const canEscort = escortAvailable(game);
  // The Warship's captain may be exempt from the Envoy even when this
  // captain isn't, or vice versa. Check the shared Edict for the notice.
  const fleetCover = covered
    ? uiString("fleet_escort_covers", locale)
    : !safe && fleetEscortNear(game)
      ? uiString(
          currentAssessment(game)?.edict === "admiralty_envoy"
            ? "fleet_escort_envoy"
            : "fleet_escort_near",
          locale,
        )
      : null;
  const goldNeeded = assessmentGoldNeeded(game);
  const bills = roundDues(game).total;
  // The Cage and the arrows are mutually exclusive outcomes. An escort
  // earns neither. Never declare a shortfall that either result can cover.
  const quietGold = quietCrossingGold(game);
  const bestWithout =
    game.money - bills + Math.max(quietGold, safe ? 0 : raid.left);
  const leftWith = game.money - bills - escortCost;
  const warnWithout = bestWithout < goldNeeded;
  const balance = warnWithout ? bestWithout : leftWith;
  let assessmentNote: string | null = null;
  if (goldNeeded > 0 && (warnWithout || canEscort) && balance < goldNeeded) {
    // A negative projection is a bill shortfall. A Cicada covers the
    // difference and leaves the purse empty before the Assessment.
    if (balance < 0) {
      assessmentNote = zh
        ? `${warnWithout ? "不雇护航，最少也" : "雇了护航，"}还差 ${-balance} 金币才能付清工钱和维护费。`
        : `${warnWithout ? "Even on your best unescorted crossing," : "With an escort,"} you would be ${-balance} Gold short on bills.`;
      assessmentNote += hasCurio(game, "jade_cicada")
        ? zh
          ? `翠玉金蝉会补足费用，考核时剩 0 金币，需 ${goldNeeded} 金币。`
          : ` The Jade Cicada would cover the bills, leaving 0 Gold for the Assessment. You need ${goldNeeded} Gold.`
        : zh
          ? `若未补足，将在考核前破产。考核另需 ${goldNeeded} 金币。`
          : ` Cover the gap to avoid bankruptcy. The Assessment needs another ${goldNeeded} Gold.`;
    } else if (warnWithout) {
      assessmentNote = zh
        ? `不雇护航，付完工钱和维护费后你最多剩 ${balance} 金币，不够本回合考核所需的 ${goldNeeded} 金币。`
        : `Without an escort you could hold at most ${balance} Gold after wages and maintenance, short of the ${goldNeeded} Gold this round's Assessment needs.`;
    } else {
      assessmentNote = zh
        ? `雇了护航，付完工钱和维护费后你只剩 ${balance} 金币，不够本回合考核所需的 ${goldNeeded} 金币。`
        : `With an escort you would hold ${balance} Gold after wages and maintenance, short of the ${goldNeeded} Gold this round's Assessment needs.`;
    }
  }
  const [picked, setPicked] = useState<"escort" | "sail" | null>(null);
  const way = !canEscort || (safe && picked === null) ? "sail" : picked;
  return (
    <div className="pm-phase">
      <PhaseHeader
        title={
          safe
            ? zh
              ? "平安渡海"
              : "Safe Passage"
            : zh
              ? "前方海盗出没"
              : "Pirate Waters Ahead"
        }
        lead={
          zh
            ? safe || !canEscort
              ? "穿过这片海域后，再结算本回合的费用。"
              : "本回合费用结算前，你的船队需要穿越险域。雇佣护航可确保安全通过，或冒险省下这笔钱。"
            : safe || !canEscort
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
          {leak && (
            <Notice tone="amber" icon="🕵️">
              {zh
                ? "有牙行暗通海盗泄露了你的位置，袭扰概率已计入。"
                : "A corrupt broker leaked your position. The odds below include the extra risk."}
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
              : covered
                ? zh
                  ? "已有护航"
                  : "Already covered"
                : zh
                  ? "你无法雇佣"
                  : "You cannot hire"
          }
          selected={way === "escort"}
          disabled={!canEscort}
          onSelect={() => setPicked("escort")}
        >
          {canEscort
            ? zh
              ? `必定安全通过。护航费按当前金币（${game.money}）的比例计算，金币越少费用越低。`
              : `Safe passage for certain. The fee scales with your current Gold (${game.money}), so it's cheapest exactly when you have the least to lose.`
            : covered
              ? zh
                ? "护航战船已付费。"
                : "Your Warship has paid the fee."
              : uiString("admiralty_forbids", locale)}
        </DraftCard>
        <DraftCard
          icon="🏴‍☠️"
          data-raid="sail"
          title={
            covered
              ? zh
                ? "随船队出航"
                : "Sail with the convoy"
              : zh
                ? "独自出航"
                : "Sail alone"
          }
          figure={zh ? `${raidPct}% 遇袭` : `${raidPct}% raid`}
          selected={way === "sail"}
          onSelect={() => setPicked("sail")}
        >
          {twice &&
            (zh
              ? "海寇再袭：海盗第一次没找到你才会再次搜寻，概率已计入。"
              : "Twice Woken gives pirates a second look if the first misses. Both chances are included. ")}
          {safe
            ? safePassage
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
          {quietGold > 0 &&
            (zh
              ? `金丝蟋蟀笼：未雇护航且未遇海盗可得 ${quietGold} 金币。`
              : ` Cricket Cage pays ${quietGold} Gold if you hire no escort and no raid comes.`)}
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
              way === "escort" && !fleetEscortCoversPort(g)
                ? hireEscort(g, l)
                : resolvePirateAttack(g, l),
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

function CrossingSummary({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { result, delta } = game.roundCrossing ?? {};
  const covered = result === "covered" || game.escortHired;
  const labels = {
    escort: zh ? "护航同行" : "Escort hired",
    covered: zh ? "护航战船掩护" : "Warship escort",
    clear: zh ? "海面清明" : "Clear seas",
    raid: zh ? "海盗袭扰" : "Pirate raid",
    bulkheads: zh ? "水密隔舱" : "Watertight Bulkheads",
    arrows: zh ? "草船借箭" : "Borrowed Arrows",
  };
  const cricket = (result === "clear" || result === "covered") && !!delta;
  return (
    <li className="pm-ink" data-sea-block>
      <span className="pm-tracker-mark" aria-hidden>
        <Picto glyph={covered ? "🛡️" : result === "raid" ? "🏴‍☠️" : "🌊"} />
      </span>
      <span>
        <strong>
          {result
            ? labels[result]
            : game.escortHired
              ? labels.escort
              : zh
                ? "已通过海域"
                : "Crossing complete"}
        </strong>
        {delta === 0 ? (
          <span>{zh ? "金币无变化" : "No Gold change"}</span>
        ) : (
          delta !== undefined && (
            <span>
              {cricket && (zh ? "金丝蟋蟀笼 " : "Cricket Cage ")}
              {delta > 0 ? "+" : "−"}
              {Math.abs(delta)} {uiString("gold", locale)}
            </span>
          )
        )}
      </span>
    </li>
  );
}

export function forcedPaymentLabel(
  money: number,
  wagesDue: number,
  totalDue: number,
  locale: Locale,
) {
  // Wages must be paid in full. Only maintenance accepts a partial payment.
  const paid = money < wagesDue ? 0 : money;
  return locale === "zh"
    ? `强制支付，${paid} / ${totalDue}`
    : `Force Pay, ${paid} of ${totalDue}`;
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
  const { locale } = useLocale();
  const zh = locale === "zh";
  const {
    artisans: nWorkers,
    wages: wagesDue,
    maintenance: maintCost,
    total: totalDue,
  } = roundDues(game);
  const extras = maintenanceExtras(game);
  const canAfford = game.money >= totalDue;
  const { balanceAfterBills, cicada, verdict, charge } = assessmentPreview(
    game,
    totalDue,
  );

  const assessment = currentAssessment(game);
  const assessmentDemand = assessment ? scaledDemand(game, assessment) : null;
  const assessmentEdict = edictById(activeEdict(game));
  const edictText =
    assessmentEdict && describeEdict(game, assessmentEdict, locale);
  const fleet = sailsInFleet(game);
  // Other ships can still change the Treasury before the shared advance.
  const stores =
    wagesDue > 0 &&
    game.fleetRole?.openStores &&
    game.fleetRole.epoch === game.voyageEpoch &&
    game.fleetRole.round === game.currentRound;
  const balance = stores ? game.money - totalDue : balanceAfterBills;
  let failure: string | undefined;
  if (verdict === "failed") {
    if (impoundsOnFail(game))
      failure = zh
        ? "按目前情况，考核失败，船只将被扣押。"
        : "As things stand, you will fail and your ship will be impounded.";
    else if (assessment?.final)
      failure = zh
        ? `按目前情况，航程将结束，无法获得额外的 ${FINAL_ASSESSMENT_REPUTATION} 声望。`
        : `As things stand, you will finish without the ${FINAL_ASSESSMENT_REPUTATION} Reputation bonus.`;
    else
      failure = zh
        ? "按目前情况，考核失败，你将受到朝廷监视。"
        : "As things stand, you will fail and sail Under Watch.";
  }

  const payment = totalDue + charge;
  let label = zh
    ? `结算费用，${payment} 金币`
    : `Settle bills, ${payment} Gold`;
  if (stores) label = zh ? "随船队结算费用" : "Settle with the Fleet";
  else if (charge > 0)
    label = zh
      ? `结算费用及考核，共 ${payment} 金币`
      : `Settle bills, ${payment} Gold total`;
  else if (cicada)
    label = zh ? "结算费用，使用翠玉金蝉" : "Settle bills with Jade Cicada";
  else if (!canAfford && fleet)
    label = zh ? "结算费用，检查船队救援" : "Settle bills, check Rescue";
  else if (!canAfford)
    label = forcedPaymentLabel(game.money, wagesDue, totalDue, locale);

  let next: string | undefined;
  if (fleet && (assessment || !canAfford || stores))
    next = zh ? "等待船队共同结算" : "The Fleet settles together";
  else if (!canAfford && !cicada)
    next = zh ? "破产将结束你的航程" : "Bankruptcy ends your voyage";
  else if (verdict === "failed" && impoundsOnFail(game))
    next = zh ? "船只被扣押，航程结束" : "Impoundment ends your voyage";
  else if (verdict === "passed" && !assessment?.final)
    next = zh ? "通过本航段考核" : "Pass this leg's Assessment";

  const myRequest = aid.requests.find((r) => r.fromUserId === myUserId);
  const otherRequests = aid.requests.filter((r) => r.fromUserId !== myUserId);
  const shortfall = Math.max(1, totalDue - game.money);
  const [requestAmount, setRequestAmount] = useState(shortfall);

  const backableLoans = backing.loans.filter(
    (l) => l.borrowerId !== myUserId && l.lenderId !== myUserId && !l.backerId,
  );
  const [backAmounts, setBackAmounts] = useState<Record<string, number>>({});
  const cap = helperReputationCapFor(game.difficulty);
  const remaining = Math.max(0, cap - game.helperReputationEarned);
  const rewardNote = zh
    ? `本航程放贷和担保共用的声望额度还剩 ${remaining}/${cap} 点。`
    : `${remaining} of ${cap} Reputation still available for lending and backing combined this voyage.`;

  const gold = uiString("gold", locale);
  const arriving = Object.entries(game.roundProduction ?? {});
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
          <Sum label={zh ? "钱袋" : "In the purse"} value={game.money} />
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
                        ? (entityNameZh(extra.name) ?? "维护费调整")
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
          {cicada && !stores && (
            <Sum
              label={
                zh ? "翠玉金蝉补足差额" : "Jade Cicada covers the shortfall"
              }
              value={totalDue - game.money}
            />
          )}
          <Sum
            total
            label={
              stores
                ? zh
                  ? "金库补贴工钱前的余额"
                  : "Balance before Treasury support"
                : balance < 0
                  ? zh
                    ? "费用缺口"
                    : "Bill shortfall"
                  : zh
                    ? "扣除工钱和维护费后"
                    : "After wages and maintenance"
            }
            value={balance}
          />
          {charge > 0 && (
            <>
              <Sum
                label={zh ? "考核缴款" : "Assessment payment"}
                value={-charge}
              />
              <Sum
                total
                label={zh ? "考核后" : "After Assessment"}
                value={balanceAfterBills - charge}
              />
            </>
          )}
        </dl>
        {stores && (
          <p>
            {zh
              ? `开仓放粮会先用结算时的金库余款支付工钱，最多 ${wagesDue} 金币。`
              : `Open the Stores pays up to ${wagesDue} Gold of your wages first, depending on the Treasury balance at Settlement.`}
          </p>
        )}
        {!fleet && !cicada && wagesDue > 0 && game.money < wagesDue && (
          <p>
            {zh
              ? "工钱须全额支付。若仍付不起，匠人将罢工，本回合不扣工钱和维护费，航程结束。"
              : "Wages must be paid in full. If you still fall short, the crew will strike and your voyage will end without paying wages or maintenance."}
          </p>
        )}
        {cicada && (
          <p>
            {zh
              ? "若支付时仍有缺口，将消耗翠玉金蝉，金币归零，本回合免缴所得税。"
              : "If you still fall short, the Jade Cicada will be spent. You will have 0 Gold and owe no income tax this round."}
          </p>
        )}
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
                {describeDemand(assessmentDemand, locale, game)}
              </p>
              {describeDues(game, locale).map((line) => (
                <p key={line} className="font-semibold text-vermilion-ink">
                  {line}
                </p>
              ))}
              {failure && (
                <p className="font-bold text-vermilion-ink">{failure}</p>
              )}
              <p>
                {zh
                  ? "在工钱和维护费结算后检查。"
                  : "Checked after the wages and maintenance above are paid."}
                {assessmentEdict && (
                  <>
                    {" "}
                    <Term term={assessmentEdict.name} content={edictText}>
                      {tn(assessmentEdict, "name", locale)}
                    </Term>
                    {zh ? "：" : ": "}
                    {edictText}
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
                ? "借款立即到账，可随时在「费用」页偿还。航程结束时，即使提前结束，也会自动用剩余金币还款。未还清则视为违约。"
                : "Loans arrive immediately. Repay from Dues at any time. When your voyage ends, even early, your remaining Gold goes toward unpaid loans. Any shortfall counts as a default."}
            </p>
          </section>
        )}

        {!game.solo && otherRequests.length > 0 && (
          <section className="pm-sheet pm-help" data-sea-block>
            <h3 className="pm-serif">
              {zh ? "求助中的船长" : "Captains asking for help"}
            </h3>
            <p className="pm-help-note">{rewardNote}</p>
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
                ? "保金立即托管，仅在违约时用于填补缺口，余款退回。整笔保金都未动用时，可在额度内获得声望。"
                : "Pledged Gold is held now. It covers any default up to your pledge. You get the rest back. Only a completely unused pledge can earn Reputation. "}
              {rewardNote}
            </p>
          </section>
        )}

        <ul className="pm-day">
          {arriving.map(([good, n]) => (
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
          <CrossingSummary game={game} />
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
                    : `Revenue: ${game.roundRevenue} Gold`}
                </span>
              </span>
            </li>
          )}
        </ul>
      </div>

      <ReadyFooter
        phaseSync={phaseSync}
        members={members}
        next={next}
        idleLabel={label}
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

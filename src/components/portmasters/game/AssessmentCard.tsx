"use client";

import { ITEM_NAMES_ZH, PORT_NAMES_ZH, edictById } from "@/lib/game/constants";
import {
  assessmentDues,
  describeDemand,
  describeDues,
  hasOrigin,
  levyGoods,
  nextAssessment,
  openTerms,
  scaledDemand,
  termsOffered,
} from "@/lib/game/engine";
import type { AssessmentDemand, GameState } from "@/lib/game/types";
import { localeName, tn, useLocale } from "@/lib/i18n";
import { GoodTile } from "../shared";
import { Term } from "../Term";
import { roundDues } from "./roundDues";

/**
 * [HORIZON 03] What the assessor will ask for next, and how the captain stands
 * against it. The demand is scaledDemand's, every adjustment already applied,
 * so the figure here is the one the captain is held to.
 *
 * It is measured against the voyage as it will stand once the marked lots and
 * orders are settled. Selling the Emperor's Tea therefore shows here the moment
 * the order is marked, not at Settlement.
 */
export function AssessmentCard({ after }: { after: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (after.mode !== "horizon") return null;
  const upcoming = nextAssessment(after);
  if (!upcoming) return null;
  const demand = scaledDemand(after, upcoming);
  const now = upcoming.round === after.currentRound;
  const goods = levyGoods(after);
  const edict = edictById(upcoming.edict);
  const open = openTerms(after);
  return (
    <section className="pm-assessment" data-now={now || undefined}>
      <div className="pm-assessment-head">
        <span className="pm-assessment-mark" aria-hidden>
          ⚖️
        </span>
        <div className="min-w-0">
          <h2 className="pm-serif">
            <Term term="Imperial Assessment">
              {now
                ? zh
                  ? "本回合朝廷考核"
                  : "Assessment this round"
                : zh
                  ? `第 ${upcoming.round} 回合朝廷考核`
                  : `Round ${upcoming.round} Assessment`}
            </Term>
          </h2>
          <p>
            {open
              ? zh
                ? "二选一，在海图上选定"
                : "Your choice of two, on the Sea Chart"
              : asks(demand, zh)}
          </p>
        </div>
      </div>
      {open && (
        <ul>
          {termsOffered(after, open).map((offered, i) => (
            <li key={i}>
              <span>{describeDemand(offered, locale)}</span>
            </li>
          ))}
        </ul>
      )}
      {goods && (
        <ul>
          {goods.map(({ good, needed, short }) => (
            <li key={good} data-short={short > 0 || undefined}>
              <GoodTile item={good} size={28} />
              <span>{localeName(good, ITEM_NAMES_ZH, locale)}</span>
              <strong>
                {short > 0
                  ? zh
                    ? `已有 ${needed - short}/${needed}，缺 ${short}`
                    : `${needed - short} of ${needed}, ${short} short`
                  : zh
                    ? `${needed} 件已齐`
                    : `All ${needed} aboard`}
              </strong>
            </li>
          ))}
        </ul>
      )}
      {!goods && !open && <Standing game={after} demand={demand} now={now} />}
      {describeDues(after, locale).map((line) => (
        <p key={line} className="font-bold text-vermilion-ink">
          {line}
        </p>
      ))}
      {edict && (
        <p className="pm-assessment-edict">
          <span aria-hidden>{edict.icon}</span>{" "}
          <Term term={edict.name}>{tn(edict, "name", locale)}</Term>
          {hasOrigin(after, "uncrowned_emperor") ? (
            zh ? (
              "：此敕令对你无效。"
            ) : (
              ": this Edict does not bind you."
            )
          ) : (
            <>
              {zh ? "：" : ": "}
              {tn(edict, "desc", locale)}
            </>
          )}
        </p>
      )}
    </section>
  );
}

// The demand in one line. A Levy names its goods in the list below instead.
function asks(d: AssessmentDemand, zh: boolean): string {
  if (d.kind === "levy")
    return zh
      ? `送到${PORT_NAMES_ZH[d.port] ?? d.port}`
      : `Deliver at ${d.port}`;
  if (d.kind === "tribute")
    return zh ? `缴纳贡金 ${d.gold} 金币` : `Pay a Tribute of ${d.gold} Gold`;
  if (d.feat === "orders")
    return zh
      ? `该回合完成 ${d.count} 笔交易订单`
      : `Deliver ${d.count} trade orders that round`;
  return zh
    ? `支付工钱和维护费后仍有 ${d.gold} 金币`
    : `Hold ${d.gold} Gold after wages and upkeep`;
}

// How the captain stands, for a demand that counts Gold or orders. Before the
// round of the Assessment only the orders of that round count, and the purse
// will have changed, so nothing is claimed about either until then.
function Standing({
  game,
  demand,
  now,
}: {
  game: GameState;
  demand: AssessmentDemand;
  now: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (!now) return null;
  let met: boolean;
  let text: string;
  if (demand.kind === "levy") {
    // levyGoods has nothing left to list once the Levy is delivered.
    met = true;
    text = zh ? "征课已交付" : "The Levy is delivered";
  } else if (demand.kind === "feat" && demand.feat === "orders") {
    const done = game.orderCount;
    met = done >= demand.count;
    text = met
      ? zh
        ? `已完成 ${done} 笔`
        : `${done} delivered`
      : zh
        ? `已完成 ${done}/${demand.count}`
        : `${done} of ${demand.count} delivered`;
  } else {
    const left = game.money - roundDues(game).total;
    const lacks = demand.gold + assessmentDues(game) - left;
    met = lacks <= 0;
    text = met
      ? zh
        ? "扣除应付后足够"
        : "Covered after what is due"
      : zh
        ? `扣除应付后还差 ${lacks} 金币`
        : `${lacks} Gold short after what is due`;
  }
  return (
    <ul>
      <li data-short={!met || undefined}>
        <strong>{text}</strong>
      </li>
    </ul>
  );
}

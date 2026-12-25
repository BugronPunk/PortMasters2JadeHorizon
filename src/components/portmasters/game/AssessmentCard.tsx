"use client";

import { Check } from "lucide-react";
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
import { Picto } from "../Picto";
import { GoodTile } from "../shared";
import { Term } from "../Term";
import { roundDues } from "./roundDues";

// The next Assessment and how the voyage stands against it, or null where
// there is none ahead. The demand is scaledDemand's, every adjustment already
// applied, so the figure here is the one the captain is held to.
function upcomingAssessment(after: GameState) {
  if (after.mode !== "horizon" || after.phase === 0) return null;
  const upcoming = nextAssessment(after);
  if (!upcoming) return null;
  return {
    round: upcoming.round,
    edict: edictById(upcoming.edict),
    demand: scaledDemand(after, upcoming),
    now: upcoming.round === after.currentRound,
    goods: levyGoods(after),
    open: openTerms(after),
  };
}

/**
 * What the assessor will ask for next, and how the captain stands
 * against it.
 *
 * It is measured against the voyage as it will stand once the marked lots and
 * orders are settled. Selling the Emperor's Tea therefore shows here the moment
 * the order is marked, not at Settlement.
 */
export function AssessmentCard({ after }: { after: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const ahead = upcomingAssessment(after);
  if (!ahead) return null;
  const { round, edict, demand, now, goods, open } = ahead;
  return (
    <section className="pm-assessment" data-now={now || undefined}>
      <div className="pm-assessment-head">
        <Picto glyph="assessment" />
        <div className="min-w-0">
          <h2 className="pm-serif">
            <Term term="Imperial Assessment">
              {now
                ? zh
                  ? "本回合朝廷考核"
                  : "Assessment this round"
                : zh
                  ? `第 ${round} 回合朝廷考核`
                  : `Round ${round} Assessment`}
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
        <ul className="pm-assessment-terms">
          {termsOffered(after, open).map((offered, i) => (
            <li key={i}>{describeDemand(offered, locale)}</li>
          ))}
        </ul>
      )}
      {goods && (
        <ul>
          {goods.map(({ good, needed, short }) => (
            <li key={good} data-short={short > 0 || undefined}>
              <GoodTile item={good} size={40} />
              <div>
                <span>{localeName(good, ITEM_NAMES_ZH, locale)}</span>
                <strong>
                  {short > 0
                    ? zh
                      ? `${needed - short}/${needed}`
                      : `${needed - short} of ${needed}`
                    : zh
                      ? `${needed} 件已齐`
                      : `All ${needed} aboard`}
                </strong>
                <span className="pm-assessment-bar" aria-hidden>
                  <span
                    style={{ width: `${((needed - short) / needed) * 100}%` }}
                  />
                </span>
              </div>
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
          <Picto glyph={edict.icon} />
          <span>
            <Term term={edict.name}>{tn(edict, "name", locale)}</Term>
            {hasOrigin(after, "uncrowned_emperor") ? (
              zh ? (
                "：此敕令对你无效。"
              ) : (
                ": this Edict does not bind you."
              )
            ) : (
              <span className="pm-assessment-means">
                {zh ? "：" : ": "}
                {tn(edict, "desc", locale)}
              </span>
            )}
          </span>
        </p>
      )}
    </section>
  );
}

/**
 * The same on one line, for a screen with no room to keep the whole of it in
 * view. It opens the hold, where the card stands in full.
 */
export function AssessmentLine({
  after,
  onOpen,
}: {
  after: GameState;
  onOpen: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const ahead = upcomingAssessment(after);
  if (!ahead) return null;
  const { round, demand, now, goods, open } = ahead;
  return (
    <button
      type="button"
      className="pm-bearing pm-pressable"
      data-sea-block
      title={zh ? "查看朝廷考核" : "See the whole Assessment"}
      onClick={onOpen}
    >
      <Picto glyph="assessment" />
      <span className="pm-bearing-when">
        <span className="sr-only">{zh ? "朝廷考核：" : "Assessment: "}</span>
        {now
          ? zh
            ? "本回合"
            : "This round"
          : zh
            ? `第 ${round} 回合`
            : `Round ${round}`}
      </span>
      {goods ? (
        goods.map(({ good, needed, short }) => (
          <span
            key={good}
            className="pm-bearing-good"
            data-short={short > 0 || undefined}
          >
            <GoodTile item={good} size={30} />
            <span className="sr-only">
              {localeName(good, ITEM_NAMES_ZH, locale)}
            </span>
            {short > 0 ? (
              <strong className="pm-num">
                {needed - short}/{needed}
              </strong>
            ) : (
              <Check aria-label={zh ? "已齐" : "all aboard"} />
            )}
          </span>
        ))
      ) : (
        <span className="pm-bearing-asks">
          {open ? (zh ? "二选一" : "Your choice of two") : asks(demand, zh)}
        </span>
      )}
    </button>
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
      ? `完成 ${d.count} 笔交易订单`
      : `Deliver ${d.count} trade orders`;
  return zh
    ? `付清账单后仍有 ${d.gold} 金币`
    : `Hold ${d.gold} Gold after the bills`;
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
    <p className="pm-assessment-standing" data-short={!met || undefined}>
      {text}
    </p>
  );
}

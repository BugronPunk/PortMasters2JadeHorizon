"use client";

import { Check } from "lucide-react";
import { ITEM_NAMES_ZH, PORT_NAMES_ZH, edictById } from "@/lib/game/constants";
import {
  assessmentDues,
  assessmentGoldNeeded,
  describeDemand,
  describeDues,
  describeEdict,
  hasOrigin,
  levyGoods,
  nextAssessment,
  openTerms,
  sailsInFleet,
  scaledDemand,
  termsOffered,
} from "@/lib/game/engine";
import type { AssessmentDemand, GameState } from "@/lib/game/types";
import { localeName, tn, useLocale } from "@/lib/i18n";
import { Picto } from "../Picto";
import { GoodTile } from "../shared";
import { Term } from "../Term";
import { roundDues } from "./roundDues";

function upcomingAssessment(after: GameState, zh: boolean) {
  if (after.mode !== "horizon" || after.phase === 0 || after.gameOver)
    return null;
  const upcoming = nextAssessment(after);
  if (!upcoming) return null;
  const now = upcoming.round === after.currentRound;
  const open = openTerms(after);
  const goods = levyGoods(after);
  // During Trade this is a preview. Once Trade closes even a full hold
  // cannot satisfy a Levy that the captain never delivered.
  let levyResult: string | undefined;
  if (now && !open && upcoming.demand.kind === "levy") {
    if (after.phase === 3) {
      levyResult = goods
        ? zh
          ? "征课未交付"
          : "Levy missed"
        : zh
          ? "征课已交付"
          : "Levy delivered";
    } else if (!goods) {
      levyResult = zh ? "征课已安排" : "Levy covered";
    }
  }
  return {
    round: upcoming.round,
    edict: edictById(upcoming.edict),
    demand: scaledDemand(after, upcoming),
    now,
    goods,
    open,
    levyResult,
  };
}

export function AssessmentCard({ after }: { after: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const ahead = upcomingAssessment(after, zh);
  if (!ahead) return null;
  const { round, edict, demand, now, goods, open, levyResult } = ahead;
  const edictText =
    edict &&
    (hasOrigin(after, "uncrowned_emperor")
      ? zh
        ? "此敕令对你无效。"
        : "This Edict does not bind you."
      : describeEdict(after, edict, locale));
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
              : (levyResult ?? asks(demand, zh, after))}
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
            <Term term={edict.name} content={edictText}>
              {tn(edict, "name", locale)}
            </Term>
            <span
              className={
                hasOrigin(after, "uncrowned_emperor")
                  ? undefined
                  : "pm-assessment-means"
              }
            >
              {zh ? "：" : ": "}
              {edictText}
            </span>
          </span>
        </p>
      )}
    </section>
  );
}

export function AssessmentLine({
  after,
  onOpen,
}: {
  after: GameState;
  onOpen: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const ahead = upcomingAssessment(after, zh);
  if (!ahead) return null;
  const { round, demand, now, goods, open, levyResult } = ahead;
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
      {levyResult ? (
        <span className="pm-bearing-asks">{levyResult}</span>
      ) : goods ? (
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
          {open
            ? zh
              ? "二选一"
              : "Your choice of two"
            : asks(demand, zh, after, true)}
        </span>
      )}
    </button>
  );
}

function asks(
  d: AssessmentDemand,
  zh: boolean,
  game: GameState,
  compact = false,
): string {
  if (d.kind === "levy")
    return zh
      ? `送到${PORT_NAMES_ZH[d.port] ?? "指定港口"}`
      : `Deliver at ${d.port}`;
  // The full card lists tolls and arrears separately. The compact line
  // must include them in the total while the hold is closed.
  if (
    d.kind === "tribute" &&
    compact &&
    (sailsInFleet(game) || assessmentDues(game))
  ) {
    const total = d.gold + assessmentDues(game);
    if (sailsInFleet(game))
      return zh ? `金库支付 ${total} 金币` : `Treasury share: ${total} Gold`;
    return zh ? `应付 ${total} 金币` : `${total} Gold due`;
  }
  if (d.kind === "tribute" && sailsInFleet(game))
    return describeDemand(d, zh ? "zh" : "en", game);
  if (d.kind === "tribute")
    return zh ? `缴纳贡金 ${d.gold} 金币` : `Pay a Tribute of ${d.gold} Gold`;
  if (d.feat === "orders")
    return zh
      ? `完成 ${d.count} 笔交易订单`
      : `Deliver ${d.count} trade ${d.count === 1 ? "order" : "orders"}`;
  return zh
    ? `付清账单后仍有 ${d.gold} 金币`
    : `Hold ${d.gold} Gold after the bills`;
}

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
  if (!now || sailsInFleet(game)) return null;
  const left = game.money - roundDues(game).total;
  const lacks = assessmentGoldNeeded(game) - left;
  const short = zh
    ? `扣除应付后还差 ${lacks} 金币`
    : `${lacks} Gold short after what is due`;
  let met: boolean;
  let text: string;
  if (demand.kind === "levy") {
    // Delivery is shown above. Only an outstanding Gold shortfall remains.
    if (assessmentDues(game) <= 0 || lacks <= 0) return null;
    return (
      <p className="pm-assessment-standing" data-short>
        {short}
      </p>
    );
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
    met = lacks <= 0;
    text = met ? (zh ? "扣除应付后足够" : "Covered after what is due") : short;
  }
  if (!("gold" in demand) && assessmentDues(game) > 0 && lacks > 0) {
    met = false;
    text += (zh ? "，" : ". ") + short;
  }
  return (
    <p className="pm-assessment-standing" data-short={!met || undefined}>
      {text}
    </p>
  );
}

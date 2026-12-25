"use client";

import { Loader2 } from "lucide-react";
import type { DailyResponse } from "@/lib/api";
import { dailyDateLabel } from "@/lib/game/daily";
import { difficultyConfig } from "@/lib/game/difficulty";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Button } from "@/components/ui/button";
import { AgeBanner } from "./AgeBanner";
import { Term } from "./Term";
import { Picto } from "./Picto";

// The day's voyage: one attempt, the same waters for everyone.
// Under it stands the Age of the week, which holds for every voyage.
export function DailyCard({
  daily,
  busy,
  onStart,
  onResume,
  onBoard,
}: {
  // Null while the day has not answered, which leaves only the Age.
  daily: DailyResponse | null;
  busy: boolean;
  onStart: () => void;
  onResume: () => void;
  onBoard: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  return (
    <section
      className="pm-today pm-ink"
      data-sea-block
      data-daily-card={daily ? "" : undefined}
    >
      {daily && (
        <>
          <div className="pm-today-head">
            <Picto glyph="🧭" />
            <div className="min-w-0">
              <h2>{t("daily_voyage")}</h2>
              <p>
                {dailyDateLabel(daily.dayKey, locale)}
                {zh ? "，仅此一次" : ", one attempt"}
              </p>
            </div>
          </div>
          <Waters daily={daily} />
          <div className="pm-today-go">
            {daily.canStart || daily.canResume ? (
              <Button
                variant="paper"
                size="card"
                onClick={daily.canStart ? onStart : onResume}
                disabled={busy}
              >
                {busy && <Loader2 className="animate-spin" />}
                {daily.canStart
                  ? zh
                    ? "驶向今日航程"
                    : "Sail Today's Voyage"
                  : daily.completed
                    ? t("review_ending")
                    : t("resume_voyage")}
              </Button>
            ) : (
              <p>
                {zh
                  ? "今日航程已经驶完，新的一段会在世界标准时间零点到来。"
                  : "Today's voyage has been sailed. A new one comes at the next UTC day."}
              </p>
            )}
            <Button variant="glass" size="card" onClick={onBoard}>
              {zh ? "榜单" : "Board"}
            </Button>
          </div>
        </>
      )}
      <AgeBanner className="pm-today-age" />
    </section>
  );
}

// What waits on today's waters, or how far a voyage already under way has
// come.
function Waters({ daily }: { daily: DailyResponse }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { progress, origin, firstAssessment: first } = daily;
  const waters = tn(difficultyConfig(daily.difficulty), "name", locale);
  if (progress)
    return (
      <p className="pm-num">
        {zh
          ? `${waters}。已过 ${progress.legsCleared} 个航段，${progress.reputation} 声望。`
          : `${waters}. ${progress.legsCleared} leg${progress.legsCleared === 1 ? "" : "s"} cleared, ${progress.reputation} Reputation.`}
      </p>
    );
  // Each one's kind, Tribute or Levy, only repeats what the demand says.
  const demand = (zh ? first?.descriptionsZh : first?.descriptions)
    ?.map((d) => d.replace(/^[^:：]+[:：]\s*/, ""))
    .join(zh ? "，或 " : ", or ");
  return (
    <div className="pm-wrap">
      <p>
        <strong>{waters}</strong>
        {zh ? "，身份：" : ", as "}
        <Term content={tn(origin, "rule", locale)}>
          {tn(origin, "name", locale)}
        </Term>
      </p>
      {first && demand && (
        <p>
          {zh
            ? `第 ${first.round} 回合考核：`
            : `Round ${first.round} Assessment: `}
          {demand}
        </p>
      )}
      {first?.edict && (
        <p>
          {zh ? "敕令：" : "Edict: "}
          <Term term={first.edict.name}>{tn(first.edict, "name", locale)}</Term>
          {!first.edictBinds &&
            (zh ? "，对你无效" : ", which does not bind you")}
        </p>
      )}
    </div>
  );
}

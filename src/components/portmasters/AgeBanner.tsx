"use client";

import { ageDaysRemaining, currentAgeCycle } from "@/lib/game/ages";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Term } from "./Term";

// [MANIFEST 10: Ages of the Ledger] The current Age and the days it has left,
// as a line of text. The small bias it puts on the peer economy tools is in
// its tooltip. It reads the UTC clock through the same pure helper every
// client and the server use, so no stored state is needed.
export function AgeBanner({ className }: { className?: string }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const cycle = currentAgeCycle();
  const age = cycle.age;
  const remaining = ageDaysRemaining(cycle);
  const name = zh ? age.nameZh : age.name;
  const left = zh
    ? `还剩 ${remaining} 天`
    : `${remaining} day${remaining === 1 ? "" : "s"} left`;
  return (
    <p className={className} data-age={age.id}>
      <span aria-hidden>{age.icon} </span>
      <Term
        className="font-bold"
        content={
          <>
            <div>{uiString("ages_of_ledger", locale)}</div>
            <div className="font-bold">{name}</div>
            <div>{zh ? age.summaryZh : age.summary}</div>
          </>
        }
      >
        {name}
      </Term>
      {zh ? "，" : ", "}
      {left}
    </p>
  );
}

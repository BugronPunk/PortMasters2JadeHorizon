"use client";

import { ageDaysRemaining, currentAgeCycle } from "@/lib/game/ages";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Pill } from "./shared";

// [MANIFEST 10: Ages of the Ledger] A chip naming the current Age and the
// days it has left, with the small bias it puts on the peer economy tools in
// its tooltip. It reads the UTC clock through the same pure helper every
// client and the server use, so no stored state is needed.
export function AgeBanner({ className }: { className?: string }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const cycle = currentAgeCycle();
  const age = cycle.age;
  const remaining = ageDaysRemaining(cycle);
  const name = zh ? age.nameZh : age.name;
  const left = zh ? `还剩 ${remaining} 天` : `${remaining}d left`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Pill
          tone="teal"
          data-age={age.id}
          role="status"
          aria-label={`${name}, ${left}`}
          className={className}
          style={{ cursor: "help" }}
        >
          <span aria-hidden>{age.icon}</span>
          <span className="pm-chip-text">{name}</span>
          <span className="pm-age-left font-medium opacity-80">· {left}</span>
        </Pill>
      </TooltipTrigger>
      <TooltipContent>
        <div className="pm-kicker">{uiString("ages_of_ledger", locale)}</div>
        <div className="font-bold">
          {age.icon} {name} · {left}
        </div>
        <div>{zh ? age.summaryZh : age.summary}</div>
      </TooltipContent>
    </Tooltip>
  );
}

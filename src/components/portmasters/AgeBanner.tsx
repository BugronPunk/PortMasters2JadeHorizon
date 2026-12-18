"use client";

import { Clock } from "lucide-react";
import { ageDaysRemaining, currentAgeCycle } from "@/lib/game/ages";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";

// [MANIFEST 10: Ages of the Ledger] A slim strip naming the current Age and
// the small bias it puts on the peer economy tools. It reads the UTC clock
// through the same pure helper every client and the server use, so no
// stored state is needed. On very short screens the summary line folds away
// to keep the top of the workspace from squeezing the phase panels.
export function AgeBanner({ className }: { className?: string }) {
  const { locale } = useLocale();
  const cycle = currentAgeCycle();
  const age = cycle.age;
  const remaining = ageDaysRemaining(cycle);
  return (
    <div
      data-age={age.id}
      role="status"
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-teal-600/20 bg-teal-500/[0.05] px-3 py-1.5 text-[11.5px] leading-snug",
        className,
      )}
    >
      <span className="flex shrink-0 items-center gap-1.5 font-semibold text-teal-800 dark:text-teal-300">
        <span aria-hidden="true">{age.icon}</span>
        {uiString("ages_of_ledger", locale)}
      </span>
      <span className="shrink-0 font-medium text-foreground/90">
        {locale === "zh" ? age.nameZh : age.name}
      </span>
      <span className="hidden min-w-0 flex-1 text-muted-foreground [@media(min-height:521px)]:inline">
        {locale === "zh" ? age.summaryZh : age.summary}
      </span>
      <span className="flex shrink-0 items-center gap-1 text-[10.5px] text-muted-foreground/80">
        <Clock className="h-3 w-3" />
        {locale === "zh" ? `还剩 ${remaining} 天` : `${remaining}d left`}
      </span>
    </div>
  );
}

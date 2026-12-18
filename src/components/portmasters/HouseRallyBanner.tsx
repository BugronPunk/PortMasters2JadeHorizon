"use client";

import { Users } from "lucide-react";
import { originById } from "@/lib/game/constants";
import {
  HOUSE_RALLY_BONUS_PERCENT,
  houseRallyFromStatuses,
} from "@/lib/game/houseRally";
import { tn, useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// [MANIFEST 09: House Rally] A slim banner at the top of the harbor when a
// strict majority of the captains seated share one Captain Origin. It reads
// the same live roster statuses FleetTicker already listens to (origin is
// carried on game:status), so it reacts while origins are picked and stays
// in step through the voyage. The actual bonus is applied at conclusion.
export function HouseRallyBanner({
  memberIds,
  myUserId,
  myOrigin,
  statuses,
  className,
}: {
  memberIds: readonly string[];
  myUserId: string;
  myOrigin: string | null | undefined;
  statuses: Readonly<Record<string, { origin?: string | null } | undefined>>;
  className?: string;
}) {
  const { locale } = useLocale();
  const rally = houseRallyFromStatuses({
    memberIds,
    myUserId,
    myOrigin,
    statuses,
  });
  if (!rally) return null;
  const origin = originById(rally.origin);
  return (
    <div
      data-house-rally={rally.origin}
      role="status"
      aria-live="polite"
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-amber-600/25 bg-amber-500/[0.07] px-3 py-1.5 text-[11.5px] leading-snug",
        className,
      )}
    >
      <span className="flex shrink-0 items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
        <Users className="h-3.5 w-3.5" />
        {locale === "zh" ? "同源之盟" : "House Rally"}
      </span>
      <span className="shrink-0 text-base leading-none" aria-hidden="true">
        {origin.icon}
      </span>
      <span className="min-w-0 flex-1 text-foreground/80">
        {locale === "zh"
          ? `${rally.supporters}/${rally.total} 位船长同选 ${tn(origin, "name", locale)}，航程结束时这些船长获得 ${HOUSE_RALLY_BONUS_PERCENT}% 名望加成。`
          : `${rally.supporters} of ${rally.total} captains share ${tn(origin, "name", locale)}. Those captains earn ${HOUSE_RALLY_BONUS_PERCENT}% bonus Renown at voyage end.`}
      </span>
    </div>
  );
}

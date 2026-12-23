"use client";

import { Users } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { originById } from "@/lib/game/constants";
import {
  HOUSE_RALLY_BONUS_PERCENT,
  houseRallyFromStatuses,
} from "@/lib/game/houseRally";
import { tn, useLocale } from "@/lib/i18n";
import { Pill } from "./shared";

// [MANIFEST 09: House Rally] A chip in the header when a strict majority of
// the captains seated share one Captain Origin. It reads the same live
// roster statuses FleetTicker already listens to (origin is carried on
// game:status), so it reacts while origins are picked and stays in step
// through the voyage. The actual bonus is applied at conclusion.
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
  const zh = locale === "zh";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Pill
          tone="gold"
          data-house-rally={rally.origin}
          role="status"
          aria-live="polite"
          aria-label={`${zh ? "同源之盟" : "House Rally"}: ${tn(origin, "name", locale)}, ${rally.supporters}/${rally.total}`}
          className={className}
          style={{ cursor: "help" }}
        >
          <Users aria-hidden />
          <span className="pm-chip-text">
            {zh ? "同源之盟" : "House Rally"}
          </span>
          <span aria-hidden>{origin.icon}</span>
          <span className="pm-num">
            {rally.supporters}/{rally.total}
          </span>
        </Pill>
      </TooltipTrigger>
      <TooltipContent>
        {zh
          ? `${rally.supporters}/${rally.total} 位船长同选 ${tn(origin, "name", locale)}，航程结束时这些船长获得 ${HOUSE_RALLY_BONUS_PERCENT}% 名望加成。`
          : `${rally.supporters} of ${rally.total} captains share ${tn(origin, "name", locale)}. Those captains earn ${HOUSE_RALLY_BONUS_PERCENT}% bonus Renown at voyage end.`}
      </TooltipContent>
    </Tooltip>
  );
}

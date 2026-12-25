"use client";

import type { ReadyState } from "@/lib/usePhaseSync";
import type { PublicUser } from "@/lib/api";
import { useLocale } from "@/lib/i18n";
import { Avatar } from "../shared";
import { cn } from "@/lib/utils";
import { Check, Hourglass } from "lucide-react";

/**
 * How many captains are ready for the next step. In the dock it is a count,
 * since their portraits stand at the edge of the screen (CrewRail); a screen
 * that does nothing but wait shows the faces too, a check on each who is
 * ready and an hourglass on each still deciding. With a single captain there
 * is nobody to wait for, so it draws nothing.
 */
export function ReadyBar({
  ready,
  members,
  faces,
}: {
  ready: ReadyState | null;
  members: PublicUser[];
  faces?: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (!ready || ready.requiredUserIds.length < 2) return null;
  const readySet = new Set(ready.readyUserIds);
  if (!faces)
    return (
      <span className="pm-ready-count">
        <strong className="pm-num">
          {ready.readyUserIds.length}/{ready.requiredUserIds.length}
        </strong>{" "}
        {zh ? "已就绪" : "ready"}
      </span>
    );
  const byId = new Map(members.map((m) => [m.id, m]));
  return (
    <ul className="pm-ready-faces">
      {ready.requiredUserIds.map((id) => {
        const m = byId.get(id);
        const isReady = readySet.has(id);
        const name = m?.displayName ?? (zh ? "船长" : "Captain");
        const state = isReady
          ? zh
            ? "已就绪"
            : "ready"
          : zh
            ? "考虑中"
            : "still deciding";
        return (
          <li key={id} aria-label={`${name}, ${state}`}>
            <span className="relative flex">
              <Avatar hue={m?.avatarHue ?? 0} name={name} size={44} />
              <span
                aria-hidden
                className={cn(
                  "absolute -right-1 -bottom-0.5 grid size-[1.3rem] place-items-center rounded-full ring-2 ring-card",
                  isReady ? "bg-jade text-white" : "bg-gold text-(--gilt-ink)",
                )}
              >
                {isReady ? (
                  <Check className="size-[0.85rem]" strokeWidth={3.5} />
                ) : (
                  <Hourglass className="size-[0.8rem]" strokeWidth={3} />
                )}
              </span>
            </span>
            <span className="pm-wrap">{name}</span>
          </li>
        );
      })}
    </ul>
  );
}

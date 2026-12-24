"use client";

import type { ReadyState } from "@/lib/usePhaseSync";
import type { PublicUser } from "@/lib/api";
import { useLocale } from "@/lib/i18n";
import { Avatar } from "../shared";
import { cn } from "@/lib/utils";
import { Check, Hourglass } from "lucide-react";

/**
 * "x/y ready" indicator for a gated phase transition: one avatar per captain
 * who still has a say in this checkpoint, a check once they've readied up,
 * an hourglass while they're still deciding. With a single captain there is
 * nobody to wait for, so it draws nothing.
 */
export function ReadyBar({
  ready,
  members,
  className,
}: {
  ready: ReadyState | null;
  members: PublicUser[];
  className?: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (!ready || ready.requiredUserIds.length < 2) return null;
  const byId = new Map(members.map((m) => [m.id, m]));
  const readySet = new Set(ready.readyUserIds);

  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center justify-center gap-x-2.5 gap-y-1",
        className,
      )}
    >
      <span className="pm-num text-xs font-bold whitespace-nowrap text-muted-foreground">
        {ready.readyUserIds.length}/{ready.requiredUserIds.length}{" "}
        {zh ? "已就绪" : "ready"}
      </span>
      <ul className="pm-ready-faces flex flex-wrap items-center gap-1.5">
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
            <li
              key={id}
              className="relative flex"
              title={`${name} · ${state}`}
              aria-label={`${name}, ${state}`}
            >
              <Avatar hue={m?.avatarHue ?? 0} name={name} size={26} />
              <span
                aria-hidden
                className={cn(
                  "absolute -right-1 -bottom-0.5 grid size-[1.05em] place-items-center rounded-full text-[0.8rem] ring-2 ring-card",
                  isReady ? "bg-jade text-white" : "bg-gold text-gold-ink",
                )}
              >
                {isReady ? (
                  <Check className="size-[0.75em]" strokeWidth={3.5} />
                ) : (
                  <Hourglass className="size-[0.7em]" strokeWidth={3} />
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

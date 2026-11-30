"use client";

import type { Socket } from "socket.io-client";
import type { PublicUser } from "@/lib/api";
import { useRoomRoster } from "@/lib/useRoomRoster";
import { Avatar } from "./shared";
import { cn } from "@/lib/utils";
import { Coins, Trophy, SkullIcon } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { phaseLabelFor } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";

/**
 * [MANIFEST 18: Fleet Ticker] A glance at the whole harbor without opening
 * anyone's detail popup. MembersPanel already shows the same round, phase,
 * gold, and reputation for every captain, but it sits in the right column
 * of the desktop layout and, on any screen under the lg breakpoint, stacks
 * to the very bottom of the page behind the phase panel and the roster's
 * own scroll. This strip sits directly under the header instead, full
 * width, on every screen size, so the room's state is visible without
 * scrolling past anything. The live roster comes from useRoomRoster, the
 * same hook MembersPanel uses, rather than threading a second copy of that
 * state down from GameRoom.
 *
 * It renders even with a single captain. The old early return made the
 * whole layout jump down the moment a second player joined.
 */
export function FleetTicker({
  socket,
  roomId,
  me,
  initialMembers,
  solo,
}: {
  socket: Socket | null;
  roomId: string;
  me: PublicUser;
  initialMembers: (PublicUser & { joinedAt?: string })[];
  solo?: boolean;
}) {
  const { locale } = useLocale();
  const { members, statuses } = useRoomRoster(socket, roomId, initialMembers);

  // Me first, then the same reputation and gold ordering MembersPanel uses,
  // so a captain finds their own chip in the same spot in both places.
  const sorted = [...members].sort((a, b) => {
    if (a.id === me.id) return -1;
    if (b.id === me.id) return 1;
    const ra = statuses[a.id]?.reputation ?? -1;
    const rb = statuses[b.id]?.reputation ?? -1;
    if (rb !== ra) return rb - ra;
    return (statuses[b.id]?.gold ?? 0) - (statuses[a.id]?.gold ?? 0);
  });

  return (
    <div className="pm-paper flex h-11 shrink-0 items-center overflow-hidden rounded-2xl px-2.5 [@media(max-height:520px)]:h-9">
      <span className="mr-2 hidden shrink-0 text-[9px] font-bold tracking-[0.14em] text-muted-foreground/70 uppercase sm:inline">
        {locale === "zh" ? "舰队" : "Fleet"}
      </span>
      <div className="pm-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overflow-y-hidden py-1">
        {sorted.map((m) => {
          const st = statuses[m.id];
          const isMe = m.id === me.id;
          const isBankrupt = st?.phase === "bankruptcy";
          return (
            <div
              key={m.id}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 whitespace-nowrap",
                isMe
                  ? "border-primary/25 bg-primary/[0.07]"
                  : "border-foreground/[0.07] bg-card/55",
              )}
            >
              <Avatar hue={m.avatarHue} name={m.displayName} size={20} />
              <span className="text-[11px] font-semibold">
                {isMe ? (locale === "zh" ? "你" : "You") : m.displayName}
              </span>
              {isBankrupt ? (
                <span className="flex items-center gap-1 text-[10px] text-rose-600 dark:text-rose-400">
                  <SkullIcon className="h-3 w-3" />{" "}
                  {locale === "zh" ? "破产" : "Bankrupt"}
                </span>
              ) : (
                <>
                  <span className="text-[10px] text-muted-foreground">
                    {st
                      ? phaseLabelFor(
                          {
                            phase: st.phase as GameState["phase"],
                            currentRound: st.round,
                          },
                          locale,
                        )
                      : locale === "zh"
                        ? "正在观潮…"
                        : "Reading the tide…"}
                  </span>
                  <span className="flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <Coins className="h-3 w-3" /> {st ? st.gold : "…"}
                  </span>
                  <span className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                    <Trophy className="h-3 w-3" /> {st ? st.reputation : "…"}
                  </span>
                </>
              )}
            </div>
          );
        })}
        {sorted.length <= 1 && (
          <span className="shrink-0 pl-1 text-[10px] whitespace-nowrap text-muted-foreground/70 italic">
            {solo
              ? locale === "zh"
                ? "今日独自远航"
                : "Sailing alone today"
              : locale === "zh"
                ? "等待下一位船长登船"
                : "Waiting for the next captain to come aboard"}
          </span>
        )}
      </div>
    </div>
  );
}

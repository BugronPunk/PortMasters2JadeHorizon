"use client";

import type { Socket } from "socket.io-client";
import type { PublicUser } from "@/lib/api";
import {
  sortRosterByStanding,
  useRoomRoster,
  type RoomRosterState,
} from "@/lib/useRoomRoster";
import { Avatar } from "./shared";
import { Coins, Skull, Trophy } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { phaseLabelFor } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";

/**
 * [MANIFEST 18: Fleet Ticker] A glance at the whole harbor without opening
 * anyone's detail popup. MembersPanel shows the same round, phase, gold and
 * reputation for every captain, but on any screen smaller than a laptop it
 * lives behind the Crew tab. This line sits in the voyage header instead, on
 * every screen size, so the room's state is visible whichever tab is open.
 * The live roster comes from useRoomRoster, the same hook MembersPanel uses,
 * rather than threading a second copy of that state down from GameRoom.
 *
 * It renders even while one captain waits alone, so the arrival of a second
 * never moves the page. Only a solo voyage, where nobody else can ever come
 * aboard, leaves it out (see GameRoom).
 */
export function FleetTicker({
  socket,
  roomId,
  me,
  initialMembers,
  roster,
}: {
  socket: Socket | null;
  roomId: string;
  me: PublicUser;
  initialMembers: (PublicUser & { joinedAt?: string })[];
  roster?: RoomRosterState;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const fallback = useRoomRoster(
    roster ? null : socket,
    roomId,
    initialMembers,
  );
  const { members, statuses } = roster ?? fallback;
  const sorted = sortRosterByStanding(members, statuses, me.id);

  return (
    <ul
      className="pm-ticker pm-scroll-x"
      aria-label={zh ? "各船长近况" : "Every captain's standing"}
      // A keyboard needs a way to reach the captains past the edge.
      tabIndex={0}
    >
      {sorted.map((m) => {
        const st = statuses[m.id];
        const isMe = m.id === me.id;
        return (
          <li key={m.id} className="pm-ticker-item" data-me={isMe || undefined}>
            <Avatar hue={m.avatarHue} name={m.displayName} size={19} />
            <span className="font-bold text-foreground">
              {isMe ? (zh ? "你" : "You") : m.displayName}
            </span>
            {st?.phase === "bankruptcy" ? (
              <span
                className="flex items-center gap-1 text-vermilion-ink"
                data-tone="rose"
              >
                <Skull aria-hidden /> {zh ? "破产" : "Bankrupt"}
              </span>
            ) : (
              <>
                <span className="pm-ticker-phase">
                  {st
                    ? phaseLabelFor(
                        {
                          phase: st.phase as GameState["phase"],
                          currentRound: st.round,
                        },
                        locale,
                      )
                    : zh
                      ? "正在观潮…"
                      : "Reading the tide…"}
                </span>
                <span
                  className="flex items-center gap-1 text-gold-ink"
                  title={zh ? "金币" : "Gold"}
                >
                  <Coins aria-hidden />
                  <b>{st ? st.gold : "…"}</b>
                </span>
                <span
                  className="flex items-center gap-1 text-jade-ink"
                  title={zh ? "声望" : "Reputation"}
                >
                  <Trophy aria-hidden />
                  <b>{st ? st.reputation : "…"}</b>
                </span>
              </>
            )}
          </li>
        );
      })}
      {sorted.length <= 1 && (
        <li className="shrink-0 px-1 text-xs whitespace-nowrap text-muted-foreground">
          {zh
            ? "等待下一位船长登船"
            : "Waiting for the next captain to come aboard"}
        </li>
      )}
    </ul>
  );
}

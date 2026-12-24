"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { PublicUser } from "@/lib/api";
import {
  sortRosterByStanding,
  useRoomRoster,
  type RoomRosterState,
} from "@/lib/useRoomRoster";
import { Avatar, EmptyState, Pill, SectionLabel } from "./shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Coins, Crown, Skull, Trophy, Volume2, VolumeX } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { phaseLabelFor } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";

/**
 * Live roster of room members, collapsed down to what matters at a glance:
 * gold, reputation, and whether they're still in the voyage. Click a row to
 * open the full detail popup (cargo, workers, log) in GameModals.tsx.
 */
export function MembersPanel({
  socket,
  roomId,
  me,
  initialMembers,
  hostId,
  onSelectPlayer,
  roster,
}: {
  socket: Socket | null;
  roomId: string;
  me: PublicUser;
  initialMembers: (PublicUser & { joinedAt?: string })[];
  hostId: string;
  onSelectPlayer: (userId: string) => void;
  roster?: RoomRosterState;
}) {
  const { locale } = useLocale();
  const t = (k: string) => uiString(k, locale);
  const fallback = useRoomRoster(
    roster ? null : socket,
    roomId,
    initialMembers,
    hostId,
  );
  const { members, statuses, mutedUserIds } = roster ?? fallback;
  const [systemNotes, setSystemNotes] = useState<string[]>([]);
  const viewerIsHost = me.id === hostId;

  // The room channel itself is joined (and rejoined on every reconnect)
  // from GameRoom.tsx, since that needs to happen exactly once per
  // connection regardless of which panels happen to be mounted.
  useEffect(() => {
    if (!socket) return;
    const onSystem = (data: { roomId: string; content: string }) => {
      if (data.roomId !== roomId) return;
      setSystemNotes((prev) => [...prev.slice(-12), data.content]);
    };
    socket.on("room:system", onSystem);
    return () => {
      // IMPORTANT: detach the listener only. Do not emit "room:leave" here.
      // That event does exist and is genuinely used, but only from
      // handleLeave in GameRoom.tsx, for a deliberate departure. This cleanup
      // runs on any unmount (a tab switch, a rerender under a different
      // key), when the captain has not left at all, and dropping the channel
      // then would silently break every later room scoped event (ready votes,
      // status broadcasts, barter, aid) with no error and no recovery short
      // of a full reload. Switching rooms needs nothing here either: the
      // server's own "room:join" leaves the previous channel for you.
      socket.off("room:system", onSystem);
    };
  }, [socket, roomId]);

  const sorted = sortRosterByStanding(members, statuses, me.id);

  const latestNote = systemNotes[systemNotes.length - 1];
  // [BILINGUAL] The server writes these notices once, for the whole room;
  // each reader meets them in their own tongue here.
  const latestNoteText = latestNote
    ? localizeServerText(latestNote, locale)
    : undefined;

  return (
    <>
      <div className="pm-side-head">
        <SectionLabel
          className="w-full"
          trailing={`${members.length} ${t(
            members.length === 1 ? "captain" : "captains",
          )}`}
        >
          {locale === "zh" ? "港内船长" : "Harbor Roster"}
        </SectionLabel>
      </div>

      <ul className="pm-side-body pm-scroll space-y-1.5">
        {sorted.map((m) => {
          const st = statuses[m.id];
          const isMe = m.id === me.id;
          const isHost = m.id === hostId;
          const isBankrupt = st?.phase === "bankruptcy";
          const isMuted = mutedUserIds.has(m.id);
          return (
            <li
              key={m.id}
              className={cn(
                "pm-crew-row",
                isMe ? "border-jade/35 bg-jade/[0.08]" : "border-border",
              )}
            >
              <button
                type="button"
                onClick={() => onSelectPlayer(m.id)}
                className="pm-pressable flex min-w-0 flex-1 items-center gap-2.5 rounded-[inherit] px-2 py-1.5 text-left hover:bg-primary/[0.06]"
              >
                <Avatar hue={m.avatarHue} name={m.displayName} size={32} />
                <span className="min-w-0 flex-1">
                  {/* The name is running text with its marks after it, so a
                      long one takes a second line instead of losing its
                      end. */}
                  <span className="pm-wrap block text-sm leading-tight font-bold">
                    {m.displayName}
                    {isHost && (
                      <Crown
                        className="ml-1 inline size-[1.1em] align-[-0.15em] text-gold-ink"
                        aria-label={t("host_badge")}
                      />
                    )}
                    {isMuted && (
                      <Pill tone="rose" className="ml-1 align-middle">
                        <VolumeX aria-hidden />
                        {locale === "zh" ? "禁言" : "muted"}
                      </Pill>
                    )}
                  </span>
                  <span className="pm-wrap block text-xs text-muted-foreground">
                    {isMe && (locale === "zh" ? "你 · " : "You · ")}
                    {st
                      ? phaseLabelFor(
                          {
                            phase: st.phase as GameState["phase"],
                            currentRound: st.round,
                          },
                          locale,
                        )
                      : locale === "zh"
                        ? "加载中…"
                        : "loading…"}
                  </span>
                </span>
                {isBankrupt ? (
                  <Pill tone="rose" className="shrink-0">
                    <Skull aria-hidden /> {t("bankrupt_title")}
                  </Pill>
                ) : (
                  <span className="pm-crew-figures pm-num grid shrink-0 justify-items-end text-xs leading-snug font-bold">
                    <span className="flex items-center gap-1 text-gold-ink">
                      {st ? st.gold : "…"}
                      <Coins className="size-[1em]" aria-label={t("gold")} />
                    </span>
                    <span className="flex items-center gap-1 text-jade-ink">
                      {st ? st.reputation : "…"}
                      <Trophy
                        className="size-[1em]"
                        aria-label={t("reputation")}
                      />
                    </span>
                  </span>
                )}
              </button>
              {/* [MANIFEST 14: Harbor Watch] Host only, never on my own row:
                  the host can mute anyone else, never themselves. */}
              {viewerIsHost && !isMe && (
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="pm-crew-mute"
                  onClick={() =>
                    socket?.emit(isMuted ? "chat:unmute" : "chat:mute", {
                      roomId,
                      targetUserId: m.id,
                    })
                  }
                  title={isMuted ? t("unmute_captain") : t("mute_captain")}
                  aria-label={`${isMuted ? t("unmute_captain") : t("mute_captain")}: ${m.displayName}`}
                >
                  {isMuted ? <Volume2 /> : <VolumeX />}
                </Button>
              )}
            </li>
          );
        })}
        {members.length === 0 && (
          <li>
            <EmptyState
              title={
                locale === "zh"
                  ? "港内尚无船长"
                  : "No captains in this harbor yet"
              }
            />
          </li>
        )}
      </ul>

      {/* The latest word from the harbor itself: who came, who left, what
          changed. It holds its line even when there is nothing to say, so
          the roster never jumps. */}
      <p
        role="status"
        className="shrink-0 border-t border-border px-3 py-1.5 text-xs text-muted-foreground"
      >
        <span className="pm-wrap line-clamp-2" title={latestNoteText}>
          {latestNoteText ?? t("all_quiet")}
        </span>
      </p>
    </>
  );
}

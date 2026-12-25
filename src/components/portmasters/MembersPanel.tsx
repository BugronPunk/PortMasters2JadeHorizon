"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { PublicUser } from "@/lib/api";
import {
  sortRosterByStanding,
  useRoomRoster,
  type RoomRosterState,
} from "@/lib/useRoomRoster";
import { Avatar, EmptyState, Pill } from "./shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Check, Crown, Skull, Volume2, VolumeX } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { phaseLabelFor } from "@/lib/game/engine";
import type { ReadyState } from "@/lib/usePhaseSync";
import type { GameState } from "@/lib/game/types";

/**
 * The one list of everyone aboard: what step they are on, their Gold and
 * Reputation, and a check once they are ready for the next step. Click a row
 * to open the full detail popup (cargo, workers, log) in GameModals.tsx.
 */
export function MembersPanel({
  socket,
  roomId,
  me,
  initialMembers,
  hostId,
  onSelectPlayer,
  roster,
  ready,
}: {
  socket: Socket | null;
  roomId: string;
  me: PublicUser;
  initialMembers: (PublicUser & { joinedAt?: string })[];
  hostId: string;
  onSelectPlayer: (userId: string) => void;
  roster?: RoomRosterState;
  ready: ReadyState | null;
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
        <h2 className="pm-serif text-lg leading-tight font-semibold">
          {locale === "zh" ? "船员" : "Crew"}
        </h2>
        <span className="text-xs text-muted-foreground">
          {locale === "zh" ? "金币，声望" : "Gold, Reputation"}
        </span>
      </div>

      <ul className="pm-side-body pm-scroll space-y-1.5">
        {sorted.map((m) => {
          const st = statuses[m.id];
          const isMe = m.id === me.id;
          const isHost = m.id === hostId;
          const isBankrupt = st?.phase === "bankruptcy";
          const isMuted = mutedUserIds.has(m.id);
          // A vote counts for the step it was cast on. The status line may
          // still be a moment behind the harbor, so the two are compared.
          const isReady =
            ready?.readyUserIds.includes(m.id) === true &&
            st?.round === ready.round &&
            String(st.phase) === ready.phase;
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
                    {isMe && (locale === "zh" ? "你，" : "You, ")}
                    {isReady ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-jade-ink">
                        <Check className="size-[1.1em]" aria-hidden />
                        {locale === "zh" ? "已就绪" : "Ready"}
                      </span>
                    ) : st ? (
                      phaseLabelFor(
                        {
                          phase: st.phase as GameState["phase"],
                          currentRound: st.round,
                        },
                        locale,
                      )
                    ) : locale === "zh" ? (
                      "暂未上船"
                    ) : (
                      "Not aboard now"
                    )}
                  </span>
                </span>
                {isBankrupt ? (
                  <Pill tone="rose" className="shrink-0">
                    <Skull aria-hidden /> {t("bankrupt_title")}
                  </Pill>
                ) : (
                  // A captain who has not been heard from has no figures yet.
                  st && (
                    <span className="pm-crew-figures pm-num grid shrink-0 justify-items-end text-sm leading-tight font-bold">
                      <span className="text-gold-ink">
                        <span className="sr-only">{t("gold")} </span>
                        {st.gold}
                      </span>
                      <span className="text-jade-ink">
                        <span className="sr-only">{t("reputation")} </span>
                        {st.reputation}
                      </span>
                    </span>
                  )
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
        data-quiet={latestNoteText ? undefined : ""}
        className="pm-crew-news shrink-0 border-t border-border px-3 py-1.5 text-xs text-muted-foreground"
      >
        <span className="pm-wrap line-clamp-2" title={latestNoteText}>
          {latestNoteText ?? t("all_quiet")}
        </span>
      </p>
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { PublicUser } from "@/lib/api";
import {
  sortRosterByStanding,
  useRoomRoster,
  type RoomRosterState,
} from "@/lib/useRoomRoster";
import { Picto } from "./Picto";
import { Avatar, EmptyState, Pill } from "./shared";
import { Button } from "@/components/ui/button";
import { Check, Crown, Skull, Volume2, VolumeX } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { colon, translate } from "@/lib/i18n/strings";
import { phaseLabelFor } from "@/lib/game/engine";
import type { ReadyState } from "@/lib/usePhaseSync";
import type { GameState } from "@/lib/game/types";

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
  const t = translate(locale);
  const fallback = useRoomRoster(
    roster ? null : socket,
    roomId,
    initialMembers,
    hostId,
  );
  const { members, statuses, mutedUserIds } = roster ?? fallback;
  const [systemNotes, setSystemNotes] = useState<string[]>([]);
  const viewerIsHost = me.id === hostId;

  useEffect(() => {
    if (!socket) return;
    const onSystem = (data: { roomId: string; content: string }) => {
      if (data.roomId !== roomId) return;
      setSystemNotes((prev) => [...prev.slice(-12), data.content]);
    };
    socket.on("room:system", onSystem);
    return () => {
      // Only GameRoom manages room membership. Changing tabs must keep the socket joined.
      socket.off("room:system", onSystem);
    };
  }, [socket, roomId]);

  const sorted = sortRosterByStanding(members, statuses, me.id);

  const latestNote = systemNotes[systemNotes.length - 1];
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
          {locale === "zh"
            ? `${members.length} 位船长`
            : `${members.length} ${members.length === 1 ? "captain" : "captains"}`}
        </span>
      </div>

      <ul className="pm-side-body pm-scroll pm-fades pm-roster">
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
            <li key={m.id} className="pm-crew-row" data-me={isMe || undefined}>
              <button
                type="button"
                onClick={() => onSelectPlayer(m.id)}
                className="pm-crew-card pm-pressable"
              >
                <Avatar hue={m.avatarHue} name={m.displayName} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="pm-wrap pm-crew-called">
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
                  <span className="pm-wrap pm-crew-at">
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
                  st && (
                    <span className="pm-crew-figures pm-num">
                      <span>
                        <Picto glyph="💰" />
                        <span className="sr-only">{t("gold")} </span>
                        {st.gold}
                      </span>
                      <span>
                        <Picto glyph="reputation" />
                        <span className="sr-only">{t("reputation")} </span>
                        {st.reputation}
                      </span>
                    </span>
                  )
                )}
              </button>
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
                  aria-label={`${isMuted ? t("unmute_captain") : t("mute_captain")}${colon(locale)}${m.displayName}`}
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

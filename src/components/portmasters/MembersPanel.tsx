"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { Socket } from "socket.io-client";
import type { PublicUser } from "@/lib/api";
import { useRoomRoster } from "@/lib/useRoomRoster";
import { Avatar, OnlineDot, Pill } from "./shared";
import { cn } from "@/lib/utils";
import {
  Ship,
  Coins,
  Trophy,
  Crown,
  SkullIcon,
  VolumeX,
  Volume2,
} from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { phaseLabelFor } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";

/**
 * Live roster of room members, collapsed down to what matters at a glance:
 * gold, reputation, and whether they're still in the run. Click a row to
 * open the full detail popup (cargo, workers, log) in GameModals.tsx.
 */
export function MembersPanel({
  socket,
  roomId,
  me,
  initialMembers,
  hostId,
  onSelectPlayer,
}: {
  socket: Socket | null;
  roomId: string;
  me: PublicUser;
  initialMembers: (PublicUser & { joinedAt?: string })[];
  hostId: string;
  onSelectPlayer: (userId: string) => void;
}) {
  // Roster, per captain status, and the host's mute list all come from the
  // shared hook, which FleetTicker uses too; only the system notice feed
  // below is this panel's own, since nothing else renders it.
  const { locale } = useLocale();
  const t = (k: string) => uiString(k, locale);
  const { members, statuses, mutedUserIds } = useRoomRoster(
    socket,
    roomId,
    initialMembers,
  );
  const [systemNotes, setSystemNotes] = useState<string[]>([]);
  // Named viewerIsHost, not isHost, so it never shadows the per row "is this
  // row the host" check further down.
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

  // Sort: me first, then by reputation desc, then gold desc.
  const sorted = [...members].sort((a, b) => {
    if (a.id === me.id) return -1;
    if (b.id === me.id) return 1;
    const ra = statuses[a.id]?.reputation ?? -1;
    const rb = statuses[b.id]?.reputation ?? -1;
    if (rb !== ra) return rb - ra;
    return (statuses[b.id]?.gold ?? 0) - (statuses[a.id]?.gold ?? 0);
  });

  const latestNote = systemNotes[systemNotes.length - 1];
  // [BILINGUAL] The server writes these notices once, for the whole room;
  // each reader meets them in their own tongue here.
  const latestNoteText = latestNote
    ? localizeServerText(latestNote, locale)
    : undefined;

  return (
    <div className="pm-paper flex h-full min-h-0 flex-col overflow-hidden rounded-2xl">
      <div className="flex min-w-0 items-center justify-between gap-2 border-b border-foreground/[0.08] px-3.5 py-2.5">
        <h3 className="flex min-w-0 items-center gap-2 text-[13px] font-semibold">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-primary/15 bg-primary/[0.08] text-primary">
            <Ship className="h-3.5 w-3.5" />
          </span>
          <span className="pm-wrap">
            {locale === "zh" ? "港内船长" : "Harbor Roster"}
          </span>
        </h3>
        <Pill tone="sea">
          {members.length} {t(members.length === 1 ? "captain" : "captains")}
        </Pill>
      </div>

      <div className="pm-scroll min-h-0 flex-1 space-y-1.5 overflow-x-hidden overflow-y-auto p-2">
        {sorted.map((m) => {
          const st = statuses[m.id];
          const isMe = m.id === me.id;
          const isHost = m.id === hostId;
          const isBankrupt = st?.phase === "bankruptcy";
          const isMuted = mutedUserIds.has(m.id);
          return (
            <motion.div
              key={m.id}
              layout
              role="button"
              tabIndex={0}
              whileHover={{ scale: 1.01, y: -1 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.12, ease: "easeOut" }}
              onClick={() => onSelectPlayer(m.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPlayer(m.id);
                }
              }}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2 text-left transition-colors",
                isMe
                  ? "border-primary/25 bg-primary/[0.07]"
                  : "border-foreground/[0.07] bg-card/55 hover:bg-card/90",
              )}
            >
              <div className="relative shrink-0">
                <Avatar hue={m.avatarHue} name={m.displayName} size={30} ring />
                <OnlineDot
                  online
                  size={9}
                  className="absolute -right-0.5 -bottom-0.5 rounded-full ring-2 ring-card"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span className="min-w-0 text-[13px] leading-tight font-semibold pm-wrap">
                    {m.displayName}
                  </span>
                  {isHost && (
                    <Crown
                      className="h-3.5 w-3.5 shrink-0 text-amber-500"
                      aria-label={t("host_badge")}
                    />
                  )}
                  {isMe && (
                    <Pill tone="sea" className="!py-0">
                      {t("you")}
                    </Pill>
                  )}
                  {isMuted && (
                    <Pill tone="rose" className="!py-0">
                      <VolumeX className="h-2.5 w-2.5" />{" "}
                      {locale === "zh" ? "禁言" : "muted"}
                    </Pill>
                  )}
                </div>
                <div className="mt-0.5 text-[10px] leading-snug text-muted-foreground pm-wrap">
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
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {isBankrupt ? (
                    <Pill tone="rose">
                      <SkullIcon className="h-3 w-3" /> {t("bankrupt_title")}
                    </Pill>
                  ) : (
                    <>
                      <Pill tone="emerald">
                        <Coins className="h-3 w-3" /> {st ? st.gold : "…"}
                      </Pill>
                      <Pill tone="gold">
                        <Trophy className="h-3 w-3" />{" "}
                        {st ? st.reputation : "…"}
                      </Pill>
                    </>
                  )}
                  {/* [MANIFEST 14: Harbor Watch] Host only, never on my own
                      row: the host can mute anyone else, never themselves. */}
                  {viewerIsHost && !isMe && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        socket?.emit(isMuted ? "chat:unmute" : "chat:mute", {
                          roomId,
                          targetUserId: m.id,
                        });
                      }}
                      title={isMuted ? t("unmute_captain") : t("mute_captain")}
                      className="ml-auto rounded-md p-1 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                    >
                      {isMuted ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
        {members.length === 0 && (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            {locale === "zh"
              ? "港内尚无船长。"
              : "No captains in this harbor yet."}
          </div>
        )}
      </div>

      {/* The footer keeps a minimum height so the roster does not jump when
          the harbor falls quiet, but it grows to show the whole notice rather
          than cutting a long system line off mid sentence. */}
      <div className="flex min-h-9 shrink-0 items-center border-t border-foreground/[0.08] px-3.5 py-1.5">
        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={latestNote ? systemNotes.length : "quiet"}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.14 }}
              className="text-[10px] leading-snug text-muted-foreground italic pm-wrap"
              title={latestNoteText}
            >
              {latestNoteText ?? t("all_quiet")}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

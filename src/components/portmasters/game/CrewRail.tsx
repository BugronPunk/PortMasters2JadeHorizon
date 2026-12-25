"use client";

import { Check, MessageCircle, Plus, Users } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import { phaseLabelFor } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { useLocale } from "@/lib/i18n";
import type { ReadyState } from "@/lib/usePhaseSync";
import {
  sortRosterByStanding,
  type RoomRosterState,
} from "@/lib/useRoomRoster";
import { Picto } from "../Picto";
import { Avatar } from "../shared";
import { stepsOf } from "./steps";

/**
 * The other captains, always at the same edge of the screen: a gold ring and a
 * check on whoever is ready, and under each what they are doing and what they
 * are worth. A press on one opens that captain's card, and the buttons under
 * them open the crew's own page and, where the talk is not already in view,
 * the chat.
 */
export function CrewRail({
  game,
  myUserId,
  members,
  statuses,
  ready,
  slim,
  chatDot,
  hostId,
  onSelect,
  onInvite,
  onCrew,
  onChat,
}: {
  game: GameState;
  myUserId: string;
  members: PublicUser[];
  statuses: RoomRosterState["statuses"];
  ready: ReadyState | null;
  // One line of faces, for a phone held upright.
  slim?: boolean;
  // Something new was said. Undefined where the talk is in view.
  chatDot?: boolean;
  hostId: string;
  onSelect: (id: string) => void;
  // While the ship is at the quay there is a place for one more.
  onInvite?: () => void;
  onCrew: () => void;
  onChat?: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const steps = stepsOf(game);
  const crew = sortRosterByStanding(members, statuses, myUserId);
  const shown = slim ? crew.filter((m) => m.id !== myUserId).slice(0, 4) : crew;
  const doing = (id: string) => {
    const st = statuses[id];
    if (!st) return zh ? "未上船" : "Away";
    if (st.phase === "0" || st.phase === 0)
      return id === hostId ? (zh ? "房主" : "Host") : zh ? "已登船" : "Aboard";
    const step = steps.find((s) => String(s.phase) === String(st.phase));
    return (
      step?.short[locale] ??
      phaseLabelFor(
        { phase: st.phase as GameState["phase"], currentRound: st.round },
        locale,
      )
    );
  };
  return (
    <aside
      className="pm-crew"
      data-slim={slim || undefined}
      aria-label={zh ? "船长们" : "Captains"}
    >
      <div className="pm-crew-glass pm-ink" data-sea-block>
        <ul className="pm-crew-list">
          {shown.map((m) => {
            const st = statuses[m.id];
            // A vote counts for the step it was cast on. The status line may
            // still be a moment behind the harbor, so the two are compared.
            const isReady =
              ready?.readyUserIds.includes(m.id) === true &&
              st?.round === ready.round &&
              String(st.phase) === ready.phase;
            const me = m.id === myUserId;
            const says = isReady ? (zh ? "已就绪" : "Ready") : doing(m.id);
            return (
              <li key={m.id}>
                <button
                  type="button"
                  className="pm-crew-captain pm-pressable"
                  data-ready={isReady || undefined}
                  title={m.displayName}
                  onClick={() => onSelect(m.id)}
                >
                  <span className="pm-crew-face">
                    <Avatar
                      hue={m.avatarHue}
                      name={m.displayName}
                      size={slim ? 38 : 54}
                    />
                    {isReady && <Check aria-hidden strokeWidth={3.4} />}
                  </span>
                  <span className="pm-crew-name">
                    {me ? (zh ? "你" : "You") : m.displayName}
                  </span>
                  <span className="pm-crew-doing">{says}</span>
                  {st && (
                    <span className="pm-crew-worth pm-num">
                      <span>
                        <Picto glyph="💰" />
                        <span className="sr-only">{zh ? "金币" : "Gold"} </span>
                        {st.gold}
                      </span>
                      <span>
                        <Picto glyph="reputation" />
                        <span className="sr-only">
                          {zh ? "声望" : "Reputation"}{" "}
                        </span>
                        {st.reputation}
                      </span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {onInvite && !slim && (
            <li>
              <button
                type="button"
                className="pm-crew-captain pm-crew-invite pm-pressable"
                title={zh ? "复制港口代码" : "Copy the harbor code"}
                onClick={onInvite}
              >
                <span className="pm-crew-face">
                  <Plus aria-hidden />
                </span>
                <span className="pm-crew-name">{zh ? "邀请" : "Invite"}</span>
              </button>
            </li>
          )}
        </ul>
        <div className="pm-crew-doors">
          <button
            type="button"
            className="pm-mast-tool pm-pressable"
            title={zh ? "船员名册" : "The whole crew"}
            onClick={onCrew}
          >
            <Users aria-hidden />
            <span className="sr-only">{zh ? "船员" : "Crew"}</span>
            {/* More than some screens have room for, so the door says how many
              there are. */}
            {crew.length > 3 && (
              <span className="pm-crew-count pm-num">{crew.length}</span>
            )}
          </button>
          {onChat && (
            <button
              type="button"
              className="pm-mast-tool pm-pressable"
              title={zh ? "与船员交谈" : "Talk to the crew"}
              onClick={onChat}
            >
              <MessageCircle aria-hidden />
              <span className="sr-only">
                {zh ? "聊天" : "Chat"}
                {chatDot && (zh ? "，有新动静" : ", something new")}
              </span>
              {chatDot && <span className="pm-tool-dot" />}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

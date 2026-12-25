"use client";

import { Bell } from "lucide-react";
import type { RoomSummary } from "@/lib/api";
import type { GameState } from "@/lib/game/types";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { trackHudHeight } from "@/lib/hudHeight";
import { useWiderThan } from "@/lib/useLayoutMode";
import { cn, normalizeRoomName } from "@/lib/utils";
import { Picto } from "../Picto";
import { HarborCrest, OnlineDot } from "../shared";
import { Term } from "../Term";
import { VoyageMenu, type MenuEntry } from "./VoyageMenu";
import { VoyageTrack } from "./VoyageTrack";

/**
 * The masthead of a voyage: which round it is and in what harbor, how far the
 * round has run, and what the captain is worth. The news has its bell, and
 * everything else that belongs to the voyage as a whole is in the menu.
 *
 * `children` stands under it: on a phone what the Assessment wants and who is
 * aboard, and in a fleet harbor the Fleet dock.
 */
export function VoyageHud({
  room,
  game,
  memberCount,
  online,
  unread,
  menu,
  menuDot,
  onNews,
  children,
}: {
  room: RoomSummary;
  game: GameState;
  memberCount: number;
  online: boolean;
  unread: number;
  menu: readonly (readonly MenuEntry[])[];
  menuDot?: boolean;
  onNews: () => void;
  children?: React.ReactNode;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const name = localizeServerText(normalizeRoomName(room.name), locale);
  const kind = room.solo
    ? zh
      ? "独自远航"
      : "Solo voyage"
    : zh
      ? `${memberCount} 位船长`
      : `${memberCount} ${memberCount === 1 ? "captain" : "captains"}`;
  const round = Math.min(game.currentRound, game.maxRounds);
  // A phone held upright has no width for the bell beside the figures, so
  // there the news is the first entry of the menu.
  const bell = useWiderThan(40);
  const newsEntry = {
    icon: Bell,
    label: zh ? "消息" : "News",
    note:
      unread > 0 ? (zh ? `${unread} 条未读` : `${unread} unread`) : undefined,
    dot: unread > 0,
    onPick: onNews,
  };

  return (
    <header ref={trackHudHeight} className="pm-mast">
      <div className="pm-mast-id">
        <HarborCrest className="pm-mast-crest" />
        <div className="min-w-0">
          <p className="pm-serif pm-mast-round">
            {zh
              ? `第 ${round} / ${game.maxRounds} 回合`
              : `Round ${round} of ${game.maxRounds}`}
          </p>
          <div className="pm-mast-where">
            <span role="status" data-online={online}>
              <OnlineDot
                online={online}
                className={online ? "bg-[#45b594]" : undefined}
              />
              <span className={cn(online && "sr-only")}>
                {online ? t("live") : t("linking")}
              </span>
            </span>
            <h1 title={name}>{name}</h1>
            <span className="pm-mast-kind">{kind}</span>
          </div>
        </div>
      </div>

      <VoyageTrack game={game} />

      <div className="pm-mast-purse pm-ink" data-sea-block>
        <Vital
          term="Gold"
          mark="💰"
          label={uiString("gold", locale)}
          value={game.money}
        />
        <Vital
          term="Reputation"
          mark="reputation"
          label={uiString("reputation", locale)}
          value={game.score}
        />
        <span className="pm-mast-tools">
          {bell && (
            <button
              type="button"
              className="pm-mast-tool pm-pressable"
              title={
                zh
                  ? "到目前为止的全部消息"
                  : "Everything announced on this voyage"
              }
              onClick={onNews}
            >
              <Bell aria-hidden />
              <span className="sr-only">
                {zh ? "消息" : "News"}
                {unread > 0 &&
                  (zh ? `，${unread} 条未读` : `, ${unread} unread`)}
              </span>
              {unread > 0 && (
                <span className="pm-tool-count pm-num" aria-hidden>
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </button>
          )}
          <VoyageMenu
            groups={bell ? menu : [[newsEntry], ...menu]}
            dot={menuDot || (!bell && unread > 0)}
          />
        </span>
      </div>

      {children}
    </header>
  );
}

// A figure the captain checks every few seconds. The whole of it opens its
// explanation, since the label alone is a small target on a phone.
function Vital({
  term,
  mark,
  label,
  value,
}: {
  term: string;
  mark: string;
  label: string;
  value: number;
}) {
  return (
    <Term term={term} whole>
      <div className="pm-vital">
        <Picto glyph={mark} eager />
        <span>
          <span className="pm-vital-value pm-num">{value}</span>
          <span className="pm-vital-label">{label}</span>
        </span>
      </div>
    </Term>
  );
}

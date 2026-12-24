"use client";

import {
  Bell,
  BookOpen,
  Copy,
  LogOut,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { RoomSummary } from "@/lib/api";
import type { GameState } from "@/lib/game/types";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { trackHudHeight } from "@/lib/hudHeight";
import { cn, normalizeRoomName } from "@/lib/utils";
import { HarborCrest, OnlineDot, type Tone } from "../shared";
import { Term, TERM_LINE } from "../Term";
import { roundDues } from "./roundDues";

/**
 * The voyage's one header. It names the harbor, carries the figures a
 * captain checks every few seconds, and holds the four things that belong to
 * the voyage as a whole: the guide, the news, the settings and the way out.
 * Each says what it is in words; saving, starting over and the look of the
 * game are inside Settings.
 *
 * `children` is the Fleet dock, which takes a row of its own under the rest.
 */
export function VoyageHud({
  room,
  game,
  memberCount,
  online,
  unread,
  onCopyCode,
  onNews,
  onGuide,
  onSettings,
  onLeave,
  children,
}: {
  room: RoomSummary;
  game: GameState;
  memberCount: number;
  online: boolean;
  unread: number;
  onCopyCode: () => void;
  onNews: () => void;
  onGuide: () => void;
  onSettings: () => void;
  onLeave: () => void;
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

  return (
    <header ref={trackHudHeight} className="pm-hud pm-hud-voyage">
      <div className="pm-hud-id">
        <HarborCrest className="size-10" />
        <div className="min-w-0">
          <h1 className="pm-serif pm-hud-name" title={name}>
            {name}
          </h1>
          <div className="pm-hud-facts">
            <span className="pm-hud-kind">{kind}</span>
            <button
              type="button"
              onClick={onCopyCode}
              title={t("copy_harbor_code")}
              aria-label={`${t("copy_harbor_code")} ${room.code}`}
              className="pm-pressable pm-hud-code"
            >
              <span>{room.code}</span>
              <Copy aria-hidden />
            </button>
            <span
              role="status"
              className={cn("pm-hud-live", !online && "animate-pulse")}
              data-online={online}
            >
              <OnlineDot online={online} />
              <span>{online ? t("live") : t("linking")}</span>
            </span>
          </div>
        </div>
      </div>

      <Vitals game={game} />

      <nav
        className="pm-hud-tools"
        aria-label={zh ? "航程工具" : "Voyage tools"}
      >
        <Tool
          icon={BookOpen}
          label={zh ? "指南" : "Guide"}
          title={zh ? "航海指南（F1）" : "Navigation Guide (F1)"}
          onClick={onGuide}
        />
        <Tool
          icon={Bell}
          label={zh ? "消息" : "News"}
          title={
            zh ? "到目前为止的全部消息" : "Everything announced on this voyage"
          }
          unread={unread}
          onClick={onNews}
        />
        <Tool
          icon={SlidersHorizontal}
          label={zh ? "设置" : "Settings"}
          title={
            zh
              ? "明暗、文字、语言、保存与重新开始"
              : "Light, text, language, saving and restarting"
          }
          onClick={onSettings}
        />
        <Tool
          icon={LogOut}
          label={zh ? "离开" : "Leave"}
          title={t("leave")}
          onClick={onLeave}
        />
      </nav>

      {children && <div className="pm-hud-strip">{children}</div>}
    </header>
  );
}

// A tool of the header: its picture and its name, side by side where there is
// width for it and one above the other on a phone.
export function Tool({
  icon: Icon,
  label,
  title,
  unread = 0,
  dot,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  title?: string;
  unread?: number;
  // Something is waiting behind it, without a number to put on it.
  dot?: boolean;
  onClick: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <button
      type="button"
      className="pm-tool pm-pressable"
      title={title}
      onClick={onClick}
    >
      <span className="pm-tool-icon" aria-hidden>
        <Icon />
        {unread > 0 && (
          <span className="pm-tool-count pm-num">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
        {dot && <span className="pm-tool-dot" />}
      </span>
      <span className="pm-tool-name">{label}</span>
      {(unread > 0 || dot) && (
        <span className="sr-only">
          {unread > 0
            ? zh
              ? `，${unread} 条未读`
              : `, ${unread} unread`
            : zh
              ? "，有新动静"
              : ", something new"}
        </span>
      )}
    </button>
  );
}

// Round, gold, reputation, and what is owed when the round ends. The last
// one turns red when the captain cannot pay it, since that is the figure
// that decides whether they are about to go bankrupt.
function Vitals({ game }: { game: GameState }) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const dues = roundDues(game);
  return (
    <div className="pm-vitals">
      <Vital
        label={uiString("round", locale)}
        value={
          zh
            ? `${game.currentRound} / ${game.maxRounds}`
            : `${game.currentRound} of ${game.maxRounds}`
        }
      />
      <Vital
        tone="gold"
        term="Gold"
        label={uiString("gold", locale)}
        value={game.money}
      />
      <Vital
        tone="jade"
        term="Reputation"
        label={uiString("reputation", locale)}
        value={game.score}
      />
      {dues.owed ? (
        <Vital
          tone={dues.safe ? undefined : "rose"}
          label={
            <>
              {zh ? "应付" : "Due"}
              <span className="pm-vital-more">
                {zh ? "（结算时）" : " at Settlement"}
              </span>
            </>
          }
          value={dues.total}
        />
      ) : (
        <Vital label={uiString("ship_level", locale)} value={game.shipLevel} />
      )}
    </div>
  );
}

// With a `term` the whole figure opens its explanation, since the label alone
// is a small target on a phone.
function Vital({
  term,
  label,
  value,
  tone,
}: {
  term?: string;
  label: React.ReactNode;
  value: React.ReactNode;
  tone?: Tone;
}) {
  const figure = (
    <div className={cn("pm-vital", term && "cursor-help")} data-tone={tone}>
      <span className="pm-vital-label">
        <span className={cn(term && TERM_LINE)}>{label}</span>
      </span>
      <span
        className="pm-vital-value"
        data-long={String(value).length > 5 || undefined}
      >
        {value}
      </span>
    </div>
  );
  if (!term) return figure;
  return (
    <Term term={term} whole>
      {figure}
    </Term>
  );
}

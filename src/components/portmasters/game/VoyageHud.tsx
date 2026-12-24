"use client";

import {
  Bell,
  BookOpen,
  CloudCheck,
  CloudUpload,
  Coins,
  Compass,
  Copy,
  DoorOpen,
  EllipsisVertical,
  Languages,
  Palette,
  Receipt,
  RotateCcw,
  Save,
  Ship,
  Trophy,
  Users,
  Waves,
} from "lucide-react";
import type { PublicUser, RoomSummary } from "@/lib/api";
import type { GameState } from "@/lib/game/types";
import type { LayoutMode } from "@/lib/useLayoutMode";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { trackHudHeight } from "@/lib/hudHeight";
import { clockTime, cn, normalizeRoomName } from "@/lib/utils";
import { LocaleToggle } from "../LocaleToggle";
import { Avatar, HarborCrest, OnlineDot, Pill, type Tone } from "../shared";
import { Term, TERM_LINE } from "../Term";
import { roundDues } from "./roundDues";

/**
 * The voyage's one header. It names the harbor, carries the figures a
 * captain checks every few seconds, and holds every control that belongs to
 * the voyage as a whole: the guide, saving, restarting, notifications and
 * leaving. Those used to be spread over five bars above and below the play
 * area, which left it about half of a laptop screen and a third of a phone.
 *
 * `children` is the slim line with the age, the rally, the Fleet Ticker and
 * the Fleet dock. It takes its own row when other captains are aboard and
 * folds into the first row on a phone or a solo voyage (styles/game.css).
 */
export function VoyageHud({
  layout,
  room,
  me,
  game,
  memberCount,
  online,
  saving,
  lastSavedAt,
  unread,
  isHost,
  colorblindSafe,
  onToggleColorblind,
  onCopyCode,
  onNotifications,
  onGuide,
  onSave,
  onRestart,
  onLeave,
  children,
}: {
  layout: LayoutMode;
  room: RoomSummary;
  me: PublicUser;
  game: GameState;
  memberCount: number;
  online: boolean;
  saving: boolean;
  lastSavedAt?: number | null;
  unread: number;
  isHost: boolean;
  colorblindSafe: boolean;
  onToggleColorblind: () => void;
  onCopyCode: () => void;
  onNotifications: () => void;
  onGuide: () => void;
  onSave: () => void;
  onRestart: () => void;
  onLeave: () => void;
  children?: React.ReactNode;
}) {
  const { locale, setLocale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const wide = layout === "wide";
  const rail = layout === "rail";
  const name = localizeServerText(normalizeRoomName(room.name), locale);

  const canRestart = isHost && !room.dailyKey;
  const restartHint = room.dailyKey
    ? zh
      ? "每日航程只有一次机会，不能重新开始"
      : "A Daily Voyage is one attempt and cannot be restarted"
    : isHost
      ? zh
        ? "为港内所有船长重新开始航程（Ctrl+R）"
        : "Restart the voyage for everyone in the harbor (Ctrl+R)"
      : zh
        ? "只有房主可以重新开始航程"
        : "Only the host can restart the voyage";
  const savedHint = saving
    ? zh
      ? "保存中…"
      : "Saving…"
    : lastSavedAt
      ? zh
        ? `已于 ${clockTime(lastSavedAt, locale)} 保存`
        : `Saved at ${clockTime(lastSavedAt, locale)}`
      : zh
        ? "已保存"
        : "Saved";
  const paletteLabel = colorblindSafe
    ? t("colorblind_on")
    : t("colorblind_off");
  const guideLabel = zh ? "指南" : "Guide";
  const saveLabel = zh ? "保存" : "Save";
  const bellLabel = zh ? "通知" : "Notifications";
  const SaveIcon = saving ? CloudUpload : CloudCheck;

  return (
    <header ref={trackHudHeight} className="pm-hud">
      <div className="pm-hud-id">
        {rail ? (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onLeave}
              title={t("leave")}
              aria-label={t("leave")}
            >
              <DoorOpen />
            </Button>
            <h1 className="sr-only">{name}</h1>
          </>
        ) : (
          <>
            <HarborCrest />
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <h1
                  className="pm-serif min-w-0 truncate text-xl leading-tight font-semibold"
                  title={name}
                >
                  {name}
                </h1>
                {/* [HORIZON 01] Says at a glance which kind of voyage this is;
                    a solo room is always a Horizon Voyage. A phone held
                    upright spends the width on the harbor's name. */}
                {room.mode === "horizon" && layout !== "stack" && (
                  <Pill tone="gold" className="shrink-0">
                    <Compass aria-hidden />
                    {wide || room.solo
                      ? room.solo
                        ? t("solo_horizon")
                        : t("horizon_name")
                      : null}
                  </Pill>
                )}
              </div>
              <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={onCopyCode}
                  title={t("copy_harbor_code")}
                  className="pm-pressable pm-reach -mx-1 flex items-center gap-1.5 rounded-md px-1 py-0.5 hover:text-foreground"
                >
                  <span className="font-mono font-semibold tracking-[0.14em]">
                    {room.code}
                  </span>
                  <Copy className="size-[1em]" aria-hidden />
                </button>
                {!room.solo && (
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <Users className="size-[1.1em]" aria-hidden />
                    <span className="pm-num">{memberCount}</span>
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <Vitals game={game} />

      {children && <div className="pm-hud-strip">{children}</div>}

      <div className="pm-hud-tools">
        <Pill
          tone={online ? "jade" : "rose"}
          className={cn("mr-1", !online && "animate-pulse")}
          role="status"
        >
          <OnlineDot online={online} />
          <span
            className={cn((rail || layout === "stack") && online && "sr-only")}
          >
            {online ? t("live") : t("linking")}
          </span>
        </Pill>
        <Button
          variant="ghost"
          size={rail ? "icon-sm" : "icon"}
          onClick={onGuide}
          title={zh ? "航海指南（F1）" : "Navigation Guide (F1)"}
          aria-label={guideLabel}
        >
          <BookOpen />
        </Button>
        {wide && (
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={onSave}
              title={`${zh ? "保存航程（Ctrl+S）" : "Save voyage (Ctrl+S)"} · ${savedHint}`}
              aria-label={saveLabel}
            >
              <SaveIcon className={cn(saving && "animate-pulse")} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={!canRestart}
              onClick={onRestart}
              title={restartHint}
              aria-label={t("restart")}
            >
              <RotateCcw />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(colorblindSafe && "text-gold-ink")}
              onClick={onToggleColorblind}
              title={paletteLabel}
              aria-label={paletteLabel}
              aria-pressed={colorblindSafe}
            >
              <Palette />
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size={rail ? "icon-sm" : "icon"}
          className="relative"
          onClick={onNotifications}
          title={bellLabel}
          aria-label={bellLabel}
        >
          <Bell />
          {unread > 0 && (
            <span className="pm-num absolute top-0.5 right-0.5 grid h-[1.35em] min-w-[1.35em] place-items-center rounded-full bg-vermilion px-[0.3em] text-2xs leading-none font-extrabold text-[#faf8f1]">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
        {wide ? (
          <>
            <LocaleToggle />
            <Avatar
              hue={me.avatarHue}
              name={me.displayName}
              size={30}
              className="mx-1"
            />
            <Button
              variant="ghost"
              size="icon"
              onClick={onLeave}
              title={t("leave")}
              aria-label={t("leave")}
            >
              <DoorOpen />
            </Button>
          </>
        ) : (
          <Menu
            label={zh ? "更多" : "More"}
            icon={<EllipsisVertical />}
            className="shrink-0"
          >
            <div className="flex items-center gap-2.5 px-2.5 py-1.5">
              <Avatar hue={me.avatarHue} name={me.displayName} size={28} />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{name}</div>
                <div className="text-xs text-muted-foreground">{savedHint}</div>
              </div>
            </div>
            <MenuItem icon={<Copy />} onClick={onCopyCode}>
              {t("copy_harbor_code")}{" "}
              <span className="font-mono tracking-widest">{room.code}</span>
            </MenuItem>
            <MenuItem icon={<Save />} onClick={onSave}>
              {saveLabel}
            </MenuItem>
            <MenuItem
              icon={<RotateCcw />}
              disabled={!canRestart}
              title={restartHint}
              onClick={onRestart}
            >
              {t("restart")}
            </MenuItem>
            <MenuItem
              icon={<Palette />}
              aria-pressed={colorblindSafe}
              onClick={onToggleColorblind}
            >
              {paletteLabel}
            </MenuItem>
            <MenuItem
              icon={<Languages />}
              onClick={() => setLocale(zh ? "en" : "zh")}
            >
              {zh ? "Switch to English" : "切换到中文"}
            </MenuItem>
            {!rail && (
              <MenuItem icon={<DoorOpen />} onClick={onLeave}>
                {t("leave")}
              </MenuItem>
            )}
          </Menu>
        )}
      </div>
    </header>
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
        icon={<Waves aria-hidden />}
        label={uiString("round", locale)}
        value={`${game.currentRound}/${game.maxRounds}`}
      />
      <Vital
        tone="gold"
        icon={<Coins aria-hidden />}
        term="Gold"
        label={uiString("gold", locale)}
        value={game.money}
      />
      <Vital
        tone="jade"
        icon={<Trophy aria-hidden />}
        term="Reputation"
        label={uiString("reputation", locale)}
        value={game.score}
      />
      {dues.owed ? (
        <Vital
          tone={dues.safe ? undefined : "rose"}
          icon={<Receipt aria-hidden />}
          label={zh ? "应付" : "Due"}
          value={dues.total}
        />
      ) : (
        <Vital
          icon={<Ship aria-hidden />}
          label={uiString("ship_tab", locale)}
          value={zh ? `${game.shipLevel}级` : `Lv ${game.shipLevel}`}
        />
      )}
    </div>
  );
}

// With a `term` the whole figure opens its explanation: a sideways phone
// shows no label, and on any phone the label alone is a small target.
function Vital({
  term,
  icon,
  label,
  value,
  tone,
}: {
  term?: string;
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  tone?: Tone;
}) {
  const figure = (
    <div className={cn("pm-vital", term && "cursor-help")} data-tone={tone}>
      <span className="pm-vital-label">
        {icon}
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

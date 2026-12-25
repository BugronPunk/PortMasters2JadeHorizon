"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Anchor,
  ArrowRight,
  BookOpen,
  Compass,
  Eye,
  Gift,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { SelfUser } from "@/lib/api";
import { isStaff } from "@/lib/admin/rules";
import { trackHudHeight } from "@/lib/hudHeight";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { Button } from "@/components/ui/button";
import { GameName } from "./Gate";
import { Picto } from "./Picto";
import { SettingsDialog } from "./SettingsDialog";
import { Tool } from "./Tool";
import { Avatar } from "./shared";

// The bar in the corner of the main screen: the books, the settings and who is
// signed in.
export function HomeBar({
  me,
  renown,
  checkInWaiting,
  onAlmanac,
  onCheckIn,
  onCaptain,
  onSignOut,
}: {
  me: SelfUser;
  renown: number;
  // Today's reward has not been taken yet.
  checkInWaiting: boolean;
  onAlmanac: () => void;
  onCheckIn: () => void;
  onCaptain: () => void;
  onSignOut: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const caption = zh ? `名望 ${renown} 级` : `Renown ${renown}`;
  return (
    <header ref={trackHudHeight} className="pm-home-bar pm-ink" data-sea-block>
      <button
        type="button"
        className="pm-home-captain pm-pressable"
        title={t("captains_legacy")}
        aria-label={`${t("captains_legacy")}: ${me.displayName}, ${caption}`}
        onClick={onCaptain}
      >
        <Avatar hue={me.avatarHue} name={me.displayName} size={40} />
        <span>
          <strong>{me.displayName}</strong>
          <span>{caption}</span>
        </span>
      </button>
      <div className="pm-home-tools">
        <Tool
          icon={BookOpen}
          label={zh ? "航海宝鉴" : "Almanac"}
          onClick={onAlmanac}
        />
        <Tool
          icon={Gift}
          label={t("daily_check_in")}
          dot={checkInWaiting}
          onClick={onCheckIn}
        />
        {isStaff(me.role) && (
          <Link
            href="/admin"
            className="pm-tool pm-pressable"
            title={t("harbor_office")}
          >
            <span className="pm-tool-icon" aria-hidden>
              <ShieldCheck />
            </span>
            <span className="pm-tool-name">{zh ? "衙门" : "Office"}</span>
          </Link>
        )}
        <Tool
          icon={SlidersHorizontal}
          label={zh ? "设置" : "Settings"}
          title={
            zh
              ? "明暗、文字、语言与登出"
              : "Light, text, language and signing out"
          }
          onClick={() => setSettingsOpen(true)}
        />
      </div>
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        account={{ username: me.username, onSignOut }}
      />
    </header>
  );
}

// The name of the game in the painting's sky, signed with a seal, and a word
// of welcome under it.
export function HomeName({
  me,
  online,
  waiting,
}: {
  me: SelfUser;
  online: boolean;
  // How many harbors are waiting for captains.
  waiting: number;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <div className="pm-home-name" data-sea-block="open">
      <h1>
        <GameName />
      </h1>
      <p className="pm-home-line">
        {zh
          ? `一帆风顺，${me.displayName}。`
          : `Fair winds, ${me.displayName}. `}
        <span role="status">
          {!online
            ? zh
              ? "正在联络港口…"
              : "Hailing the harbor…"
            : waiting === 0
              ? zh
                ? "开设一座港口，或独自启航。"
                : "Chart a harbor of your own, or sail alone."
              : zh
                ? `${waiting} 座港口正在等候船长。`
                : waiting === 1
                  ? "One harbor is waiting for a captain."
                  : `${waiting} harbors are waiting for captains.`}
        </span>
      </p>
    </div>
  );
}

export type WayOut = "solo" | "chart" | "join" | "guide";

// Every way to set out: the one that finds a crew, and the four a captain
// steers alone.
export function HomeWays({
  quickStart,
  joining,
  onQuickStart,
  onCancel,
  onWay,
}: {
  quickStart: "idle" | "waiting" | "busy";
  // A harbor is being entered already.
  joining: boolean;
  onQuickStart: () => void;
  onCancel: () => void;
  onWay: (way: WayOut) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const ways: { id: WayOut; icon: LucideIcon; name: string; line: string }[] = [
    {
      id: "solo",
      icon: Compass,
      name: t("sail_alone"),
      line: zh ? "一个人的远洋航程" : "A voyage of your own",
    },
    {
      id: "chart",
      icon: Plus,
      name: t("chart_harbor"),
      line: zh ? "召集船长，由你做东" : "Host your own crew",
    },
    {
      id: "join",
      icon: KeyRound,
      name: zh ? "凭代码加入" : "Join with a code",
      line: zh ? "朋友给你的六位代码" : "A friend's six letters",
    },
    {
      id: "guide",
      icon: Eye,
      name: zh ? "玩法说明" : "How to play",
      line: zh ? "翻开航海指南" : "Read the Guide",
    },
  ];
  return (
    <div className="pm-ways" data-sea-block>
      {/* An opt in queue beside the public harbor list, never replacing it.
          While a captain waits, the same place says so and offers the way
          out. */}
      <div data-quick-start={quickStart} aria-live="polite">
        {quickStart === "waiting" ? (
          <div className="pm-ways-waiting pm-ink">
            <Loader2 className="animate-spin" aria-hidden />
            <span className="pm-wrap">{t("quick_start_waiting")}</span>
            <Button variant="glass" size="sm" onClick={onCancel}>
              {t("cancel")}
            </Button>
          </div>
        ) : (
          <Button
            variant="gold"
            size="dock"
            className="pm-ways-first"
            disabled={joining || quickStart === "busy"}
            onClick={onQuickStart}
            title={t("quick_start_hint")}
          >
            <Zap aria-hidden />
            <span>
              <strong>{t("quick_start")}</strong>
              <small>
                {zh
                  ? "加入待航的船队，或另开一港"
                  : "Join a waiting crew, or open a harbor"}
              </small>
            </span>
            {quickStart === "busy" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <ArrowRight />
            )}
          </Button>
        )}
      </div>
      {ways.map(({ id, icon: Icon, name, line }) => (
        <button
          key={id}
          type="button"
          className="pm-way pm-ink pm-pressable"
          aria-label={name}
          onClick={() => onWay(id)}
        >
          <Icon aria-hidden />
          <span>
            <strong>{name}</strong>
            <small>{line}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

export type HomePage = "harbors" | "daily" | "crew";

// On a phone the day, the harbors and who is about each have a page of their
// own, and these are the doors to them.
export function HomeDoors({
  daily,
  harbors,
  waiting,
  online,
  onOpen,
}: {
  daily: string;
  harbors: string;
  waiting: number;
  online: number;
  onOpen: (page: HomePage) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const doors = [
    {
      id: "daily",
      mark: <Picto glyph="🧭" />,
      name: uiString("daily_voyage", locale),
      line: daily,
      end: <ArrowRight aria-hidden />,
    },
    {
      id: "harbors",
      mark: <Anchor aria-hidden />,
      name: uiString("open_harbors", locale),
      line: harbors,
      end: <span className="pm-door-count pm-num">{waiting}</span>,
    },
    {
      id: "crew",
      mark: <Users aria-hidden />,
      name: zh ? "船长与聊天" : "Captains and chat",
      line: zh ? `${online} 位在线` : `${online} online now`,
      end: <ArrowRight aria-hidden />,
    },
  ] as const;
  return (
    <ul className="pm-doors">
      {doors.map(({ id, mark, name, line, end }) => (
        <li key={id}>
          <button
            type="button"
            className="pm-pressable"
            onClick={() => onOpen(id)}
          >
            <span className="pm-door-mark">{mark}</span>
            <span>
              <strong>{name}</strong>
              <small>{line}</small>
            </span>
            {end}
          </button>
        </li>
      ))}
    </ul>
  );
}

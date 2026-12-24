"use client";

import { useMemo, useState } from "react";
import {
  Anchor,
  ArrowRight,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Telescope,
} from "lucide-react";
import type { PublicUser, RoomSummary } from "@/lib/api";
import { difficultyConfig } from "@/lib/game/difficulty";
import { sealRoman } from "@/lib/game/seals";
import { useLocale, tn, type Locale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { useWiderThan } from "@/lib/useLayoutMode";
import { cn, normalizeRoomName } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Avatar, EmptyState } from "./shared";

// Which harbors the list shows, in the order they are offered.
const FILTERS = [
  { id: "all", en: "All", zh: "全部", keep: () => true },
  { id: "waiting", en: "Waiting", zh: "待启航", keep: isWaiting },
  {
    id: "horizon",
    en: "Horizon",
    zh: "远洋",
    keep: (r: RoomSummary) => r.mode === "horizon",
  },
  {
    id: "classic",
    en: "Classic",
    zh: "经典",
    keep: (r: RoomSummary) => r.mode !== "horizon",
  },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

// Whether a harbor still has to set sail, so that anyone may come aboard.
export function isWaiting(room: RoomSummary) {
  return !room.started;
}

export function harborName(room: RoomSummary, locale: Locale) {
  return localizeServerText(normalizeRoomName(room.name), locale);
}

// The list of public harbors: a row each, the ones a captain can board first.
export function LobbyHarbors({
  rooms,
  me,
  loading,
  failed,
  joining,
  onEnter,
  onRefresh,
  onChart,
}: {
  rooms: RoomSummary[];
  me: PublicUser;
  loading: boolean;
  failed: boolean;
  // The harbor being entered, if any.
  joining: string | null;
  onEnter: (room: RoomSummary) => void;
  onRefresh: () => void;
  onChart: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const roomy = useWiderThan(43.75);
  const [filter, setFilter] = useState<Filter>("all");
  const options = FILTERS.map(({ id, keep, ...f }) => ({
    value: id,
    label: `${f[locale]} ${rooms.filter(keep).length}`,
  }));
  // My own berths first, then what is waiting for captains, then the rest.
  // Within each the server's order stands.
  const shown = useMemo(() => {
    const rank = (r: RoomSummary) =>
      r.members.some((m) => m.id === me.id) ? 0 : isWaiting(r) ? 1 : 2;
    return rooms
      .filter(FILTERS.find((f) => f.id === filter)!.keep)
      .sort((a, b) => rank(a) - rank(b));
  }, [rooms, filter, me.id]);

  return (
    <>
      <div className="pm-side-head pm-harbors-head">
        <h2>{t("open_harbors")}</h2>
        {roomy ? (
          <Segmented
            label={zh ? "显示哪些港口" : "Which harbors to show"}
            value={filter}
            options={options}
            onChange={setFilter}
          />
        ) : (
          <Select
            aria-label={zh ? "显示哪些港口" : "Which harbors to show"}
            value={filter}
            onChange={(e) => setFilter(e.target.value as Filter)}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={onRefresh}
          disabled={loading}
          title={t("refresh_harbors")}
          aria-label={t("refresh_harbors")}
        >
          <RefreshCw className={cn(loading && "animate-spin")} />
        </Button>
      </div>
      <div className="pm-side-body pm-scroll">
        {shown.length > 0 ? (
          <ul className="pm-harbors">
            {shown.map((room) => (
              <Harbor
                key={room.id}
                room={room}
                me={me}
                joining={joining === room.id}
                busy={joining !== null}
                onEnter={() => onEnter(room)}
              />
            ))}
          </ul>
        ) : rooms.length > 0 ? (
          <div className="pm-harbors-none">
            <EmptyState
              icon={Telescope}
              className="pb-2"
              title={zh ? "没有这样的港口" : "No harbor like that right now"}
            />
            <Button variant="outline" onClick={() => setFilter("all")}>
              {zh ? "显示全部港口" : "Show every harbor"}
            </Button>
          </div>
        ) : (
          <NoHarbors
            state={failed ? "error" : loading ? "loading" : "empty"}
            onRetry={onRefresh}
            onChart={onChart}
          />
        )}
      </div>
    </>
  );
}

// One harbor: its name and what sails from it, who is aboard, and the way in.
// The way in answers wherever the row is pressed.
function Harbor({
  room,
  me,
  joining,
  busy,
  onEnter,
}: {
  room: RoomSummary;
  me: PublicUser;
  joining: boolean;
  // Some harbor, this one or another, is already being entered.
  busy: boolean;
  onEnter: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const aboard = room.members.some((m) => m.id === me.id);
  const locked = room.started && !aboard;
  const name = harborName(room, locale);
  const facts = [
    tn(difficultyConfig(room.difficulty), "name", locale),
    room.mode === "horizon"
      ? zh
        ? "远洋"
        : "Horizon"
      : zh
        ? "经典"
        : "Classic",
    room.seal > 0 && `${zh ? "玉印" : "Seal"} ${sealRoman(room.seal)}`,
    room.sharedChart && (zh ? "共享海图" : "shared Sea Chart"),
    room.dailyKey && (zh ? "每日航程" : "Daily Voyage"),
    room.solo && (zh ? "独自远航" : "solo"),
    !room.isPublic && (zh ? "私密" : "private"),
  ]
    .filter(Boolean)
    .join(zh ? "，" : ", ");
  const shownFaces = room.members.slice(0, 3);
  return (
    <li className="pm-harbor" data-locked={locked || undefined}>
      <div className="pm-harbor-who">
        <h3 className="pm-wrap">{name}</h3>
        <p className="pm-wrap">
          {room.host.displayName}
          {zh ? "。" : ". "}
          {facts}
        </p>
      </div>
      <div className="pm-harbor-crew">
        <span className="pm-faces" aria-hidden>
          {shownFaces.map((m) => (
            <Avatar
              key={m.id}
              hue={m.avatarHue}
              name={m.displayName}
              size={32}
            />
          ))}
        </span>
        <p>
          <strong data-waiting={!room.started || undefined}>
            {aboard
              ? zh
                ? "你在船上"
                : "You are aboard"
              : room.started
                ? zh
                  ? "航行中"
                  : "Under way"
                : zh
                  ? "等待启航"
                  : "Waiting to sail"}
          </strong>
          <span>
            {zh
              ? `${room.memberCount} 位船长`
              : `${room.memberCount} captain${room.memberCount === 1 ? "" : "s"} aboard`}
          </span>
        </p>
      </div>
      <Button
        variant="outline"
        className="pm-harbor-go"
        onClick={onEnter}
        disabled={busy || locked}
        title={locked ? t("already_sailed") : undefined}
        aria-label={
          locked
            ? `${name}: ${t("already_sailed")}`
            : `${t("enter_harbor")}: ${name}`
        }
      >
        <span>{locked ? t("locked") : zh ? "进入" : "Enter"}</span>
        {locked ? (
          <Lock />
        ) : joining ? (
          <Loader2 className="animate-spin" />
        ) : (
          <ArrowRight />
        )}
      </Button>
    </li>
  );
}

// What the list says when it holds no harbors: still asking, unreachable, or
// simply none open, each with the one thing worth doing next.
function NoHarbors({
  state,
  onRetry,
  onChart,
}: {
  state: "loading" | "error" | "empty";
  onRetry: () => void;
  onChart: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <div className="pm-harbors-none">
      {state === "loading" ? (
        <EmptyState
          icon={Telescope}
          title={zh ? "正在眺望海平线…" : "Scanning the horizon…"}
        />
      ) : state === "error" ? (
        <>
          <EmptyState
            icon={Anchor}
            className="pb-2"
            title={
              zh ? "暂时无法联络港务清单" : "Could not reach harbor listings"
            }
            hint={
              zh
                ? "请检查网络连接后重试。"
                : "Check your connection, then try again."
            }
          />
          <Button onClick={onRetry}>
            <RefreshCw /> {zh ? "重试" : "Retry"}
          </Button>
        </>
      ) : (
        <>
          <EmptyState
            icon={Anchor}
            className="pb-2"
            title={zh ? "潮上暂无港口" : "No harbors on the tide"}
            hint={
              zh
                ? "率先开设一座港口，下一位船长到来时便会看见它泊在这里。"
                : "Be the first to chart one, and the next captain to arrive will see it waiting here."
            }
          />
          <Button variant="outline" onClick={onChart}>
            <Plus /> {uiString("chart_harbor", locale)}
          </Button>
        </>
      )}
    </div>
  );
}

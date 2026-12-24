"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Anchor,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Compass,
  Gift,
  KeyRound,
  Loader2,
  MessageCircle,
  Plus,
  Ship,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import {
  api,
  apiErrorText,
  type ChatMessage,
  type DailyResponse,
  type PublicUser,
  type RoomSummary,
  type SelfUser,
} from "@/lib/api";
import { isStaff } from "@/lib/admin/rules";
import { useDirectMessages } from "@/lib/useDirectMessages";
import { useQuickStart } from "@/lib/useQuickStart";
import { useRealtime } from "@/lib/useRealtime";
import { useLayoutMode, useLowScreen, useWiderThan } from "@/lib/useLayoutMode";
import { trackHudHeight } from "@/lib/hudHeight";
import {
  DEFAULT_LEGACY_SUMMARY,
  renownProgress,
  type CaptainLegacySummary,
} from "@/lib/game/legacy";
import { checkInStatus, type CheckInStatus } from "@/lib/game/checkin";
import { useUtcDay } from "@/lib/useUtcDay";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";
import { AccountControls } from "./AccountControls";
import { AlmanacBook } from "./AlmanacBook";
import { ChatPanel } from "./ChatPanel";
import { DirectMessages } from "./DirectMessages";
import { Tool } from "./game/VoyageHud";
import {
  ChartHarborDialog,
  CheckInDialog,
  type CheckInResult,
  DailyBoardDialog,
  JoinHarborDialog,
  LegacyDialog,
  SailAloneDialog,
} from "./LobbyDialogs";
import { harborName, isWaiting, LobbyHarbors } from "./LobbyHarbors";
import { DailyCard, LobbyShelf } from "./LobbyToday";
import { PanelNav, type PanelTab } from "./PanelNav";
import { Avatar, EmptyState, HarborCrest, OnlineDot } from "./shared";

// The panels of the lobby that can take turns: harbors to join, what the day
// brings, who is about, and the conversation.
type LobbyTab = "harbors" | "daily" | "crew" | "chat";

export function Lobby({
  me,
  onEnterRoom,
  onLogout,
}: {
  me: SelfUser;
  onEnterRoom: (room: RoomSummary) => void;
  onLogout: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const { socket, connected, authed, onlineUsers } = useRealtime(me);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  const [legacy, setLegacy] = useState(DEFAULT_LEGACY_SUMMARY);
  const [checkIn, setCheckIn] = useState<CheckInStatus>(() =>
    checkInStatus({ checkInCount: 0, lastCheckInDate: null }),
  );
  const [claiming, setClaiming] = useState(false);
  const [checkInResult, setCheckInResult] = useState<CheckInResult | null>(
    null,
  );
  // [HORIZON 10] Today's Daily Voyage and this captain's attempt at it.
  const [daily, setDaily] = useState<DailyResponse | null>(null);
  const [dailyBusy, setDailyBusy] = useState(false);

  // At most one window is open over the lobby at a time.
  const [dialog, setDialog] = useState<
    | "chart"
    | "solo"
    | "join"
    | "board"
    | "legacy"
    | "almanac"
    | "checkin"
    | null
  >(null);
  const windowProps = (name: NonNullable<typeof dialog>) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
  });

  // Which panels are on screen. A laptop or a tablet held sideways has them
  // all, with only who is about and the chat taking turns at the side. On a
  // phone or an upright tablet every panel is a tab, and the ways to set out
  // stand above the harbors.
  const layout = useLayoutMode();
  const low = useLowScreen();
  const wide = layout === "wide";
  const paired = wide || layout === "split";
  const roomy = useWiderThan(43.75);
  const [tab, setTab] = useState<LobbyTab>("harbors");
  const openPanel = paired ? (tab === "chat" ? "chat" : "crew") : tab;
  const shows = (name: LobbyTab) =>
    name === openPanel || (paired && (name === "harbors" || name === "daily"));

  const dm = useDirectMessages(me.id);

  // Harbor wide lobby chat, alongside the direct messages above.
  const [chatTab, setChatTab] = useState<"harbor" | "direct">("harbor");
  const [lobbyMessages, setLobbyMessages] = useState<ChatMessage[]>([]);
  const [lobbyLoading, setLobbyLoading] = useState(true);

  // What arrived while its conversation was not on screen: a dot on the Chat
  // tab, and the captains whose private message has not been opened yet.
  const [chatUnread, setChatUnread] = useState(false);
  const [dmUnread, setDmUnread] = useState<ReadonlySet<string>>(new Set());
  const chatShown = shows("chat");
  const openDmId =
    chatShown && chatTab === "direct" ? dm.target?.id : undefined;
  const viewing = useRef({ chatShown, openDmId });
  useEffect(() => {
    viewing.current = { chatShown, openDmId };
  }, [chatShown, openDmId]);
  useEffect(() => {
    if (!socket) return;
    const onLobby = (data: { message: ChatMessage }) => {
      if (data.message.sender.id === me.id) return;
      if (!viewing.current.chatShown) setChatUnread(true);
    };
    const onDm = (message: ChatMessage) => {
      const from = message.sender.id;
      if (from === me.id || from === viewing.current.openDmId) return;
      if (!viewing.current.chatShown) setChatUnread(true);
      setDmUnread((prev) => new Set(prev).add(from));
    };
    socket.on("chat:lobby", onLobby);
    socket.on("chat:dm", onDm);
    return () => {
      socket.off("chat:lobby", onLobby);
      socket.off("chat:dm", onDm);
    };
  }, [socket, me.id]);

  function markRead(id: string | undefined) {
    if (!id) return;
    setDmUnread((prev) => {
      if (!prev.has(id)) return prev;
      const rest = new Set(prev);
      rest.delete(id);
      return rest;
    });
  }

  function openTab(name: LobbyTab) {
    setTab(name);
    if (name !== "chat") return;
    setChatUnread(false);
    if (chatTab === "direct") markRead(dm.target?.id);
  }

  function openChatTab(name: "harbor" | "direct") {
    setChatTab(name);
    if (name === "direct") markRead(dm.target?.id);
  }

  // The list reads itself again every few seconds without a word. Only a
  // captain who asked for it sees the button turn, or a failed list go back to
  // looking.
  const refreshRooms = useCallback(async (asked = false) => {
    if (asked) {
      setLoadingRooms(true);
      setRoomsError(false);
    }
    try {
      const { rooms } = await api.listRooms();
      setRooms(rooms);
      setRoomsError(false);
    } catch {
      setRoomsError(true);
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    // Kicked off on a timer rather than called straight from the effect body,
    // which would count as a setState inside an effect
    // (react-hooks/set-state-in-effect). loadingRooms already starts true.
    const kickoff = setTimeout(() => void refreshRooms(), 0);
    const t = setInterval(() => void refreshRooms(), 8000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(t);
    };
  }, [refreshRooms]);

  // A captain's Renown only ever changes when a voyage concludes (see
  // maybeConcludeVoyage in src/server/realtime/conclusion.ts), which never happens
  // while sitting in the lobby, so one fetch is enough, with no polling like
  // the room list above. The check in opens again with each UTC day, so a
  // lobby left open past midnight asks once more.
  const day = useUtcDay();
  useEffect(() => {
    let alive = true;
    api
      .getLegacy()
      .then(({ legacy, checkIn }) => {
        if (alive) {
          setLegacy(legacy);
          setCheckIn(checkIn);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [day]);

  // [HORIZON 10] Today's Daily Voyage card. The day is fixed by the server's
  // UTC clock, so one fetch a day is the whole truth until tomorrow; a
  // failed fetch simply leaves the card out rather than blocking the Lobby.
  useEffect(() => {
    let alive = true;
    api
      .getDaily()
      .then((data) => {
        if (alive) setDaily(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [day]);

  // Seed the lobby wide harbor chat with its recent history. Live messages
  // arrive over the socket from here on.
  useEffect(() => {
    let alive = true;
    api
      .getLobbyChat()
      .then(({ messages }) => {
        if (alive) setLobbyMessages(messages);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLobbyLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Claim today's Daily Check In. The server is the source of truth for the
  // day math and the guard against a second claim, so we just render whatever
  // state it returns, claimed or not, and say so in the window itself.
  async function claimCheckIn() {
    setClaiming(true);
    setCheckInResult(null);
    try {
      const res = await api.checkIn();
      setLegacy(res.legacy);
      setCheckIn(res.checkIn);
      if (res.claimed) {
        setCheckInResult({
          tone: "gold",
          title: zh
            ? `第 ${res.day} 天已领取：名望经验 +${res.xpGained}`
            : `Day ${res.day} claimed: +${res.xpGained} Renown XP`,
          text: res.leveledUp ? t("level_up") : t("fair_winds_greeting"),
        });
      } else {
        setCheckInResult({
          tone: "gold",
          title: t("already_checked_in"),
          text: t("come_back_tomorrow"),
        });
      }
    } catch {
      setCheckInResult({
        tone: "rose",
        title: t("check_in_failed"),
        text: t("check_in_failed_desc"),
      });
    } finally {
      setClaiming(false);
    }
  }

  // Renown for every other captain currently shown in "Captains Online"
  // below, fetched as one batch rather than one request per captain (see
  // POST /api/legacy/batch). Keyed on the *set* of online ids, not the
  // onlineUsers array itself, since that array gets a new reference on
  // every presence:update broadcast (anyone, anywhere, connecting or
  // switching rooms), most of which don't actually add or remove anyone
  // from this list.
  const [otherLegacies, setOtherLegacies] = useState<
    Record<string, CaptainLegacySummary>
  >({});
  const onlineIdsKey = useMemo(
    () =>
      onlineUsers
        .map((u) => u.id)
        .sort()
        .join(","),
    [onlineUsers],
  );
  useEffect(() => {
    const ids = onlineIdsKey ? onlineIdsKey.split(",") : [];
    if (ids.length === 0) return;
    let alive = true;
    api
      .getLegaciesFor(ids)
      .then(({ legacies }) => {
        if (alive) setOtherLegacies(legacies);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [onlineIdsKey]);

  const noAnswer = (e: unknown) =>
    apiErrorText(
      e,
      locale,
      uiString("harbor_master_silent", "en"),
      uiString("harbor_master_silent", "zh"),
    );

  // [HORIZON 10] Sailing the day's voyage starts its one attempt. A refusal
  // refreshes the card so the reason (already sailed, already under way)
  // lands with the current truth rather than a stale button.
  async function startDaily() {
    if (!daily || dailyBusy) return;
    setDailyBusy(true);
    try {
      const { room } = await api.startDaily();
      onEnterRoom(room);
    } catch (e) {
      toast.error(t("today_failed"), {
        description: noAnswer(e),
      });
      const fresh = await api.getDaily().catch(() => null);
      if (fresh) setDaily(fresh);
    } finally {
      setDailyBusy(false);
    }
  }

  async function resumeDaily() {
    if (!daily?.roomId || dailyBusy) return;
    setDailyBusy(true);
    try {
      const { room } = await api.getRoom(daily.roomId);
      onEnterRoom(room);
    } catch (e) {
      toast.error(t("resume_failed"), {
        description: noAnswer(e),
      });
    } finally {
      setDailyBusy(false);
    }
  }

  async function enterRoom(room: RoomSummary) {
    // A second harbor pressed while the first is still answering would leave
    // the captain seated in both.
    if (joining !== null) return;
    setJoining(room.id);
    try {
      // Ensure membership (idempotent) then enter.
      const { room: joined } = await api.joinRoomById(room.id);
      onEnterRoom(joined);
    } catch (e) {
      toast.error(zh ? "无法进入那座港口" : "Could not enter that harbor", {
        description: noAnswer(e),
      });
    } finally {
      setJoining(null);
    }
  }

  const quickStart = useQuickStart(enterRoom, (e) =>
    toast.error(t("quick_start_failed"), {
      description: noAnswer(e),
    }),
  );

  function openDm(user: PublicUser) {
    if (user.id === me.id) return;
    openTab("chat");
    setChatTab("direct");
    markRead(user.id);
    void dm.open(user);
  }

  const online = connected && authed;
  const renown = renownProgress(legacy.renownXP).level;
  const waiting = rooms.filter(isWaiting).length;

  const tabs: PanelTab<LobbyTab>[] = [
    { id: "harbors", label: zh ? "港口" : "Harbors", icon: Ship },
    {
      id: "daily",
      label: zh ? "今日" : "Today",
      icon: CalendarDays,
      dot: checkIn.canClaimToday,
    },
    { id: "crew", label: t("captains"), icon: Users },
    {
      id: "chat",
      label: t("chat"),
      icon: MessageCircle,
      dot: !chatShown && chatUnread,
    },
  ];

  function openCheckIn() {
    setCheckInResult(null);
    setDialog("checkin");
  }

  return (
    <div
      className="pm-canvas pm-frame"
      data-layout={layout}
      data-low={low || undefined}
    >
      <header ref={trackHudHeight} className="pm-hud pm-hud-plain">
        <div className="pm-hud-id">
          <HarborCrest className={cn(layout === "rail" && "size-7")} />
          <div className="min-w-0">
            <h1 className="pm-name truncate text-xl leading-tight">
              {t("app_name")}
            </h1>
            <p className="pm-hud-facts" role="status">
              <span className="pm-hud-kind">{t("app_edition")}</span>
              <span className="pm-hud-live">
                <OnlineDot online={online} />
                <span>{online ? t("online") : t("connecting")}</span>
              </span>
            </p>
          </div>
        </div>

        <div className="pm-hud-tools">
          {/* An upright phone keeps these two books on the shelf under Today. */}
          {(roomy || layout === "rail") && (
            <>
              <Tool
                icon={BookOpen}
                label={zh ? "航海宝鉴" : "Almanac"}
                onClick={() => setDialog("almanac")}
              />
              <Tool
                icon={Gift}
                label={t("daily_check_in")}
                dot={checkIn.canClaimToday}
                onClick={openCheckIn}
              />
            </>
          )}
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
          <AccountControls
            me={me}
            caption={zh ? `名望 ${renown} 级` : `Renown ${renown}`}
            captainLabel={t("captains_legacy")}
            onCaptain={() => setDialog("legacy")}
            onSignOut={onLogout}
          />
        </div>
      </header>

      {/* The same frame as a voyage: panels side by side where they fit, and
          tabs where they do not. Every panel stays mounted out of view, so
          the chat never loses a message to a tab switch. */}
      <main className="pm-lobby" data-open={openPanel}>
        <section
          data-slot-name="sail"
          hidden={!shows("harbors")}
          className="pm-sail"
          aria-label={zh ? "启航" : "Set out"}
        >
          <div className="pm-welcome">
            <h2 className="pm-wrap pm-balance">
              {zh
                ? `一帆风顺，${me.displayName}。`
                : `Fair winds, ${me.displayName}.`}
            </h2>
            <p>
              {waiting === 0
                ? zh
                  ? "开设一座港口，或独自启航。"
                  : "Chart a harbor of your own, or sail alone."
                : zh
                  ? `${waiting} 座港口正在等候船长。`
                  : waiting === 1
                    ? "1 harbor is waiting for captains."
                    : `${waiting} harbors are waiting for captains.`}
            </p>
          </div>
          <div className="pm-play">
            <QuickStart
              status={quickStart.status}
              disabled={joining !== null}
              onStart={() => void quickStart.start()}
              onCancel={quickStart.cancel}
            />
            <PlayWay
              icon={Plus}
              label={t("chart_harbor")}
              short={zh ? "开港" : "Chart"}
              onPress={() => setDialog("chart")}
            />
            <PlayWay
              icon={KeyRound}
              label={zh ? "凭代码加入" : "Join with a code"}
              short={zh ? "加入" : "Join"}
              onPress={() => setDialog("join")}
            />
            <PlayWay
              icon={Compass}
              label={t("sail_alone")}
              short={t("sail_alone")}
              onPress={() => setDialog("solo")}
            />
          </div>
        </section>

        <section
          data-slot-name="harbors"
          hidden={!shows("harbors")}
          className="pm-panel pm-side"
          aria-label={t("open_harbors")}
        >
          <LobbyHarbors
            rooms={rooms}
            me={me}
            loading={loadingRooms}
            failed={roomsError}
            joining={joining}
            onEnter={(room) => void enterRoom(room)}
            onRefresh={() => void refreshRooms(true)}
            onChart={() => setDialog("chart")}
          />
        </section>

        <section
          data-slot-name="daily"
          hidden={!shows("daily")}
          className="pm-scroll"
          aria-label={zh ? "今日" : "Today"}
        >
          <DailyCard
            daily={daily}
            busy={dailyBusy}
            onStart={startDaily}
            onResume={resumeDaily}
            onBoard={() => setDialog("board")}
          />
          {!paired && (
            <LobbyShelf
              checkIn={checkIn}
              onCheckIn={openCheckIn}
              onAlmanac={() => setDialog("almanac")}
            />
          )}
        </section>

        <PanelNav
          label={zh ? "大厅面板" : "Lobby panels"}
          tabs={
            paired
              ? tabs.filter((item) => item.id === "crew" || item.id === "chat")
              : tabs
          }
          open={openPanel}
          onOpen={openTab}
        />

        {/* Who is about, and the two ways to talk to them. */}
        <aside
          data-slot-name="crew"
          hidden={!shows("crew")}
          className="pm-panel pm-side"
          aria-label={t("captains_online")}
        >
          <div className="pm-side-head">
            <h2 className="pm-serif text-lg leading-tight font-semibold">
              {t("captains_online")}
            </h2>
            <span className="pm-num font-bold">{onlineUsers.length}</span>
          </div>
          <div className="pm-side-body pm-scroll">
            {onlineUsers.length === 0 ? (
              <EmptyState
                icon={Users}
                className="h-full"
                title={
                  connected ? t("no_captains_about") : t("connecting_harbor")
                }
                hint={
                  connected
                    ? t("open_browser_hint")
                    : t("harbor_master_checking")
                }
              />
            ) : (
              <ul className="pm-captains">
                {onlineUsers.map((u) => (
                  <li key={u.id}>
                    <CaptainRow
                      captain={u}
                      harbor={rooms.find((room) => room.id === u.roomId)}
                      isMe={u.id === me.id}
                      legacy={otherLegacies[u.id]}
                      unread={dmUnread.has(u.id)}
                      onMessage={() => openDm(u)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <aside
          data-slot-name="chat"
          hidden={!shows("chat")}
          className="pm-panel pm-side"
          aria-label={t("chat")}
        >
          <Tabs
            value={chatTab}
            onValueChange={(v) => openChatTab(v as "harbor" | "direct")}
            className="h-full min-h-0 gap-0"
          >
            <div className="shrink-0 p-2 pb-0">
              <TabsList>
                <TabsTrigger value="harbor">
                  <Anchor /> {zh ? "港口" : "Harbor"}
                </TabsTrigger>
                <TabsTrigger value="direct">
                  <MessageCircle /> {zh ? "私信" : "Direct"}
                  {dmUnread.size > 0 && (
                    <span className="pm-num grid h-[1.5em] min-w-[1.5em] place-items-center rounded-full bg-vermilion px-1 text-2xs leading-none text-white">
                      {dmUnread.size}
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent
              value="harbor"
              forceMount
              className="min-h-0 data-[state=inactive]:hidden"
            >
              {lobbyLoading ? (
                <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  {zh ? "加载中…" : "Loading…"}
                </div>
              ) : (
                <ChatPanel
                  socket={socket}
                  me={me}
                  mode="lobby"
                  initialMessages={lobbyMessages}
                />
              )}
            </TabsContent>
            <TabsContent
              value="direct"
              forceMount
              className="min-h-0 data-[state=inactive]:hidden"
            >
              <DirectMessages
                socket={socket}
                me={me}
                target={dm.target}
                history={dm.history}
                loading={dm.loading}
                candidates={onlineUsers}
                unread={dmUnread}
                onPick={openDm}
                onClear={dm.close}
              />
            </TabsContent>
          </Tabs>
        </aside>
      </main>

      <ChartHarborDialog
        {...windowProps("chart")}
        legacy={legacy}
        onEnterRoom={onEnterRoom}
      />
      <SailAloneDialog
        {...windowProps("solo")}
        me={me}
        legacy={legacy}
        onEnterRoom={onEnterRoom}
      />
      <JoinHarborDialog {...windowProps("join")} onEnterRoom={onEnterRoom} />
      <DailyBoardDialog {...windowProps("board")} daily={daily} />
      <LegacyDialog
        {...windowProps("legacy")}
        legacy={legacy}
        onOpenAlmanac={() => setDialog("almanac")}
      />
      {/* [HORIZON 09] The Almanac opens from the Captain's Legacy card. */}
      <AlmanacBook {...windowProps("almanac")} />
      <CheckInDialog
        {...windowProps("checkin")}
        checkIn={checkIn}
        claiming={claiming}
        result={checkInResult}
        onClaim={() => void claimCheckIn()}
      />
    </div>
  );
}

// [MANIFEST 17: Quick Start Match] An opt in queue beside the public harbor
// list, never replacing it. While a captain waits, the same place says so and
// offers the way out.
function QuickStart({
  status,
  disabled,
  onStart,
  onCancel,
}: {
  status: "idle" | "waiting" | "busy";
  disabled: boolean;
  onStart: () => void;
  onCancel: () => void;
}) {
  const { locale } = useLocale();
  const t = (k: string) => uiString(k, locale);
  return (
    <div data-quick-start={status} aria-live="polite">
      {status === "waiting" ? (
        <div className="pm-play-waiting">
          <Loader2 className="animate-spin" aria-hidden />
          <span className="pm-wrap">{t("quick_start_waiting")}</span>
          <Button variant="outline" size="sm" onClick={onCancel}>
            {t("cancel")}
          </Button>
        </div>
      ) : (
        <Button
          size="lg"
          className="pm-play-first gap-3 px-5 max-sm:px-3"
          disabled={disabled || status === "busy"}
          onClick={onStart}
          title={t("quick_start_hint")}
        >
          {t("quick_start")}
          {status === "busy" ? (
            <Loader2 className="animate-spin" />
          ) : (
            <ArrowRight />
          )}
        </Button>
      )}
    </div>
  );
}

// One of the ways to set out that a captain steers alone. A phone shows the
// short name; the full one stays its name for everyone.
function PlayWay({
  icon: Icon,
  label,
  short,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  short: string;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      className="pm-play-way pm-pressable"
      aria-label={label}
      onClick={onPress}
    >
      <Icon aria-hidden />
      <span className="pm-play-long">{label}</span>
      <span className="pm-play-short">{short}</span>
    </button>
  );
}

// A captain in the online list. Every row but your own opens a private
// conversation with that captain.
function CaptainRow({
  captain,
  harbor,
  isMe,
  legacy,
  unread,
  onMessage,
}: {
  captain: PublicUser & { roomId?: string | null };
  // The harbor they are in, when it is one this list knows.
  harbor?: RoomSummary;
  isMe: boolean;
  legacy?: CaptainLegacySummary;
  unread: boolean;
  onMessage: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const body = (
    <>
      <span className="relative shrink-0">
        <Avatar hue={captain.avatarHue} name={captain.displayName} size={32} />
        <OnlineDot
          online
          className="absolute -right-0.5 -bottom-0.5 size-2.5 shadow-none ring-2 ring-card"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="pm-wrap block text-sm leading-tight font-bold">
          {captain.displayName}
          {isMe && (
            <span className="font-normal text-muted-foreground">
              {zh ? "（你）" : " (you)"}
            </span>
          )}
        </span>
        <span className="pm-wrap block text-xs text-muted-foreground">
          {harbor
            ? zh
              ? `在${harborName(harbor, locale)}`
              : `In ${harborName(harbor, locale)}`
            : captain.roomId
              ? t("in_harbor")
              : t("in_lobby")}
          {legacy &&
            (zh
              ? `，名望 ${renownProgress(legacy.renownXP).level} 级`
              : `, Renown ${renownProgress(legacy.renownXP).level}`)}
        </span>
      </span>
      {!isMe && (
        <span className="relative shrink-0 text-muted-foreground">
          <MessageCircle className="size-4" aria-hidden />
          {unread && (
            <span
              className="absolute -top-1 -right-1 size-2 rounded-full bg-vermilion ring-2 ring-card"
              role="status"
              aria-label={zh ? "有新消息" : "New message"}
            />
          )}
        </span>
      )}
    </>
  );
  const row =
    "flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-2";
  return isMe ? (
    <div className={row}>{body}</div>
  ) : (
    <button
      type="button"
      className={cn(row, "pm-pressable text-left hover:bg-primary/[0.07]")}
      title={
        zh ? `私信 ${captain.displayName}` : `Message ${captain.displayName}`
      }
      onClick={onMessage}
    >
      {body}
    </button>
  );
}

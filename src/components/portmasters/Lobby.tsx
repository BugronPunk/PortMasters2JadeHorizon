"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Anchor,
  CalendarDays,
  House,
  MessageCircle,
  Ship,
  Users,
} from "lucide-react";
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
import { useDirectMessages } from "@/lib/useDirectMessages";
import { useQuickStart } from "@/lib/useQuickStart";
import { useRealtime } from "@/lib/useRealtime";
import {
  useLayoutMode,
  useTallerThan,
  useUprightPhone,
} from "@/lib/useLayoutMode";
import {
  DEFAULT_LEGACY_SUMMARY,
  renownProgress,
  type CaptainLegacySummary,
} from "@/lib/game/legacy";
import { dailyDateLabel } from "@/lib/game/daily";
import { guideText } from "@/lib/game/manual";
import type { CheckInStatus } from "@/lib/game/checkin";
import { skyOver } from "@/lib/seaView";
import { useUtcDay } from "@/lib/useUtcDay";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocale, tn } from "@/lib/i18n";
import { translate, uiString } from "@/lib/i18n/strings";
import { AlmanacBook } from "./AlmanacBook";
import { ChatPanel } from "./ChatPanel";
import { DirectMessages } from "./DirectMessages";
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
import { DailyCard } from "./LobbyToday";
import { HomeBar, HomeDoors, HomeName, HomeWays } from "./LobbyHome";
import { PanelNav, type PanelTab } from "./PanelNav";
import { TextModal } from "./game/GameModals";
import { SeaView } from "./game/SeaView";
import { Avatar, EmptyState, OnlineDot } from "./shared";

type LobbyTab = "home" | "harbors" | "daily" | "crew" | "chat";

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
  const t = translate(locale);
  const { socket, connected, authed, onlineUsers } = useRealtime(me);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  const [legacy, setLegacy] = useState(DEFAULT_LEGACY_SUMMARY);
  const [reward, setReward] = useState<{
    day: string;
    status: CheckInStatus | null;
  }>();
  const [claiming, setClaiming] = useState(false);
  const [checkInResult, setCheckInResult] = useState<CheckInResult | null>(
    null,
  );
  const [daily, setDaily] = useState<DailyResponse | null>(null);
  const [dailyBusy, setDailyBusy] = useState(false);

  const [dialog, setDialog] = useState<
    | "chart"
    | "solo"
    | "join"
    | "board"
    | "legacy"
    | "almanac"
    | "checkin"
    | "guide"
    | null
  >(null);
  const windowProps = (name: NonNullable<typeof dialog>) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
  });

  const layout = useLayoutMode();
  const low = !useTallerThan(46);
  const phone = useUprightPhone();
  const paired = !phone && layout !== "rail";
  const [tab, setTab] = useState<LobbyTab>("home");
  const openPanel =
    (tab === "home" && !phone) || (tab === "daily" && paired) ? "harbors" : tab;
  const shows = (name: LobbyTab) =>
    name === openPanel ||
    (name === "home" && !phone) ||
    (name === "daily" && paired);

  const dm = useDirectMessages(me.id);

  const [chatTab, setChatTab] = useState<"harbor" | "direct">("harbor");
  const [lobbyMessages, setLobbyMessages] = useState<ChatMessage[]>([]);
  const [lobbyLoading, setLobbyLoading] = useState(true);

  const [chatUnread, setChatUnread] = useState(false);
  const [latest, setLatest] = useState<ChatMessage | null>(null);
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
      setLatest(data.message);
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
    const kickoff = setTimeout(() => void refreshRooms(), 0);
    const t = setInterval(() => void refreshRooms(), 8000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(t);
    };
  }, [refreshRooms]);

  // Let an in flight claim settle before fetching the next UTC day.
  const day = useUtcDay();
  const checkIn = reward?.day === day ? reward.status : undefined;
  useEffect(() => {
    if (claiming || checkIn !== undefined) return;
    let alive = true;
    api
      .getLegacy()
      .then(({ legacy, checkIn }) => {
        if (alive) {
          setLegacy(legacy);
          setReward({ day, status: checkIn });
        }
      })
      .catch(() => {
        if (alive) setReward({ day, status: null });
      });
    return () => {
      alive = false;
    };
  }, [day, checkIn, claiming]);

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

  useEffect(() => {
    let alive = true;
    api
      .getLobbyChat()
      .then(({ messages }) => {
        if (!alive) return;
        setLobbyMessages(messages);
        setLatest((said) => said ?? messages.at(-1) ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLobbyLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function claimCheckIn() {
    if (!checkIn?.canClaimToday || claiming) return;
    setClaiming(true);
    setCheckInResult(null);
    try {
      const res = await api.checkIn();
      setLegacy(res.legacy);
      setReward({ day, status: res.checkIn });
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

  // Refetch only when the set of online captains changes.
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

  async function enterRoom(room: RoomSummary, matched = false) {
    if (joining !== null) return;
    setJoining(room.id);
    try {
      // A Quick Start seat is already reserved. Joining again could undo a cancellation.
      const { room: joined } = matched
        ? await api.getRoom(room.id)
        : await api.joinRoomById(room.id);
      onEnterRoom(joined);
    } catch (e) {
      toast.error(zh ? "无法进入那座港口" : "Could not enter that harbor", {
        description: noAnswer(e),
      });
    } finally {
      setJoining(null);
    }
  }

  const quickStart = useQuickStart(
    (room) => enterRoom(room, true),
    (e) =>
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
  const waiting = rooms.filter(isWaiting);

  const all: PanelTab<LobbyTab>[] = [
    { id: "home", label: zh ? "主页" : "Home", icon: House },
    { id: "harbors", label: zh ? "港口" : "Harbors", icon: Ship },
    { id: "daily", label: zh ? "今日" : "Today", icon: CalendarDays },
    { id: "crew", label: t("captains"), icon: Users },
    {
      id: "chat",
      label: t("chat"),
      icon: MessageCircle,
      dot: !chatShown && chatUnread,
    },
  ];
  const tabs = all.filter(
    ({ id }) =>
      id === "crew" ||
      id === "chat" ||
      id === "harbors" ||
      (id === "home" ? phone : !paired),
  );

  function openCheckIn() {
    setCheckInResult(null);
    setDialog("checkin");
  }

  const dayLine = daily
    ? zh
      ? `仅此一次，身份：${tn(daily.origin, "name", locale)}`
      : `One attempt, as ${tn(daily.origin, "name", locale)}`
    : dailyDateLabel(day, locale);

  return (
    <div
      className="pm-canvas pm-home"
      data-layout={layout}
      data-phone={phone || undefined}
      data-low={low || undefined}
      data-page={openPanel}
      data-sky={skyOver("lobby")}
    >
      <SeaView
        place="lobby"
        step="lobby"
        shape={`${layout}${phone ? openPanel === "home" : ""}`}
      />

      <HomeBar
        me={me}
        renown={renown}
        checkInWaiting={checkIn?.canClaimToday ?? false}
        onAlmanac={() => setDialog("almanac")}
        onCheckIn={openCheckIn}
        onCaptain={() => setDialog("legacy")}
        onSignOut={onLogout}
      />

      <main className="pm-lobby">
        <section
          className="pm-home-lead"
          hidden={!shows("home")}
          aria-label={zh ? "启航" : "Set out"}
        >
          <HomeName me={me} online={online} waiting={waiting.length} />
          <div className="pm-home-foot" data-sea-block={phone || undefined}>
            <HomeWays
              quickStart={quickStart.status}
              joining={joining !== null}
              onQuickStart={() => void quickStart.start()}
              onCancel={quickStart.cancel}
              onWay={setDialog}
            />
            {phone && (
              <HomeDoors
                daily={dayLine}
                harbors={
                  waiting.length > 0
                    ? waiting
                        .slice(0, 3)
                        .map((room) => harborName(room, locale))
                        .join(zh ? "，" : ", ")
                    : zh
                      ? "潮上暂无港口在等候"
                      : "None waiting on this tide"
                }
                waiting={waiting.length}
                online={onlineUsers.length}
                onOpen={openTab}
              />
            )}
          </div>
        </section>

        <div className="pm-home-side" hidden={phone && openPanel === "home"}>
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
          </section>

          {!(paired && openPanel === "harbors") && (
            <PanelNav
              label={zh ? "大厅面板" : "Lobby panels"}
              tabs={tabs}
              open={openPanel}
              onOpen={openTab}
            />
          )}

          <section
            data-slot-name="harbors"
            data-sea-block
            hidden={!shows("harbors")}
            className="pm-sheet pm-side"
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
            {paired && (
              <div className="pm-harbors-foot">
                <button
                  type="button"
                  className="pm-pressable"
                  title={t("chat")}
                  onClick={() => openTab("chat")}
                >
                  <span className="pm-tool-icon">
                    <MessageCircle aria-hidden />
                    {chatUnread && (
                      <span
                        className="pm-tool-dot"
                        role="status"
                        aria-label={zh ? "有新动静" : "New"}
                      />
                    )}
                  </span>
                  <span>
                    {latest ? (
                      <>
                        <strong>
                          {latest.sender.displayName}
                          {zh ? "：" : ":"}
                        </strong>{" "}
                        {latest.content}
                      </>
                    ) : zh ? (
                      "与港中船长聊聊"
                    ) : (
                      "Talk to the harbor"
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  className="pm-pressable pm-num"
                  title={t("captains_online")}
                  onClick={() => openTab("crew")}
                >
                  {zh
                    ? `${onlineUsers.length} 人在线`
                    : `${onlineUsers.length} online`}
                </button>
              </div>
            )}
          </section>

          <aside
            data-slot-name="crew"
            hidden={!shows("crew")}
            data-sea-block
            className="pm-sheet pm-side"
            aria-label={t("captains_online")}
          >
            <div className="pm-side-head">
              <h2 className="pm-serif">{t("captains_online")}</h2>
              <span className="pm-num">{onlineUsers.length}</span>
            </div>
            <div className="pm-side-body pm-scroll pm-fades">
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
                <ul className="pm-roster">
                  {onlineUsers.map((u) => (
                    <li
                      key={u.id}
                      className="pm-crew-row"
                      data-me={u.id === me.id || undefined}
                    >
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
            data-sea-block
            className="pm-sheet pm-side"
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
                <ChatPanel
                  socket={socket}
                  me={me}
                  mode="lobby"
                  loading={lobbyLoading}
                  initialMessages={lobbyMessages}
                />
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
        </div>
      </main>

      <TextModal
        {...windowProps("guide")}
        title={zh ? "航海指南" : "Navigation Guide"}
        icon="📜"
        text={guideText("open_waters", "horizon", false, locale)}
      />

      <ChartHarborDialog
        {...windowProps("chart")}
        me={me}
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
      <AlmanacBook {...windowProps("almanac")} />
      <CheckInDialog
        {...windowProps("checkin")}
        checkIn={checkIn}
        claiming={claiming}
        result={checkInResult}
        onRetry={() => setReward(undefined)}
        onClaim={() => void claimCheckIn()}
      />
    </div>
  );
}

function CaptainRow({
  captain,
  harbor,
  isMe,
  legacy,
  unread,
  onMessage,
}: {
  captain: PublicUser & { roomId?: string | null };
  harbor?: RoomSummary;
  isMe: boolean;
  legacy?: CaptainLegacySummary;
  unread: boolean;
  onMessage: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = translate(locale);
  const body = (
    <>
      <span className="relative shrink-0">
        <Avatar hue={captain.avatarHue} name={captain.displayName} size={40} />
        <OnlineDot
          online
          className="absolute -right-0.5 -bottom-0.5 size-2.5 shadow-none ring-2 ring-card"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="pm-wrap pm-crew-called">
          {captain.displayName}
          {isMe && (
            <span className="font-normal text-muted-foreground">
              {zh ? "（你）" : " (you)"}
            </span>
          )}
        </span>
        <span className="pm-wrap pm-crew-at">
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
  return isMe ? (
    <div className="pm-crew-card">{body}</div>
  ) : (
    <button
      type="button"
      className="pm-crew-card pm-pressable"
      title={
        zh ? `私信 ${captain.displayName}` : `Message ${captain.displayName}`
      }
      onClick={onMessage}
    >
      {body}
    </button>
  );
}

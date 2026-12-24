"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Anchor,
  ArrowRight,
  CalendarDays,
  Compass,
  EllipsisVertical,
  Gift,
  KeyRound,
  Languages,
  Loader2,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
  Ship,
  ShieldCheck,
  Star,
  Telescope,
  Trophy,
  Users,
  type LucideIcon,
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
import { isStaff } from "@/lib/admin/rules";
import { useRealtime } from "@/lib/useRealtime";
import { useLayoutMode, useMediaQuery } from "@/lib/useLayoutMode";
import { trackHudHeight } from "@/lib/hudHeight";
import { difficultyConfig } from "@/lib/game/difficulty";
import {
  DEFAULT_LEGACY_SUMMARY,
  renownProgress,
  type CaptainLegacySummary,
} from "@/lib/game/legacy";
import { checkInStatus, type CheckInStatus } from "@/lib/game/checkin";
import { dailyDateLabel } from "@/lib/game/daily";
import { sealRoman } from "@/lib/game/seals";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocale, tn } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { cn, normalizeRoomName } from "@/lib/utils";
import { AgeBanner } from "./AgeBanner";
import { AlmanacBook } from "./AlmanacBook";
import { ChatPanel } from "./ChatPanel";
import { DirectMessages } from "./DirectMessages";
import {
  ChartHarborDialog,
  CheckInDialog,
  DailyBoardDialog,
  JoinHarborDialog,
  LegacyDialog,
  SailAloneDialog,
} from "./LobbyDialogs";
import { LocaleToggle } from "./LocaleToggle";
import {
  Avatar,
  EmptyState,
  Grid,
  HarborCrest,
  OnlineDot,
  PanelHeading,
  Pill,
} from "./shared";

// The four panels of the lobby: ways to set out, harbors to join, who is
// about, and the conversation.
type LobbyTab = "sail" | "harbors" | "crew" | "chat";

export function Lobby({
  me,
  onEnterRoom,
  onLogout,
}: {
  me: SelfUser;
  onEnterRoom: (room: RoomSummary) => void;
  onLogout: () => void;
}) {
  const { locale, setLocale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const { socket, connected, authed, onlineUsers } = useRealtime(me);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  // [MANIFEST 17: Quick Start Match] Whether this captain is idle, waiting in
  // the queue, or sending the join request.
  const [quickStart, setQuickStart] = useState<"idle" | "waiting" | "busy">(
    "idle",
  );
  const [legacy, setLegacy] = useState(DEFAULT_LEGACY_SUMMARY);
  const [checkIn, setCheckIn] = useState<CheckInStatus>(() =>
    checkInStatus({ checkInCount: 0, lastCheckInDate: null }),
  );
  const [claiming, setClaiming] = useState(false);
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

  // Which panels are on screen. A wide one shows all four. Below that the
  // ways to set out stay put while there is width for them, and the tabs
  // switch the panel beside them; on a small phone they are a tab as well.
  const layout = useLayoutMode();
  const roomy = useMediaQuery("(min-width: 700px)");
  const pinned = layout !== "wide" && roomy;
  const [tab, setTab] = useState<LobbyTab>("sail");
  const openPanel = pinned && tab === "sail" ? "harbors" : tab;
  const shows = (name: LobbyTab) =>
    layout === "wide" || name === openPanel || (pinned && name === "sail");

  // DM state
  const [dmTarget, setDmTarget] = useState<PublicUser | null>(null);
  const [dmHistory, setDmHistory] = useState<ChatMessage[]>([]);
  const [dmLoading, setDmLoading] = useState(false);

  // Harbor wide lobby chat, alongside the direct messages above.
  const [chatTab, setChatTab] = useState<"harbor" | "direct">("harbor");
  const [lobbyMessages, setLobbyMessages] = useState<ChatMessage[]>([]);
  const [lobbyLoading, setLobbyLoading] = useState(true);

  // What arrived while its conversation was not on screen: a dot on the Chat
  // tab, and the captains whose private message has not been opened yet.
  const [chatUnread, setChatUnread] = useState(false);
  const [dmUnread, setDmUnread] = useState<ReadonlySet<string>>(new Set());
  const chatShown = shows("chat");
  const openDmId = chatShown && chatTab === "direct" ? dmTarget?.id : undefined;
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
    if (chatTab === "direct") markRead(dmTarget?.id);
  }

  function openChatTab(name: "harbor" | "direct") {
    setChatTab(name);
    if (name === "direct") markRead(dmTarget?.id);
  }

  const refreshRooms = useCallback(async () => {
    setLoadingRooms(true);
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
    // so the first refresh's setLoadingRooms(true) isn't a synchronous setState
    // inside an effect (react-hooks/set-state-in-effect). Nothing changes
    // visually: loadingRooms already starts true, so that first set changed nothing
    // anyway, and the interval's later calls were never inside an effect body.
    const kickoff = setTimeout(refreshRooms, 0);
    const t = setInterval(refreshRooms, 8000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(t);
    };
  }, [refreshRooms]);

  // A captain's Renown only ever changes when a voyage concludes (see
  // maybeConcludeVoyage in src/server/realtime/conclusion.ts), which never happens
  // while sitting in the lobby, so a plain fetch on mount is enough; no
  // polling needed like the room list above.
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
  }, []);

  // [HORIZON 10] Today's Daily Voyage card. The day is fixed by the server's
  // UTC clock, so one fetch on mount is the whole truth until tomorrow; a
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
  }, []);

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
  // state it returns, claimed or not, and surface the reward as a toast.
  async function claimCheckIn() {
    setClaiming(true);
    try {
      const res = await api.checkIn();
      setLegacy(res.legacy);
      setCheckIn(res.checkIn);
      if (res.claimed) {
        toast.success(
          zh
            ? `第 ${res.day} 天已领取：名望经验 +${res.xpGained}`
            : `Day ${res.day} claimed: +${res.xpGained} Renown XP`,
          {
            description: res.leveledUp
              ? t("level_up")
              : t("fair_winds_greeting"),
          },
        );
      } else {
        toast(t("already_checked_in"), {
          description: t("come_back_tomorrow"),
        });
      }
    } catch {
      toast.error(t("check_in_failed"), {
        description: t("check_in_failed_desc"),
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
        description:
          e instanceof Error
            ? localizeServerText(e.message, locale)
            : t("harbor_master_silent"),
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
        description:
          e instanceof Error
            ? localizeServerText(e.message, locale)
            : t("harbor_master_silent"),
      });
    } finally {
      setDailyBusy(false);
    }
  }

  async function enterRoom(room: RoomSummary) {
    setJoining(room.id);
    try {
      // Ensure membership (idempotent) then enter.
      const { room: joined } = await api.joinRoomById(room.id);
      onEnterRoom(joined);
    } catch (e) {
      toast.error(zh ? "无法进入那座港口" : "Could not enter that harbor", {
        description: apiErrorText(
          e,
          locale,
          "The harbor master did not answer.",
          "港务官没有回应。",
        ),
      });
    } finally {
      setJoining(null);
    }
  }

  // [MANIFEST 17: Quick Start Match] Queue for the next open public harbor.
  // A match comes back at once when an eligible harbor has room; otherwise
  // the captain waits and the polling effect below checks back until paired
  // or cancelled.
  async function startQuickStart() {
    if (quickStart !== "idle") return;
    setQuickStart("busy");
    try {
      const res = await api.quickStartJoin();
      if (res.status === "matched") {
        setQuickStart("idle");
        await enterRoom(res.room);
      } else if (res.status === "waiting") {
        setQuickStart("waiting");
      } else {
        setQuickStart("idle");
      }
    } catch (e) {
      setQuickStart("idle");
      toast.error(t("quick_start_failed"), {
        description: apiErrorText(
          e,
          locale,
          "The harbor master did not answer.",
          "港务官没有回应。",
        ),
      });
    }
  }

  function cancelQuickStart() {
    // The cleanup below drops this captain from the queue when the status
    // leaves "waiting", so cancelling only has to change the status.
    setQuickStart("idle");
  }

  const enterMatchedRoom = useEffectEvent(enterRoom);

  // Poll while waiting. A matched result enters the harbor through the same
  // join by id route every other harbor entry uses.
  useEffect(() => {
    if (quickStart !== "waiting") return;
    let alive = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    const enterMatched = async (room: RoomSummary) => {
      if (!alive) return;
      alive = false;
      if (timer) clearInterval(timer);
      setQuickStart("idle");
      await enterMatchedRoom(room);
    };
    const poll = async () => {
      try {
        const res = await api.quickStartStatus();
        if (!alive) return;
        if (res.status === "matched") {
          await enterMatched(res.room);
        } else if (res.status === "idle") {
          alive = false;
          if (timer) clearInterval(timer);
          setQuickStart("idle");
        }
      } catch {
        // A brief network error should not drop the queue spot; keep polling.
      }
    };
    timer = setInterval(() => void poll(), 1500);
    void poll();
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [quickStart]);

  // Leaving the Lobby or cancelling drops this captain from the queue so a
  // closed tab never holds a spot someone else could take.
  useEffect(() => {
    if (quickStart !== "waiting") return;
    return () => {
      void api.quickStartLeave().catch(() => {});
    };
  }, [quickStart]);

  // Picking a captain only switches the conversation; the effect below
  // fetches its history. Fetching here as well sent every request twice,
  // and this copy had no guard against a slow answer arriving after the
  // captain had already moved on to someone else, which could leave one
  // captain's messages showing under another's name.
  function openDm(user: PublicUser) {
    if (user.id === me.id) return;
    openTab("chat");
    setChatTab("direct");
    markRead(user.id);
    if (user.id === dmTarget?.id) return;
    setDmTarget(user);
    setDmLoading(true);
    setDmHistory([]);
  }

  // Fetch DM history when switching targets (initial seed for ChatPanel).
  const dmTargetId = dmTarget?.id;
  useEffect(() => {
    if (!dmTargetId) return;
    let alive = true;
    // No setDmLoading(true) here: the only thing that ever sets a target is
    // openDm, which raises the flag before this effect can run. Setting it
    // again synchronously in the effect body only cost a cascading render
    // (react-hooks/set-state-in-effect).
    api
      .getDmHistory(dmTargetId)
      .then(({ messages }) => {
        if (alive) {
          setDmHistory(messages);
          setDmLoading(false);
        }
      })
      .catch(() => alive && setDmLoading(false));
    return () => {
      alive = false;
    };
  }, [dmTargetId]);

  const online = connected && authed;
  const wide = layout === "wide";
  const rail = layout === "rail";
  const renown = renownProgress(legacy.renownXP).level;

  const tabs: {
    id: LobbyTab;
    label: string;
    icon: LucideIcon;
    dot?: boolean;
  }[] = [
    { id: "sail", label: zh ? "启航" : "Sail", icon: Compass },
    { id: "harbors", label: zh ? "港口" : "Harbors", icon: Ship },
    { id: "crew", label: t("captains"), icon: Users },
    {
      id: "chat",
      label: t("chat"),
      icon: MessageCircle,
      dot: !chatShown && chatUnread,
    },
  ];

  return (
    <div
      className="pm-canvas pm-frame"
      data-layout={layout}
      data-pinned={pinned || undefined}
    >
      <header ref={trackHudHeight} className="pm-hud pm-hud-plain">
        <div className="pm-hud-id">
          <HarborCrest className={cn(rail && "size-7")} />
          <div className="min-w-0">
            <h1 className="pm-name truncate text-xl leading-tight">
              {t("app_name")}
            </h1>
            {!rail && <p className="pm-kicker truncate">{t("lobby_title")}</p>}
          </div>
          {(wide || layout === "split") && (
            <span className="pm-edition ml-1.5">{t("app_edition")}</span>
          )}
        </div>

        <div className="pm-hud-tools">
          <Pill
            tone={online ? "jade" : "rose"}
            className={cn("mr-1", !online && "animate-pulse")}
            role="status"
          >
            <OnlineDot online={online} />
            <span
              className={cn(online && !wide && layout !== "split" && "sr-only")}
            >
              {online ? t("online") : t("connecting")}
            </span>
          </Pill>
          <Button
            variant="ghost"
            size={wide ? "default" : rail ? "icon-sm" : "icon"}
            className={cn("relative", wide && "px-3")}
            onClick={() => setDialog("checkin")}
            title={t("daily_check_in")}
            aria-label={t("daily_check_in")}
          >
            <Gift />
            {wide && t("daily_check_in")}
            {checkIn.canClaimToday && (
              <span className={cn("pm-nav-dot", wide && "top-0! right-0!")} />
            )}
          </Button>
          <Button
            variant="ghost"
            size={rail ? "sm" : "default"}
            className="gap-1.5 px-2.5 text-gold-ink"
            onClick={() => setDialog("legacy")}
            title={t("captains_legacy")}
            aria-label={t("captains_legacy")}
          >
            <Star />
            {wide && (zh ? "名望" : "Renown")}{" "}
            <span className="pm-num">{renown}</span>
          </Button>
          {isStaff(me.role) && (
            <Button
              asChild
              variant="ghost"
              size={wide ? "default" : rail ? "icon-sm" : "icon"}
              className={cn(wide && "px-3")}
            >
              <Link
                href="/admin"
                title={t("harbor_office")}
                aria-label={t("harbor_office")}
              >
                <ShieldCheck />
                {wide && t("harbor_office")}
              </Link>
            </Button>
          )}
          {wide || layout === "split" ? (
            <>
              <LocaleToggle />
              <span className="mx-1.5 flex min-w-0 items-center gap-2 border-l border-border pl-3">
                <Avatar hue={me.avatarHue} name={me.displayName} size={32} />
                {wide && (
                  <span className="min-w-0 leading-tight">
                    <span className="block max-w-36 truncate text-sm font-bold">
                      {me.displayName}
                    </span>
                    <span className="block max-w-36 truncate text-xs text-muted-foreground">
                      @{me.username}
                    </span>
                  </span>
                )}
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={onLogout}
                title={t("sign_out")}
                aria-label={t("sign_out")}
              >
                <LogOut />
              </Button>
            </>
          ) : (
            <Menu
              label={zh ? "更多" : "More"}
              icon={<EllipsisVertical />}
              className="shrink-0"
            >
              <div className="flex items-center gap-2.5 px-2.5 py-1.5">
                <Avatar hue={me.avatarHue} name={me.displayName} size={30} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">
                    {me.displayName}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    @{me.username}
                  </div>
                </div>
              </div>
              <MenuItem
                icon={<Languages />}
                onClick={() => setLocale(zh ? "en" : "zh")}
              >
                {zh ? "Switch to English" : "切换到中文"}
              </MenuItem>
              <MenuItem icon={<LogOut />} onClick={onLogout}>
                {t("sign_out")}
              </MenuItem>
            </Menu>
          )}
        </div>
      </header>

      {/* The same frame as a voyage: panels side by side where they fit, and
          tabs where they do not. Every panel stays mounted out of view, so
          the chat never loses a message to a tab switch. */}
      <main className="pm-lobby">
        {!wide && (
          <nav className="pm-nav" aria-label={zh ? "大厅面板" : "Lobby panels"}>
            {tabs
              .filter((item) => !pinned || item.id !== "sail")
              .map(({ id, label, icon: Icon, dot }) => (
                <button
                  key={id}
                  type="button"
                  className="pm-nav-item"
                  aria-current={openPanel === id ? "page" : undefined}
                  onClick={() => openTab(id)}
                >
                  <Icon aria-hidden />
                  <span>{label}</span>
                  {dot && (
                    <span
                      className="pm-nav-dot"
                      role="status"
                      aria-label={zh ? "有新动静" : "New"}
                    />
                  )}
                </button>
              ))}
          </nav>
        )}

        <section
          data-slot-name="sail"
          hidden={!shows("sail")}
          className="pm-sail pm-scroll"
          aria-label={zh ? "启航" : "Set out"}
        >
          <div className="pm-sail-flow">
            <div className="pm-welcome">
              <AgeBanner />
              <div className="min-w-0">
                <h2 className="pm-serif pm-wrap pm-balance pm-welcome-title">
                  {zh
                    ? `一帆风顺，${me.displayName}。`
                    : `Fair winds, ${me.displayName}.`}
                </h2>
                <p className="pm-wrap pm-welcome-line">
                  {zh
                    ? "选一座开放的港口，或自己开设一座，邀请船队同行。"
                    : "Pick an open harbor, or chart one of your own and invite the crew."}
                </p>
              </div>
            </div>

            <div className="pm-play">
              <QuickStartOption
                status={quickStart}
                disabled={joining !== null}
                onStart={() => void startQuickStart()}
                onCancel={cancelQuickStart}
              />
              <button
                type="button"
                className="pm-play-way pm-pressable"
                onClick={() => setDialog("chart")}
              >
                <Plus aria-hidden /> {t("chart_harbor")}
              </button>
              <button
                type="button"
                className="pm-play-way pm-pressable"
                onClick={() => setDialog("join")}
              >
                <KeyRound aria-hidden /> {t("join_harbor")}
              </button>
              <button
                type="button"
                className="pm-play-way pm-pressable"
                onClick={() => setDialog("solo")}
              >
                <Compass aria-hidden /> {t("sail_alone")}
              </button>
            </div>

            {daily && (
              <DailyCard
                daily={daily}
                busy={dailyBusy}
                onStart={startDaily}
                onResume={resumeDaily}
                onBoard={() => setDialog("board")}
              />
            )}
          </div>
        </section>

        <section
          data-slot-name="harbors"
          hidden={!shows("harbors")}
          className="pm-panel pm-side"
          aria-label={t("open_harbors")}
        >
          <div className="pm-side-head">
            <PanelHeading
              icon={Ship}
              title={t("open_harbors")}
              subtitle={t("every_berth")}
              className="flex-1 flex-nowrap"
            />
            <div className="flex shrink-0 items-center gap-1.5">
              <Pill tone="jade" className="pm-num">
                {zh ? `${rooms.length} 座开放` : `${rooms.length} open`}
              </Pill>
              <Button
                variant="ghost"
                size="icon"
                onClick={refreshRooms}
                disabled={loadingRooms}
                title={t("refresh_harbors")}
                aria-label={t("refresh_harbors")}
              >
                <RefreshCw className={cn(loadingRooms && "animate-spin")} />
              </Button>
            </div>
          </div>
          <div className="pm-side-body pm-scroll">
            {rooms.length > 0 ? (
              <Grid min="24rem" data-fill className="gap-2.5">
                {rooms.map((room) => (
                  <HarborCard
                    key={room.id}
                    room={room}
                    me={me}
                    joining={joining === room.id}
                    onEnter={() => void enterRoom(room)}
                  />
                ))}
              </Grid>
            ) : (
              <NoHarbors
                state={
                  roomsError ? "error" : loadingRooms ? "loading" : "empty"
                }
                onRetry={() => void refreshRooms()}
                onChart={() => setDialog("chart")}
              />
            )}
          </div>
        </section>

        {/* Who is about, and the two ways to talk to them. */}
        <aside
          data-slot-name="crew"
          hidden={!shows("crew")}
          className="pm-panel pm-side"
          aria-label={t("captains_online")}
        >
          <div className="pm-side-head">
            <h2 className="pm-serif flex min-w-0 items-center gap-2 text-base font-semibold">
              <Users className="size-[1.1em] shrink-0 text-jade-ink" />
              {t("captains_online")}
            </h2>
            <Pill tone="jade" className="pm-num">
              <OnlineDot online={online} /> {onlineUsers.length}
            </Pill>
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
              <ul className="grid gap-1">
                {onlineUsers.map((u) => (
                  <li key={u.id}>
                    <CaptainRow
                      captain={u}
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
                target={dmTarget}
                history={dmHistory}
                loading={dmLoading}
                candidates={onlineUsers}
                unread={dmUnread}
                onPick={openDm}
                onClear={() => setDmTarget(null)}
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
        onClaim={() => void claimCheckIn()}
      />
    </div>
  );
}

// [MANIFEST 17: Quick Start Match] An opt in queue beside the public harbor
// list, never replacing it. While a captain waits, the same card says so and
// offers the way out.
function QuickStartOption({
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
    <div data-quick-start={status} className="grid" aria-live="polite">
      {status === "waiting" ? (
        <div className="pm-card pm-play-option" data-tone="jade">
          <span className="pm-icon" aria-hidden>
            <Loader2 className="animate-spin" />
          </span>
          <span className="pm-wrap min-w-0 flex-1 text-xs font-semibold">
            {t("quick_start_waiting")}
          </span>
          <Button variant="outline" size="sm" onClick={onCancel}>
            {t("cancel")}
          </Button>
        </div>
      ) : (
        <button
          type="button"
          data-tone="jade"
          disabled={disabled || status === "busy"}
          onClick={onStart}
          className="pm-card pm-play-option"
        >
          <span className="pm-icon" aria-hidden>
            {status === "busy" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Users />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <strong className="pm-play-name">{t("quick_start")}</strong>
            <span className="pm-play-hint">{t("quick_start_hint")}</span>
          </span>
          <ArrowRight className="pm-play-go" aria-hidden />
        </button>
      )}
    </div>
  );
}

// [HORIZON 10] The day's voyage: one attempt, the same waters for everyone.
function DailyCard({
  daily,
  busy,
  onStart,
  onResume,
  onBoard,
}: {
  daily: DailyResponse;
  busy: boolean;
  onStart: () => void;
  onResume: () => void;
  onBoard: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const cfg = difficultyConfig(daily.difficulty);
  const first = daily.firstAssessment;
  const progress = daily.progress;
  // A sideways phone puts the buttons straight under the date. What today's
  // waters hold follows them, a short scroll away.
  return (
    <section data-daily-card data-tone="gold" className="pm-card">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="pm-icon" aria-hidden>
          <CalendarDays />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h3 className="pm-kicker">{t("daily_voyage")}</h3>
            <Pill tone="gold">{zh ? "仅此一次" : "One attempt"}</Pill>
          </div>
          <p className="pm-wrap text-sm font-bold">
            {dailyDateLabel(daily.dayKey, locale)} · {cfg.icon}{" "}
            {tn(cfg, "name", locale)}
          </p>
        </div>
      </div>
      <p className="pm-wrap text-xs text-muted-foreground short:order-1">
        {daily.origin.icon}{" "}
        <strong className="text-foreground">
          {tn(daily.origin, "name", locale)}
        </strong>
        {zh ? "：" : ": "}
        {tn(daily.origin, "rule", locale)}
      </p>
      {first && (
        <p className="pm-wrap text-xs text-muted-foreground short:order-1">
          ⚖️{" "}
          <strong className="text-foreground">
            {zh
              ? `首次朝廷考核，第 ${first.round} 回合：`
              : `First Assessment, Round ${first.round}:`}
          </strong>{" "}
          {zh ? (first.descriptionZh ?? first.description) : first.description}{" "}
          · {first.edict.icon} {tn(first.edict, "name", locale)}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {daily.canStart ? (
          <Button
            size="sm"
            variant="gold"
            onClick={onStart}
            disabled={busy}
            className="flex-1"
          >
            {busy ? <Loader2 className="animate-spin" /> : <Compass />}
            {zh ? "驶向今日航程" : "Sail Today's Voyage"}
          </Button>
        ) : daily.canResume ? (
          <Button
            size="sm"
            variant="gold"
            onClick={onResume}
            disabled={busy}
            className="flex-1"
          >
            {busy ? <Loader2 className="animate-spin" /> : <Compass />}
            {daily.completed ? t("review_ending") : t("resume_voyage")}
          </Button>
        ) : (
          <span className="pm-wrap flex-1 text-xs text-muted-foreground">
            {zh
              ? "今日航程已经驶完，新的一段会在世界标准时间零点到来。"
              : "Today's voyage has been sailed. A new one comes at the next UTC day."}
          </span>
        )}
        <Button variant="outline" size="sm" onClick={onBoard}>
          <Trophy /> {zh ? "榜单" : "Board"}
        </Button>
      </div>
      {progress && (
        <p className="pm-num text-xs text-muted-foreground">
          {zh
            ? `已过 ${progress.legsCleared} 个航段 · ${progress.reputation} 声望`
            : `${progress.legsCleared} leg${progress.legsCleared === 1 ? "" : "s"} · ${progress.reputation} Reputation`}
        </p>
      )}
    </section>
  );
}

function HarborCard({
  room,
  me,
  joining,
  onEnter,
}: {
  room: RoomSummary;
  me: PublicUser;
  joining: boolean;
  onEnter: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const locked = room.started && !room.members.some((m) => m.id === me.id);
  const waters = difficultyConfig(room.difficulty);
  const name = localizeServerText(normalizeRoomName(room.name), locale);
  return (
    <motion.div layout="position" className="pm-card pm-harbor">
      <div className="pm-berth-row">
        <Avatar
          hue={room.host.avatarHue}
          name={room.host.displayName}
          size={38}
        />
        <div className="pm-berth-who">
          <h3 className="pm-serif pm-wrap text-base leading-tight font-semibold">
            {name}
          </h3>
          <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
            <span className="pm-wrap">
              {zh
                ? `房主：${room.host.displayName}`
                : `Hosted by ${room.host.displayName}`}
            </span>
            <span className="inline-flex items-center gap-x-2.5">
              <span className="font-mono font-semibold tracking-[0.1em]">
                {room.code}
              </span>
              <span className="pm-num inline-flex items-center gap-1">
                <Users className="size-[1.1em]" aria-hidden />{" "}
                {room.memberCount}
              </span>
            </span>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={onEnter}
          disabled={joining || locked}
          title={locked ? t("already_sailed") : t("enter_harbor")}
          aria-label={
            locked ? t("already_sailed") : `${t("enter_harbor")}: ${name}`
          }
        >
          {locked ? (
            t("locked")
          ) : (
            <>
              <span className="pm-harbor-long">{t("enter_harbor")}</span>
              <span className="pm-harbor-short">{zh ? "进入" : "Enter"}</span>
              {joining ? <Loader2 className="animate-spin" /> : <ArrowRight />}
            </>
          )}
        </Button>
        <div className="pm-berth-tags">
          <Pill tone="tide">
            {waters.icon} {tn(waters, "badge", locale)}
          </Pill>
          {room.started && (
            <Pill tone="tide" data-solid>
              <Ship aria-hidden /> {zh ? "航行中" : "Sailing"}
            </Pill>
          )}
          {room.host.id === me.id && <Pill tone="gold">{t("host_badge")}</Pill>}
          {!room.isPublic && (
            <Pill tone="amber">{zh ? "私密" : "Private"}</Pill>
          )}
          {room.mode === "horizon" && (
            <Pill tone="gold">
              <Compass aria-hidden /> {zh ? "远洋" : "Horizon"}
            </Pill>
          )}
          {room.seal > 0 && (
            <Pill tone="amber">
              {zh ? "玉印" : "Seal"} {sealRoman(room.seal)}
            </Pill>
          )}
          {room.sharedChart && (
            <Pill tone="teal">{zh ? "共享海图" : "Shared Sea Chart"}</Pill>
          )}
          {room.dailyKey && (
            <Pill tone="gold">
              <CalendarDays aria-hidden /> {zh ? "每日" : "Daily"}
            </Pill>
          )}
        </div>
      </div>
    </motion.div>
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
    <div className="flex min-h-full flex-col items-center justify-center gap-1">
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
          <Button onClick={onChart}>
            <Plus /> {uiString("chart_harbor", locale)}
          </Button>
        </>
      )}
    </div>
  );
}

// A captain in the online list. Every row but your own opens a private
// conversation with that captain.
function CaptainRow({
  captain,
  isMe,
  legacy,
  unread,
  onMessage,
}: {
  captain: PublicUser & { roomId?: string | null };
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
        <span className="block truncate text-xs text-muted-foreground">
          {captain.roomId ? t("in_harbor") : t("in_lobby")}
        </span>
      </span>
      {legacy && (
        <Pill tone="gold" className="pm-num shrink-0">
          <Star aria-hidden /> {renownProgress(legacy.renownXP).level}
        </Pill>
      )}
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
    "flex w-full min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1.5";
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

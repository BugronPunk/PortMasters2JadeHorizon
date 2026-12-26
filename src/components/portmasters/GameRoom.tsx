"use client";

import { renderLog } from "@/lib/game/logEntry";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  api,
  apiErrorWords,
  type ChatMessage,
  type PublicUser,
  type RoomSummary,
} from "@/lib/api";
import { guideText, tipsText } from "@/lib/game/manual";
import { useRealtime } from "@/lib/useRealtime";
import { useAlmanacDiscoveries } from "@/lib/useAlmanacDiscoveries";
import { useGameSession } from "@/lib/useGameSession";
import { useHarborTrade } from "@/lib/useHarborTrade";
import { usePhaseSync } from "@/lib/usePhaseSync";
import type { PlayerDetailData } from "@/lib/usePlayerDetail";
import { useCaptainCard } from "@/lib/useCaptainCard";
import { useDirectMessages } from "@/lib/useDirectMessages";
import { useSoloDeparture } from "@/lib/useSoloDeparture";
import { useVoyageResult } from "@/lib/useVoyageResult";
import { useVoyageShortcuts } from "@/lib/useVoyageShortcuts";
import { useRoomRoster } from "@/lib/useRoomRoster";
import { useNotificationCenter } from "@/lib/useNotifications";
import { serverWords, useVoyageNotify } from "@/lib/notice";
import { PlayerDetailModal } from "./game/GameModals";
import { GamePhasePanel } from "./game/GamePhasePanel";
import { HoldPanel, type HoldTab } from "./game/HoldPanel";
import { ShipPanel } from "./game/ShipPanel";
import { AssessmentLine } from "./game/AssessmentCard";
import { CrewRail } from "./game/CrewRail";
import { asItWillSail, boardingState, mateAwaits } from "./game/boarding";
import { HarborCard, HarborLine } from "./game/HarborCard";
import { Quay } from "./game/Quay";
import { QuayProvider } from "./game/quayContext";
import { SeaView } from "./game/SeaView";
import { shipNotes } from "./game/shipNotes";
import { stepKey, whatComesNext } from "./game/steps";
import { Tracker } from "./game/Tracker";
import { VoyageHud } from "./game/VoyageHud";
import type { MenuEntry } from "./game/VoyageMenu";
import {
  TextModal,
  RumorBoardModal,
  TutorialModal,
  LeaveConfirmModal,
  RestartConfirmModal,
} from "./game/GameModals";
import { MembersPanel } from "./MembersPanel";
import { PanelNav, type PanelTab } from "./PanelNav";
import { ChatPanel } from "./ChatPanel";
import { DirectMessages } from "./DirectMessages";
import { SettingsDialog } from "./SettingsDialog";
import { SectionLabel } from "./shared";
import { StatusScreen } from "./StatusScreen";
import { NotificationCenter } from "./NotificationCenter";
import { NewsDialog } from "./game/NewsDialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  BookOpen,
  CloudOff,
  Copy,
  LogOut,
  Users,
  MessageCircle,
  Package,
  Ship,
  SlidersHorizontal,
  Compass,
} from "lucide-react";
import { seaPlaceOf, skyOver } from "@/lib/seaView";
import {
  useLayoutMode,
  useTallerThan,
  useWiderThan,
} from "@/lib/useLayoutMode";
import { useMarks } from "@/lib/useMarks";
import { useLocale } from "@/lib/i18n";
import { clockTime, cn } from "@/lib/utils";
import { translate } from "@/lib/i18n/strings";
import { FleetLayer } from "./fleet/FleetLayer";
import { useFleetEnabled } from "./fleet/useFleet";
import { purchaseIntel } from "@/lib/game/engine";

// Browser scoped: the onboarding guide is a "you have played this before"
// signal, not per room state, so joining a second harbor does not replay it.
const TUTORIAL_SEEN_KEY = "portmasters_tutorial_seen";

const writer = ({ sender }: ChatMessage) => ({
  name: sender.displayName,
  hue: sender.avatarHue,
});

type DeckTab = "voyage" | "hold" | "ship" | "crew" | "chat";

export function GameRoom({
  me,
  room,
  onLeave,
}: {
  me: PublicUser;
  room: RoomSummary;
  onLeave: () => void;
}) {
  const { locale } = useLocale();
  const t = translate(locale);
  const { socket, connected, authed, authError, onlineUsers } = useRealtime(me);

  const { state, act, ctx, saveCurrent, flush, saved, loadError, retry } =
    useGameSession(room.id, socket, me.id, {
      mode: room.mode,
      solo: room.solo,
      origin: room.origin ?? undefined,
      seal: room.seal,
      seedBase: room.dailyKey ? `daily:${room.dailyKey}` : undefined,
      chartSeedBase: room.sharedChart ? `${room.id}:shared` : undefined,
      dailyKey: room.dailyKey,
    });
  const notifications = useNotificationCenter(
    state.game.phase === 0
      ? 0
      : Math.min(state.game.currentRound, state.game.maxRounds),
  );
  const { push: pushNews } = notifications;
  const notify = useVoyageNotify(notifications.flash);
  const onScreen = useRef<{
    ledgerShown?: boolean;
    harborShown?: boolean;
    dmShownWith?: string;
    endingShown?: boolean;
  }>({});

  const [startPenalty, setStartPenalty] = useState(0);
  const phaseSync = usePhaseSync(
    room.id,
    socket,
    state.game,
    act,
    authed,
    state.loaded,
    me.id,
    ctx,
    room.solo,
    saved,
  );

  const marks = useMarks(room.id, state.game, phaseSync.waiting, me.id);

  useAlmanacDiscoveries(state.game, state.loaded);

  useEffect(() => {
    if (authError) notify({ tone: "bad", text: serverWords(authError) });
  }, [authError, notify]);

  useEffect(() => {
    if (!phaseSync.startError || state.game.phase === 0) return;
    notify({ tone: "bad", text: serverWords(phaseSync.startError) });
  }, [phaseSync.startError, state.game.phase, notify]);

  const { barter, aid, backing, convoy, handleRepayLoan } = useHarborTrade({
    socket,
    roomId: room.id,
    myUserId: me.id,
    game: state.game,
    saved,
    act,
    pushNews,
  });

  // Rejoin after authentication on each reconnect. Joining before a solo load
  // succeeds can delete the save when the captain switches rooms.
  const joinSocket = authed && (!room.solo || state.loaded);
  useEffect(() => {
    if (!socket || !joinSocket) return;
    socket.emit("room:join", { roomId: room.id });
  }, [socket, joinSocket, room.id]);

  useSoloDeparture(
    socket,
    room.id,
    room.solo && authed && state.loaded,
    state.game,
  );

  const { voyageResult, myLegacy } = useVoyageResult(
    socket,
    room.id,
    state.game.voyageEpoch,
    me.id,
    (honors) =>
      pushNews(
        {
          icon: "🏆",
          title: { en: "Voyage honors", zh: "航程荣誉" },
          lines: honors,
        },
        onScreen.current.endingShown,
      ),
  );

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const myDetail = useCallback(
    (): PlayerDetailData => ({
      money: state.game.money,
      score: state.game.score,
      shipLevel: state.game.shipLevel,
      round: state.game.currentRound,
      phase: state.game.phase,
      gameOver: state.game.gameOver,
      inventory: state.game.inventory,
      workers: state.game.workers,
      equippedModules: state.game.equippedModules,
      logs: state.logs.slice(-30).map((line) => renderLog(line, "en")),
      entries: state.logs.slice(-30),
    }),
    [state.game, state.logs],
  );
  const captainCard = useCaptainCard(socket, room.id, me.id, myDetail);

  const [guideOpen, setGuideOpen] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [rumorOpen, setRumorOpen] = useState(false);
  const [tutOpen, setTutOpen] = useState(false);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leaveFailed, setLeaveFailed] = useState(false);

  const [roomMessages, setRoomMessages] = useState<ChatMessage[]>([]);
  const [restMembers, setRestMembers] = useState<
    Array<PublicUser & { joinedAt?: string }>
  >(room.members);
  const roster = useRoomRoster(socket, room.id, restMembers, room.host.id);
  const members = roster.members;
  const hostId = roster.hostId ?? room.host.id;
  const isHost = hostId === me.id;
  const fleetOn = useFleetEnabled(
    room.mode === "horizon" && !room.solo && !room.dailyKey,
  );
  const amIMuted = roster.mutedUserIds.has(me.id);

  const dm = useDirectMessages(me.id);
  const openDm = dm.open;
  const [chatTab, setChatTab] = useState<"room" | "dm">(
    room.solo ? "dm" : "room",
  );

  const layout = useLayoutMode();
  const roomy = layout === "wide" || layout === "split";
  const lane = useWiderThan(50) && layout !== "stack";
  const talkDocked = useTallerThan(38) && roomy && !room.solo;
  const crew: DeckTab[] = room.solo ? [] : ["crew"];
  const turns: DeckTab[] = [
    "voyage",
    "hold",
    ...(roomy ? [] : (["ship"] as const)),
    ...crew,
    "chat",
  ];
  const [tab, setTab] = useState<DeckTab>("voyage");
  const openPanel = turns.includes(tab)
    ? tab
    : tab === "ship"
      ? "hold"
      : "voyage";
  const shows = (name: DeckTab) =>
    name === openPanel ||
    (name === "ship" && roomy && openPanel === "hold") ||
    (name === "chat" && talkDocked);
  const [holdTab, setHoldTab] = useState<HoldTab>("hold");
  const stageRef = useRef<HTMLElement>(null);

  const chatShown = shows("chat");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const comesNext = whatComesNext(state.game, locale);
  const quay = useMemo(() => ({ slot, next: comesNext }), [slot, comesNext]);
  const chatShownRef = useRef(chatShown);
  useEffect(() => {
    chatShownRef.current = chatShown;
  }, [chatShown]);
  const [chatUnread, setChatUnread] = useState(false);
  const ledgerShown = shows("hold") && (holdTab === "log" || layout === "wide");
  const harborShown = chatShown && chatTab === "room";
  const dmShownWith = chatShown && chatTab === "dm" ? dm.target?.id : undefined;
  const endingShown = state.game.gameOver && shows("voyage");
  useEffect(() => {
    onScreen.current = { ledgerShown, harborShown, dmShownWith, endingShown };
  }, [ledgerShown, harborShown, dmShownWith, endingShown]);
  const news = notifications.current;
  const newsAnswered =
    news?.about !== undefined &&
    ((news.about === "ledger" && ledgerShown) ||
      (news.about === "harbor" && harborShown) ||
      news.about === dmShownWith);
  const phaseKey = stepKey(state.game);
  const [seenPhase, setSeenPhase] = useState(phaseKey);
  if (shows("voyage") && seenPhase !== phaseKey) setSeenPhase(phaseKey);

  const openTab = useCallback((name: DeckTab) => {
    setTab(name);
    if (name === "chat") setChatUnread(false);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { room: detail, messages } = await api.getRoom(room.id);
        if (!alive) return;
        setRoomMessages(messages);
        setRestMembers(detail.members);
      } catch {
        if (!alive) return;
        notify({
          tone: "bad",
          text: {
            en: "Could not refresh harbor roster and chat history.",
            zh: "未能载入港口聊天与船员详情。",
          },
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [room.id, notify]);

  useEffect(() => {
    if (!state.loaded) return;
    // Blank lines and round headings are left out, judged on the English.
    const lines = state.newLines.filter((l) => {
      const text = renderLog(l, "en").trim();
      return text && !/^=+$/.test(text) && !/===\s.*===$/.test(text);
    });
    if (lines.length === 0) return;
    pushNews(
      {
        icon: "📜",
        title: "Captain's Ledger",
        lines,
        kind: "ledger",
        about: "ledger",
      },
      onScreen.current.ledgerShown,
    );
  }, [state.newLines, state.loaded, pushNews]);

  useEffect(() => {
    if (!socket) return;
    const onRoomMsg = (data: { roomId: string; message: ChatMessage }) => {
      if (data.roomId !== room.id || data.message.sender.id === me.id) return;
      if (!chatShownRef.current) setChatUnread(true);
      pushNews(
        {
          icon: "⚓",
          from: writer(data.message),
          title: `${data.message.sender.displayName} · Harbor`,
          lines: [data.message.content],
          kind: "chat",
          about: "harbor",
          onActivate: () => {
            openTab("chat");
            setChatTab("room");
          },
        },
        onScreen.current.harborShown,
      );
    };
    const onDm = (message: ChatMessage) => {
      if (message.sender.id === me.id) return;
      if (!chatShownRef.current) setChatUnread(true);
      pushNews(
        {
          icon: "✉️",
          from: writer(message),
          title: `${message.sender.displayName} · Direct`,
          lines: [message.content],
          kind: "chat",
          about: message.sender.id,
          onActivate: () => {
            openTab("chat");
            setChatTab("dm");
            void openDm(message.sender);
          },
        },
        onScreen.current.dmShownWith === message.sender.id,
      );
    };
    socket.on("chat:room", onRoomMsg);
    socket.on("chat:dm", onDm);
    return () => {
      socket.off("chat:room", onRoomMsg);
      socket.off("chat:dm", onDm);
    };
  }, [socket, room.id, me.id, pushNews, openDm, openTab]);

  const autoTutorialFired = useRef(false);
  useEffect(() => {
    // Solo departures pass through phase 0 while the socket connects.
    if (
      room.solo ||
      !state.loaded ||
      state.game.phase !== 0 ||
      autoTutorialFired.current
    )
      return;
    try {
      if (localStorage.getItem(TUTORIAL_SEEN_KEY)) return;
    } catch {
      // Without storage the guide can still open once per voyage.
    }
    const timer = setTimeout(() => {
      autoTutorialFired.current = true;
      setTutOpen(true);
    }, 600);
    return () => clearTimeout(timer);
  }, [room.solo, state.loaded, state.game.phase]);

  const handleTutorialOpenChange = useCallback((open: boolean) => {
    setTutOpen(open);
    if (!open) {
      try {
        localStorage.setItem(TUTORIAL_SEEN_KEY, "1");
      } catch {
        /* storage unavailable; the guide simply offers itself again */
      }
    }
  }, []);

  const handleSave = useCallback(async () => {
    // Ctrl+S is registered even on the loading and retry screens.
    if (!state.loaded) return;
    try {
      if (!(await saveCurrent())) return;
      notify({
        tone: "good",
        title: { en: "Progress saved", zh: "进度已保存" },
        text: {
          en: "Your voyage is recorded on the server.",
          zh: "你的航程已记录在服务器上。",
        },
      });
    } catch (error) {
      notify({
        tone: "bad",
        title: { en: "Save failed", zh: "保存失败" },
        text: apiErrorWords(error, {
          en: "Could not save this voyage.",
          zh: "未能保存这段航程。",
        }),
      });
    }
  }, [state.loaded, saveCurrent, notify]);

  const handleNext = useCallback(() => {
    if (openPanel !== "voyage") return;
    slot
      ?.querySelector<HTMLButtonElement>('[aria-keyshortcuts="Control+Enter"]')
      ?.click();
  }, [openPanel, slot]);

  const handleRestart = useCallback(() => {
    if (!state.loaded) return;
    if (!isHost) {
      notify({
        tone: "bad",
        text: {
          en: "Only the host can restart the voyage",
          zh: "只有房主可以重新开始航程",
        },
      });
      return;
    }
    if (room.dailyKey) {
      notify({
        tone: "bad",
        title: {
          en: "A Daily Voyage is one attempt",
          zh: "每日航程仅有一次机会",
        },
        text: {
          en: "It can be resumed from the Lobby, but not restarted. A new voyage comes at the next UTC day.",
          zh: "可从港口大厅继续，但无法重新开始。新的航程会在世界标准时间零点到来。",
        },
      });
      return;
    }
    setRestartConfirmOpen(true);
  }, [state.loaded, isHost, room.dailyKey, notify, setRestartConfirmOpen]);

  const confirmRestart = useCallback(() => {
    phaseSync.restartVoyage();
  }, [phaseSync]);

  // An ending can arrive before the server has credited the voyage.
  // The Daily attempt is also spent as soon as its room is created.
  const rewardsPending = state.game.gameOver && !voyageResult;
  const confirmLeave =
    !voyageResult && (state.game.phase !== 0 || !!room.dailyKey);
  const canRestart = isHost && !room.dailyKey;
  const restartHint = room.dailyKey
    ? locale === "zh"
      ? "每日航程只有一次机会，不能重新开始。"
      : "A Daily Voyage is one attempt and cannot be restarted."
    : locale === "zh"
      ? "只有房主可以重新开始航程。"
      : "Only the host can restart the voyage.";
  const savedHint = state.saving
    ? locale === "zh"
      ? "保存中…"
      : "Saving…"
    : !saved || !state.lastSavedAt
      ? locale === "zh"
        ? "尚未保存"
        : "Changes not saved"
      : locale === "zh"
        ? `已于 ${clockTime(state.lastSavedAt, locale)} 保存`
        : `Saved at ${clockTime(state.lastSavedAt, locale)}`;

  const openGuide = useCallback(() => setGuideOpen(true), [setGuideOpen]);
  useVoyageShortcuts({
    onSave: handleSave,
    onNext: handleNext,
    onRestart: handleRestart,
    onGuide: openGuide,
  });

  const leaveError = {
    en: "Could not confirm your departure. Check your connection and try leaving again.",
    zh: "未能确认离港。请检查网络，然后再试一次。",
  };
  async function handleLeave() {
    await flush();
    try {
      await api.leaveRoom(room.id);
    } catch {
      // A seated captain must still be able to vote. Retrying is safe even
      // when the server removed the seat but the response never arrived.
      setLeaveFailed(true);
      notify({ tone: "bad", text: leaveError });
      return;
    }
    // REST normally updates the crew through the realtime bridge. This
    // fallback also checks membership before clearing the room socket.
    socket?.emit("room:leave", { roomId: room.id });
    onLeave();
  }

  async function copyCode() {
    let copied = true;
    try {
      await navigator.clipboard.writeText(room.code);
    } catch {
      copied = false;
    }
    notify({
      tone: copied ? "good" : "bad",
      title: copied
        ? { en: "Harbor code copied", zh: "港口代码已复制" }
        : {
            en: "This browser would not copy the code",
            zh: "浏览器未能复制代码",
          },
      text: { en: room.code, zh: room.code },
    });
  }

  const onlineInLobby = onlineUsers.filter((u) => u.id !== me.id && !u.roomId);

  if (!state.loaded) {
    if (loadError && leaveConfirmOpen) {
      const zh = locale === "zh";
      return (
        <StatusScreen
          icon={LogOut}
          tone="amber"
          title={zh ? "放弃船位？" : "Give up your seat?"}
          detail={
            zh
              ? "离港后，其他船长无需等你投票。若航程已经开始，你将无法归队或领取本次航程的奖励。"
              : "The crew can continue without your vote. If the voyage has started, you cannot rejoin or claim pending rewards."
          }
          actions={
            <>
              <Button onClick={() => setLeaveConfirmOpen(false)}>
                {zh ? "留在船上" : "Stay aboard"}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setLeaveConfirmOpen(false);
                  void handleLeave();
                }}
              >
                {zh ? "放弃船位" : "Give up my seat"}
              </Button>
            </>
          }
        />
      );
    }
    return loadError ? (
      <StatusScreen
        icon={CloudOff}
        tone="amber"
        title={
          locale === "zh"
            ? "航程记录没能取回"
            : "Your voyage record could not be fetched"
        }
        detail={
          leaveFailed
            ? leaveError[locale]
            : locale === "zh"
              ? "请检查网络，然后再试一次。"
              : "Check your connection and try again."
        }
        actions={
          <>
            <Button onClick={retry}>
              {locale === "zh" ? "再试一次" : "Try again"}
            </Button>
            {room.solo ? (
              <Button variant="outline" onClick={onLeave}>
                {locale === "zh" ? "返回大厅" : "Back to the Lobby"}
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => setLeaveConfirmOpen(true)}
              >
                {locale === "zh" ? "离开港口" : "Leave harbor"}
              </Button>
            )}
          </>
        }
      />
    ) : (
      <StatusScreen
        busy
        icon={Ship}
        title={locale === "zh" ? "正在起锚…" : "Weighing anchor…"}
      />
    );
  }

  const tabs: PanelTab<DeckTab>[] = [
    {
      id: "voyage",
      label: locale === "zh" ? "航程" : "Voyage",
      icon: Compass,
      dot: !shows("voyage") && seenPhase !== phaseKey,
    },
    { id: "hold", label: t("cargo_tab"), icon: Package },
    { id: "ship", label: locale === "zh" ? "船只" : "Ship", icon: Ship },
    { id: "crew", label: locale === "zh" ? "船员" : "Crew", icon: Users },
    {
      id: "chat",
      label: locale === "zh" ? "聊天" : "Chat",
      icon: MessageCircle,
      dot: !chatShown && chatUnread,
    },
  ];

  const dmTab = (
    <DirectMessages
      socket={socket}
      me={me}
      target={dm.target}
      history={dm.history}
      loading={dm.loading}
      candidates={[
        ...members.map((m) => ({ ...m, roomId: room.id })),
        ...onlineInLobby,
      ]}
      onPick={openDm}
      onClear={dm.close}
    />
  );

  const cabin = openPanel === "hold" && layout === "wide";
  const nav = openPanel !== "voyage" && (
    <div className="pm-pages" data-sea-block>
      {layout === "wide" && (
        <div>
          <h2 className="pm-phase-title">
            {cabin
              ? locale === "zh"
                ? "船舱"
                : "The cabin"
              : tabs.find((item) => item.id === openPanel)!.label}
          </h2>
          {cabin && (
            <p className="pm-phase-lead">
              {locale === "zh"
                ? "货舱、船只、费用与日志都在这里。随时可以翻看。"
                : "Hold, ship, dues and logbook together. It opens over any step."}
            </p>
          )}
        </div>
      )}
      <PanelNav
        label={locale === "zh" ? "航程面板" : "Voyage panels"}
        tabs={turns.map((id) => tabs.find((item) => item.id === id)!)}
        open={openPanel}
        onOpen={openTab}
      />
    </div>
  );

  const menu: MenuEntry[][] = [
    turns.slice(1).map((id) => {
      const { icon, label, dot } = tabs.find((item) => item.id === id)!;
      return { icon, label, dot, onPick: () => openTab(id) };
    }),
    [
      {
        icon: BookOpen,
        label: locale === "zh" ? "指南" : "Guide",
        note: "F1",
        onPick: openGuide,
      },
      {
        icon: SlidersHorizontal,
        label: locale === "zh" ? "设置" : "Settings",
        onPick: () => setSettingsOpen(true),
      },
      {
        icon: Copy,
        label: t("copy_harbor_code"),
        note: room.code,
        onPick: () => void copyCode(),
      },
      {
        icon: LogOut,
        label: locale === "zh" ? "离开" : "Leave",
        onPick: () =>
          confirmLeave ? setLeaveConfirmOpen(true) : void handleLeave(),
      },
    ],
  ];

  const place = seaPlaceOf(state.game);
  const boarding = state.game.phase === 0;
  const over = ["endgame", "bankruptcy"].includes(String(state.game.phase));
  const side = lane && (!over || talkDocked);
  const phaseGame = boardingState(state.game, startPenalty);
  const after = boarding ? asItWillSail(phaseGame, ctx) : marks.after;
  const aboard = phaseSync.ready?.requiredUserIds.length ?? members.length;
  const crewRail = (slim: boolean) =>
    !room.solo && (
      <CrewRail
        game={state.game}
        myUserId={me.id}
        members={members}
        statuses={roster.statuses}
        ready={phaseSync.ready}
        slim={slim}
        chatDot={!chatShown && chatUnread}
        hostId={hostId}
        onSelect={captainCard.show}
        onInvite={boarding ? () => void copyCode() : undefined}
        onCrew={() => openTab("crew")}
        onChat={talkDocked ? undefined : () => openTab("chat")}
      />
    );

  return (
    <div
      className="pm-canvas pm-game"
      data-layout={layout}
      data-lane={side || undefined}
      data-solo={room.solo || undefined}
      data-sky={skyOver(place)}
      data-phase={state.game.phase}
      data-open={openPanel}
    >
      <SeaView
        place={place}
        step={phaseKey}
        shape={`${layout}${lane}`}
        notes={
          state.game.phase === 4 && openPanel === "voyage"
            ? shipNotes(state.game, locale)
            : undefined
        }
      />

      <button
        type="button"
        className="pm-skip"
        onClick={() => {
          flushSync(() => openTab("voyage"));
          stageRef.current?.focus();
        }}
      >
        {locale === "zh" ? "跳到当前步骤" : "Skip to this step"}
      </button>

      <VoyageHud
        room={room}
        game={state.game}
        memberCount={members.length}
        online={connected && authed}
        unread={notifications.unreadCount}
        menu={menu}
        menuDot={!chatShown && chatUnread}
        onNews={() => setNotificationsOpen(true)}
      >
        {!lane && (!over || (layout === "stack" && !room.solo)) && (
          <div className="pm-bearings pm-ink">
            {boarding ? (
              <HarborLine room={room} onCopy={() => void copyCode()} />
            ) : (
              !over && (
                <AssessmentLine after={after} onOpen={() => openTab("hold")} />
              )
            )}
            {layout === "stack" && crewRail(true)}
          </div>
        )}
        <div className="pm-mast-strip">
          <FleetLayer
            key={state.game.voyageEpoch}
            onStartPenalty={setStartPenalty}
            socket={socket}
            flush={flush}
            room={room}
            isHost={isHost}
            memberCount={members.length}
            game={state.game}
            act={act}
            locale={locale}
            myUserId={me.id}
            notify={notify}
          />
        </div>
      </VoyageHud>

      <main className="pm-deck" data-open={openPanel}>
        {lane &&
          !over &&
          (boarding ? (
            <HarborCard
              room={room}
              aboard={aboard}
              onCopy={() => void copyCode()}
            />
          ) : (
            <Tracker
              game={state.game}
              after={after}
              onOpenShip={() => openTab("ship")}
            />
          ))}

        {nav}

        <section
          ref={stageRef}
          tabIndex={-1}
          data-slot-name="stage"
          data-sea-stage
          hidden={!shows("voyage")}
          aria-label={locale === "zh" ? "航程" : "Voyage"}
        >
          <QuayProvider value={quay}>
            <GamePhasePanel
              game={phaseGame}
              ctx={ctx}
              act={act}
              members={
                state.game.phase === "barter" ||
                state.game.phase === "bankruptcy"
                  ? members.filter((m) => !roster.statuses[m.id]?.gameOver)
                  : members
              }
              myUserId={me.id}
              isHost={isHost}
              hostName={
                members.find((m) => m.id === hostId)?.displayName ??
                room.host.displayName
              }
              fleet={fleetOn}
              phaseSync={phaseSync}
              marks={marks}
              barter={barter}
              aid={aid}
              backing={backing}
              voyageResult={voyageResult}
              myLegacy={myLegacy}
              onRestart={handleRestart}
              onShowRumors={() => setRumorOpen(true)}
              onShowTutorial={() => setTutOpen(true)}
              onShowTips={() => setTipsOpen(true)}
            />
          </QuayProvider>
        </section>

        <aside
          data-slot-name="hold"
          hidden={!shows("hold")}
          aria-label={t("cargo_tab")}
        >
          <HoldPanel
            game={state.game}
            after={after}
            logs={state.logs}
            tab={holdTab}
            onTab={setHoldTab}
            onRepayLoan={handleRepayLoan}
            convoy={convoy}
            myUserId={me.id}
            assessment={!lane && !over}
            spread={layout === "wide"}
          />
        </aside>

        <aside
          data-slot-name="ship"
          hidden={!shows("ship")}
          aria-label={locale === "zh" ? "船只" : "Ship"}
        >
          <ShipPanel
            game={state.game}
            myUserId={me.id}
            memberIds={roster.seatedUserIds}
            statuses={roster.statuses}
            titled={roomy}
          />
        </aside>

        {!room.solo && (
          <aside
            data-slot-name="crew"
            hidden={!shows("crew")}
            className="pm-sheet pm-side"
            aria-label={locale === "zh" ? "船员" : "Crew"}
          >
            <MembersPanel
              socket={socket}
              roomId={room.id}
              me={me}
              initialMembers={members}
              hostId={hostId}
              onSelectPlayer={captainCard.show}
              roster={roster}
              ready={phaseSync.ready}
            />
          </aside>
        )}

        <aside
          data-slot-name="chat"
          data-docked={(talkDocked && openPanel !== "chat") || undefined}
          data-sea-block
          hidden={!shows("chat")}
          className={cn(
            "pm-side",
            talkDocked && openPanel !== "chat" ? "pm-ink" : "pm-sheet",
          )}
          aria-label={locale === "zh" ? "聊天" : "Chat"}
        >
          {room.solo ? (
            <>
              <div className="pm-side-head">
                <SectionLabel>{t("direct_messages")}</SectionLabel>
              </div>
              <div className="min-h-0 flex-1">{dmTab}</div>
            </>
          ) : (
            <Tabs
              value={chatTab}
              onValueChange={(v) => setChatTab(v as "room" | "dm")}
              className="h-full min-h-0 gap-0"
            >
              <div className="shrink-0 p-2 pb-0">
                <TabsList>
                  <TabsTrigger value="room">
                    <MessageCircle /> {locale === "zh" ? "港口" : "Harbor"}
                  </TabsTrigger>
                  <TabsTrigger value="dm">
                    <Users /> {locale === "zh" ? "私信" : "Direct"}
                  </TabsTrigger>
                </TabsList>
              </div>
              {/* Both conversations stay mounted: a panel that unmounts
                  forgets every message that arrived after the page loaded. */}
              <TabsContent
                value="room"
                forceMount
                className="min-h-0 data-[state=inactive]:hidden"
              >
                <ChatPanel
                  socket={socket}
                  me={me}
                  mode="room"
                  roomId={room.id}
                  initialMessages={roomMessages}
                  disabled={amIMuted}
                  notify={notify}
                />
              </TabsContent>
              <TabsContent
                value="dm"
                forceMount
                className="min-h-0 data-[state=inactive]:hidden"
              >
                {dmTab}
              </TabsContent>
            </Tabs>
          )}
        </aside>

        {layout !== "stack" && crewRail(false)}
      </main>

      <Quay
        game={boarding ? after : state.game}
        after={after}
        words={boarding ? mateAwaits(aboard, isHost, locale) : undefined}
        away={openPanel !== "voyage"}
        onBack={() => openTab("voyage")}
        onOpenHold={(page) => {
          setHoldTab(page);
          openTab("hold");
        }}
        slot={setSlot}
        news={
          <NotificationCenter
            current={newsAnswered ? null : news}
            dismiss={notifications.dismissCurrent}
            hold={notifications.hold}
          />
        }
      />

      <TextModal
        open={guideOpen}
        onOpenChange={setGuideOpen}
        title={locale === "zh" ? "航海指南" : "Navigation Guide"}
        icon="📜"
        text={guideText(
          state.game.difficulty,
          state.game.mode,
          state.game.solo,
          locale,
        )}
      />
      <TextModal
        open={tipsOpen}
        onOpenChange={setTipsOpen}
        title={locale === "zh" ? "交易策略建议" : "Trade Strategy Advice"}
        icon="💡"
        text={tipsText(
          state.game.difficulty,
          state.game.mode,
          state.game.solo,
          locale,
        )}
      />
      <RumorBoardModal
        open={rumorOpen}
        onOpenChange={setRumorOpen}
        game={state.game}
        onBuy={() => act((g, l) => purchaseIntel(g, l))}
      />
      <TutorialModal
        open={tutOpen}
        onOpenChange={handleTutorialOpenChange}
        difficulty={state.game.difficulty}
        mode={state.game.mode}
        solo={state.game.solo}
      />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        voyage={{
          onSave: handleSave,
          savedHint,
          onRestart: handleRestart,
          canRestart,
          restartHint,
        }}
      />
      <RestartConfirmModal
        open={restartConfirmOpen}
        solo={room.solo}
        rewardsPending={rewardsPending}
        onOpenChange={setRestartConfirmOpen}
        onConfirm={confirmRestart}
      />
      <LeaveConfirmModal
        open={leaveConfirmOpen}
        solo={room.solo}
        daily={Boolean(room.dailyKey)}
        rewardsPending={rewardsPending}
        onOpenChange={setLeaveConfirmOpen}
        onConfirm={() => void handleLeave()}
      />
      <NewsDialog
        open={notificationsOpen}
        onOpenChange={(v) => {
          setNotificationsOpen(v);
          if (!v) notifications.markAllRead();
        }}
        items={notifications.items}
      />
      <PlayerDetailModal
        open={captainCard.open}
        onOpenChange={captainCard.setOpen}
        player={members.find((m) => m.id === captainCard.captainId) ?? null}
        isMe={captainCard.captainId === me.id}
        difficulty={state.game.difficulty}
        mode={state.game.mode}
        detail={captainCard.detail}
        loading={captainCard.loading}
        legacy={captainCard.legacy}
        rival={captainCard.rival}
      />
    </div>
  );
}

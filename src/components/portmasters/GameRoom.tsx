"use client";

import { renderLog } from "@/lib/game/logEntry";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  api,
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
import { asItWillSail, mateAwaits } from "./game/boarding";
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
import { uiString } from "@/lib/i18n/strings";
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

// The panels of a voyage: the step at hand, what the captain has, what is at
// work and ahead, who is aboard and what is being said. Nobody else is aboard
// a solo voyage, so it has no crew.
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
  const t = (k: string) => uiString(k, locale);
  const { socket, connected, authed, authError, onlineUsers } = useRealtime(me);

  const { state, act, ctx, flush, startingGoldBonus, loadError, retry } =
    useGameSession(
      room.id,
      socket,
      me.id,
      // The room's own mode and solo flag, so a fresh state is
      // born in the right voyage even before the state endpoint answers.
      // A solo room's origin rides along for the same reason.
      // So do the seal, the daily day key (which replaces the
      // personal seed with the shared day seed), and the shared chart override.
      {
        mode: room.mode,
        solo: room.solo,
        origin: room.origin ?? undefined,
        seal: room.seal,
        seedBase: room.dailyKey ? `daily:${room.dailyKey}` : undefined,
        chartSeedBase: room.sharedChart ? `${room.id}:shared` : undefined,
        dailyKey: room.dailyKey,
      },
    );
  // Everything the voyage has to say in passing goes through here. push is
  // for news worth keeping in the history, notify for a word back on what
  // the captain just did. onScreen holds what they can already read without
  // a message, and is filled in further down, where the panels are known.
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

  const phaseSync = usePhaseSync(
    room.id,
    socket,
    state.game,
    act,
    authed,
    state.loaded,
    me.id,
    ctx,
    startingGoldBonus,
    room.solo,
    room.mode === "horizon" && !room.solo ? flush : undefined,
  );

  // What the captain has marked at the market or on the trade board, paid for
  // and delivered with the button that moves on.
  const marks = useMarks(room.id, state.game, phaseSync.waiting);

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
    act,
    pushNews,
  });

  // Joins this room's Socket.IO channel, rerun every time `authed` goes
  // back to true, not just on mount. The socket is a singleton (see
  // useRealtime.ts) that survives across reconnects, but the server
  // gives every reconnect a brand new connection with no room recorded
  // against it. Without rejoining here, a captain whose connection so
  // much as blips keeps looking connected, but every room scoped event
  // they send afterward (ready votes, status, barter, aid) is silently
  // dropped server side: the room ends up with everyone "ready" and no
  // way to actually advance, with no error to explain why. authed (from
  // useRealtime) flips false then back to true on every reconnect, which
  // is exactly the signal this needs, rather than the raw socket
  // "connect" event firing before authentication has actually completed.
  useEffect(() => {
    if (!socket || !authed) return;
    socket.emit("room:join", { roomId: room.id });
  }, [socket, authed, room.id]);

  useSoloDeparture(
    socket,
    room.id,
    room.solo && authed && state.loaded,
    state.game,
  );

  // Everything this voyage earned, as one message. The closing screen shows
  // the same with a banner each, so a captain already looking at it only finds
  // this in the history.
  const { voyageResult, myLegacy } = useVoyageResult(
    socket,
    room.id,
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
  // Nobody shares a solo captain's harbor, so its chat opens on the direct
  // messages, which still reach every captain online.
  const [chatTab, setChatTab] = useState<"room" | "dm">(
    room.solo ? "dm" : "room",
  );

  // The step at hand has the stage to itself, and what a captain checks every
  // few seconds stands around it on every screen: the Assessment, the crew,
  // the hold and the purse. The pages hold the rest, and one of them at a time
  // takes the place of the step.
  const layout = useLayoutMode();
  const roomy = layout === "wide" || layout === "split";
  // A screen with room for it keeps the Assessment at its left edge. Any other
  // has it on one line under the masthead, and whole on the hold's page.
  const lane = useWiderThan(50) && layout !== "stack";
  // The crew's talk stays open under it wherever there is height for both.
  const talkDocked = useTallerThan(38) && roomy && !room.solo;
  const crew: DeckTab[] = room.solo ? [] : ["crew"];
  // With room to spare the hold and the ship open side by side as one page.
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

  // A dot on the chat for a message that arrived while it was out of sight,
  // and one on the Voyage tab once the room has sailed on to a new phase.
  const chatShown = shows("chat");
  // The way onward is drawn by the step and stands in the dock.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const comesNext = whatComesNext(state.game, locale);
  const quay = useMemo(() => ({ slot, next: comesNext }), [slot, comesNext]);
  const chatShownRef = useRef(chatShown);
  useEffect(() => {
    chatShownRef.current = chatShown;
  }, [chatShown]);
  const [chatUnread, setChatUnread] = useState(false);
  // What the captain can already read without a notification: the open
  // ledger, whichever conversation is open, and the honors on the closing
  // screen.
  const ledgerShown = shows("hold") && (holdTab === "log" || layout === "wide");
  const harborShown = chatShown && chatTab === "room";
  const dmShownWith = chatShown && chatTab === "dm" ? dm.target?.id : undefined;
  const endingShown = state.game.phase === "endgame" && shows("voyage");
  useEffect(() => {
    onScreen.current = { ledgerShown, harborShown, dmShownWith, endingShown };
  }, [ledgerShown, harborShown, dmShownWith, endingShown]);
  // A notification steps aside once what it announces is on screen.
  const news = notifications.current;
  const newsAnswered =
    news?.about !== undefined &&
    ((news.about === "ledger" && ledgerShown) ||
      (news.about === "harbor" && harborShown) ||
      news.about === dmShownWith);
  const phaseKey = `${state.game.phase}:${state.game.currentRound}`;
  const [seenPhase, setSeenPhase] = useState(phaseKey);
  if (shows("voyage") && seenPhase !== phaseKey) setSeenPhase(phaseKey);

  const openTab = useCallback((name: DeckTab) => {
    setTab(name);
    if (name === "chat") setChatUnread(false);
  }, []);

  // Load room detail (members + chat history) on mount.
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

  // Show an event notification bubble for each batch of new ledger entries.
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

  // Surface room and DM messages as event notifications when received.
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

  // Show the onboarding tutorial once on phase 0 until dismissed.
  const autoTutorialFired = useRef(false);
  useEffect(() => {
    if (autoTutorialFired.current) return;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(TUTORIAL_SEEN_KEY);
    } catch {
      /* storage unavailable; the guide offers itself on every voyage */
    }
    if (!seen && state.loaded && state.game.phase === 0) {
      autoTutorialFired.current = true;
      const t = setTimeout(() => setTutOpen(true), 600);
      return () => clearTimeout(t);
    }
  }, [state.loaded, state.game.phase]);

  // Dismissing the guide, however it was opened, is what marks it seen.
  // Wrapped in try/catch because localStorage throws outright in private
  // browsing on some engines, and a storage failure must not break the modal.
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
    try {
      await api.saveGameState(room.id, state.game);
      notify({
        tone: "good",
        title: { en: "Progress saved", zh: "进度已保存" },
        text: {
          en: "Your voyage is recorded on the server.",
          zh: "你的航程已记录在服务器上。",
        },
      });
    } catch {
      notify({
        tone: "bad",
        title: { en: "Save failed", zh: "保存失败" },
        text: {
          en: "Could not reach the harbor master.",
          zh: "无法联络港务官。",
        },
      });
    }
  }, [room.id, state.game, notify]);

  // Ctrl+Enter presses the button in the dock, whatever it says, so the keys
  // can never do what the captain cannot see.
  const handleNext = useCallback(() => {
    slot
      ?.querySelector<HTMLButtonElement>('[aria-keyshortcuts="Control+Enter"]')
      ?.click();
  }, [slot]);

  const handleRestart = useCallback(() => {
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
    // The server refuses to restart a Daily Voyage. Catch it here
    // too, so the shortcut and every restart entry point answer immediately
    // instead of opening a confirm that can only fail.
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
  }, [isHost, room.dailyKey, notify]);

  const confirmRestart = useCallback(() => {
    phaseSync.restartVoyage();
  }, [phaseSync]);

  // Nothing is lost by walking off a harbor still waiting, or a voyage that is
  // over, so only one under way asks first.
  const underWay =
    state.game.phase !== 0 &&
    state.game.phase !== "endgame" &&
    state.game.phase !== "bankruptcy";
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
    : state.lastSavedAt
      ? locale === "zh"
        ? `已于 ${clockTime(state.lastSavedAt, locale)} 保存`
        : `Saved at ${clockTime(state.lastSavedAt, locale)}`
      : locale === "zh"
        ? "已保存"
        : "Saved";

  const openGuide = useCallback(() => setGuideOpen(true), []);
  useVoyageShortcuts({
    onSave: handleSave,
    onNext: handleNext,
    onRestart: handleRestart,
    onGuide: openGuide,
  });

  async function handleLeave() {
    try {
      await flush();
    } catch {
      /* ignore */
    }
    try {
      await api.leaveRoom(room.id);
      // Only once membership is genuinely gone. The REST route above runs in a
      // Next request and cannot reach the socket server, so this is what tells
      // the harbor to drop this captain from the live roster and clear their
      // open barter offers and aid request; without it they linger on everyone
      // else's roster until their socket happens to drop.
      //
      // Deliberately inside the try, after the await: if the leave failed, the
      // captain is still a member and the room's ready check still counts them,
      // so announcing a departure that did not happen would be worse than
      // staying quiet.
      socket?.emit("room:leave", { roomId: room.id });
    } catch {
      /* ignore */
    }
    onLeave();
  }

  // A browser only offers the clipboard over https, and may refuse even then.
  // The code is on the notice either way, ready to be read out or typed.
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
          locale === "zh"
            ? "请检查网络，然后再试一次。"
            : "Check your connection and try again."
        }
        actions={
          <>
            <Button onClick={retry}>
              {locale === "zh" ? "再试一次" : "Try again"}
            </Button>
            <Button variant="outline" onClick={onLeave}>
              {locale === "zh" ? "返回大厅" : "Back to the Lobby"}
            </Button>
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

  // The pages change places along one strip, under the name of the open one
  // where there is room for it.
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
          underWay ? setLeaveConfirmOpen(true) : void handleLeave(),
      },
    ],
  ];

  const place = seaPlaceOf(state.game);
  // Until the ship sails, the dock and the hold show what it will sail with.
  const boarding = state.game.phase === 0;
  // Once it is over there is nothing left to work toward.
  const over = ["endgame", "bankruptcy"].includes(String(state.game.phase));
  const side = lane && (!over || talkDocked);
  const after = boarding ? asItWillSail(state.game, ctx) : marks.after;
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
        step={stepKey(state.game)}
        shape={`${layout}${lane}`}
        notes={
          state.game.phase === 4 && openPanel === "voyage"
            ? shipNotes(state.game, locale)
            : undefined
        }
      />

      {/* Straight to the step at hand, past the masthead and the bearings. */}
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
        {/* The Fleet dock has a line to itself. FleetLayer renders nothing
            outside a fleet harbor, and the line then takes no room. */}
        <div className="pm-mast-strip">
          <FleetLayer
            socket={socket}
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

      {/* One frame in every shape (see useLayoutMode): the bearings at the
          left edge, the crew at the right, the stage between them and the dock
          below. Every page stays mounted while it is out of view, so chat
          history and roster listeners are never torn down by opening another
          or by turning a tablet. */}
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
              game={state.game}
              ctx={ctx}
              act={act}
              members={members}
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

        {/* What the captain has. Each part scrolls inside itself, so a
            growing hold, loan list or ledger never moves anything else. */}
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
            memberIds={members.map((m) => m.id)}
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
        onOpenChange={setRestartConfirmOpen}
        onConfirm={confirmRestart}
      />
      <LeaveConfirmModal
        open={leaveConfirmOpen}
        solo={room.solo}
        daily={Boolean(room.dailyKey)}
        onOpenChange={setLeaveConfirmOpen}
        onConfirm={() => void handleLeave()}
      />
      <NewsDialog
        open={notificationsOpen}
        onOpenChange={(v) => {
          setNotificationsOpen(v);
          // What is new keeps its dot for as long as the window is open.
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

"use client";

import { renderLog } from "@/lib/game/logEntry";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { GameStatusPanel } from "./game/GameStatusPanel";
import { GamePhasePanel } from "./game/GamePhasePanel";
import { GameLogPanel } from "./game/GameLogPanel";
import { VoyageHud } from "./game/VoyageHud";
import {
  TextModal,
  RumorBoardModal,
  TutorialModal,
  RestartConfirmModal,
  NotificationHistoryModal,
} from "./game/GameModals";
import { MembersPanel } from "./MembersPanel";
import { PanelNav, type PanelTab } from "./PanelNav";
import { FleetTicker } from "./FleetTicker";
import { HouseRallyBanner } from "./HouseRallyBanner";
import { AgeBanner } from "./AgeBanner";
import { ChatPanel } from "./ChatPanel";
import { DirectMessages } from "./DirectMessages";
import { SectionLabel } from "./shared";
import { StatusScreen } from "./StatusScreen";
import { NotificationCenter } from "./NotificationCenter";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  BookOpen,
  CloudOff,
  Lightbulb,
  Users,
  MessageCircle,
  ScrollText,
  Ship,
  Compass,
} from "lucide-react";
import { useColorPreference } from "@/lib/useColorPreference";
import { useLayoutMode, useLowScreen } from "@/lib/useLayoutMode";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { FleetLayer } from "./fleet/FleetLayer";
import {
  completeBarterPhase,
  nextPhase,
  purchaseIntel,
  resolvePirateAttack,
} from "@/lib/game/engine";

// Browser scoped: the onboarding guide is a "you have played this before"
// signal, not per room state, so joining a second harbor does not replay it.
const TUTORIAL_SEEN_KEY = "portmasters_tutorial_seen";

// The four panels of a voyage. On a solo voyage nobody else is aboard, so the
// crew panel holds the Captain's Ledger instead of a roster of one.
type DeckTab = "voyage" | "ship" | "crew" | "chat";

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

  // Everything the voyage has to say in passing goes through here. push is
  // for news worth keeping in the history, notify for a word back on what
  // the captain just did. onScreen holds what they can already read without
  // a message, and is filled in further down, where the panels are known.
  const notifications = useNotificationCenter();
  const { push: pushNews } = notifications;
  const notify = useVoyageNotify(notifications.flash);
  const onScreen = useRef<{
    ledgerShown?: boolean;
    harborShown?: boolean;
    dmShownWith?: string;
    endingShown?: boolean;
  }>({});

  const { state, act, ctx, flush, startingGoldBonus, loadError, retry } =
    useGameSession(
      room.id,
      socket,
      me.id,
      // [HORIZON 01] The room's own mode and solo flag, so a fresh state is
      // born in the right voyage even before the state endpoint answers.
      // [HORIZON 07] A solo room's origin rides along for the same reason.
      // [HORIZON 08, 10] So do the seal, the daily day key (which replaces the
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

  // [MANIFEST 16: Colorblind Safe Palette] colorFor threads down to every
  // panel that colors a good's name; see useColorPreference for why this
  // stays client only.
  const { colorblindSafe, setColorblindSafe, colorFor } = useColorPreference();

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

  const [roomMessages, setRoomMessages] = useState<ChatMessage[]>([]);
  const [restMembers, setRestMembers] = useState<
    Array<PublicUser & { joinedAt?: string }>
  >(room.members);
  const roster = useRoomRoster(socket, room.id, restMembers, room.host.id);
  const members = roster.members;
  const hostId = roster.hostId ?? room.host.id;
  const isHost = hostId === me.id;
  const amIMuted = roster.mutedUserIds.has(me.id);

  const dm = useDirectMessages(me.id);
  const openDm = dm.open;
  // Nobody shares a solo captain's harbor, so its chat opens on the direct
  // messages, which still reach every captain online.
  const [chatTab, setChatTab] = useState<"room" | "dm">(
    room.solo ? "dm" : "room",
  );

  // Which panels take turns where the screen cannot show all four at once.
  // On a low laptop the crew and the chat share a column. A tablet keeps
  // the voyage in view and gives the rest one panel beside it, and a phone
  // shows one panel at a time.
  const layout = useLayoutMode();
  const low = useLowScreen() && layout === "wide";
  const turns: DeckTab[] =
    layout === "wide"
      ? low
        ? ["crew", "chat"]
        : []
      : layout === "split"
        ? ["ship", "crew", "chat"]
        : ["voyage", "ship", "crew", "chat"];
  const [tab, setTab] = useState<DeckTab>("voyage");
  // Until the captain picks one it is the first of them, except that a low
  // laptop opens a shared voyage on the harbor's talk: the header already
  // carries every captain's standing.
  const openPanel = turns.includes(tab)
    ? tab
    : low && !room.solo
      ? "chat"
      : turns[0];
  const shows = (name: DeckTab) => !turns.includes(name) || name === openPanel;

  // A dot on the Chat tab for a message that arrived while it was closed,
  // and one on the Voyage tab once the room has sailed on to a new phase.
  const chatShown = shows("chat");
  const chatShownRef = useRef(chatShown);
  useEffect(() => {
    chatShownRef.current = chatShown;
  }, [chatShown]);
  const [chatUnread, setChatUnread] = useState(false);
  // What the captain can already read without a notification: a solo ledger
  // in its own panel, whichever conversation is open, and the honors on the
  // closing screen.
  const ledgerShown = Boolean(room.solo) && shows("crew");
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

  const canAdvancePhase =
    !phaseSync.waiting &&
    [1, 2, 3, 4, "barter", "worker_mgmt"].includes(state.game.phase);

  const handleNext = useCallback(() => {
    if (!canAdvancePhase) return;
    if (state.game.phase === "barter") {
      phaseSync.markReady((g, l) =>
        completeBarterPhase(g, barter.takeMyOpenRefunds(), l),
      );
      return;
    }
    // The raid comes first and is this captain's alone. Voting ready here
    // would let the harbor leave Settlement with this captain's bills unpaid.
    if (state.game.phase === 3 && !state.game.pirateAttackResolved) {
      act((g, l) => resolvePirateAttack(g, l));
      return;
    }
    phaseSync.markReady((g, l) => nextPhase(g, ctx, l));
  }, [
    canAdvancePhase,
    state.game.phase,
    state.game.pirateAttackResolved,
    phaseSync,
    barter,
    act,
    ctx,
  ]);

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
    // [HORIZON 10] The server refuses to restart a Daily Voyage. Catch it here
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
    {
      id: "ship",
      label: locale === "zh" ? "船只" : "Ship",
      icon: Ship,
      dot: false,
    },
    room.solo
      ? {
          id: "crew",
          label: locale === "zh" ? "日志" : "Ledger",
          icon: ScrollText,
          dot: false,
        }
      : {
          id: "crew",
          label: locale === "zh" ? "船员" : "Crew",
          icon: Users,
          dot: false,
        },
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

  return (
    <div
      className="pm-canvas pm-game pm-frame"
      data-layout={layout}
      data-low={low || undefined}
      data-solo={room.solo || undefined}
    >
      <VoyageHud
        layout={layout}
        room={room}
        me={me}
        game={state.game}
        memberCount={members.length}
        online={connected && authed}
        saving={state.saving}
        lastSavedAt={state.lastSavedAt}
        unread={notifications.unreadCount}
        isHost={isHost}
        colorblindSafe={colorblindSafe}
        onToggleColorblind={() => setColorblindSafe(!colorblindSafe)}
        onCopyCode={copyCode}
        onNotifications={() => {
          setNotificationsOpen((v) => !v);
          notifications.markAllRead();
        }}
        onGuide={openGuide}
        onSave={handleSave}
        onRestart={handleRestart}
        onLeave={handleLeave}
      >
        <AgeBanner />
        {state.game.mode === "horizon" && !state.game.solo && (
          <HouseRallyBanner
            memberIds={members.map((m) => m.id)}
            myUserId={me.id}
            myOrigin={state.game.origin ?? null}
            statuses={roster.statuses}
          />
        )}
        {/* [MANIFEST 18: Fleet Ticker] In the header on every screen size, so
            the whole harbor's headline numbers are visible whichever tab is
            open. */}
        {!room.solo && (
          <FleetTicker
            socket={socket}
            roomId={room.id}
            me={me}
            initialMembers={members}
            roster={roster}
          />
        )}
        {/* [FLEET 12] The Fleet dock shares the Fleet Ticker's line, so a
            fleet voyage keeps the same play area as every other harbor.
            FleetLayer renders nothing outside a fleet harbor, and the
            ticker then fills the line on its own. */}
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
      </VoyageHud>

      {/* One workspace, four shapes (see useLayoutMode). Every panel stays
          mounted while it is out of view, so chat history and roster
          listeners are never torn down by a tab switch or by turning a
          tablet; the ones not on screen are only hidden. */}
      <main className="pm-deck" data-open={openPanel}>
        {turns.length > 0 && (
          <PanelNav
            label={locale === "zh" ? "航程面板" : "Voyage panels"}
            tabs={tabs.filter((item) => turns.includes(item.id))}
            open={openPanel}
            onOpen={openTab}
          />
        )}

        <section
          data-slot-name="stage"
          hidden={!shows("voyage")}
          aria-label={locale === "zh" ? "航程" : "Voyage"}
        >
          <GamePhasePanel
            game={state.game}
            ctx={ctx}
            act={act}
            members={members}
            myUserId={me.id}
            isHost={isHost}
            phaseSync={phaseSync}
            barter={barter}
            aid={aid}
            backing={backing}
            voyageResult={voyageResult}
            myLegacy={myLegacy}
            onRestart={handleRestart}
            onShowRumors={() => setRumorOpen(true)}
            onShowTutorial={() => setTutOpen(true)}
            onShowTips={() => setTipsOpen(true)}
            colorFor={colorFor}
          />
        </section>

        {/* The captain's own panel. It scrolls inside itself, so a growing
            hold, loan list or ledger never moves anything else. */}
        <aside
          data-slot-name="ship"
          hidden={!shows("ship")}
          className="pm-panel pm-side"
          aria-label={locale === "zh" ? "船只" : "Ship"}
        >
          <GameStatusPanel
            game={state.game}
            logs={state.logs}
            onRepayLoan={handleRepayLoan}
            convoy={convoy}
            myUserId={me.id}
            colorFor={colorFor}
          />
        </aside>

        <aside
          data-slot-name="crew"
          hidden={!shows("crew")}
          className="pm-panel pm-side"
          aria-label={
            room.solo
              ? locale === "zh"
                ? "日志"
                : "Ledger"
              : locale === "zh"
                ? "船员"
                : "Crew"
          }
        >
          {room.solo ? (
            <GameLogPanel logs={state.logs} />
          ) : (
            <MembersPanel
              socket={socket}
              roomId={room.id}
              me={me}
              initialMembers={members}
              hostId={hostId}
              onSelectPlayer={captainCard.show}
              roster={roster}
            />
          )}
        </aside>

        <aside
          data-slot-name="chat"
          hidden={!shows("chat")}
          className="pm-panel pm-side"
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

        <NotificationCenter
          current={newsAnswered ? null : news}
          dismiss={notifications.dismissCurrent}
          hold={notifications.hold}
        />
      </main>

      <TextModal
        open={guideOpen}
        onOpenChange={setGuideOpen}
        title={locale === "zh" ? "航海指南" : "Navigation Guide"}
        icon={<BookOpen />}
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
        icon={<Lightbulb />}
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
      <RestartConfirmModal
        open={restartConfirmOpen}
        onOpenChange={setRestartConfirmOpen}
        onConfirm={confirmRestart}
      />
      <NotificationHistoryModal
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        items={notifications.items}
      />
      <PlayerDetailModal
        open={captainCard.open}
        onOpenChange={captainCard.setOpen}
        player={members.find((m) => m.id === captainCard.captainId) ?? null}
        isMe={captainCard.captainId === me.id}
        difficulty={state.game.difficulty}
        mode={state.game.mode}
        colorFor={colorFor}
        detail={captainCard.detail}
        loading={captainCard.loading}
        legacy={captainCard.legacy}
        rival={captainCard.rival}
      />
    </div>
  );
}

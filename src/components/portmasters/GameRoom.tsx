"use client";

import { renderLog } from "@/lib/game/logEntry";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { Socket } from "socket.io-client";
import {
  api,
  type ChatMessage,
  type PublicUser,
  type RoomDetail,
} from "@/lib/api";
import type { VoyageCompleteEvent } from "@/lib/realtime";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import type { RivalStanding } from "@/lib/game/rivalry";
import { discoveriesFromGameState } from "@/lib/game/almanac";
import {
  BROKERS_FAVOR_UNLOCK_LEVEL,
  guideText,
  tipsText,
  WORD_ON_THE_DOCKS_THRESHOLD,
} from "@/lib/game/constants";
import { meritById } from "@/lib/game/merits";
import { useRealtime } from "@/lib/useRealtime";
import { useGameSession } from "@/lib/useGameSession";
import { usePhaseSync } from "@/lib/usePhaseSync";
import { usePlayerDetail, type PlayerDetailData } from "@/lib/usePlayerDetail";
import { useRoomRoster } from "@/lib/useRoomRoster";
import { useBarter, type BarterOffer } from "@/lib/useBarter";
import {
  useAid,
  type GrantedLoan,
  type RepaidLoan,
  type RedirectedLoanClosed,
} from "@/lib/useAid";
import {
  useBacking,
  type BackingCovered,
  type BackingResolved,
  type OutstandingLoan,
} from "@/lib/useBacking";
import {
  useConvoy,
  type VentureOutcome,
  type VentureSettlement,
} from "@/lib/useConvoy";
import { useNotificationCenter } from "@/lib/useNotifications";
import { PlayerDetailModal } from "./game/GameModals";
import { GameStatusPanel } from "./game/GameStatusPanel";
import { GamePhasePanel } from "./game/GamePhasePanel";
import { GameControlPanel } from "./game/GameControlPanel";
import {
  TextModal,
  RumorBoardModal,
  TutorialModal,
  RestartConfirmModal,
  NotificationHistoryModal,
} from "./game/GameModals";
import { MembersPanel } from "./MembersPanel";
import { FleetTicker } from "./FleetTicker";
import { HouseRallyBanner } from "./HouseRallyBanner";
import { AgeBanner } from "./AgeBanner";
import { currentAgeId } from "@/lib/game/ages";
import { ChatPanel } from "./ChatPanel";
import { Avatar, HarborCrest, MeritIcon, OnlineDot, Pill } from "./shared";
import { NotificationCenter } from "./NotificationCenter";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scrollArea";
import { toast } from "sonner";
import {
  BookOpen,
  DoorOpen,
  Copy,
  Lightbulb,
  Users,
  MessageCircle,
  LifeBuoy,
  Bell,
  Palette,
  Ship,
  Compass,
} from "lucide-react";
import { cn, normalizeRoomName } from "@/lib/utils";
import { useColorPreference } from "@/lib/useColorPreference";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { localizeServerText } from "@/lib/i18n/serverText";
import { LocaleToggle } from "./LocaleToggle";
import { FleetLayer } from "./fleet/FleetLayer";
import {
  acceptBarterOffer,
  applyTidewatchSurge,
  claimWordOnTheDocksReward,
  clearRedirectedLoan,
  completeBarterPhase,
  contributeToVenture,
  grantLoan,
  nextPhase,
  pledgeBacking,
  postBarterOffer,
  purchaseIntel,
  receiveBackedCoverage,
  receiveBackingOutcome,
  receiveLoan,
  receiveRepayment,
  receiveVentureSettlement,
  refundBarterOffer,
  repayLoan,
  settleBarterTrade,
} from "@/lib/game/engine";

// Browser scoped: the onboarding guide is a "you have played this before"
// signal, not per room state, so joining a second harbor does not replay it.
const TUTORIAL_SEEN_KEY = "portmasters_tutorial_seen";

export function GameRoom({
  me,
  room,
  onLeave,
}: {
  me: PublicUser;
  room: RoomDetail;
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
    me.id,
    ctx,
    startingGoldBonus,
    room.solo,
  );

  // [HORIZON 09] The Almanac is account wide, so discoveries during play are
  // posted as they happen rather than only at the end. The pending sets
  // accumulate across state changes, which means an offer that was shown and
  // then replaced before the debounce still reaches the book. The signature
  // stops a quiet state from re posting what was already sent.
  const pendingAlmanac = useRef<{ seen: Set<string>; used: Set<string> }>({
    seen: new Set(),
    used: new Set(),
  });
  const sentAlmanac = useRef("");
  useEffect(() => {
    if (!state.loaded || state.game.phase === 0) return;
    const found = discoveriesFromGameState(state.game);
    for (const key of found.seen) pendingAlmanac.current.seen.add(key);
    for (const key of found.used) pendingAlmanac.current.used.add(key);
    const seen = [...pendingAlmanac.current.seen].sort();
    const used = [...pendingAlmanac.current.used].sort();
    if (seen.length === 0 && used.length === 0) return;
    const signature = `${seen.join("|")}::${used.join("|")}`;
    if (signature === sentAlmanac.current) return;
    const timer = setTimeout(() => {
      api
        .discoverAlmanac(seen, used)
        .then(() => {
          sentAlmanac.current = signature;
        })
        .catch(() => {
          // Retry happens on the next state change when sentAlmanac stays behind.
        });
    }, 700);
    return () => clearTimeout(timer);
  }, [state.game, state.loaded]);

  useEffect(() => {
    if (!authError) return;
    toast.error(
      locale === "zh" ? localizeServerText(authError, "zh") : authError,
    );
  }, [authError, locale]);

  useEffect(() => {
    if (!phaseSync.startError || state.game.phase === 0) return;
    toast.error(localizeServerText(phaseSync.startError, locale));
  }, [phaseSync.startError, state.game.phase, locale]);

  const onBarterPosted = useCallback(
    (offer: BarterOffer) => {
      act((g, l) =>
        postBarterOffer(
          g,
          offer.offerItem,
          offer.offerAmount,
          offer.requestItem,
          offer.requestAmount,
          l,
        ),
      );
    },
    [act],
  );
  const onBarterCanceled = useCallback(
    (offer: BarterOffer) => {
      act((g, l) =>
        refundBarterOffer(g, offer.offerItem, offer.offerAmount, l),
      );
    },
    [act],
  );
  const onBarterFulfilled = useCallback(
    (offer: BarterOffer, accepterId: string) => {
      const age = currentAgeId();
      if (accepterId === me.id) {
        act((g, l) =>
          acceptBarterOffer(
            g,
            offer.requestItem,
            offer.requestAmount,
            offer.offerItem,
            offer.offerAmount,
            l,
            age,
          ),
        );
      } else if (offer.fromUserId === me.id) {
        act((g, l) =>
          settleBarterTrade(g, offer.requestItem, offer.requestAmount, l, age),
        );
      }
    },
    [act, me.id],
  );
  const barter = useBarter(
    socket,
    room.id,
    me.id,
    onBarterFulfilled,
    onBarterPosted,
    onBarterCanceled,
  );

  // A loan involving me just resolved, on either side: as the helper
  // (debit my Gold, the request I funded is now gone) or as the borrower
  // (credit my Gold, record the debt). Mirrors onBarterFulfilled above.
  const onAidGranted = useCallback(
    (loan: GrantedLoan, role: "borrower" | "helper") => {
      if (role === "borrower") {
        act((g, l) =>
          receiveLoan(
            g,
            {
              id: loan.requestId,
              fromUserId: loan.helperId,
              fromName: loan.helperName,
              amount: loan.amount,
            },
            l,
          ),
        );
      } else {
        act((g, l) =>
          grantLoan(
            g,
            {
              id: loan.requestId,
              borrowerId: loan.borrowerId,
              borrowerName: loan.borrowerName,
              amount: loan.amount,
            },
            l,
          ),
        );
      }
    },
    [act],
  );
  // I'm the lender, being repaid: either a captain paying me back early,
  // or a forced settlement at the end of the final round (see the
  // _pendingDebtSettlements effect below), identical from this side.
  const onAidRepaid = useCallback(
    (loan: RepaidLoan) => {
      act((g, l) =>
        receiveRepayment(g, loan.debtId, loan.amount, loan.fromName, l),
      );
    },
    [act],
  );
  // [MANIFEST 07: Bequest Routing] I was the lender, but redirected this
  // specific loan before it was repaid; the Gold already went to the
  // redirect target's own client via their own onAidRepaid, this only
  // stops my client from carrying a closed debt forever.
  const onAidRedirectedClosed = useCallback(
    (closed: RedirectedLoanClosed) => {
      act((g, l) =>
        clearRedirectedLoan(g, closed.debtId, closed.redirectedToName, l),
      );
    },
    [act],
  );
  const aid = useAid(
    socket,
    room.id,
    me.id,
    onAidGranted,
    onAidRepaid,
    onAidRedirectedClosed,
  );

  // [MANIFEST 05: Backing] The server just accepted my own pledge to back
  // someone else's loan (see backing:offer in src/server/realtime.ts);
  // escrow it immediately, same as any other cross player commitment.
  const onBackingAccepted = useCallback(
    (loan: OutstandingLoan) => {
      if (loan.backedAmount)
        act((g, l) => pledgeBacking(g, loan.backedAmount!, l));
    },
    [act],
  );
  // A loan I backed just resolved, one way or another: called on (partly
  // or fully) or never needed at all. Mirrors onAidRepaid above.
  const onBackingResolved = useCallback(
    (resolved: BackingResolved) => {
      const age = currentAgeId();
      act((g, l) =>
        receiveBackingOutcome(
          g,
          resolved.refundAmount,
          resolved.calledAmount,
          l,
          age,
        ),
      );
    },
    [act],
  );
  // I'm the lender: a backer just covered part of a shortfall a borrower
  // couldn't pay directly, on top of (never instead of) whatever the
  // borrower themselves paid via onAidRepaid.
  const onBackingCovered = useCallback(
    (covered: BackingCovered) => {
      act((g, l) =>
        receiveBackedCoverage(
          g,
          covered.amount,
          covered.backerName,
          covered.borrowerName,
          l,
        ),
      );
    },
    [act],
  );
  const backing = useBacking(
    socket,
    room.id,
    me.id,
    onBackingAccepted,
    onBackingResolved,
    onBackingCovered,
  );

  // [MANIFEST 04: Convoy Ventures] The server already confirmed this
  // contribution was accepted (see venture:contribute in
  // src/server/realtime.ts); this is the one place it actually gets
  // deducted from my own Gold, at exactly the accepted amount, which can be
  // less than what I asked to give if the venture was topped up moments
  // earlier by someone else.
  const onVentureContributed = useCallback(
    (_ventureId: string, accepted: number) => {
      act((g, l) => contributeToVenture(g, accepted, l));
    },
    [act],
  );
  // Fires on every client the moment any venture in the room resolves, for
  // any of the three outcomes; only apply the Gold effect if I actually
  // contributed to this particular one.
  const onVentureSettled = useCallback(
    (
      _ventureId: string,
      outcome: VentureOutcome,
      settlements: VentureSettlement[],
    ) => {
      const mine = settlements.find((s) => s.userId === me.id);
      if (!mine) return;
      act((g, l) => receiveVentureSettlement(g, mine.amount, l, outcome));
      if (outcome === "filled") {
        toast.success(
          locale === "zh" ? "⚓ 同舟投资已筹足！" : "⚓ Convoy Venture filled!",
          {
            description:
              locale === "zh"
                ? `你的份额：+${mine.amount} 金币。`
                : `Your share: +${mine.amount} Gold.`,
          },
        );
      } else if (outcome === "failed") {
        toast(
          locale === "zh"
            ? "⚓ 同舟投资未能在期限内筹足"
            : "⚓ Convoy Venture missed its deadline",
          {
            description:
              locale === "zh"
                ? `部分本金退回：+${mine.amount} 金币。`
                : `Partial refund: +${mine.amount} Gold.`,
          },
        );
      } else {
        toast(
          locale === "zh" ? "⚓ 同舟投资已取消" : "⚓ Convoy Venture cancelled",
          {
            description:
              locale === "zh"
                ? `本港另一项同舟投资已经占用了这段航程的唯一机会。本金全部退回：+${mine.amount} 金币。`
                : `Another venture in the harbor already claimed this voyage's one chance. Full refund: +${mine.amount} Gold.`,
          },
        );
      }
    },
    [act, me.id, locale],
  );
  const convoy = useConvoy(
    socket,
    room.id,
    onVentureContributed,
    onVentureSettled,
  );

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

  // [HORIZON 01] A solo voyage has no harbor to wait for: its one captain is
  // the whole crew, so the room sets sail as soon as the state is loaded. The
  // first room:start can arrive before the socket has actually joined the
  // channel (the server drops a start from a socket it does not yet see as a
  // member, with no error), so this retries a few times, a second apart,
  // until the phase leaves the lobby. A restart bumps voyageEpoch, which arms
  // it again for the fresh run; once the voyage is under way the effect does
  // nothing.
  const soloStartEpoch = useRef<number | null>(null);
  useEffect(() => {
    if (!room.solo || !socket || !authed || !state.loaded) return;
    const g = state.game;
    if (!g.solo || g.gameOver) return;
    if (g.currentRound !== 1 || String(g.phase) !== "0") return;
    if (soloStartEpoch.current === g.voyageEpoch) return;
    soloStartEpoch.current = g.voyageEpoch;

    let cancelled = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const attempt = () => {
      if (cancelled || tries >= 8) return;
      tries += 1;
      socket.emit("room:start", { roomId: room.id });
      timer = setTimeout(attempt, 1200);
    };
    timer = setTimeout(attempt, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    room.solo,
    room.id,
    socket,
    authed,
    state.loaded,
    state.game.solo,
    state.game.gameOver,
    state.game.currentRound,
    state.game.phase,
    state.game.voyageEpoch,
  ]);

  // Fires once, the moment every captain still seated in the room has
  // reached either the endgame screen or bankruptcy (see
  // maybeConcludeVoyage in src/server/realtime/conclusion.ts): who was crowned Sea
  // Master, and everyone's final standing. Refetches my own Captain's
  // Legacy right after, since that's the one place its Renown XP,
  // level, and Sea Master crown count actually change. Cleared on
  // "room:restarted" so a fresh voyage's Endgame screen doesn't show the
  // previous one's standings while waiting on the new one to conclude.
  const [voyageResult, setVoyageResult] = useState<VoyageCompleteEvent | null>(
    null,
  );
  const [myLegacy, setMyLegacy] = useState<CaptainLegacySummary | null>(null);
  useEffect(() => {
    if (!socket) return;
    const onVoyageComplete = (data: VoyageCompleteEvent) => {
      if (data.roomId !== room.id) return;
      setVoyageResult(data);
      api
        .getLegacy()
        .then(({ legacy }) => setMyLegacy(legacy))
        .catch(() => {});
      const mine = data.standings.find((s) => s.userId === me.id);
      if (mine?.crowned) {
        toast.success(
          locale === "zh" ? "获封海上霸主！" : "Crowned Sea Master!",
          {
            description:
              locale === "zh"
                ? `本港航程中声望最高：${mine.reputation}。`
                : `Highest Reputation in the harbor this voyage: ${mine.reputation}.`,
          },
        );
      }
      if (mine?.brokersFavorUnlocked) {
        toast.success(
          locale === "zh"
            ? "🤝 牙行恩惠已解锁！"
            : "🤝 Broker's Favor unlocked!",
          {
            description:
              locale === "zh"
                ? `名望已达到 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级。从下一段航程起，牙行欠你一个人情。`
                : `Renown Level ${BROKERS_FAVOR_UNLOCK_LEVEL} reached. The Broker owes you one, starting next voyage.`,
          },
        );
      }
      for (const meritId of mine?.newMerits ?? []) {
        const merit = meritById(meritId);
        if (!merit) continue;
        toast.success(
          locale === "zh"
            ? `获得船长功绩：${tn(merit, "name", locale)}`
            : `Captain's Merit earned: ${merit.name}`,
          {
            description: tn(merit, "desc", locale),
            icon: <MeritIcon id={merit.id} className="h-4 w-4" />,
          },
        );
      }
    };
    const onRestarted = (data: { roomId: string }) => {
      if (data.roomId !== room.id) return;
      setVoyageResult(null);
    };
    socket.on("room:voyage_complete", onVoyageComplete);
    socket.on("room:restarted", onRestarted);
    return () => {
      socket.off("room:voyage_complete", onVoyageComplete);
      socket.off("room:restarted", onRestarted);
    };
  }, [socket, room.id, me.id, locale]);

  // settleOutstandingDebts (engine.ts) runs deep inside the endRound
  // mutation, with no way to call socket.emit itself, so it leaves the
  // settlements it made on this transient field for this effect to relay
  // and clear, the same way _draftChoices/_newModule signal the React
  // layer for other once per round actions.
  useEffect(() => {
    const pending = state.game._pendingDebtSettlements;
    if (!pending || pending.length === 0) return;
    for (const s of pending) aid.repay(s.lenderId, s.amount, s.debtId);
    act((g) => {
      g._pendingDebtSettlements = [];
    });
  }, [state.game._pendingDebtSettlements, aid.repay, act]);

  // [MANIFEST 02: Word on the Docks] completeOrder (engine.ts) sets this the
  // instant this captain's own running total crosses the threshold; only
  // the server actually knows whether anyone else in the room got there
  // first, so this just reports the claim and clears the flag, the same
  // relay then clear shape as _pendingDebtSettlements above.
  useEffect(() => {
    if (!state.game._pendingDocksClaim || !socket) return;
    socket.emit("docks:claim", { roomId: room.id });
    act((g) => {
      g._pendingDocksClaim = undefined;
    });
  }, [state.game._pendingDocksClaim, socket, room.id, act]);

  // The server has decided who, if anyone, won this voyage's Word on the
  // Docks race. Only the winner's own client actually credits the Gold
  // (claimWordOnTheDocksReward), since Gold is this captain's own local
  // truth; everyone else in the room just hears about it, the same split
  // every other cross player event in this file already follows.
  useEffect(() => {
    if (!socket) return;
    const onDocksWon = (data: {
      roomId: string;
      winnerId: string;
      winnerName: string;
      reward: number;
    }) => {
      if (data.roomId !== room.id) return;
      if (data.winnerId === me.id) {
        act((g, l) => claimWordOnTheDocksReward(g, l));
        toast.success(
          locale === "zh" ? "📣 码头传闻！" : "📣 Word on the Docks!",
          {
            description:
              locale === "zh"
                ? `本段航程抢先完成 ${WORD_ON_THE_DOCKS_THRESHOLD} 笔交易订单。+${data.reward} 金币。`
                : `First to complete ${WORD_ON_THE_DOCKS_THRESHOLD} trade orders this voyage. +${data.reward} Gold.`,
          },
        );
      } else {
        toast(locale === "zh" ? "📣 码头传闻" : "📣 Word on the Docks", {
          description:
            locale === "zh"
              ? `${data.winnerName} 本段航程抢先完成 ${WORD_ON_THE_DOCKS_THRESHOLD} 笔交易订单。`
              : `${data.winnerName} was first to complete ${WORD_ON_THE_DOCKS_THRESHOLD} trade orders this voyage.`,
        });
      }
    };
    socket.on("docks:won", onDocksWon);
    return () => {
      socket.off("docks:won", onDocksWon);
    };
  }, [socket, room.id, me.id, act, locale]);

  // [MANIFEST 03: Tidewatch Alerts] The server has decided the room's
  // combined Reputation cleared the threshold (see the game:status handler
  // in src/server/realtime.ts). Unlike Word on the Docks there is no winner
  // here, every captain in the room applies the same flip and sees the same
  // toast; the room:system chat message is the room wide announcement,
  // this toast is just each captain's own client noticing the same thing.
  useEffect(() => {
    if (!socket) return;
    const onSurge = (data: { roomId: string }) => {
      if (data.roomId !== room.id) return;
      act((g, l) => applyTidewatchSurge(g, l));
      toast(locale === "zh" ? "🌊 潮讯" : "🌊 Tidewatch Alert", {
        description:
          locale === "zh"
            ? "港口注意到来往繁忙的船队。本段航程余下的日子里，港口采购板会多出一批货物。"
            : "The harbor takes notice of a bustling crew. One more cargo lot joins the Port Purchase board for the rest of this voyage.",
      });
    };
    socket.on("tidewatch:surge", onSurge);
    return () => {
      socket.off("tidewatch:surge", onSurge);
    };
  }, [socket, room.id, act, locale]);

  const handleRepayLoan = useCallback(
    (debtId: string) => {
      const debt = state.game.debts.find((d) => d.id === debtId);
      if (!debt) return;
      act((g, l) => repayLoan(g, debtId, l));
      aid.repay(debt.counterpartyId, debt.amount, debtId);
    },
    [act, aid.repay, state.game.debts],
  );

  const notifications = useNotificationCenter();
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
  const playerDetail = usePlayerDetail(socket, room.id, myDetail);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);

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

  // DM state
  const [dmTarget, setDmTarget] = useState<PublicUser | null>(null);
  const [dmHistory, setDmHistory] = useState<ChatMessage[]>([]);
  const [chatTab, setChatTab] = useState<"room" | "dm">("room");

  const openDm = useCallback(
    async (user: PublicUser) => {
      if (user.id === me.id) return;
      setDmTarget(user);
      try {
        const { messages } = await api.getDmHistory(user.id);
        setDmHistory(messages);
      } catch {
        setDmHistory([]);
      }
    },
    [me.id],
  );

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
        toast.error(
          locale === "zh"
            ? "未能载入港口聊天与船员详情。"
            : "Could not refresh harbor roster and chat history.",
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [room.id, locale]);

  // Show an event notification bubble for each batch of new ledger entries.
  useEffect(() => {
    if (!state.loaded) return;
    // Blank lines and round headings are left out, judged on the English.
    const lines = state.newLines
      .map((l) => (typeof l === "string" ? l.trim() : l))
      .filter((l) => {
        const text = renderLog(l, "en").trim();
        return text && !/^=+$/.test(text) && !/===\s.*===$/.test(text);
      });
    if (lines.length === 0) return;
    notifications.push({
      icon: "📜",
      title: "Captain's Ledger",
      lines,
      kind: "ledger",
    });
  }, [state.newLines, state.loaded, notifications.push]);

  // Surface room and DM messages as event notifications when received.
  useEffect(() => {
    if (!socket) return;
    const onRoomMsg = (data: { roomId: string; message: ChatMessage }) => {
      if (data.roomId !== room.id || data.message.sender.id === me.id) return;
      notifications.push({
        icon: "⚓",
        title: `${data.message.sender.displayName} · Harbor`,
        lines: [data.message.content],
        kind: "chat",
        onActivate: () => setChatTab("room"),
      });
    };
    const onDm = (message: ChatMessage) => {
      if (message.sender.id === me.id) return;
      notifications.push({
        icon: "✉️",
        title: `${message.sender.displayName} · Direct`,
        lines: [message.content],
        kind: "chat",
        onActivate: () => {
          setChatTab("dm");
          void openDm(message.sender);
        },
      });
    };
    socket.on("chat:room", onRoomMsg);
    socket.on("chat:dm", onDm);
    return () => {
      socket.off("chat:room", onRoomMsg);
      socket.off("chat:dm", onDm);
    };
  }, [socket, room.id, me.id, notifications.push, openDm]);

  // Show the onboarding tutorial once on phase 0 until dismissed.
  const autoTutorialFired = useRef(false);
  useEffect(() => {
    if (autoTutorialFired.current) return;
    const seen =
      typeof window !== "undefined"
        ? localStorage.getItem(TUTORIAL_SEEN_KEY)
        : null;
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
    if (!open && typeof window !== "undefined") {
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
      toast.success(locale === "zh" ? "进度已保存" : "Progress saved", {
        description:
          locale === "zh"
            ? "你的航程已记录在服务器上。"
            : "Your voyage is recorded on the server.",
      });
    } catch {
      toast.error(locale === "zh" ? "保存失败" : "Save failed", {
        description:
          locale === "zh"
            ? "无法联络港务官。"
            : "Could not reach the harbor master.",
      });
    }
  }, [room.id, state.game, locale]);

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
    phaseSync.markReady((g, l) => nextPhase(g, ctx, l));
  }, [canAdvancePhase, state.game.phase, phaseSync, barter, ctx]);

  const handleSetSail = useCallback(() => {
    phaseSync.startGame();
  }, [phaseSync]);

  const handleRestart = useCallback(() => {
    if (!isHost) {
      toast.error(
        locale === "zh"
          ? "只有房主可以重新开始航程"
          : "Only the host can restart the voyage",
      );
      return;
    }
    // [HORIZON 10] The server refuses to restart a Daily Voyage. Catch it here
    // too, so the shortcut and every restart entry point answer immediately
    // instead of opening a confirm that can only fail.
    if (room.dailyKey) {
      toast(
        locale === "zh"
          ? "每日航程仅有一次机会"
          : "A Daily Voyage is one attempt",
        {
          description:
            locale === "zh"
              ? "可从港口大厅继续，但无法重新开始。新的航程会在世界标准时间零点到来。"
              : "It can be resumed from the Lobby, but not restarted. A new voyage comes at the next UTC day.",
        },
      );
      return;
    }
    setRestartConfirmOpen(true);
  }, [isHost, room.dailyKey, locale]);

  const confirmRestart = useCallback(() => {
    phaseSync.restartVoyage();
  }, [phaseSync]);

  // Keyboard shortcuts (preserved from original).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (e.ctrlKey && e.key === "s") {
        e.preventDefault();
        handleSave();
      } else if (e.ctrlKey && e.key === "n") {
        e.preventDefault();
        handleNext();
      } else if (e.ctrlKey && e.key === "r") {
        e.preventDefault();
        handleRestart();
      } else if (e.key === "F1") {
        e.preventDefault();
        setGuideOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSave, handleNext, handleRestart]);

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

  // Renown (Captain's Legacy) is server side, account wide data, unlike
  // the rest of the detail popup (cargo, workers, log), which is relayed
  // peer to peer and only available while that captain's own client is
  // connected and responsive. Fetched fresh on every click rather than
  // cached indefinitely, same as playerDetail.requestDetail below, so a
  // captain who just finished another voyage elsewhere shows their
  // current standing.
  const [otherLegacy, setOtherLegacy] = useState<
    Record<string, CaptainLegacySummary>
  >({});
  // [MANIFEST 11: Captain's Rival] Fetched only when a captain opens another
  // member's card while both are seated in this harbor, and only rendered
  // when the pair has finished at least one voyage together.
  const [otherRival, setOtherRival] = useState<
    Record<string, RivalStanding | null>
  >({});
  const handleSelectPlayer = useCallback(
    (userId: string) => {
      setSelectedPlayerId(userId);
      playerDetail.requestDetail(userId);
      api
        .getLegacyFor(userId)
        .then(({ legacy }) =>
          setOtherLegacy((prev) => ({ ...prev, [userId]: legacy })),
        )
        .catch(() => {});
      if (userId !== me.id) {
        api
          .getRival(room.id, userId)
          .then(({ rival }) =>
            setOtherRival((prev) => ({ ...prev, [userId]: rival })),
          )
          .catch(() => {});
      }
    },
    [playerDetail, room.id, me.id],
  );

  function copyCode() {
    navigator.clipboard?.writeText(room.code).then(
      () =>
        toast.success(
          locale === "zh" ? "港口代码已复制" : "Harbor code copied",
          { description: room.code },
        ),
      () => {},
    );
  }

  const onlineInLobby = onlineUsers.filter((u) => u.id !== me.id && !u.roomId);

  if (!state.loaded) {
    return (
      <div className="pm-canvas flex min-h-[100dvh] items-center justify-center px-4">
        {loadError ? (
          <div className="flex max-w-sm flex-col items-center gap-3 text-center">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {locale === "zh"
                ? "航程记录没能取回。请检查网络，然后再试一次。"
                : "Your voyage record could not be fetched. Check your connection and try again."}
            </p>
            <Button onClick={retry} className="rounded-xl px-6">
              {locale === "zh" ? "再试一次" : "Try again"}
            </Button>
            <button
              type="button"
              onClick={onLeave}
              className="text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {locale === "zh" ? "返回大厅" : "Back to the lobby"}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Ship className="h-5 w-5 animate-pulse text-teal-500" />{" "}
            {locale === "zh" ? "正在起锚…" : "Weighing anchor…"}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pm-canvas pm-game flex h-[100dvh] min-h-0 w-full flex-col overflow-hidden">
      {/* Top bar */}
      <header className="relative z-30 shrink-0 px-2.5 pt-2.5 sm:px-5 lg:static [@media(max-height:520px)]:pt-1.5">
        <div className="pm-paper mx-auto flex min-h-[58px] w-full max-w-[1600px] flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2 sm:px-4 [@media(max-height:520px)]:min-h-[46px] [@media(max-height:520px)]:py-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <HarborCrest className="h-9 w-9" />
            <div className="min-w-0">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                <h1 className="pm-serif min-w-0 text-[14px] leading-tight font-semibold tracking-tight pm-wrap sm:text-[15px]">
                  {localizeServerText(normalizeRoomName(room.name), locale)}
                </h1>
                <Pill tone="sea" className="shrink-0">
                  <Users className="h-3 w-3" /> {members.length}
                </Pill>
                {/* [HORIZON 01] Says at a glance which kind of voyage this is;
                    a solo room is always a Horizon Voyage. */}
                {room.mode === "horizon" && (
                  <Pill tone="amber" className="shrink-0">
                    <Compass className="h-3 w-3" />{" "}
                    {room.solo ? t("solo_horizon") : t("horizon_voyage")}
                  </Pill>
                )}
              </div>
              <button
                onClick={copyCode}
                title={t("copy_harbor_code")}
                className="pm-pressable flex items-center gap-1 text-[10.5px] text-muted-foreground hover:text-foreground"
              >
                <span className="font-mono tracking-widest">{room.code}</span>
                <Copy className="h-3 w-3" />
              </button>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
            <Pill tone="emerald" className="hidden sm:inline-flex">
              <OnlineDot online={connected && authed} size={8} />{" "}
              {connected && authed ? t("live") : t("linking")}
            </Pill>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "h-8 w-8 rounded-lg",
                colorblindSafe && "text-primary",
              )}
              onClick={() => setColorblindSafe(!colorblindSafe)}
              title={colorblindSafe ? t("colorblind_on") : t("colorblind_off")}
              aria-label={
                colorblindSafe ? t("colorblind_on") : t("colorblind_off")
              }
            >
              <Palette className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="relative h-8 w-8 rounded-lg"
              onClick={() => {
                setNotificationsOpen((v) => !v);
                notifications.markAllRead();
              }}
              title={locale === "zh" ? "通知" : "Notifications"}
              aria-label={locale === "zh" ? "通知" : "Notifications"}
            >
              <Bell className="h-4 w-4" />
              {notifications.unreadCount > 0 && (
                <Pill
                  tone="rose"
                  className="absolute -top-1 -right-1 h-4 min-w-[16px] justify-center !px-1 !py-0 text-[10px]"
                >
                  {notifications.unreadCount > 9
                    ? "9+"
                    : notifications.unreadCount}
                </Pill>
              )}
            </Button>
            <div className="flex min-w-0 items-center gap-1.5 border-l border-foreground/10 pl-1.5">
              <LocaleToggle />
              <Avatar hue={me.avatarHue} name={me.displayName} size={28} ring />
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-lg px-2"
                onClick={handleLeave}
                aria-label={t("leave")}
              >
                <DoorOpen className="h-4 w-4" />
                <span className="hidden sm:inline">{t("leave")}</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main layout */}
      <main className="mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col gap-2.5 px-2.5 pt-2.5 pb-3 sm:px-5 [@media(max-height:520px)]:gap-1.5 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-1.5">
        {/* [MANIFEST 18: Fleet Ticker] Full width on every screen size, so
            the whole harbor's headline numbers are visible whichever tab is
            open; on a narrow screen the roster sits on the Crew tab, out of
            sight while the Voyage tab is open. It always renders, even for a
            lone captain, so a second arrival never shoves the entire
            workspace downward. */}
        <div className="flex shrink-0 flex-wrap items-stretch gap-1.5">
          {state.loaded &&
            state.game.mode === "horizon" &&
            !state.game.solo && (
              <HouseRallyBanner
                className="min-w-0 flex-1 basis-[22rem]"
                memberIds={members.map((m) => m.id)}
                myUserId={me.id}
                myOrigin={state.game.origin ?? null}
                statuses={roster.statuses}
              />
            )}
          <AgeBanner className="min-w-0 flex-1 basis-[22rem]" />
        </div>
        {/* [FLEET 12] The Fleet dock shares the Fleet Ticker's row, so a
            fleet voyage keeps the same play area as every other harbor.
            FleetLayer renders nothing outside a fleet harbor, and the
            ticker then fills the row exactly as before. */}
        <div className="flex shrink-0 flex-wrap items-stretch gap-1.5">
          <div className="min-w-[min(100%,16rem)] flex-1">
            <FleetTicker
              socket={socket}
              roomId={room.id}
              me={me}
              initialMembers={members}
              solo={room.solo}
              roster={roster}
            />
          </div>
          <FleetLayer
            socket={socket}
            room={room}
            isHost={isHost}
            memberCount={members.length}
            game={state.game}
            act={act}
            locale={locale}
            myUserId={me.id}
          />
        </div>

        {/* One workspace, two shapes. On a laptop or iPad every rail is in
            view at once. On a narrow screen the same four panels become a
            four part switch, so a captain never scrolls past the roster and
            the chat to reach the phase they are playing. forceMount keeps
            every panel alive while it is out of view, so chat history and
            roster listeners are never torn down by a tab switch. */}
        <Tabs
          defaultValue="voyage"
          className="pm-fit pm-game-tabs flex min-h-0 flex-1 flex-col gap-2.5 lg:grid lg:grid-cols-[clamp(232px,21vw,292px)_minmax(0,1fr)_clamp(272px,24vw,348px)] lg:grid-rows-[minmax(206px,34%)_minmax(0,1fr)] lg:gap-3 lg:overflow-hidden [@media(max-height:520px)]:gap-1.5"
        >
          <TabsList className="pm-game-tabbar grid h-10 w-full shrink-0 grid-cols-4 lg:hidden [@media(max-height:520px)]:h-8">
            <TabsTrigger value="voyage" className="px-1 text-[11px]">
              <Compass className="h-3.5 w-3.5" />{" "}
              {locale === "zh" ? "航程" : "Voyage"}
            </TabsTrigger>
            <TabsTrigger value="ship" className="px-1 text-[11px]">
              <Ship className="h-3.5 w-3.5" />{" "}
              {locale === "zh" ? "船只" : "Ship"}
            </TabsTrigger>
            <TabsTrigger value="crew" className="px-1 text-[11px]">
              <Users className="h-3.5 w-3.5" />{" "}
              {locale === "zh" ? "船员" : "Crew"}
            </TabsTrigger>
            <TabsTrigger value="chat" className="px-1 text-[11px]">
              <MessageCircle className="h-3.5 w-3.5" />{" "}
              {locale === "zh" ? "聊天" : "Chat"}
            </TabsTrigger>
          </TabsList>

          {/* Center: phase + controls. The phase stage owns the height and
              scrolls internally on desktop; the command bar and shortcut
              hint stay put below it. */}
          <TabsContent
            value="voyage"
            forceMount
            className="pm-game-voyage flex min-h-0 min-w-0 flex-1 flex-col data-[state=inactive]:hidden lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block! lg:h-full"
          >
            <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-2.5">
              <div className="pm-game-stage min-h-0 flex-1">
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
                  colorFor={colorFor}
                />
              </div>
              <div className="pm-game-controls shrink-0 space-y-2">
                <GameControlPanel
                  game={state.game}
                  saving={state.saving}
                  lastSavedAt={state.lastSavedAt}
                  isHost={isHost}
                  onSetSail={handleSetSail}
                  onNextPhase={handleNext}
                  onGuide={() => setGuideOpen(true)}
                  onSave={handleSave}
                  onRestart={handleRestart}
                  canRestart={!room.dailyKey}
                  waiting={phaseSync.waiting}
                  readyCount={phaseSync.readyCount}
                  requiredCount={phaseSync.requiredCount}
                  onCancelReady={phaseSync.cancelReady}
                />
                <div className="hidden flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[10px] text-muted-foreground/70 md:flex [@media(max-height:520px)]:hidden!">
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded bg-foreground/[0.06] px-1.5 py-0.5">
                      Ctrl+S
                    </kbd>{" "}
                    {locale === "zh" ? "保存" : "Save"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded bg-foreground/[0.06] px-1.5 py-0.5">
                      Ctrl+N
                    </kbd>{" "}
                    {locale === "zh" ? "下一阶段" : "Next Phase"}
                  </span>
                  {/* Only offered to the captain who can actually use it:
                      the host, on a voyage that allows a restart. */}
                  {isHost && !room.dailyKey && (
                    <span className="inline-flex items-center gap-1">
                      <kbd className="rounded bg-foreground/[0.06] px-1.5 py-0.5">
                        Ctrl+R
                      </kbd>{" "}
                      {locale === "zh" ? "重新开始" : "Restart"}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded bg-foreground/[0.06] px-1.5 py-0.5">
                      F1
                    </kbd>{" "}
                    {locale === "zh" ? "指南" : "Guide"}
                  </span>
                </div>
              </div>
            </section>
          </TabsContent>

          {/* Left: the captain's own rail. On desktop it is exactly the
              height of the workspace and GameStatusPanel scrolls its own
              contents, so a growing hold, loan list, or ledger can never
              push the page or move the center column. On smaller screens it
              is a whole workspace of its own. */}
          <TabsContent
            value="ship"
            forceMount
            className="pm-game-side flex min-h-0 min-w-0 flex-1 flex-col data-[state=inactive]:hidden lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block! lg:h-full"
          >
            <div className="pm-paper h-full min-w-0 overflow-hidden rounded-2xl p-2.5">
              <GameStatusPanel
                game={state.game}
                logs={state.logs}
                onRepayLoan={handleRepayLoan}
                convoy={convoy}
                myUserId={me.id}
                colorFor={colorFor}
              />
            </div>
          </TabsContent>

          {/* Right: roster + chat. Both are fixed shares of the rail on
              desktop, so scrolling a long roster or a long conversation
              never moves the other panel or the page. */}
          <TabsContent
            value="crew"
            forceMount
            className="pm-game-side flex min-h-0 min-w-0 flex-1 flex-col data-[state=inactive]:hidden lg:col-start-3 lg:row-start-1 lg:block! lg:h-full"
          >
            <div className="h-full min-h-0">
              <MembersPanel
                socket={socket}
                roomId={room.id}
                me={me}
                initialMembers={members}
                hostId={hostId}
                onSelectPlayer={handleSelectPlayer}
                roster={roster}
              />
            </div>
          </TabsContent>

          <TabsContent
            value="chat"
            forceMount
            className="pm-game-side flex min-h-0 min-w-0 flex-1 flex-col data-[state=inactive]:hidden lg:col-start-3 lg:row-start-2 lg:block! lg:h-full"
          >
            <div className="pm-paper flex h-full min-h-0 flex-col overflow-hidden rounded-2xl">
              <Tabs
                value={chatTab}
                onValueChange={(v) => setChatTab(v as "room" | "dm")}
                className="flex h-full min-h-0 flex-col"
              >
                <TabsList className="m-2 mb-0 grid grid-cols-2">
                  <TabsTrigger value="room">
                    <MessageCircle className="mr-1.5 h-3.5 w-3.5" />{" "}
                    {locale === "zh" ? "港口" : "Harbor"}
                  </TabsTrigger>
                  <TabsTrigger value="dm">
                    <MessageCircle className="mr-1.5 h-3.5 w-3.5" />{" "}
                    {locale === "zh" ? "私信" : "Direct"}
                  </TabsTrigger>
                </TabsList>
                <TabsContent
                  value="room"
                  className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
                >
                  <ChatPanel
                    socket={socket}
                    me={me}
                    mode="room"
                    roomId={room.id}
                    initialMessages={roomMessages}
                    disabled={amIMuted}
                    className="flex-1"
                  />
                </TabsContent>
                <TabsContent
                  value="dm"
                  className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
                >
                  <DmTab
                    socket={socket}
                    me={me}
                    target={dmTarget}
                    history={dmHistory}
                    candidates={[
                      ...members.map((m) => ({ ...m, roomId: room.id })),
                      ...onlineInLobby,
                    ]}
                    onPick={openDm}
                    onClear={() => setDmTarget(null)}
                  />
                </TabsContent>
              </Tabs>
            </div>
          </TabsContent>
        </Tabs>
      </main>

      <TextModal
        open={guideOpen}
        onOpenChange={setGuideOpen}
        title={locale === "zh" ? "航海指南" : "Navigation Guide"}
        icon={<BookOpen className="h-5 w-5 text-teal-600 dark:text-teal-400" />}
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
        icon={
          <Lightbulb className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        }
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
      <NotificationCenter
        current={notifications.current}
        dismiss={notifications.dismissCurrent}
      />
      <PlayerDetailModal
        open={selectedPlayerId !== null}
        onOpenChange={(v) => {
          if (!v) setSelectedPlayerId(null);
        }}
        player={
          selectedPlayerId
            ? (members.find((m) => m.id === selectedPlayerId) ?? null)
            : null
        }
        isMe={selectedPlayerId === me.id}
        difficulty={state.game.difficulty}
        mode={state.game.mode}
        colorFor={colorFor}
        detail={
          selectedPlayerId ? playerDetail.detail[selectedPlayerId] : undefined
        }
        loading={
          selectedPlayerId
            ? Boolean(playerDetail.loading[selectedPlayerId])
            : false
        }
        legacy={selectedPlayerId ? otherLegacy[selectedPlayerId] : undefined}
        rival={selectedPlayerId ? otherRival[selectedPlayerId] : undefined}
      />

      {/* Floating help when bankrupt / endgame */}
      {(state.game.phase === "bankruptcy" ||
        state.game.phase === "endgame") && (
        <motion.button
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          onClick={() => setTipsOpen(true)}
          className="fixed bottom-24 right-5 pm-grad-amber text-white rounded-full h-12 w-12 flex items-center justify-center shadow-lg z-40"
          title={locale === "zh" ? "交易策略建议" : "Trade Strategy Advice"}
        >
          <LifeBuoy className="h-5 w-5" />
        </motion.button>
      )}
    </div>
  );
}

function DmTab({
  socket,
  me,
  target,
  history,
  candidates,
  onPick,
  onClear,
}: {
  socket: Socket | null;
  me: PublicUser;
  target: PublicUser | null;
  history: ChatMessage[];
  candidates: Array<PublicUser & { roomId?: string | null }>;
  onPick: (u: PublicUser) => void;
  onClear: () => void;
}) {
  // Deduplicate candidates by id, exclude self.
  const { locale } = useLocale();
  const seen = new Map<string, PublicUser & { roomId?: string | null }>();
  for (const c of candidates)
    if (c.id !== me.id && !seen.has(c.id)) seen.set(c.id, c);
  const list = Array.from(seen.values());

  if (target) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b border-black/5 px-3 py-2 dark:border-white/10">
          <Avatar hue={target.avatarHue} name={target.displayName} size={24} />
          <span className="truncate text-xs font-medium">
            {target.displayName}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-7 px-2 text-[11px]"
            onClick={onClear}
          >
            {locale === "zh" ? "更换" : "Switch"}
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <ChatPanel
            socket={socket}
            me={me}
            mode="dm"
            other={target}
            initialMessages={history}
            className="flex-1"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-black/5 px-3 py-2 text-[11px] text-muted-foreground dark:border-white/10">
        {locale === "zh"
          ? "选择一位船长私下交谈"
          : "Pick a captain to message privately"}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1 p-2">
          {list.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted-foreground">
              {locale === "zh"
                ? "此刻没有其他船长可选。他们上线后会出现在这里。"
                : "No other captains available right now. They'll appear here once they're online."}
            </p>
          ) : (
            list.map((u) => (
              <button
                key={u.id}
                onClick={() => onPick(u)}
                className="pm-pressable flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Avatar hue={u.avatarHue} name={u.displayName} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">
                    {u.displayName}
                  </div>
                  <div className="truncate text-[10px] text-muted-foreground">
                    @{u.username}
                  </div>
                </div>
                <MessageCircle className="h-4 w-4 text-muted-foreground/60" />
              </button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

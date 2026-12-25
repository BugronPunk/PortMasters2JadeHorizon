"use client";

// =====================================================================
// [FLEET 03] The client's view of the fleet: whether Fleet is switched on,
// whether this harbor is chartered, the shared fleet state, and the Fleet
// log of events received this session. Talks only to the Fleet socket
// events (src/server/realtime/fleet.ts) and asks nothing of a harbor that
// cannot sail as a fleet, so an ordinary harbor never sends a Fleet event.
// =====================================================================
import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import {
  normalizeFleetEnsign,
  normalizeFleetRoleMap,
  normalizeFleetState,
  rememberFleetFormation,
  rememberFleetVerdicts,
  type FleetEvent,
  type FleetRoleId,
  type FleetRoleMap,
  type FleetState,
  type FleetTalentId,
  type FleetTidingOptionId,
} from "@/lib/game/fleet";

// One request per page load: the switch only changes with a server restart.
let enabledRequest: Promise<boolean> | null = null;
function fetchFleetEnabled(): Promise<boolean> {
  enabledRequest ??= fetch("/api/fleet", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : { enabled: false }))
    .then((body: { enabled?: unknown }) => body.enabled === true)
    .catch(() => false);
  return enabledRequest;
}

// Whether this harbor could sail as a fleet: the server's switch, asked only
// where the answer matters. False until it is known.
export function useFleetEnabled(eligible: boolean): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!eligible) return;
    let alive = true;
    void fetchFleetEnabled().then((on) => {
      if (alive) setEnabled(on);
    });
    return () => {
      alive = false;
    };
  }, [eligible]);
  return eligible && enabled;
}

const FEED_LIMIT = 50;

type FleetView = {
  enabled: boolean;
  chartered: boolean;
  state: FleetState | null;
  // [FLEET 04] What the fleet owes at this leg's Assessment, as the server
  // reckons it from every captain's own share; null when unknown or over.
  due: number | null;
  // Newest first.
  feed: FleetEvent[];
  error: string | null;
  charter: () => void;
  deposit: (amount: number, purse: number) => void;
  // [FLEET 04b] Reports this captain's own shortfall for the round's bills.
  reportBills: (round: number, epoch: number, shortfall: number) => void;
  // [FLEET 05] Reports this captain's course for the round while on the Sea
  // Chart, so the server can settle the fleet's Formation at Set Sail.
  reportCourse: (round: number, epoch: number, port: string) => void;
  // [FLEET 06] The roles claimed before the voyage, by user id, and the two
  // actions that change them: claim or release a role, and give this leg's
  // Fleet Order (Open the Stores names the captain whose wages it pays).
  roles: FleetRoleMap;
  claimRole: (role: FleetRoleId | null) => void;
  giveOrder: (target?: string) => void;
  // [FLEET 11] The Ensign set for the voyage (0 for none), the highest one
  // the host's record has opened on this tier, and the host's one action.
  ensign: number;
  ensignsUnlocked: number;
  setEnsign: (ensign: number) => void;
  // [FLEET 07] The Red Sails: the Warship's hunt, a bounty any captain may
  // pay, and the Warship's report of the escort it hired this round.
  hunt: () => void;
  bounty: () => void;
  reportEscort: (round: number, port: string) => void;
  // [FLEET 08] Delivers goods to a Grand Commission during the Trade
  // Transaction. The delivering client takes them from its own hold when the
  // server confirms with fleet:delivered.
  deliver: (commissionId: string, item: string, units: number) => void;
  // [FLEET 09] Votes for a Talent at the Fleet Council, while the room is
  // on the Sea Chart of a leg's opening round.
  vote: (talent: FleetTalentId) => void;
  // [FLEET 10] Answers this leg's Fleet Tiding, claims the volunteer's
  // place, and delivers goods to the Imperial Audience's Levy. The Levy's
  // goods leave the captain's own hold when fleet:levied arrives.
  voteTiding: (option: FleetTidingOptionId) => void;
  volunteerTiding: () => void;
  deliverLevy: (item: string, units: number) => void;
  // [FLEET 04b] Where the room's synchronized checkpoint stands, from the
  // ready updates every captain already receives; null until one arrives.
  checkpoint: { round: number; phase: string } | null;
  clearError: () => void;
};

export function useFleet(
  socket: Socket | null,
  roomId: string,
  eligible: boolean,
  started: boolean,
  round: number,
  onDeposited: (amount: number) => void,
  onDelivered: (item: string, units: number) => void,
): FleetView {
  const enabled = useFleetEnabled(eligible);
  const [chartered, setChartered] = useState(false);
  const [state, setState] = useState<FleetState | null>(null);
  const [roles, setRoles] = useState<FleetRoleMap>({});
  const [ensign, setEnsignState] = useState(0);
  const [ensignsUnlocked, setEnsignsUnlocked] = useState(0);
  const [due, setDue] = useState<number | null>(null);
  const [checkpoint, setCheckpoint] = useState<{
    round: number;
    phase: string;
  } | null>(null);
  const [feed, setFeed] = useState<FleetEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const onDepositedRef = useRef(onDeposited);
  useEffect(() => {
    onDepositedRef.current = onDeposited;
  }, [onDeposited]);
  const onDeliveredRef = useRef(onDelivered);
  useEffect(() => {
    onDeliveredRef.current = onDelivered;
  }, [onDelivered]);

  // Subscribes once Fleet is on for an eligible harbor, and asks again when
  // the voyage starts, which is when the server creates the fleet state.
  useEffect(() => {
    if (!socket || !enabled || !eligible) return;
    const onState = (data: {
      roomId: string;
      chartered?: boolean;
      state?: unknown;
      events?: FleetEvent[];
      due?: unknown;
      roles?: unknown;
      ensign?: unknown;
      ensignsUnlocked?: unknown;
    }) => {
      if (data.roomId !== roomId) return;
      setChartered(data.chartered === true);
      const next = normalizeFleetState(data.state);
      setState(next);
      setDue(typeof data.due === "number" ? data.due : null);
      // [FLEET 06] The claims before the voyage, and the roster once it has
      // begun; a reply that carries neither leaves the last known map.
      if (data.roles !== undefined) setRoles(normalizeFleetRoleMap(data.roles));
      // [FLEET 11] The voyage's Ensign and, before the voyage, the highest
      // one the host may set. A reply that carries neither leaves the last
      // known pair alone.
      if (typeof data.ensign === "number")
        setEnsignState(normalizeFleetEnsign(data.ensign));
      if (typeof data.ensignsUnlocked === "number")
        setEnsignsUnlocked(normalizeFleetEnsign(data.ensignsUnlocked));
      // [FLEET 04] So a captain who missed a verdict's phase advance can
      // still apply it when they catch up (see usePhaseSync).
      rememberFleetVerdicts(roomId, next?.settled ?? []);
      // [FLEET 05] Same for the round's Formation: a captain who missed the
      // advance out of the Sea Chart still sets it when they catch up.
      rememberFleetFormation(roomId, next?.formation ?? null);
      // [FLEET 12] The stored log is the Fleet log, so it survives a reload.
      // Events that arrive without a fleet state (a roster reply) still join
      // the live feed as before.
      const events = Array.isArray(data.events) ? data.events : [];
      if (next) setFeed([...next.log].reverse());
      else if (events.length)
        setFeed((prev) =>
          [...events].reverse().concat(prev).slice(0, FEED_LIMIT),
        );
    };
    const onError = (data: { roomId: string; code?: string }) => {
      if (data.roomId === roomId) setError(data.code ?? "unknown");
    };
    const onDepositedEvent = (data: { roomId: string; amount?: number }) => {
      if (data.roomId === roomId && typeof data.amount === "number")
        onDepositedRef.current(data.amount);
    };
    // [FLEET 08, 10] The server has recorded this captain's commission or
    // Levy delivery, so the goods leave their own hold now.
    const onGoodsLeftEvent = (data: {
      roomId: string;
      item?: unknown;
      units?: unknown;
    }) => {
      if (
        data.roomId === roomId &&
        typeof data.item === "string" &&
        typeof data.units === "number" &&
        Number.isInteger(data.units) &&
        data.units > 0
      )
        onDeliveredRef.current(data.item, data.units);
    };
    // Asked on every reconnect too, so a dropped captain catches up.
    const request = () => socket.emit("fleet:state", { roomId });
    socket.on("fleet:state", onState);
    socket.on("fleet:error", onError);
    socket.on("fleet:deposited", onDepositedEvent);
    socket.on("fleet:delivered", onGoodsLeftEvent);
    socket.on("fleet:levied", onGoodsLeftEvent);
    socket.on("connect", request);
    const onReadyUpdate = (data: {
      roomId: string;
      round?: unknown;
      phase?: unknown;
    }) => {
      if (data.roomId !== roomId || typeof data.round !== "number") return;
      setCheckpoint({ round: data.round, phase: String(data.phase) });
    };
    socket.on("phase:ready_update", onReadyUpdate);
    request();
    return () => {
      socket.off("fleet:state", onState);
      socket.off("fleet:error", onError);
      socket.off("fleet:deposited", onDepositedEvent);
      socket.off("fleet:delivered", onGoodsLeftEvent);
      socket.off("fleet:levied", onGoodsLeftEvent);
      socket.off("connect", request);
      socket.off("phase:ready_update", onReadyUpdate);
    };
    // Asked again each round, once the captains' saves have caught up with
    // the last verdict, so the bar's figure is the new leg's.
  }, [socket, enabled, eligible, roomId, started, round]);

  const charter = useCallback(() => {
    if (!socket) return;
    setError(null);
    socket.emit("fleet:charter", { roomId });
  }, [socket, roomId]);

  const deposit = useCallback(
    (amount: number, purse: number) => {
      if (!socket) return;
      setError(null);
      socket.emit("fleet:deposit", { roomId, amount, purse });
    },
    [socket, roomId],
  );

  const reportBills = useCallback(
    (round: number, epoch: number, shortfall: number) => {
      if (!socket) return;
      socket.emit("fleet:bills", { roomId, round, epoch, shortfall });
    },
    [socket, roomId],
  );

  const reportCourse = useCallback(
    (round: number, epoch: number, port: string) => {
      if (!socket) return;
      socket.emit("fleet:courses", { roomId, round, epoch, port });
    },
    [socket, roomId],
  );

  const claimRole = useCallback(
    (role: FleetRoleId | null) => {
      if (!socket) return;
      setError(null);
      socket.emit("fleet:role", { roomId, role });
    },
    [socket, roomId],
  );

  const giveOrder = useCallback(
    (target?: string) => {
      if (!socket) return;
      setError(null);
      socket.emit("fleet:order", { roomId, ...(target ? { target } : {}) });
    },
    [socket, roomId],
  );

  const setEnsign = useCallback(
    (value: number) => {
      if (!socket) return;
      setError(null);
      socket.emit("fleet:ensign", { roomId, ensign: value });
    },
    [socket, roomId],
  );

  const hunt = useCallback(() => {
    if (!socket) return;
    setError(null);
    socket.emit("fleet:hunt", { roomId });
  }, [socket, roomId]);

  const bounty = useCallback(() => {
    if (!socket) return;
    setError(null);
    socket.emit("fleet:bounty", { roomId });
  }, [socket, roomId]);

  const reportEscort = useCallback(
    (round: number, port: string) => {
      if (!socket) return;
      socket.emit("fleet:escort", { roomId, round, port });
    },
    [socket, roomId],
  );

  const deliver = useCallback(
    (commissionId: string, item: string, units: number) => {
      if (!socket) return;
      setError(null);
      socket.emit("fleet:deliver", { roomId, commissionId, item, units });
    },
    [socket, roomId],
  );

  const vote = useCallback(
    (talent: FleetTalentId) => {
      if (!socket) return;
      setError(null);
      socket.emit("fleet:vote", { roomId, talent });
    },
    [socket, roomId],
  );

  const voteTiding = useCallback(
    (option: FleetTidingOptionId) => {
      if (!socket) return;
      setError(null);
      socket.emit("fleet:tiding", { roomId, option });
    },
    [socket, roomId],
  );

  const volunteerTiding = useCallback(() => {
    if (!socket) return;
    setError(null);
    socket.emit("fleet:volunteer", { roomId });
  }, [socket, roomId]);

  const deliverLevy = useCallback(
    (item: string, units: number) => {
      if (!socket) return;
      setError(null);
      socket.emit("fleet:levy", { roomId, item, units });
    },
    [socket, roomId],
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    enabled,
    chartered,
    state,
    due,
    feed,
    error,
    charter,
    deposit,
    reportBills,
    reportCourse,
    roles,
    claimRole,
    giveOrder,
    ensign,
    ensignsUnlocked,
    setEnsign,
    hunt,
    bounty,
    reportEscort,
    deliver,
    vote,
    voteTiding,
    volunteerTiding,
    deliverLevy,
    checkpoint,
    clearError,
  };
}

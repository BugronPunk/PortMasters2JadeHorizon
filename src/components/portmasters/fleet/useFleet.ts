"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import {
  normalizeFleetEnsign,
  normalizeFleetRoleMap,
  normalizeFleetState,
  rememberFleetFormation,
  rememberFleetVerdicts,
  type FleetAdvanceFields,
  type FleetDebits,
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

type FleetView = {
  enabled: boolean;
  chartered: boolean;
  state: FleetState | null;
  due: number | null;
  error: string | null;
  charter: () => void;
  deposit: (amount: number, purse: number) => void;
  reportBills: (round: number, epoch: number, shortfall: number) => void;
  reportCourse: (round: number, epoch: number, port: string) => void;
  roles: FleetRoleMap;
  claimRole: (role: FleetRoleId | null) => void;
  giveOrder: (target?: string) => void;
  ensign: number;
  ensignsUnlocked: number;
  setEnsign: (ensign: number) => void;
  hunt: () => void;
  bounty: () => void;
  reportEscort: (round: number, port: string) => void;
  deliver: (commissionId: string, item: string, units: number) => void;
  vote: (talent: FleetTalentId) => void;
  voteTiding: (option: FleetTidingOptionId) => void;
  volunteerTiding: () => void;
  deliverLevy: (item: string, units: number) => void;
  checkpoint: { round: number; phase: string } | null;
  clearError: () => void;
};

// A stale roster can still say "sailing" just after a layup. Only the
// shared verdict opening another leg makes this Shipyard a rejoin point.
export function fleetRejoinRound(
  checkpoint: FleetView["checkpoint"],
  downRound: number,
  settled: FleetState["settled"] | undefined,
): number | null {
  if (checkpoint?.phase !== "4" || checkpoint.round < downRound) return null;
  const verdict = settled?.find((v) => v.round === checkpoint.round);
  return verdict?.assessment && !verdict.assessment.final && !verdict.outcome
    ? checkpoint.round
    : null;
}

// A laid-up captain stays on the same round until rejoining, so the
// round-change request alone cannot recover a missed Assessment broadcast.
export function fleetStateNeeded(
  awaitingState: boolean,
  settled: FleetState["settled"] | undefined,
  lastAdvance?: FleetAdvanceFields,
  formationRound = 0,
) {
  const verdict = lastAdvance?.fleet;
  return (
    awaitingState ||
    (lastAdvance?.fleetFormation?.round ?? 0) > formationRound ||
    (!!verdict && !settled?.some((v) => v.round === verdict.round))
  );
}

export function useFleet(
  socket: Socket | null,
  roomId: string,
  eligible: boolean,
  isHost: boolean,
  started: boolean,
  round: number,
  epoch: number,
  sequence: number,
  revision: number,
  flush: () => Promise<void>,
  onDebits: (debits: FleetDebits) => void,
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
  const [error, setError] = useState<string | null>(null);
  const onDebitsRef = useRef(onDebits);
  useEffect(() => {
    onDebitsRef.current = onDebits;
  }, [onDebits]);

  // Subscribes once Fleet is on for an eligible harbor, and asks again when
  // the voyage starts, which is when the server creates the fleet state.
  useEffect(() => {
    if (!socket || !enabled || !eligible) return;
    let awaitingState = true;
    let snapshot: FleetState | null = null;
    const onState = (data: {
      roomId: string;
      voyageEpoch: number;
      chartered?: boolean;
      state?: unknown;
      due?: unknown;
      roles?: unknown;
      ensign?: unknown;
      ensignsUnlocked?: unknown;
      debits?: FleetDebits;
    }) => {
      // A restart keeps the harbor but replaces its charter. A delayed
      // broadcast must not apply the previous Ensign or end the new request.
      if (data.roomId !== roomId || data.voyageEpoch !== epoch) return;
      awaitingState = false;
      if (data.debits) onDebitsRef.current(data.debits);
      setChartered(data.chartered === true);
      const next = normalizeFleetState(data.state);
      snapshot = next;
      setState(next);
      setDue(typeof data.due === "number" ? data.due : null);
      // The claims before the voyage, and the roster once it has
      // begun; a reply that carries neither leaves the last known map.
      if (data.roles !== undefined) setRoles(normalizeFleetRoleMap(data.roles));
      else if (!data.chartered) setRoles({});
      // The voyage's Ensign and, before the voyage, the highest
      // one the host may set. A reply that carries neither leaves the last
      // known pair alone.
      if (typeof data.ensign === "number")
        setEnsignState(normalizeFleetEnsign(data.ensign));
      if (typeof data.ensignsUnlocked === "number")
        setEnsignsUnlocked(normalizeFleetEnsign(data.ensignsUnlocked));
      // So a captain who missed a verdict's phase advance can
      // still apply it when they catch up (see usePhaseSync).
      rememberFleetVerdicts(roomId, next?.settled ?? [], epoch);
      // Same for the round's Formation: a captain who missed the
      // advance out of the Sea Chart still sets it when they catch up.
      rememberFleetFormation(roomId, next?.formation ?? null, epoch);
    };
    const onError = (data: { roomId: string; code?: string }) => {
      if (data.roomId === roomId) setError(data.code ?? "unknown");
    };
    const onReceipt = (data: { roomId: string; debits?: FleetDebits }) => {
      if (data.roomId === roomId && data.debits)
        onDebitsRef.current(data.debits);
    };
    const request = () => {
      awaitingState = true;
      socket.emit("fleet:state", { roomId });
    };
    socket.on("fleet:state", onState);
    socket.on("fleet:error", onError);
    socket.on("fleet:deposited", onReceipt);
    socket.on("fleet:delivered", onReceipt);
    socket.on("fleet:levied", onReceipt);
    socket.on("fleet:refunded", onReceipt);
    socket.on("connect", request);
    const onReadyUpdate = (data: {
      roomId: string;
      voyageEpoch: number;
      round?: unknown;
      phase?: unknown;
      lastAdvance?: FleetAdvanceFields;
    }) => {
      if (
        data.roomId !== roomId ||
        data.voyageEpoch !== epoch ||
        typeof data.round !== "number"
      )
        return;
      // A socket can connect before the server has verified room membership.
      // Its first request is then ignored. The checkpoint confirms we joined,
      // and later heartbeats can recover a lost reply without polling a synced fleet.
      // A missed chart broadcast also drops the newly resolved Council and Tiding.
      if (
        fleetStateNeeded(
          awaitingState,
          snapshot?.settled,
          data.lastAdvance,
          snapshot?.formation?.round,
        )
      )
        request();
      setCheckpoint({ round: data.round, phase: String(data.phase) });
    };
    socket.on("phase:ready_update", onReadyUpdate);
    request();
    return () => {
      socket.off("fleet:state", onState);
      socket.off("fleet:error", onError);
      socket.off("fleet:deposited", onReceipt);
      socket.off("fleet:delivered", onReceipt);
      socket.off("fleet:levied", onReceipt);
      socket.off("fleet:refunded", onReceipt);
      socket.off("connect", request);
      socket.off("phase:ready_update", onReadyUpdate);
    };
    // A new host needs their own Ensign unlocks even if the departing
    // captain held no role and the roster itself did not change.
    // Asked again each round, once the captains' saves have caught up with
    // the last verdict, so the bar's figure is the new leg's.
  }, [socket, enabled, eligible, roomId, isHost, started, round, epoch]);

  const play = useCallback(
    (event: string, fields: Record<string, unknown> = {}) => {
      if (!socket) return;
      setError(null);
      socket.emit(event, { roomId, epoch, round, ...fields });
    },
    [socket, roomId, epoch, round],
  );
  const charter = useCallback(() => play("fleet:charter"), [play]);
  // A purchase, order or other action may have changed the purse or hold
  // since autosave. Spend only after that save, using its transfer sequence.
  const transfer = useCallback(
    (event: string, fields: Record<string, unknown>) => {
      void flush().then(() => play(event, { ...fields, sequence, revision }));
    },
    [flush, play, sequence, revision],
  );
  const deposit = useCallback(
    (amount: number, purse: number) =>
      transfer("fleet:deposit", { amount, purse }),
    [transfer],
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
    (role: FleetRoleId | null) => play("fleet:role", { role }),
    [play],
  );

  const giveOrder = useCallback(
    (target?: string) => {
      // A Scout's last course or Temple choice can close the reroll.
      void flush().then(() => play("fleet:order", { target }));
    },
    [flush, play],
  );

  const setEnsign = useCallback(
    (ensign: number) => play("fleet:ensign", { ensign }),
    [play],
  );

  const hunt = useCallback(() => play("fleet:hunt"), [play]);
  const bounty = useCallback(() => play("fleet:bounty"), [play]);
  const reportEscort = useCallback(
    (round: number, port: string) => {
      // The FleetLayer effect runs before the parent session effect records
      // the new save. Flush it immediately after both effects have run.
      void Promise.resolve()
        .then(flush)
        .then(() => play("fleet:escort", { round, port }));
    },
    [flush, play],
  );
  const deliver = useCallback(
    (commissionId: string, item: string, units: number) =>
      transfer("fleet:deliver", { commissionId, item, units }),
    [transfer],
  );
  const vote = useCallback(
    (talent: FleetTalentId) => play("fleet:vote", { talent }),
    [play],
  );
  const voteTiding = useCallback(
    (option: FleetTidingOptionId) => play("fleet:tiding", { option }),
    [play],
  );
  const volunteerTiding = useCallback(() => play("fleet:volunteer"), [play]);
  const deliverLevy = useCallback(
    (item: string, units: number) => transfer("fleet:levy", { item, units }),
    [transfer],
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    enabled,
    chartered,
    state,
    due,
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

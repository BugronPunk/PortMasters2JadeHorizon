"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { api, type RoomSummary } from "@/lib/api";

const POLL_MS = 1500;

// [MANIFEST 17: Quick Start Match] Queues for the next open public harbor. A
// match comes back at once when an eligible harbor has room; otherwise the
// captain waits, and this checks back until they are paired or cancel.
export function useQuickStart(
  onMatched: (room: RoomSummary) => Promise<void>,
  onFailed: (error: unknown) => void,
) {
  // Idle, waiting in the queue, or sending the join request.
  const [status, setStatus] = useState<"idle" | "waiting" | "busy">("idle");

  async function start() {
    if (status !== "idle") return;
    setStatus("busy");
    try {
      const res = await api.quickStartJoin();
      setStatus(res.status === "waiting" ? "waiting" : "idle");
      if (res.status === "matched") await onMatched(res.room);
    } catch (e) {
      setStatus("idle");
      onFailed(e);
    }
  }

  const enter = useEffectEvent(onMatched);

  // A matched result enters the harbor through the same join by id route every
  // other harbor entry uses. Leaving the Lobby or canceling drops this captain
  // from the queue, so a closed tab never holds a spot someone else could take.
  useEffect(() => {
    if (status !== "waiting") return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await api.quickStartStatus();
        if (!alive || res.status === "waiting") return;
        alive = false;
        setStatus("idle");
        if (res.status === "matched") await enter(res.room);
      } catch {
        // A brief network error should not drop the queue spot; keep polling.
      }
    };
    const timer = setInterval(() => void poll(), POLL_MS);
    void poll();
    return () => {
      alive = false;
      clearInterval(timer);
      void api.quickStartLeave().catch(() => {});
    };
  }, [status]);

  return { status, start, cancel: () => setStatus("idle") };
}

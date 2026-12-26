"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { api, type RoomSummary } from "@/lib/api";

const POLL_MS = 1500;

export function useQuickStart(
  onMatched: (room: RoomSummary) => Promise<void>,
  onFailed: (error: unknown) => void,
) {
  const [status, setStatus] = useState<"idle" | "waiting" | "busy">("idle");
  const searching = useRef(false);

  useEffect(
    () => () => {
      if (searching.current) void api.quickStartLeave().catch(() => {});
      searching.current = false;
    },
    [],
  );

  async function start() {
    if (status !== "idle" || searching.current) return;
    searching.current = true;
    setStatus("busy");
    try {
      const res = await api.quickStartJoin();
      if (!searching.current) return;
      searching.current = res.status === "waiting";
      setStatus(searching.current ? "waiting" : "idle");
      if (res.status === "matched") await onMatched(res.room);
    } catch (e) {
      searching.current = false;
      setStatus("idle");
      onFailed(e);
    }
  }

  async function cancel() {
    if (!searching.current || status !== "waiting") return;
    // Ignore a late match immediately, but only show idle once the seat is released.
    searching.current = false;
    setStatus("busy");
    try {
      await api.quickStartLeave();
      setStatus("idle");
    } catch (error) {
      searching.current = true;
      setStatus("waiting");
      onFailed(error);
    }
  }

  const enter = useEffectEvent(onMatched);

  useEffect(() => {
    if (status !== "waiting") return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await api.quickStartStatus();
        if (!alive || !searching.current || res.status === "waiting") return;
        searching.current = false;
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
    };
  }, [status]);

  return { status, start, cancel };
}

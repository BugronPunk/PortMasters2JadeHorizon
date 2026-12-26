"use client";

import { useEffect, useState } from "react";
import { utcDayKey } from "@/lib/game/checkin";

/**
 * Refresh at UTC midnight for daily rewards and the Age of the Ledger.
 * Also recheck after sleep, when the midnight timer may have been suspended.
 */
export function useUtcDay(): string {
  const [day, setDay] = useState(utcDayKey);
  useEffect(() => {
    const look = () => setDay(utcDayKey());
    const midnight = Date.parse(day) + 86_400_000;
    const timer = setTimeout(look, Math.max(0, midnight - Date.now()));
    document.addEventListener("visibilitychange", look);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [day]);
  return day;
}

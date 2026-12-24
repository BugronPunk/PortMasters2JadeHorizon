"use client";

import { useEffect, useState } from "react";
import { utcDayKey } from "@/lib/game/checkin";

/**
 * Today's UTC date, kept true for as long as the page stays open. A timer set
 * for midnight would oversleep on a laptop with its lid shut, so this looks at
 * the clock now and then, and again whenever the page comes back into view.
 */
export function useUtcDay(): string {
  const [day, setDay] = useState(utcDayKey);
  useEffect(() => {
    const look = () => setDay(utcDayKey());
    const timer = setInterval(look, 30_000);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  return day;
}

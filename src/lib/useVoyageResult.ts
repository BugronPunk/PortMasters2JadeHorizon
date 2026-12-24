"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Socket } from "socket.io-client";
import { api } from "@/lib/api";
import { BROKERS_FAVOR_UNLOCK_LEVEL } from "@/lib/game/constants";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import { meritById } from "@/lib/game/merits";
import { tn } from "@/lib/i18n";
import type { Words } from "@/lib/i18n/notificationText";
import type { VoyageCompleteEvent } from "@/lib/realtime";

type Standing = VoyageCompleteEvent["standings"][number];

// Everything this voyage earned its captain, in both languages.
function honorsOf(mine: Standing | undefined): Words[] {
  const honors: Words[] = [];
  if (mine?.crowned) {
    honors.push({
      en: `👑 Crowned Sea Master! Highest Reputation in the harbor this voyage: ${mine.reputation}.`,
      zh: `👑 获封海上霸主！本港航程中声望最高：${mine.reputation}。`,
    });
  }
  if (mine?.brokersFavorUnlocked) {
    honors.push({
      en: `🤝 Broker's Favor unlocked at Renown Level ${BROKERS_FAVOR_UNLOCK_LEVEL}. The Broker owes you one, starting next voyage.`,
      zh: `🤝 名望达到 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级，牙行恩惠已解锁。从下一段航程起，牙行欠你一个人情。`,
    });
  }
  for (const meritId of mine?.newMerits ?? []) {
    const merit = meritById(meritId);
    if (!merit) continue;
    honors.push({
      en: `🏅 Captain's Merit earned: ${merit.name}. ${merit.desc}`,
      zh: `🏅 获得船长功绩：${tn(merit, "name", "zh")}。${tn(merit, "desc", "zh")}`,
    });
  }
  return honors;
}

/**
 * How the voyage ended, once every captain still seated has reached the
 * endgame screen or bankruptcy (see maybeConcludeVoyage in
 * src/server/realtime/conclusion.ts): who was crowned Sea Master, and
 * everyone's final standing. This captain's own Legacy is read again right
 * after, since that is the one moment its Renown, level and crowns change.
 * Cleared when the voyage restarts, so a fresh one never shows the last one's
 * standings while it waits on its own.
 */
export function useVoyageResult(
  socket: Socket | null,
  roomId: string,
  myUserId: string,
  // Called once per voyage that earned this captain anything.
  onHonors: (honors: Words[]) => void,
) {
  const [voyageResult, setVoyageResult] = useState<VoyageCompleteEvent | null>(
    null,
  );
  const [myLegacy, setMyLegacy] = useState<CaptainLegacySummary | null>(null);
  const announce = useEffectEvent(onHonors);

  useEffect(() => {
    if (!socket) return;
    const onVoyageComplete = (data: VoyageCompleteEvent) => {
      if (data.roomId !== roomId) return;
      setVoyageResult(data);
      api
        .getLegacy()
        .then(({ legacy }) => setMyLegacy(legacy))
        .catch(() => {});
      const honors = honorsOf(
        data.standings.find((s) => s.userId === myUserId),
      );
      if (honors.length > 0) announce(honors);
    };
    const onRestarted = (data: { roomId: string }) => {
      if (data.roomId === roomId) setVoyageResult(null);
    };
    socket.on("room:voyage_complete", onVoyageComplete);
    socket.on("room:restarted", onRestarted);
    return () => {
      socket.off("room:voyage_complete", onVoyageComplete);
      socket.off("room:restarted", onRestarted);
    };
  }, [socket, roomId, myUserId]);

  return { voyageResult, myLegacy };
}

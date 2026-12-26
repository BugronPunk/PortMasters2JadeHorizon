"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Socket } from "socket.io-client";
import { api } from "@/lib/api";
import { BROKERS_FAVOR_UNLOCK_LEVEL } from "@/lib/game/constants";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import { meritById } from "@/lib/game/merits";
import { tn } from "@/lib/i18n";
import type { Words } from "@/lib/i18n/notificationText";
import { inVoyage, type VoyageCompleteEvent } from "./realtimeTypes";

type Standing = VoyageCompleteEvent["standings"][number];

// Everything this voyage earned its captain, in both languages.
function honorsOf(mine: Standing | undefined): Words[] {
  const honors: Words[] = [];
  if (mine?.crowned) {
    honors.push({
      en: `👑 Crowned Sea Master! Your ${mine.reputation} Reputation led all eligible captains.`,
      zh: `👑 获封海上霸主！你的 ${mine.reputation} 点声望在有资格获封的船长中最高。`,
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

export function useVoyageResult(
  socket: Socket | null,
  roomId: string,
  voyageEpoch: number,
  myUserId: string,
  onHonors: (honors: Words[]) => void,
) {
  const [result, setResult] = useState<{
    voyage: VoyageCompleteEvent;
    legacy: CaptainLegacySummary | null;
  } | null>(null);
  const receive = useEffectEvent((data: VoyageCompleteEvent) => {
    // Restored standings can arrive before the saved game and its epoch.
    if (data.roomId !== roomId || data.voyageEpoch < voyageEpoch) return;
    setResult({ voyage: data, legacy: null });
    api
      .getLegacy()
      .then(({ legacy }) => {
        setResult((current) =>
          current?.voyage === data ? { voyage: data, legacy } : current,
        );
      })
      .catch(() => {});
    if (data.restored || data.voyageEpoch !== voyageEpoch) return;
    const honors = honorsOf(data.standings.find((s) => s.userId === myUserId));
    if (honors.length > 0) onHonors(honors);
  });

  useEffect(() => {
    if (!socket) return;
    const onComplete = (data: VoyageCompleteEvent) => receive(data);
    socket.on("room:voyage_complete", onComplete);
    return () => {
      socket.off("room:voyage_complete", onComplete);
    };
  }, [socket]);

  const current =
    result && inVoyage(result.voyage, roomId, voyageEpoch) ? result : null;
  return {
    voyageResult: current?.voyage ?? null,
    myLegacy: current?.legacy ?? null,
  };
}

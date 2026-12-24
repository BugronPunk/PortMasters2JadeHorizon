"use client";

import { useCallback, useState } from "react";
import type { Socket } from "socket.io-client";
import { api } from "@/lib/api";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import type { RivalStanding } from "@/lib/game/rivalry";
import { usePlayerDetail, type PlayerDetailData } from "@/lib/usePlayerDetail";

/**
 * The card that opens on a captain in this harbor. Their cargo, artisans and
 * ledger are relayed from their own browser (see usePlayerDetail); their
 * Renown, and the head to head with this captain [MANIFEST 11: Captain's
 * Rival], come from the server. All of it is asked for fresh on every click,
 * so a captain who just finished another voyage shows their current standing.
 */
export function useCaptainCard(
  socket: Socket | null,
  roomId: string,
  myUserId: string,
  myDetail: () => PlayerDetailData,
) {
  const { detail, loading, requestDetail } = usePlayerDetail(
    socket,
    roomId,
    myDetail,
  );
  // Kept once the card closes, so it fades out with its captain still in it.
  const [captainId, setCaptainId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [legacies, setLegacies] = useState<
    Record<string, CaptainLegacySummary>
  >({});
  const [rivals, setRivals] = useState<Record<string, RivalStanding | null>>(
    {},
  );

  const show = useCallback(
    (userId: string) => {
      setCaptainId(userId);
      setOpen(true);
      requestDetail(userId);
      api
        .getLegacyFor(userId)
        .then(({ legacy }) =>
          setLegacies((prev) => ({ ...prev, [userId]: legacy })),
        )
        .catch(() => {});
      if (userId === myUserId) return;
      api
        .getRival(roomId, userId)
        .then(({ rival }) =>
          setRivals((prev) => ({ ...prev, [userId]: rival })),
        )
        .catch(() => {});
    },
    [requestDetail, roomId, myUserId],
  );

  return {
    captainId,
    open,
    setOpen,
    show,
    detail: captainId ? detail[captainId] : undefined,
    loading: captainId ? Boolean(loading[captainId]) : false,
    legacy: captainId ? legacies[captainId] : undefined,
    rival: captainId ? rivals[captainId] : undefined,
  };
}

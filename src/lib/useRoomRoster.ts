"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { GameStatusUpdate } from "@/lib/realtime";
import type { PublicUser } from "@/lib/publicUser";

export type RoomStatusMap = Record<string, GameStatusUpdate>;

export type RoomRosterState = {
  members: PublicUser[];
  statuses: RoomStatusMap;
  mutedUserIds: Set<string>;
  hostId: string | null;
};

// Shared standing sort across FleetTicker and MembersPanel: me first, then
// Reputation descending, then Gold descending.
export function sortRosterByStanding(
  members: PublicUser[],
  statuses: RoomStatusMap,
  myUserId: string,
): PublicUser[] {
  return [...members].sort((a, b) => {
    if (a.id === myUserId) return -1;
    if (b.id === myUserId) return 1;
    const ra = statuses[a.id]?.reputation ?? -1;
    const rb = statuses[b.id]?.reputation ?? -1;
    if (rb !== ra) return rb - ra;
    return (statuses[b.id]?.gold ?? 0) - (statuses[a.id]?.gold ?? 0);
  });
}

export function useRoomRoster(
  socket: Socket | null,
  roomId: string,
  initialMembers: (PublicUser & { joinedAt?: string })[],
  initialHostId: string | null = null,
): RoomRosterState {
  const [members, setMembers] = useState<PublicUser[]>(initialMembers);
  const [statuses, setStatuses] = useState<RoomStatusMap>({});
  const [mutedUserIds, setMutedUserIds] = useState<Set<string>>(new Set());
  const [hostId, setHostId] = useState<string | null>(initialHostId);
  // Keep initial members aligned if the room detail fetch resolves before the
  // first socket room:members broadcast arrives.
  const [prevInitial, setPrevInitial] = useState(initialMembers);
  if (initialMembers !== prevInitial) {
    setPrevInitial(initialMembers);
    setMembers(initialMembers);
  }

  useEffect(() => {
    if (!socket) return;

    const onMembers = (data: {
      roomId: string;
      members: PublicUser[];
      hostId?: string | null;
      mutedUserIds?: string[];
    }) => {
      if (data.roomId !== roomId) return;
      if (data.hostId !== undefined) setHostId(data.hostId);
      setMutedUserIds(new Set(data.mutedUserIds ?? []));
      const seen = new Set<string>();
      const filtered = data.members.filter((m) =>
        seen.has(m.id) ? false : (seen.add(m.id), true),
      );
      setMembers(filtered);
      const memberIds = new Set(filtered.map((m) => m.id));
      setStatuses((prev) => {
        let changed = false;
        const next: RoomStatusMap = {};
        for (const [id, st] of Object.entries(prev)) {
          if (memberIds.has(id)) next[id] = st;
          else changed = true;
        }
        return changed ? next : prev;
      });
    };
    const onStatus = (u: GameStatusUpdate) => {
      if (u.roomId !== roomId) return;
      setStatuses((prev) => ({ ...prev, [u.user.id]: u }));
    };

    socket.on("room:members", onMembers);
    socket.on("game:status", onStatus);
    return () => {
      socket.off("room:members", onMembers);
      socket.off("game:status", onStatus);
    };
  }, [socket, roomId]);

  return { members, statuses, mutedUserIds, hostId };
}

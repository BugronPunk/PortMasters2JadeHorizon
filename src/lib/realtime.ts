// =====================================================================
// PortMasters 2: Jade Horizon: realtime client (Socket.IO singleton)
//
// The realtime layer is attached to the same Next.js server, so this
// connects to the current origin with Socket.IO's default path, no
// separate URL or port to configure. The session cookie rides on the
// handshake like on any other request, which is how the server knows
// who is connecting (see authenticate in src/server/realtime.ts).
// =====================================================================
"use client";

import { io, type Socket } from "socket.io-client";
export type {
  OnlineUser,
  GameStatusUpdate,
  VoyageStanding,
  VoyageCompleteEvent,
} from "./realtimeTypes";

// Fired when the server ends this session from its side, which today
// means a moderator banned the account or the admin deleted it. The page
// shell (src/app/page.tsx) registers the one handler, since it owns the
// signed in state that has to be torn down; every socket this module
// ever creates reports through it.
let revokedHandler: ((reason: string) => void) | null = null;

export function onSessionRevoked(handler: (reason: string) => void) {
  revokedHandler = handler;
  return () => {
    if (revokedHandler === handler) revokedHandler = null;
  };
}

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io({
      transports: ["websocket", "polling"],
      forceNew: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });
    socket.on("auth:revoked", (data: { reason?: string }) => {
      revokedHandler?.(
        data?.reason ?? "Your session was ended by the harbor staff.",
      );
    });
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}

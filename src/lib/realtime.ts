"use client";

import { io, type Socket } from "socket.io-client";
import type { Role } from "./admin/rules";
export type {
  OnlineUser,
  GameStatusUpdate,
  VoyageStanding,
  VoyageCompleteEvent,
} from "./realtimeTypes";

// The active page owns the signed-in state. Both live moderation notices
// and a rejected session on reconnect return that page to sign-in.
let revokedHandler: ((reason: string) => void) | null = null;

export function onSessionRevoked(handler: (reason: string) => void) {
  revokedHandler = handler;
  return () => {
    if (revokedHandler === handler) revokedHandler = null;
  };
}

// Private to this captain, including on reconnect after an appointment or
// dismissal. Keep role information out of the public presence roster.
export function onRoleChange(userId: string, handler: (role: Role) => void) {
  const live = getSocket();
  const receive = ({ id, role }: { id: string; role: Role }) => {
    if (id === userId) handler(role);
  };
  live.on("auth:role", receive);
  return () => {
    live.off("auth:role", receive);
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
    // A disconnected tab can miss the ban itself. Only a definitive session
    // rejection ends the session. An early "Authenticate first" can recover.
    socket.on("auth:fail", ({ error }: { error?: string }) => {
      if (
        error === "Missing session" ||
        error === "Invalid or expired session"
      ) {
        revokedHandler?.(error);
      }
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

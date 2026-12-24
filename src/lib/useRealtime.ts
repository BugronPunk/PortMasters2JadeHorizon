"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { getSocket, type OnlineUser } from "@/lib/realtime";
import type { PublicUser } from "@/lib/publicUser";

function watchNetwork(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

// App wide realtime connection and presence. The socket is a singleton;
// this hook attaches listeners for presence and auth and returns the live
// socket so components can subscribe to room, chat and game status events.
export function useRealtime(user: PublicUser | null) {
  const socket = useMemo(() => (user ? getSocket() : null), [user]);
  const [connected, setConnected] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const alive = useRef(true);

  // The browser knows at once that the network is gone. The socket only
  // finds out at its next heartbeat, and until then the header would go on
  // saying "online" over a line that carries nothing.
  const networked = useSyncExternalStore(
    watchNetwork,
    () => navigator.onLine,
    () => true,
  );

  useEffect(() => {
    if (!socket) {
      Promise.resolve().then(() => {
        if (alive.current) {
          setConnected(false);
          setAuthed(false);
          setAuthError(null);
        }
      });
      return;
    }
    alive.current = true;

    const onConnect = () => setConnected(true);
    const onDisconnect = () => {
      setConnected(false);
      setAuthed(false);
    };
    const onAuthOk = () => {
      if (alive.current) {
        setAuthed(true);
        setAuthError(null);
      }
    };
    const onAuthFail = (data: { error?: string }) => {
      if (alive.current) {
        setAuthed(false);
        setAuthError(data?.error ?? "Invalid or expired session");
      }
    };
    const onPresence = (data: { users: OnlineUser[] }) => {
      if (alive.current) setOnlineUsers(data.users ?? []);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("auth:ok", onAuthOk);
    socket.on("auth:fail", onAuthFail);
    socket.on("presence:update", onPresence);

    if (socket.connected) {
      Promise.resolve().then(() => {
        if (alive.current) setConnected(true);
      });
      socket.emit("auth");
    }

    return () => {
      alive.current = false;
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("auth:ok", onAuthOk);
      socket.off("auth:fail", onAuthFail);
      socket.off("presence:update", onPresence);
    };
  }, [socket]);

  return {
    socket,
    connected: connected && networked,
    authed,
    authError,
    onlineUsers,
  };
}

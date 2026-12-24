"use client";

import { useCallback, useRef, useState } from "react";
import { api, type ChatMessage, type PublicUser } from "@/lib/api";

// The one private conversation open at a time, in the lobby or in a harbor.
export function useDirectMessages(myUserId: string) {
  const [target, setTarget] = useState<PublicUser | null>(null);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const wanted = useRef<string | null>(null);

  const open = useCallback(
    async (user: PublicUser) => {
      // A conversation already open has every message in it. For another one,
      // the last captain's messages leave before the new name goes up, and an
      // answer that comes after the captain has moved on again is dropped.
      if (user.id === myUserId || wanted.current === user.id) return;
      wanted.current = user.id;
      setTarget(user);
      setHistory([]);
      setLoading(true);
      const messages = await api
        .getDmHistory(user.id)
        .then((r) => r.messages)
        .catch(() => []);
      if (wanted.current !== user.id) return;
      setHistory(messages);
      setLoading(false);
    },
    [myUserId],
  );

  const close = useCallback(() => {
    wanted.current = null;
    setTarget(null);
  }, []);

  return { target, history, loading, open, close };
}

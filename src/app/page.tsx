"use client";

import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
import { toast } from "sonner";
import { api, type RoomSummary, type SelfUser } from "@/lib/api";
import {
  disconnectSocket,
  getSocket,
  onRoleChange,
  onSessionRevoked,
} from "@/lib/realtime";
import { useLocale } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { AuthScreen } from "@/components/portmasters/AuthScreen";
import { Lobby } from "@/components/portmasters/Lobby";
import { GameRoom } from "@/components/portmasters/GameRoom";
import { StatusScreen } from "@/components/portmasters/StatusScreen";

type Status = "loading" | "offline" | "auth" | "signedIn";

export default function Home() {
  const zh = useLocale().locale === "zh";
  const [user, setUser] = useState<SelfUser | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [signOutNotice, setSignOutNotice] = useState<string | null>(null);

  // Restore the seat on reload so its captain can still vote at checkpoints.
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [account, active] = await Promise.allSettled([
          api.me(),
          api.getActiveRoom(),
        ]);
        if (!alive) return;
        if (account.status === "rejected") throw account.reason;
        const u = account.value.user;
        if (!u) {
          setStatus("auth");
          return;
        }
        // Ignore a failed room lookup only for signed out visitors.
        if (active.status === "rejected") throw active.reason;
        setUser(u);
        setRoom(active.value.room);
        setStatus("signedIn");
      } catch {
        if (alive) setStatus("offline");
      }
    })();
    return () => {
      alive = false;
    };
  }, [asked]);

  useEffect(
    () =>
      onSessionRevoked((reason) => {
        disconnectSocket();
        setUser(null);
        setRoom(null);
        setSignOutNotice(reason);
        setStatus("auth");
      }),
    [],
  );

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const socket = getSocket();
    const stopRoles = onRoleChange(userId, (role) => {
      setUser((u) => (u && u.role !== role ? { ...u, role } : u));
    });
    // Another tab can leave the room for this account.
    const left = ({ roomId }: { roomId: string }) => {
      setRoom((current) => (current?.id === roomId ? null : current));
    };
    socket.on("room:left", left);
    return () => {
      socket.off("room:left", left);
      stopRoles();
    };
  }, [userId]);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      toast.error(
        zh ? "未能登出，请重试。" : "Could not sign out. Please try again.",
      );
      return;
    }
    disconnectSocket();
    setUser(null);
    setStatus("auth");
    setRoom(null);
  }

  // Hydrate before showing text that depends on the stored language.
  if (status === "loading") return <StatusScreen busy />;

  if (status === "offline") {
    return (
      <StatusScreen
        icon={CloudOff}
        tone="amber"
        title={zh ? "暂时无法联络港口" : "The harbor cannot be reached"}
        detail={
          zh
            ? "请检查网络，然后再试一次。"
            : "Check your connection and try again."
        }
        actions={
          <Button
            onClick={() => {
              setStatus("loading");
              setAsked((n) => n + 1);
            }}
          >
            {zh ? "再试一次" : "Try again"}
          </Button>
        }
      />
    );
  }

  if (status === "auth" || !user) {
    return (
      <AuthScreen
        notice={signOutNotice}
        onAuthed={() => {
          setSignOutNotice(null);
          setStatus("loading");
          setAsked((n) => n + 1);
        }}
      />
    );
  }

  if (room) {
    return (
      <GameRoom
        me={user}
        room={room}
        onLeave={() => {
          setRoom((current) => (current === room ? null : current));
        }}
      />
    );
  }

  return (
    <Lobby
      me={user}
      onEnterRoom={(r) => {
        setRoom(r);
      }}
      onLogout={handleLogout}
    />
  );
}

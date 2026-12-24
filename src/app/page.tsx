"use client";

import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
import { api, type RoomSummary, type SelfUser } from "@/lib/api";
import { disconnectSocket, onSessionRevoked } from "@/lib/realtime";
import { useLocale } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { AuthScreen } from "@/components/portmasters/AuthScreen";
import { Lobby } from "@/components/portmasters/Lobby";
import { GameRoom } from "@/components/portmasters/GameRoom";
import { StatusScreen } from "@/components/portmasters/StatusScreen";

type Status = "loading" | "offline" | "auth" | "lobby" | "game";

export default function Home() {
  const zh = useLocale().locale === "zh";
  const [user, setUser] = useState<SelfUser | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [room, setRoom] = useState<RoomSummary | null>(null);
  // Shown on the sign in screen when the server ended the session from
  // its side (a ban, a deleted account), so the captain is told why
  // instead of just finding themselves signed out.
  const [signOutNotice, setSignOutNotice] = useState<string | null>(null);

  // Restore session on mount, and with it whichever room this captain is
  // still seated in.
  //
  // The room used to live purely in the React state below, so a reload always
  // landed in the Lobby even mid voyage. That was not merely inconvenient:
  // membership is durable, and the realtime layer builds each checkpoint's
  // required roster from it (activeRosterSet in src/server/realtime/phases.ts), so
  // the harbor went on waiting for a ready vote the reloaded captain had no
  // way to cast from the Lobby, freezing every other captain at that
  // checkpoint until the reloaded one found and rejoined their own room by
  // hand. Restoring from server side membership makes the client agree with
  // what the server already believes.
  //
  // Both requests authenticate off the same session cookie and neither needs
  // the other's result, so they go out together and page load stays as fast
  // as it was. A captain who genuinely left has no membership row and still
  // lands in the Lobby, exactly as before.
  //
  // `asked` counts the tries: the captain can ask again when the server could
  // not be reached.
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [{ user: u }, active] = await Promise.all([
          api.me(),
          // Never let this decide whether the app loads at all: an
          // unauthenticated caller gets a 401 here, and a failure of any
          // kind simply means "no room to restore".
          api.getActiveRoom().catch(() => ({ room: null })),
        ]);
        if (!alive) return;
        if (!u) {
          setStatus("auth");
          return;
        }
        setUser(u);
        if (active.room) {
          setRoom(active.room);
          setStatus("game");
        } else {
          setStatus("lobby");
        }
      } catch {
        // A captain who is not signed in gets a plain answer, so this can only
        // be a server out of reach. Showing the sign in form instead would
        // tell someone still signed in that they had been put ashore.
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

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      /* ignore */
    }
    // Tear down the realtime connection too, otherwise the old session
    // lingers as "online" (and still occupying any room) until it happens
    // to drop on its own.
    disconnectSocket();
    setUser(null);
    setStatus("auth");
    setRoom(null);
  }

  // The loading mark is deliberately language neutral: the stored locale
  // is only known in the browser, so a localized line here would disagree
  // with the server rendered markup during hydration.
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
        onAuthed={(u) => {
          setSignOutNotice(null);
          setUser(u);
          setStatus("loading");
          api
            .getActiveRoom()
            .then((active) => {
              if (active.room) {
                setRoom(active.room);
                setStatus("game");
              } else {
                setStatus("lobby");
              }
            })
            .catch(() => {
              setStatus("lobby");
            });
        }}
      />
    );
  }

  if (status === "game" && room) {
    return (
      <GameRoom
        me={user}
        room={room}
        onLeave={() => {
          setRoom(null);
          setStatus("lobby");
        }}
      />
    );
  }

  return (
    <Lobby
      me={user}
      onEnterRoom={(r) => {
        // GameRoom loads full room detail and recent chat itself on mount,
        // so pass the freshly joined summary directly.
        setRoom(r);
        setStatus("game");
      }}
      onLogout={handleLogout}
    />
  );
}

"use client";

// /admin: the Harbor Office. Three things can be on this screen depending
// on who is looking. Nobody signed in gets the ordinary sign in form.
// A player gets the form for presenting the admin key (and is told plainly
// when the server has none configured). A moderator or the admin gets the
// console itself. The server decides which of those applies on every
// request; this page only asks and renders the answer.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, type SelfUser } from "@/lib/api";
import { disconnectSocket } from "@/lib/realtime";
import { isStaff, type Role } from "@/lib/admin/rules";
import { useLocale } from "@/lib/i18n";
import { AuthScreen } from "@/components/portmasters/AuthScreen";
import { AdminConsole } from "@/components/portmasters/admin/AdminConsole";
import { ClaimSeatCard } from "@/components/portmasters/admin/ClaimSeatCard";
import { HarborScene } from "@/components/portmasters/HarborScene";
import { LocaleToggle } from "@/components/portmasters/LocaleToggle";
import { StatusScreen } from "@/components/portmasters/StatusScreen";

type View =
  | { kind: "loading" }
  | { kind: "signedOut" }
  | { kind: "claim"; me: SelfUser; configured: boolean; seatTaken: boolean }
  | { kind: "console"; me: SelfUser };

export default function AdminPage() {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [view, setView] = useState<View>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      const { user } = await api.me();
      if (!user) {
        disconnectSocket();
        setView({ kind: "signedOut" });
        return;
      }
      const status = await api.admin.status();
      const me: SelfUser = { ...user, role: status.role };
      setView(
        isStaff(me.role)
          ? { kind: "console", me }
          : {
              kind: "claim",
              me,
              configured: status.configured,
              seatTaken: status.seatTaken,
            },
      );
    } catch {
      disconnectSocket();
      setView({ kind: "signedOut" });
    }
  }, []);

  useEffect(() => {
    // Kicked off on a timer so the state updates inside load() never run
    // synchronously within the effect body itself.
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  // A role can only ever move in two directions from here: a player who
  // just claimed the empty seat becomes the admin, and a moderator who was
  // dismissed while the console was open becomes a player again. In the
  // second case the seat is necessarily still taken, so the claim view is
  // a closed door rather than a form.
  const onRoleChanged = useCallback((role: Role) => {
    setView((v) =>
      v.kind === "claim" || v.kind === "console"
        ? isStaff(role)
          ? { kind: "console", me: { ...v.me, role } }
          : {
              kind: "claim",
              me: { ...v.me, role },
              configured: true,
              seatTaken: true,
            }
        : v,
    );
  }, []);

  async function signOut() {
    try {
      await api.logout();
    } catch {
      /* ignore */
    }
    disconnectSocket();
    setView({ kind: "signedOut" });
  }

  if (view.kind === "loading") {
    return (
      <StatusScreen
        busy
        title={zh ? "正在开启港务衙门…" : "Unlocking the office…"}
      />
    );
  }

  if (view.kind === "signedOut") {
    return <AuthScreen onAuthed={() => void load()} />;
  }

  if (view.kind === "claim") {
    return (
      <main className="pm-auth pm-auth-single">
        <HarborScene />
        <div className="pm-auth-card">
          <div className="mb-3 flex items-center justify-between gap-3">
            <Link
              href="/"
              className="pm-reach text-sm font-semibold text-jade-ink underline-offset-4 hover:underline"
            >
              {zh ? "返回港口" : "Back to the harbor"}
            </Link>
            <LocaleToggle />
          </div>
          <ClaimSeatCard
            me={view.me}
            configured={view.configured}
            seatTaken={view.seatTaken}
            onClaimed={() => onRoleChanged("admin")}
          />
        </div>
      </main>
    );
  }

  return (
    <AdminConsole
      me={view.me}
      onSignOut={signOut}
      onRoleChanged={onRoleChanged}
    />
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api, type SelfUser } from "@/lib/api";
import {
  disconnectSocket,
  onRoleChange,
  onSessionRevoked,
} from "@/lib/realtime";
import { isStaff, type Role } from "@/lib/admin/rules";
import { useLocale } from "@/lib/i18n";
import { AuthScreen } from "@/components/portmasters/AuthScreen";
import { AdminConsole } from "@/components/portmasters/admin/AdminConsole";
import { ClaimSeatCard } from "@/components/portmasters/admin/ClaimSeatCard";
import { Gate } from "@/components/portmasters/Gate";
import { LocaleToggle } from "@/components/portmasters/LocaleToggle";
import { StatusScreen } from "@/components/portmasters/StatusScreen";

type View =
  | { kind: "loading" }
  | { kind: "signedOut"; notice?: string }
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
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const onRoleChanged = useCallback((role: Role) => {
    setView((v) =>
      (v.kind === "claim" || v.kind === "console") && v.me.role !== role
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

  const userId = "me" in view ? view.me.id : null;
  useEffect(() => {
    if (!userId) return;
    const stopRoles = onRoleChange(userId, onRoleChanged);
    const stopRevocation = onSessionRevoked((notice) => {
      disconnectSocket();
      setView({ kind: "signedOut", notice });
    });
    return () => {
      stopRoles();
      stopRevocation();
    };
  }, [userId, onRoleChanged]);

  async function signOut() {
    try {
      await api.logout();
    } catch {
      toast.error(
        zh ? "未能登出，请重试。" : "Could not sign out. Please try again.",
      );
      return;
    }
    disconnectSocket();
    setView({ kind: "signedOut" });
  }

  if (view.kind === "loading") {
    return <StatusScreen busy />;
  }

  if (view.kind === "signedOut") {
    return <AuthScreen notice={view.notice} onAuthed={() => void load()} />;
  }

  if (view.kind === "claim") {
    return (
      <Gate>
        <div className="pm-sheet pm-gate-card" data-sea-block>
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
      </Gate>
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

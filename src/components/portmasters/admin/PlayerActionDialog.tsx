"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, apiErrorText } from "@/lib/api";
import type { AdminPlayer } from "@/lib/admin/actions";
import {
  BAN_REASON_MAX_LENGTH,
  type ModerationAction,
} from "@/lib/admin/rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLocale } from "@/lib/i18n";

export type PendingAction = { kind: ModerationAction; player: AdminPlayer };

type ActionCopy = {
  title: string;
  description: string;
  confirm: string;
  destructive: boolean;
};

const COPY: Record<ModerationAction, ActionCopy> = {
  ban: {
    title: "Ban this captain?",
    description:
      "They are signed out everywhere at once, dropped from any harbor they are sailing in, and cannot sign in again until the ban is lifted. They will see the reason you give here.",
    confirm: "Ban",
    destructive: true,
  },
  unban: {
    title: "Lift the ban?",
    description:
      "They can sign in again straight away. Their Renown, merits and account are exactly as they left them.",
    confirm: "Lift ban",
    destructive: false,
  },
  promote: {
    title: "Make this captain a moderator?",
    description:
      "Moderators can open this office and ban or unban ordinary captains. They cannot touch other moderators, the admin, roles, or delete accounts.",
    confirm: "Make moderator",
    destructive: false,
  },
  demote: {
    title: "Remove the moderator badge?",
    description:
      "They go back to being an ordinary captain and lose access to this office. Nothing else about the account changes.",
    confirm: "Remove moderator",
    destructive: false,
  },
  delete: {
    title: "Delete this account for good?",
    description:
      "This cannot be undone. Their Renown, merits, chat messages and saved voyages are removed. Any harbor they host is handed to the next captain in it, or closed if it was empty.",
    confirm: "Delete account",
    destructive: true,
  },
};

const COPY_ZH: Record<ModerationAction, ActionCopy> = {
  ban: {
    title: "封禁这位船长？",
    description:
      "对方将立即在所有设备上退出登录，并被移出正在航行的港口，解除封禁之前无法再次登录。对方会看到你在此填写的理由。",
    confirm: "封禁",
    destructive: true,
  },
  unban: {
    title: "解除封禁？",
    description: "对方可立即重新登录。名望、功绩与账号都和离开时一模一样。",
    confirm: "解除封禁",
    destructive: false,
  },
  promote: {
    title: "任命这位船长为版主？",
    description:
      "版主可以进入港务衙门，封禁或解封普通船长。但无法处置其他版主与管理员，也无法更改职衔或删除账号。",
    confirm: "任命版主",
    destructive: false,
  },
  demote: {
    title: "撤销版主职衔？",
    description:
      "对方将恢复为普通船长，并失去进入港务衙门的权限。账号的其他内容不会有任何变化。",
    confirm: "撤销版主",
    destructive: false,
  },
  delete: {
    title: "永久删除此账号？",
    description:
      "此操作无法撤销。对方的名望、功绩、聊天记录和存档航程都会被清除。对方开设的港口会移交给港内下一位船长，若港内无人则关闭。",
    confirm: "删除账号",
    destructive: true,
  },
};

// Mounted fresh for every action (the console keys it on the action and
// the captain), so a reason typed for one ban never lingers into the next.
export function PlayerActionDialog({
  pending,
  onClose,
  onDone,
  onForbidden,
}: {
  pending: PendingAction;
  onClose: () => void;
  onDone: () => void;
  // The server refused on grounds of authority, which usually means this
  // account's own role changed while the console was open.
  onForbidden: () => void;
}) {
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { locale } = useLocale();
  const zh = locale === "zh";

  const { kind, player } = pending;
  const copy = (zh ? COPY_ZH : COPY)[kind];
  const needsReason = kind === "ban";
  const needsTypedName = kind === "delete";
  const reasonOk =
    reason.trim().length > 0 && reason.length <= BAN_REASON_MAX_LENGTH;
  const canConfirm =
    !busy &&
    (!needsReason || reasonOk) &&
    (!needsTypedName || typed.trim() === player.username);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      if (kind === "ban") await api.admin.ban(player.id, reason.trim());
      else if (kind === "unban") await api.admin.unban(player.id);
      else if (kind === "promote")
        await api.admin.setRole(player.id, "moderator");
      else if (kind === "demote") await api.admin.setRole(player.id, "player");
      else await api.admin.remove(player.id);
      toast.success(
        kind === "ban"
          ? zh
            ? `已封禁 ${player.displayName}`
            : `${player.displayName} has been banned`
          : kind === "unban"
            ? zh
              ? `已解除 ${player.displayName} 的封禁`
              : `${player.displayName}'s ban was lifted`
            : kind === "promote"
              ? zh
                ? `${player.displayName} 已成为版主`
                : `${player.displayName} is now a moderator`
              : kind === "demote"
                ? zh
                  ? `${player.displayName} 已恢复为船长`
                  : `${player.displayName} is a captain again`
                : zh
                  ? `${player.displayName} 的账号已删除`
                  : `${player.displayName}'s account was deleted`,
      );
      onDone();
    } catch (err) {
      setError(err);
      const enMessage =
        err &&
        typeof err === "object" &&
        "en" in err &&
        typeof err.en === "string"
          ? err.en
          : err instanceof Error
            ? err.message
            : "";
      if (
        /only the admin|moderators and the admin|this door/i.test(enMessage)
      ) {
        onForbidden();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">
              {player.displayName}
            </span>{" "}
            <span className="text-muted-foreground">@{player.username}</span>
            <br />
            {copy.description}
          </DialogDescription>
        </DialogHeader>

        {needsReason && (
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <Label className="text-sm font-medium">
                {zh ? "理由" : "Reason"}
              </Label>
              <span className="text-[10px] text-muted-foreground">
                {reason.length}/{BAN_REASON_MAX_LENGTH}
              </span>
            </div>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={BAN_REASON_MAX_LENGTH}
              placeholder={
                zh
                  ? "例如：在港口聊天中骚扰其他船长"
                  : "e.g. Harassing other captains in harbor chat"
              }
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && canConfirm && confirm()}
            />
          </div>
        )}

        {needsTypedName && (
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">
              {zh ? (
                <>
                  输入 <span className="font-mono">{player.username}</span>{" "}
                  以确认
                </>
              ) : (
                <>
                  Type <span className="font-mono">{player.username}</span> to
                  confirm
                </>
              )}
            </Label>
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={player.username}
              autoComplete="off"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && canConfirm && confirm()}
            />
          </div>
        )}

        {error != null && (
          <div className="rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs px-3 py-2">
            {apiErrorText(error, locale, "Something went wrong", "出了点问题")}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {zh ? "取消" : "Cancel"}
          </Button>
          <Button
            variant={copy.destructive ? "destructive" : "default"}
            onClick={confirm}
            disabled={!canConfirm}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : copy.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

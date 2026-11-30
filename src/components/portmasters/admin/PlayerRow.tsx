"use client";

import { Ban, ShieldMinus, ShieldPlus, Trash2, Undo2 } from "lucide-react";
import type { SelfUser } from "@/lib/api";
import type { AdminPlayer } from "@/lib/admin/actions";
import { canModerate, type ModerationAction } from "@/lib/admin/rules";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n";
import { Avatar, OnlineDot, Pill } from "../shared";
import type { PendingAction } from "./PlayerActionDialog";

function joinedOn(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(
    locale === "zh" ? "zh-CN" : undefined,
    {
      year: "numeric",
      month: "short",
      day: "numeric",
    },
  );
}

// One captain on the roster with exactly the actions this viewer may take
// on them. The buttons are filtered through the same canModerate the
// server enforces, so nothing shows up that would only fail on click. The
// checkbox follows the same rule: a captain nothing here can touch (you,
// the admin, a fellow moderator) has nothing to be selected for.
export function PlayerRow({
  me,
  player,
  selected,
  onToggle,
  onAction,
}: {
  me: SelfUser;
  player: AdminPlayer;
  selected: boolean;
  onToggle: (id: string) => void;
  onAction: (action: PendingAction) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const allowed = (action: ModerationAction) =>
    canModerate({ id: me.id, role: me.role }, action, {
      id: player.id,
      role: player.role,
    }).ok;
  const isMe = player.id === me.id;
  const selectable = allowed("ban");

  return (
    <div
      className={cn(
        "pm-glass rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3",
        selected && "ring-2 ring-teal-500/40",
      )}
    >
      <label
        className={cn(
          "flex items-center shrink-0",
          selectable ? "cursor-pointer" : "opacity-30 cursor-not-allowed",
        )}
        title={
          selectable
            ? zh
              ? "选中这位船长"
              : "Select this captain"
            : zh
              ? "无可对此账号执行的操作"
              : "Nothing here can act on this account"
        }
      >
        <input
          type="checkbox"
          className="h-4 w-4 accent-teal-600 cursor-pointer disabled:cursor-not-allowed"
          checked={selected}
          disabled={!selectable}
          onChange={() => onToggle(player.id)}
          aria-label={
            zh ? `选中 ${player.displayName}` : `Select ${player.displayName}`
          }
        />
      </label>
      <div className="relative shrink-0">
        <Avatar hue={player.avatarHue} name={player.displayName} size={40} />
        <OnlineDot
          online={player.online}
          size={9}
          className="absolute -bottom-0.5 -right-0.5 ring-2 ring-background"
        />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium truncate">{player.displayName}</span>
          <span className="text-xs text-muted-foreground">
            @{player.username}
          </span>
          {isMe && <Pill>{zh ? "你" : "you"}</Pill>}
          {player.role === "admin" && (
            <Pill tone="rose">{zh ? "管理员" : "Admin"}</Pill>
          )}
          {player.role === "moderator" && (
            <Pill tone="amber">{zh ? "版主" : "Moderator"}</Pill>
          )}
          {player.bannedAt && (
            <Pill tone="rose">{zh ? "已封禁" : "Banned"}</Pill>
          )}
        </div>
        <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
          <span>
            {zh ? "名望" : "Renown"} {player.renownLevel}
          </span>
          <span>·</span>
          <span>
            {zh
              ? `完成 ${player.voyagesCompleted} 段航程`
              : `${player.voyagesCompleted} ${
                  player.voyagesCompleted === 1 ? "voyage" : "voyages"
                }`}
          </span>
          <span>·</span>
          <span>
            {zh ? "加入于" : "Joined"} {joinedOn(player.createdAt, locale)}
          </span>
          <span>·</span>
          <span>
            {player.online
              ? zh
                ? "在线"
                : "Online now"
              : zh
                ? "离线"
                : "Offline"}
          </span>
        </div>
        {player.bannedAt && player.banReason && (
          <div className="text-[11px] text-rose-600 dark:text-rose-300 mt-1 leading-relaxed">
            {zh ? "封禁理由" : "Ban reason"}: {player.banReason}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5 flex-wrap sm:justify-end">
        {player.bannedAt
          ? allowed("unban") && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg"
                onClick={() => onAction({ kind: "unban", player })}
              >
                <Undo2 className="h-3.5 w-3.5" /> {zh ? "解除封禁" : "Lift ban"}
              </Button>
            )
          : allowed("ban") && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg text-rose-600 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/10"
                onClick={() => onAction({ kind: "ban", player })}
              >
                <Ban className="h-3.5 w-3.5" /> {zh ? "封禁" : "Ban"}
              </Button>
            )}
        {allowed("promote") && !player.bannedAt && (
          <Button
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={() => onAction({ kind: "promote", player })}
          >
            <ShieldPlus className="h-3.5 w-3.5" />{" "}
            {zh ? "任命版主" : "Make moderator"}
          </Button>
        )}
        {allowed("demote") && (
          <Button
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={() => onAction({ kind: "demote", player })}
          >
            <ShieldMinus className="h-3.5 w-3.5" />{" "}
            {zh ? "撤销版主" : "Remove moderator"}
          </Button>
        )}
        {allowed("delete") && (
          <Button
            size="sm"
            variant="ghost"
            className="rounded-lg text-rose-600 dark:text-rose-300 hover:bg-rose-500/10"
            onClick={() => onAction({ kind: "delete", player })}
            title={zh ? "删除此账号" : "Delete this account"}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}

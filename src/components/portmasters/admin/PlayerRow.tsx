"use client";

import type { SelfUser } from "@/lib/api";
import type { AdminPlayer } from "@/lib/admin/actions";
import { canModerate, type ModerationAction } from "@/lib/admin/rules";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n";
import { Avatar, OnlineDot, Pill } from "../shared";
import { ACTION_LOOK } from "./AdminActionParts";
import type { PendingAction } from "./PlayerActionDialog";

function joinedOn(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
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
  const act = (kind: ModerationAction) => () => onAction({ kind, player });

  return (
    <li className="pm-card pm-account" data-selected={selected}>
      <label
        className={cn(
          "pm-tick",
          selectable ? "cursor-pointer" : "cursor-not-allowed opacity-35",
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
          checked={selected}
          disabled={!selectable}
          onChange={() => onToggle(player.id)}
          aria-label={
            zh ? `选中 ${player.displayName}` : `Select ${player.displayName}`
          }
        />
      </label>
      <span className="relative shrink-0">
        <Avatar hue={player.avatarHue} name={player.displayName} size={38} />
        <OnlineDot
          online={player.online}
          className="absolute -right-0.5 -bottom-0.5 size-2.5 ring-2 ring-card"
        />
      </span>

      <div className="pm-account-who">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="pm-wrap min-w-0 font-bold">
            {player.displayName}
          </span>
          <span className="pm-wrap min-w-0 text-xs text-muted-foreground">
            @{player.username}
          </span>
          {isMe && <Pill>{zh ? "你" : "you"}</Pill>}
          {player.role === "admin" && (
            <Pill tone="jade">{zh ? "管理员" : "Admin"}</Pill>
          )}
          {player.role === "moderator" && (
            <Pill tone="gold">{zh ? "版主" : "Moderator"}</Pill>
          )}
          {player.bannedAt && (
            <Pill tone="rose">{zh ? "已封禁" : "Banned"}</Pill>
          )}
        </div>
        <ul className="pm-account-facts">
          <li>
            {zh ? "名望" : "Renown"} {player.renownLevel}
          </li>
          <li>
            {zh
              ? `完成 ${player.voyagesCompleted} 段航程`
              : `${player.voyagesCompleted} ${
                  player.voyagesCompleted === 1 ? "voyage" : "voyages"
                }`}
          </li>
          <li>
            {zh ? "加入于" : "Joined"} {joinedOn(player.createdAt, locale)}
          </li>
          {/* The dot on the portrait already says so, and most are. */}
          <li className={player.online ? undefined : "sr-only"}>
            {player.online
              ? zh
                ? "在线"
                : "Online now"
              : zh
                ? "离线"
                : "Offline"}
          </li>
        </ul>
        {player.bannedAt && player.banReason && (
          <p className="pm-wrap text-xs text-vermilion-ink">
            {zh ? "封禁理由" : "Ban reason"}: {player.banReason}
          </p>
        )}
      </div>

      <div className="pm-account-actions">
        {player.bannedAt ? (
          <AccountAction
            kind="unban"
            show={allowed("unban")}
            label={zh ? "解除封禁" : "Lift ban"}
            onClick={act("unban")}
          />
        ) : (
          <AccountAction
            kind="ban"
            show={allowed("ban")}
            label={zh ? "封禁" : "Ban"}
            onClick={act("ban")}
          />
        )}
        <AccountAction
          kind="promote"
          show={allowed("promote") && !player.bannedAt}
          label={zh ? "任命版主" : "Make moderator"}
          onClick={act("promote")}
        />
        <AccountAction
          kind="demote"
          show={allowed("demote")}
          label={zh ? "撤销版主" : "Remove moderator"}
          onClick={act("demote")}
        />
        <AccountAction
          kind="delete"
          show={allowed("delete")}
          label={zh ? "删除" : "Delete"}
          title={zh ? "删除此账号" : "Delete this account"}
          onClick={act("delete")}
        />
      </div>
    </li>
  );
}

// One action on an account. The dangerous two are written in vermilion, so
// they never read as the ordinary choice in the row.
function AccountAction({
  kind,
  show,
  label,
  title,
  onClick,
}: {
  kind: ModerationAction;
  show: boolean;
  label: string;
  title?: string;
  onClick: () => void;
}) {
  if (!show) return null;
  const { icon: Icon, tone } = ACTION_LOOK[kind];
  return (
    <Button
      size="sm"
      variant="outline"
      className={cn(tone === "rose" && "text-vermilion-ink")}
      title={title}
      onClick={onClick}
    >
      <Icon /> {label}
    </Button>
  );
}

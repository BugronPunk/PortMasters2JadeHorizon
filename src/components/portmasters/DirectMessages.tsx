"use client";

import type { Socket } from "socket.io-client";
import { ChevronLeft, Loader2, MessageCircle } from "lucide-react";
import type { ChatMessage, PublicUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n";
import { ChatPanel } from "./ChatPanel";
import { Avatar, EmptyState } from "./shared";

/**
 * Private messages, in the lobby and aboard a voyage: a list of captains to
 * write to, or the conversation with the one who was picked.
 */
export function DirectMessages({
  socket,
  me,
  target,
  history,
  loading,
  candidates,
  unread,
  onPick,
  onClear,
}: {
  socket: Socket | null;
  me: PublicUser;
  target: PublicUser | null;
  history: ChatMessage[];
  loading?: boolean;
  candidates: PublicUser[];
  // Captains whose message has not been opened yet.
  unread?: ReadonlySet<string>;
  onPick: (user: PublicUser) => void;
  onClear: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  // The same captain can arrive from two lists, a roster and who is online.
  const seen = new Map<string, PublicUser>();
  for (const c of candidates)
    if (c.id !== me.id && !seen.has(c.id)) seen.set(c.id, c);
  const list = Array.from(seen.values());

  if (target) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b border-border px-2.5 py-1.5">
          <Avatar hue={target.avatarHue} name={target.displayName} size={26} />
          <span className="min-w-0 flex-1 truncate text-sm font-bold">
            {target.displayName}
          </span>
          <Button variant="ghost" size="sm" onClick={onClear}>
            <ChevronLeft /> {zh ? "更换" : "Switch"}
          </Button>
        </div>
        {loading ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {zh ? "加载中…" : "Loading…"}
          </div>
        ) : (
          <div className="min-h-0 flex-1">
            <ChatPanel
              socket={socket}
              me={me}
              mode="dm"
              other={target}
              initialMessages={history}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pm-scroll pm-fades h-full overflow-y-auto p-2">
      {list.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          className="h-full"
          title={
            zh ? "此刻没有其他船长在线" : "No other captains online right now"
          }
          hint={
            zh
              ? "他们上线后会出现在这里。"
              : "They'll appear here once they are."
          }
        />
      ) : (
        <>
          <p className="px-1.5 pt-0.5 pb-1.5 text-xs text-muted-foreground">
            {zh
              ? "选择一位船长私下交谈"
              : "Pick a captain to message privately"}
          </p>
          <ul className="space-y-1">
            {list.map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => onPick(u)}
                  className="pm-pressable flex min-h-(--control-h) w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-primary/[0.07]"
                >
                  <Avatar hue={u.avatarHue} name={u.displayName} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="pm-wrap block text-sm leading-tight font-semibold">
                      {u.displayName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      @{u.username}
                    </span>
                  </span>
                  {unread?.has(u.id) && (
                    <span className="pm-chip" data-tone="rose" data-solid>
                      {zh ? "新" : "New"}
                    </span>
                  )}
                  <MessageCircle
                    aria-hidden
                    className="size-4 text-muted-foreground"
                  />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

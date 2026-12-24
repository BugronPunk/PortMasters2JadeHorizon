"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { ChatMessage, PublicUser } from "@/lib/api";
import type { Socket } from "socket.io-client";
import { Avatar, EmptyState } from "./shared";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  ArrowDown,
  Loader2,
  MessageCircle,
  SendHorizontal,
} from "lucide-react";
import { clockTime, cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { uiWords, type Notify } from "@/lib/notice";
import { useStickToBottom } from "@/lib/useStickToBottom";

/**
 * A self contained chat surface. Three modes: room, messages broadcast to a
 * room channel (socket `chat:room`); lobby, messages broadcast to every
 * captain in the main lobby (socket `chat:lobby`); dm, one to one messages
 * with another user (socket `chat:dm`).
 *
 * The socket is passed in (shared singleton). Initial history is fetched
 * via REST; live messages arrive over the socket.
 */
export function ChatPanel({
  socket,
  me,
  mode,
  roomId,
  other,
  initialMessages,
  className,
  disabled,
  notify,
}: {
  socket: Socket | null;
  me: PublicUser;
  mode: "room" | "lobby" | "dm";
  roomId?: string;
  other?: PublicUser;
  initialMessages?: ChatMessage[];
  className?: string;
  // [MANIFEST 14: Harbor Watch] Set only for the room mode instance, only
  // while the host has muted this captain. A muted captain keeps reading
  // room chat live same as anyone; they just can't post to it until the
  // voyage ends, which is enforced again server side regardless of this
  // prop, so a stale client can never actually post past the block.
  disabled?: boolean;
  // Where a refused message is reported. Only the room mode has any.
  notify?: Notify;
}) {
  const { locale } = useLocale();
  const t = (k: string) => uiString(k, locale);
  const [messages, setMessages] = useState<ChatMessage[]>(
    initialMessages ?? [],
  );
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  // Seed with initial messages if they change (e.g. switching DM target, or
  // the parent's history fetch resolving after this already mounted). Done as
  // a render time adjustment rather than in an effect: React throws away the
  // in progress render and immediately rerenders with the new state, instead
  // of committing one pass and then cascading a second one, which is what an
  // effect calling setState synchronously does (react-hooks/set-state-in-effect).
  const seedKey = `${mode}:${roomId ?? ""}:${other?.id ?? ""}`;
  const [seed, setSeed] = useState<{
    key: string;
    source: ChatMessage[] | undefined;
  }>({ key: seedKey, source: initialMessages });
  if (seed.key !== seedKey || seed.source !== initialMessages) {
    setSeed({ key: seedKey, source: initialMessages });
    setMessages(initialMessages ?? []);
  }

  // Someone reading back through the log stays exactly where they were, and
  // gets a quiet "New messages" control to return with.
  const { ref, away, onScroll, toBottom } = useStickToBottom<HTMLDivElement>(
    messages,
    seedKey,
  );
  // How far they had read when they left the newest line, so the way back
  // only speaks of new messages when there are some.
  const [read, setRead] = useState(messages.length);
  if (!away && read !== messages.length) setRead(messages.length);

  // Live socket listeners.
  useEffect(() => {
    if (!socket) return;
    // Dedupe against the list itself rather than a separate ref of seen ids.
    // Returning `prev` untouched for a message already present means React
    // bails out on the identical reference, so a duplicate costs no rerender.
    const add = (message: ChatMessage) =>
      setMessages((prev) =>
        prev.some((m) => m.id === message.id)
          ? prev
          : [...prev, { ...message, mine: message.sender.id === me.id }],
      );
    const onRoom = (data: { roomId: string; message: ChatMessage }) => {
      if (mode !== "room" || data.roomId !== roomId) return;
      add(data.message);
    };
    const onLobby = (data: { message: ChatMessage }) => {
      if (mode !== "lobby") return;
      add(data.message);
    };
    const onDm = (message: ChatMessage) => {
      if (mode !== "dm") return;
      const involvesMe =
        message.sender.id === me.id || message.recipient?.id === me.id;
      if (!involvesMe) return;
      // Only show if this DM is between me and `other`.
      const otherId = other?.id;
      const peerId =
        message.sender.id === me.id ? message.recipient?.id : message.sender.id;
      if (otherId && peerId !== otherId) return;
      add(message);
    };
    // [MANIFEST 14: Harbor Watch] Defensive: the disabled prop already hides
    // the input the moment a mute takes effect, so this should be
    // unreachable in ordinary use. It only ever fires for a stale client.
    const onMuted = (data: { roomId: string }) => {
      if (mode !== "room" || data.roomId !== roomId) return;
      notify?.({
        tone: "bad",
        title: uiWords("youre_muted"),
        text: uiWords("muted_desc"),
      });
    };
    socket.on("chat:room", onRoom);
    socket.on("chat:lobby", onLobby);
    socket.on("chat:dm", onDm);
    socket.on("chat:muted", onMuted);
    return () => {
      socket.off("chat:room", onRoom);
      socket.off("chat:lobby", onLobby);
      socket.off("chat:dm", onDm);
      socket.off("chat:muted", onMuted);
    };
  }, [socket, mode, roomId, other?.id, me.id, notify]);

  function send() {
    const content = input.trim();
    // With no line to carry it, the message stays in the field.
    if (!content || sending || !socket?.connected || !navigator.onLine) return;
    setSending(true);
    toBottom();
    let sent = false;
    try {
      if (mode === "room" && roomId) {
        socket.emit("chat:room", { roomId, content });
        sent = true;
      } else if (mode === "lobby") {
        socket.emit("chat:lobby", { content });
        sent = true;
      } else if (mode === "dm" && other) {
        socket.emit("chat:dm", { recipientId: other.id, content });
        sent = true;
      }
      if (sent) setInput("");
    } finally {
      setSending(false);
    }
  }

  const emptyTitle =
    mode === "dm" ? t("private_channel") : t("harbor_quiet_chat");
  const emptyHint = mode === "dm" ? t("no_dm_yet") : t("say_hello");

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      <div className="pm-chat-log relative min-h-0 flex-1">
        <div
          ref={ref}
          onScroll={onScroll}
          role="log"
          aria-label={mode === "dm" ? t("direct_messages") : t("harbor_chat")}
          className="pm-scroll pm-fades h-full space-y-2.5 overflow-x-hidden overflow-y-auto px-3 py-3"
        >
          {messages.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title={emptyTitle}
              hint={emptyHint}
              className="h-full"
            />
          ) : (
            messages.map((m) => {
              const mine = m.sender.id === me.id;
              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={cn(
                    "flex min-w-0 items-end gap-2",
                    mine && "flex-row-reverse",
                  )}
                >
                  {!mine && (
                    <Avatar
                      hue={m.sender.avatarHue}
                      name={m.sender.displayName}
                      size={26}
                    />
                  )}
                  <div
                    className={cn(
                      "flex max-w-[82%] min-w-0 flex-col gap-0.5",
                      mine ? "items-end" : "items-start",
                    )}
                  >
                    <span className="flex max-w-full min-w-0 items-baseline gap-1.5 px-1 text-2xs text-muted-foreground">
                      {!mine && (
                        <span className="min-w-0 truncate font-bold">
                          {m.sender.displayName}
                        </span>
                      )}
                      <span className="pm-num shrink-0">
                        {clockTime(m.createdAt, locale)}
                      </span>
                    </span>
                    <div
                      className={cn(
                        "pm-wrap max-w-full min-w-0 rounded-xl px-3 py-1.5 text-sm leading-snug",
                        mine
                          ? "pm-grad-primary rounded-br-md text-white"
                          : "rounded-bl-md border border-[var(--brass-line)] bg-[var(--paper-solid)] text-foreground",
                      )}
                    >
                      {m.content}
                    </div>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
        {away && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
            <Button
              size="sm"
              className="pointer-events-auto"
              onClick={toBottom}
            >
              <ArrowDown />{" "}
              {t(messages.length > read ? "new_messages" : "to_latest")}
            </Button>
          </div>
        )}
      </div>

      {disabled ? (
        <p className="pm-wrap shrink-0 border-t border-border bg-inset px-3 py-2.5 text-center text-xs text-muted-foreground">
          {t("muted_desc")}
        </p>
      ) : (
        <div className="flex shrink-0 items-center gap-2 border-t border-border p-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // Enter also accepts a word from a Chinese or Japanese keyboard,
              // which must not send the half written line around it.
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={
              mode === "dm"
                ? `${t("send")} ${other?.displayName ?? ""}…`
                : t("message_harbor")
            }
            maxLength={1000}
            enterKeyHint="send"
            aria-label={mode === "dm" ? t("send") : t("message_harbor")}
          />
          <Button
            size="icon"
            onClick={send}
            disabled={!input.trim() || sending}
            aria-label={locale === "zh" ? "发送消息" : "Send message"}
          >
            {sending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <SendHorizontal />
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

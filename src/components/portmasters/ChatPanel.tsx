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
import { translate } from "@/lib/i18n/strings";
import { uiWords, type Notify } from "@/lib/notice";
import { useStickToBottom } from "@/lib/useStickToBottom";

export function ChatPanel({
  socket,
  me,
  mode,
  roomId,
  other,
  initialMessages,
  loading,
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
  loading?: boolean;
  className?: string;
  disabled?: boolean;
  notify?: Notify;
}) {
  const { locale } = useLocale();
  const t = translate(locale);
  const [messages, setMessages] = useState<ChatMessage[]>(
    initialMessages ?? [],
  );
  const [input, setInput] = useState("");
  // A delayed history response can overlap messages already delivered by socket.
  const seedKey = `${mode}:${roomId ?? ""}:${other?.id ?? ""}`;
  const [seed, setSeed] = useState<{
    key: string;
    source: ChatMessage[] | undefined;
  }>({ key: seedKey, source: initialMessages });
  if (seed.key !== seedKey || seed.source !== initialMessages) {
    setSeed({ key: seedKey, source: initialMessages });
    const history = initialMessages ?? [];
    if (seed.key !== seedKey) {
      setInput("");
      setMessages(history);
    } else {
      const known = new Set(history.map((m) => m.id));
      setMessages([...history, ...messages.filter((m) => !known.has(m.id))]);
    }
  }

  const { ref, away, onScroll, toBottom } = useStickToBottom<HTMLDivElement>(
    messages,
    seedKey,
  );
  const [read, setRead] = useState(messages.length);
  if (!away && read !== messages.length) setRead(messages.length);

  useEffect(() => {
    if (!socket) return;
    const add = (message: ChatMessage) =>
      setMessages((prev) =>
        prev.some((m) => m.id === message.id) ? prev : [...prev, message],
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
      const otherId = other?.id;
      const peerId =
        message.sender.id === me.id ? message.recipient?.id : message.sender.id;
      if (otherId && peerId !== otherId) return;
      add(message);
    };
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
    if (!content || !socket?.connected || !navigator.onLine) return;
    if (mode === "room" && roomId && !disabled)
      socket.emit("chat:room", { roomId, content });
    else if (mode === "lobby") socket.emit("chat:lobby", { content });
    else if (mode === "dm" && other)
      socket.emit("chat:dm", { recipientId: other.id, content });
    else return;
    toBottom();
    setInput("");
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
          {loading && messages.length === 0 ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {locale === "zh" ? "加载中…" : "Loading…"}
            </div>
          ) : messages.length === 0 ? (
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
                      data-mine={mine || undefined}
                      className={cn(
                        "pm-said pm-wrap",
                        mine && "pm-grad-primary text-white",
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
              // Let Enter commit the IME composition before it sends a message.
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={
              mode === "dm"
                ? locale === "zh"
                  ? `给${other?.displayName ?? ""}发私信…`
                  : `Message ${other?.displayName ?? ""}…`
                : t("message_harbor")
            }
            maxLength={1000}
            enterKeyHint="send"
            aria-label={mode === "dm" ? t("send") : t("message_harbor")}
          />
          <Button
            size="icon"
            onClick={send}
            disabled={!input.trim()}
            aria-label={locale === "zh" ? "发送消息" : "Send message"}
          >
            <SendHorizontal />
          </Button>
        </div>
      )}
    </div>
  );
}

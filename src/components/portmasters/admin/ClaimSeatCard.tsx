"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, type SelfUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { Avatar } from "../shared";

// What an ordinary player sees at /admin. While nobody holds the seat, it
// is the form for presenting the admin key; once someone does, it is a
// closed door, because the seat is claimed exactly once and the key never
// moves it. Moderators never see this at all, since a moderator badge is
// handed out from the console by the admin, not claimed with a key.
export function ClaimSeatCard({
  me,
  configured,
  seatTaken,
  onClaimed,
}: {
  me: SelfUser;
  configured: boolean;
  seatTaken: boolean;
  onClaimed: () => void;
}) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { locale } = useLocale();
  const zh = locale === "zh";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!key.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.admin.claim(key.trim());
      toast.success(zh ? "管理员席位已归你所有" : "The admin seat is yours", {
        description: zh
          ? "从今往后，你就是这款游戏唯一的管理员。"
          : "You are the game's one admin, from now on.",
      });
      setKey("");
      onClaimed();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : zh
            ? "出了点问题"
            : "Something went wrong";
      setError(zh ? localizeServerText(message, "zh") : message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="pm-glass-strong rounded-3xl p-7 sm:p-8"
    >
      <div className="flex flex-col items-center text-center mb-6">
        <div className="pm-grad-primary h-14 w-14 rounded-2xl flex items-center justify-center shadow-lg mb-3">
          <ShieldCheck className="h-7 w-7 text-white" />
        </div>
        <h1 className="text-lg font-bold tracking-tight">
          {zh ? "港务衙门" : "Harbor Office"}
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          {zh
            ? "整款游戏的管理事务都在这里。"
            : "Moderation for the whole game lives here."}
        </p>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] px-3 py-2.5 mb-5">
        <Avatar hue={me.avatarHue} name={me.displayName} size={30} />
        <div className="min-w-0 leading-tight">
          <div className="text-sm font-medium truncate">{me.displayName}</div>
          <div className="text-[10px] text-muted-foreground">
            @{me.username}
          </div>
        </div>
      </div>

      {!configured ? (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-sm px-3.5 py-3 leading-relaxed">
          {zh ? (
            <>
              本服务器未配置管理员密钥，港务衙门暂不开放。请在服务器环境中设置{" "}
              <code className="font-mono text-xs">ADMIN_KEY</code>{" "}
              并重启服务器，即可开启此门。
            </>
          ) : (
            <>
              This server has no admin key configured, so the office is closed.
              Set <code className="font-mono text-xs">ADMIN_KEY</code> in the
              server environment and restart it to open the door.
            </>
          )}
        </div>
      ) : seatTaken ? (
        <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] text-sm text-muted-foreground px-3.5 py-3 leading-relaxed">
          {zh
            ? "这款游戏已有管理员，且席位永不转手。版主由管理员在港务衙门内部任命，如需职衔，请向他们申请。"
            : "The game already has its admin, and the seat never changes hands. Moderators are appointed by the admin from inside the office, so if you need a badge, ask them."}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">
              {zh ? "管理员密钥" : "Admin key"}
            </Label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={
                  zh
                    ? "服务器环境中配置的密钥"
                    : "the key from the server environment"
                }
                autoComplete="off"
                autoFocus
                className="h-11 pl-9"
              />
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {zh
                ? "第一个出示密钥的账号将成为这款游戏唯一的管理员，且永久有效。席位此后不再转移，请用你打算长期使用的账号出示密钥。"
                : "The first account to present the key becomes the game's one admin, for good. The seat never moves afterwards, so present it from the account you mean to keep."}
            </p>
          </div>
          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-300 text-sm px-3.5 py-2.5">
              {error}
            </div>
          )}
          <Button
            type="submit"
            disabled={busy || !key.trim()}
            className="w-full h-11 pm-grad-primary hover:opacity-95 text-white font-semibold rounded-xl"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <ShieldCheck className="h-4 w-4 mr-1" />{" "}
                {zh ? "就任管理员" : "Take the seat"}
              </>
            )}
          </Button>
        </form>
      )}
    </motion.div>
  );
}

"use client";

import { useState } from "react";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, apiErrorText, type SelfUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/lib/i18n";
import { useMediaQuery } from "@/lib/useLayoutMode";
import { Avatar, Notice, showNotice } from "../shared";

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
  const [error, setError] = useState<unknown>(null);
  const { locale } = useLocale();
  const zh = locale === "zh";
  // On a touch screen the keyboard waits until the field is tapped.
  const autoFocus = !useMediaQuery("(pointer: coarse)");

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
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3.5 short:gap-2.5">
      <div className="flex items-center gap-3">
        <span className="pm-icon size-11 short:size-9" aria-hidden>
          <ShieldCheck />
        </span>
        <div className="min-w-0">
          <h1 className="pm-serif text-xl leading-tight font-semibold">
            {zh ? "港务衙门" : "Harbor Office"}
          </h1>
          <p className="pm-wrap text-xs text-muted-foreground">
            {zh
              ? "整款游戏的管理事务都在这里。"
              : "Moderation for the whole game lives here."}
          </p>
        </div>
      </div>

      <div className="pm-inset flex items-center gap-2.5 px-3 py-2">
        <Avatar hue={me.avatarHue} name={me.displayName} size={30} />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-bold">{me.displayName}</div>
          <div className="truncate text-xs text-muted-foreground">
            @{me.username}
          </div>
        </div>
      </div>

      {!configured ? (
        <Notice tone="amber">
          {zh ? (
            <>
              本服务器未配置管理员密钥，港务衙门暂不开放。请在服务器环境中设置{" "}
              <code className="font-mono">ADMIN_KEY</code>{" "}
              并重启服务器，即可开启此门。
            </>
          ) : (
            <>
              This server has no admin key configured, so the office is closed.
              Set <code className="font-mono">ADMIN_KEY</code> in the server
              environment and restart it to open the door.
            </>
          )}
        </Notice>
      ) : seatTaken ? (
        <Notice tone="tide">
          {zh
            ? "这款游戏已有管理员，且席位永不转手。版主由管理员在港务衙门内部任命，如需职衔，请向他们申请。"
            : "The game already has its admin, and the seat never changes hands. Moderators are appointed by the admin from inside the office, so if you need a badge, ask them."}
        </Notice>
      ) : (
        <form onSubmit={submit} className="grid gap-3 short:gap-2">
          <Field label={zh ? "管理员密钥" : "Admin key"}>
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
              autoFocus={autoFocus}
            />
          </Field>
          <p className="pm-wrap text-xs text-muted-foreground">
            {zh
              ? "第一个出示密钥的账号将成为这款游戏唯一的管理员，且永久有效。席位此后不再转移，请用你打算长期使用的账号出示密钥。"
              : "The first account to present the key becomes the game's one admin, for good. The seat never moves afterwards, so present it from the account you mean to keep."}
          </p>
          {error != null && (
            <Notice ref={showNotice} tone="rose">
              {apiErrorText(
                error,
                locale,
                "Something went wrong",
                "出了点问题",
              )}
            </Notice>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={busy || !key.trim()}
            className="w-full"
          >
            {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}
            {zh ? "就任管理员" : "Take the seat"}
          </Button>
        </form>
      )}
    </div>
  );
}

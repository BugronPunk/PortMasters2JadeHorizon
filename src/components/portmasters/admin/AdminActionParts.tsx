"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { apiErrorText } from "@/lib/api";
import { BAN_REASON_MAX_LENGTH } from "@/lib/admin/rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "@/components/ui/dialog";
import type { Locale } from "@/lib/i18n";

// The shared pieces of the two moderation dialogs: the error handling that
// notices an authority refusal, the reason and typed confirmation fields,
// the error notice, and the footer. The two dialogs keep their own copy,
// validation and action calls.

function errorMessage(err: unknown): string {
  return err &&
    typeof err === "object" &&
    "en" in err &&
    typeof err.en === "string"
    ? err.en
    : err instanceof Error
      ? err.message
      : "";
}

// The server refused on grounds of authority, which usually means this
// account's own role changed while the console was open.
export function isAdminForbiddenError(err: unknown): boolean {
  return /only the admin|moderators and the admin|this door/i.test(
    errorMessage(err),
  );
}

export function AdminReasonField({
  label,
  value,
  placeholder,
  onChange,
  onEnter,
}: {
  label: ReactNode;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <Label className="text-sm font-medium">{label}</Label>
        <span className="text-[10px] text-muted-foreground">
          {value.length}/{BAN_REASON_MAX_LENGTH}
        </span>
      </div>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={BAN_REASON_MAX_LENGTH}
        placeholder={placeholder}
        autoFocus
        onKeyDown={(e) => e.key === "Enter" && onEnter()}
      />
    </div>
  );
}

export function AdminTypedConfirmField({
  label,
  value,
  placeholder,
  onChange,
  onEnter,
}: {
  label: ReactNode;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">{label}</Label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        autoFocus
        onKeyDown={(e) => e.key === "Enter" && onEnter()}
      />
    </div>
  );
}

export function AdminErrorNotice({
  error,
  locale,
}: {
  error: unknown;
  locale: Locale;
}) {
  if (error == null) return null;
  return (
    <div className="rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs px-3 py-2">
      {apiErrorText(error, locale, "Something went wrong", "出了点问题")}
    </div>
  );
}

export function AdminDialogFooter({
  busy,
  zh,
  destructive,
  confirmLabel,
  canConfirm,
  onCancel,
  onConfirm,
}: {
  busy: boolean;
  zh: boolean;
  destructive: boolean;
  confirmLabel: string;
  canConfirm: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <DialogFooter>
      <Button variant="ghost" onClick={onCancel} disabled={busy}>
        {zh ? "取消" : "Cancel"}
      </Button>
      <Button
        variant={destructive ? "destructive" : "default"}
        onClick={onConfirm}
        disabled={!canConfirm}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : confirmLabel}
      </Button>
    </DialogFooter>
  );
}

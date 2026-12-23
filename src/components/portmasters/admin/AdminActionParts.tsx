"use client";

import type { ReactNode } from "react";
import {
  Ban,
  Download,
  Eraser,
  Loader2,
  ShieldCheck,
  ShieldMinus,
  ShieldPlus,
  Trash2,
  Undo2,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { apiErrorText } from "@/lib/api";
import { BAN_REASON_MAX_LENGTH, type LoggedAction } from "@/lib/admin/rules";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DialogFooter } from "@/components/ui/dialog";
import type { Locale } from "@/lib/i18n";
import { Notice, type Tone } from "../shared";

// The shared pieces of the office's dialogs: the look of each action, the
// error handling that notices an authority refusal, the reason and typed
// confirmation fields, and the footer. Every dialog keeps its own copy,
// validation and action calls.

// One icon and one tone per action, the same on its button, at the head of
// its dialog and beside its line in the log.
export const ACTION_LOOK: Record<
  LoggedAction,
  { icon: LucideIcon; tone: Tone }
> = {
  ban: { icon: Ban, tone: "rose" },
  unban: { icon: Undo2, tone: "jade" },
  delete: { icon: Trash2, tone: "rose" },
  promote: { icon: ShieldPlus, tone: "gold" },
  demote: { icon: ShieldMinus, tone: "ink" },
  claim: { icon: ShieldCheck, tone: "jade" },
  clear_log: { icon: Eraser, tone: "ink" },
  export: { icon: Download, tone: "tide" },
  import: { icon: Upload, tone: "violet" },
};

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
}: {
  label: ReactNode;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field
      label={label}
      hint={
        <span className="pm-num">
          {value.length}/{BAN_REASON_MAX_LENGTH}
        </span>
      }
    >
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={BAN_REASON_MAX_LENGTH}
        placeholder={placeholder}
        autoComplete="off"
      />
    </Field>
  );
}

export function AdminTypedConfirmField({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: ReactNode;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />
    </Field>
  );
}

// What the server answered, in the footer, where it is on screen however far
// the body of the dialog has scrolled.
export function AdminErrorNotice({
  error,
  locale,
}: {
  error: unknown;
  locale: Locale;
}) {
  if (error == null) return null;
  return (
    <Notice tone="rose" className="w-full">
      {apiErrorText(error, locale, "Something went wrong", "出了点问题")}
    </Notice>
  );
}

// The confirming button submits the form around the dialog, so pressing Enter
// in a field does the same thing as pressing the button.
export function AdminDialogFooter({
  busy,
  destructive,
  confirmLabel,
  canConfirm,
  onCancel,
  error,
  locale,
}: {
  busy: boolean;
  destructive: boolean;
  confirmLabel: string;
  canConfirm: boolean;
  onCancel: () => void;
  error: unknown;
  locale: Locale;
}) {
  return (
    <DialogFooter>
      <AdminErrorNotice error={error} locale={locale} />
      <Button
        type="button"
        variant="secondary"
        onClick={onCancel}
        disabled={busy}
      >
        {locale === "zh" ? "取消" : "Cancel"}
      </Button>
      <Button
        type="submit"
        variant={destructive ? "destructive" : "default"}
        disabled={!canConfirm}
      >
        {busy && <Loader2 className="animate-spin" />}
        {confirmLabel}
      </Button>
    </DialogFooter>
  );
}

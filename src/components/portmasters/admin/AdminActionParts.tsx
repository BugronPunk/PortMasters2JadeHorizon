"use client";

import { useState, type ReactNode } from "react";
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
import { apiErrorText, isForbidden } from "@/lib/api";
import { BAN_REASON_MAX_LENGTH, type LoggedAction } from "@/lib/admin/rules";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLocale, type Locale } from "@/lib/i18n";
import { Notice, type Tone } from "../shared";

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

export type ActionCopy = {
  title: string;
  description: string;
  confirm: string;
  destructive: boolean;
};

export function AdminActionDialog({
  action,
  copy,
  subject,
  ready,
  confirmLabel = copy.confirm,
  perform,
  onClose,
  onForbidden,
  children,
}: {
  action: LoggedAction;
  copy: ActionCopy;
  subject: ReactNode;
  ready: boolean;
  confirmLabel?: string;
  perform: () => Promise<void>;
  onClose: () => void;
  onForbidden: () => void;
  children: ReactNode;
}) {
  const { locale } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { icon: Icon, tone } = ACTION_LOOK[action];
  const canConfirm = ready && !busy;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await perform();
    } catch (err) {
      setError(err);
      if (isForbidden(err)) onForbidden();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            if (canConfirm) void confirm();
          }}
        >
          <DialogHeader icon={<Icon />} data-tone={tone}>
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>{subject}</DialogDescription>
          </DialogHeader>
          <DialogBody>{children}</DialogBody>
          <DialogFooter>
            <AdminErrorNotice error={error} locale={locale} />
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={busy}
            >
              {locale === "zh" ? "取消" : "Cancel"}
            </Button>
            <Button
              type="submit"
              variant={copy.destructive ? "destructive" : "default"}
              disabled={!canConfirm}
            >
              {busy && <Loader2 className="animate-spin" />}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function banReasonGiven(reason: string): boolean {
  return reason.trim().length > 0 && reason.length <= BAN_REASON_MAX_LENGTH;
}

export function ModeratorBanNotice() {
  const { locale } = useLocale();
  return (
    <Notice tone="amber">
      {locale === "zh"
        ? "封禁会撤销版主职衔，解封后需重新任命。"
        : "A ban removes the moderator badge. Lifting the ban leaves the captain without it until reappointed."}
    </Notice>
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

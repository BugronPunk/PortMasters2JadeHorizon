"use client";

import { useState } from "react";
import { Eraser, Loader2, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { api, apiErrorText } from "@/lib/api";
import type { ModerationLogEntry } from "@/lib/admin/actions";
import type { LoggedAction } from "@/lib/admin/rules";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { EmptyState, PanelHeading, Pill } from "../shared";
import { ACTION_LOOK } from "./AdminActionParts";

const VERB: Record<LoggedAction, string> = {
  ban: "banned",
  unban: "lifted the ban on",
  delete: "deleted the account of",
  promote: "made a moderator of",
  demote: "removed the moderator badge from",
  claim: "took the admin seat",
  clear_log: "cleared the moderation log",
  export: "exported the captain roster",
  import: "imported a captain roster",
};

const VERB_ZH: Record<LoggedAction, string> = {
  ban: "封禁了",
  unban: "解除了封禁：",
  delete: "删除了账号：",
  promote: "任命为版主：",
  demote: "撤销了版主职衔：",
  claim: "认领了管理员席位",
  clear_log: "清空了审核日志",
  export: "导出了船长名册",
  import: "导入了船长名册",
};

// The entries whose actor and target are the same account (a claim, a log
// clear, the roster moving out or in), where naming the target again would
// only read as a stutter.
const SELF_TARGETED: ReadonlySet<LoggedAction> = new Set([
  "claim",
  "clear_log",
  "export",
  "import",
]);

function when(iso: string, zh: boolean): string {
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return zh ? "刚刚" : "just now";
  if (minutes < 60) return zh ? `${minutes} 分钟前` : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return zh ? `${hours} 小时前` : `${hours} h ago`;
  return d.toLocaleDateString(zh ? "zh-CN" : "en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ModerationLog({
  entries,
  loading,
  canClear,
  hidden,
  onCleared,
}: {
  entries: ModerationLogEntry[];
  loading: boolean;
  // Only the admin may clear the log; the button simply is not there for a
  // moderator, matching the door the server keeps on DELETE /api/admin/log.
  canClear: boolean;
  // On a screen with room for one panel, the log waits behind its tab.
  hidden: boolean;
  onCleared: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const { locale } = useLocale();
  const zh = locale === "zh";

  async function clear() {
    setClearing(true);
    try {
      const { removed } = await api.admin.clearLog();
      toast.success(zh ? "审核日志已清空" : "Moderation log cleared", {
        description: zh
          ? `已移除 ${removed} 条记录。这次清空本身已成为日志的第一条。`
          : `${removed} ${removed === 1 ? "entry" : "entries"} removed. The clear itself is now the log's first entry.`,
      });
      setConfirming(false);
      onCleared();
    } catch (err) {
      toast.error(zh ? "无法清空日志" : "Could not clear the log", {
        description: apiErrorText(
          err,
          locale,
          "Something went wrong",
          "出了点问题",
        ),
      });
    } finally {
      setClearing(false);
    }
  }

  return (
    <section
      data-slot-name="log"
      hidden={hidden}
      className="pm-panel pm-side"
      aria-label={zh ? "审核日志" : "Moderation log"}
    >
      <div className="pm-side-head">
        <PanelHeading
          icon={ScrollText}
          tone="gold"
          title={zh ? "审核日志" : "Moderation log"}
          subtitle={
            zh
              ? "此处的每一项操作都会记录在日志中，并署上你的名字。"
              : "Every action here is written to the log with your name on it."
          }
          className="flex-1 flex-nowrap"
        />
        <Pill tone="gold" className="pm-num shrink-0 self-start">
          {entries.length}
        </Pill>
      </div>

      <div className="pm-side-body pm-scroll">
        {entries.length === 0 ? (
          loading ? (
            <p className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {zh ? "正在翻开日志…" : "Opening the ledger…"}
            </p>
          ) : (
            <EmptyState
              icon={ScrollText}
              className="h-full"
              title={zh ? "尚无任何记录" : "Nothing recorded yet"}
              hint={
                zh
                  ? "每一次封禁、职衔变更、删除、导出与导入都会出现在这里，最新的在最前。"
                  : "Every ban, role change, deletion, export and import will show up here, newest first."
              }
            />
          )
        ) : (
          <ol className="divide-y divide-(--line)">
            {entries.map((e) => {
              const look = ACTION_LOOK[e.action];
              const Icon = look?.icon ?? ScrollText;
              return (
                <li key={e.id} className="flex items-start gap-2.5 py-2.5">
                  <span
                    className="pm-icon size-7 rounded-full text-sm [&_svg]:size-3.5"
                    data-tone={look?.tone ?? "ink"}
                    aria-hidden
                  >
                    <Icon />
                  </span>
                  <div className="pm-wrap min-w-0 flex-1 text-sm leading-snug">
                    <strong>{e.actorName}</strong>{" "}
                    {zh
                      ? (VERB_ZH[e.action] ?? e.action)
                      : (VERB[e.action] ?? e.action)}
                    {!SELF_TARGETED.has(e.action) && (
                      <>
                        {" "}
                        <strong>{e.targetName}</strong>
                      </>
                    )}
                    {e.reason && (
                      <span className="text-muted-foreground">
                        {" "}
                        · {zh ? localizeServerText(e.reason, "zh") : e.reason}
                      </span>
                    )}
                    <time
                      dateTime={e.createdAt}
                      className="mt-0.5 block text-xs text-muted-foreground"
                    >
                      {when(e.createdAt, zh)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {canClear && entries.length > 0 && (
        <div className="pm-side-foot justify-end">
          <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
            <Eraser /> {zh ? "清空日志" : "Clear log"}
          </Button>
        </div>
      )}

      <Dialog
        open={confirming}
        onOpenChange={(open) => !open && !clearing && setConfirming(false)}
      >
        <DialogContent size="sm">
          <DialogHeader icon={<Eraser />} data-tone="rose">
            <DialogTitle>
              {zh ? "清空审核日志？" : "Clear the moderation log?"}
            </DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="pm-wrap text-sm">
              {zh
                ? "所有记录都会被删除，并会在原处写入一条新记录，注明是你清空的、共移除了多少条，因此清空这一动作本身永远留有记录。"
                : "Every entry is removed. One new entry is written in its place recording that you cleared it and how many entries went, so the clear itself always stays on record."}
            </p>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setConfirming(false)}
              disabled={clearing}
            >
              {zh ? "取消" : "Cancel"}
            </Button>
            <Button variant="destructive" onClick={clear} disabled={clearing}>
              {clearing && <Loader2 className="animate-spin" />}
              {zh ? "清空日志" : "Clear log"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

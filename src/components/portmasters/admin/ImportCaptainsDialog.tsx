"use client";

// Importing a captain roster, in three steps the admin can always see the
// end of: choose a file, read what it would change, then import. The file
// is checked in the browser the moment it is chosen (the same readCaptainFile
// the server runs), so a broken file is explained at once and never sent.
// A valid one goes to the server as a preview first, and nothing is written
// until the admin confirms what that preview shows.
import { useRef, useState, type ReactNode } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, apiErrorText } from "@/lib/api";
import {
  CAPTAIN_FILE_MAX_BYTES,
  describeProblem,
  readCaptainFile,
  type ImportProblem,
  type ImportReport,
} from "@/lib/admin/captainFile";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n";

type Step =
  | { kind: "pick" }
  | { kind: "reading" }
  | { kind: "problems"; problems: ImportProblem[]; problemCount: number }
  | { kind: "preview"; file: unknown; report: ImportReport };

function captainCount(n: number, zh: boolean): string {
  return zh ? `${n} 位船长` : `${n} ${n === 1 ? "captain" : "captains"}`;
}

// The four counts, labelled the same way in the preview and the toast.
function tallies(report: ImportReport, zh: boolean) {
  return [
    { label: zh ? "新建" : "New", value: report.created.length },
    { label: zh ? "更新" : "Updated", value: report.updated.length },
    { label: zh ? "未变" : "Unchanged", value: report.unchanged },
    { label: zh ? "跳过" : "Skipped", value: report.skipped.length },
  ];
}

export function ImportCaptainsDialog({
  onClose,
  onDone,
  onFailed,
}: {
  onClose: () => void;
  onDone: () => void;
  // Called on any server refusal. The console answers by asking the server
  // for this account's role, which is cheap and changes the view only if
  // the role really did change while the dialog was open.
  onFailed: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ kind: "pick" });
  const [fileName, setFileName] = useState("");
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = step.kind === "reading" || applying;

  function refuse(problem: ImportProblem) {
    setStep({ kind: "problems", problems: [problem], problemCount: 1 });
  }

  async function choose(chosen: File) {
    setError(null);
    setFileName(chosen.name);
    if (chosen.size > CAPTAIN_FILE_MAX_BYTES) {
      refuse({ code: "too_large", row: null });
      return;
    }
    setStep({ kind: "reading" });
    let file: unknown;
    try {
      file = JSON.parse(await chosen.text());
    } catch {
      refuse({ code: "unreadable", row: null });
      return;
    }
    const check = readCaptainFile(file);
    if (!check.ok) {
      setStep({
        kind: "problems",
        problems: check.problems,
        problemCount: check.problemCount,
      });
      return;
    }
    try {
      const report = await api.admin.importCaptains(file, false);
      setStep({ kind: "preview", file, report });
    } catch (err) {
      setError(err);
      setStep({ kind: "pick" });
      onFailed();
    }
  }

  async function apply(file: unknown) {
    setApplying(true);
    setError(null);
    try {
      const report = await api.admin.importCaptains(file, true);
      toast.success(zh ? "名册已导入" : "Roster imported", {
        description: tallies(report, zh)
          .map((t) => `${t.label} ${t.value}`)
          .join(" · "),
      });
      onDone();
    } catch (err) {
      setError(err);
      onFailed();
    } finally {
      setApplying(false);
    }
  }

  const errorBox = error != null && (
    <div className="rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs px-3 py-2">
      {apiErrorText(error, locale, "Something went wrong", "出了点问题")}
    </div>
  );

  const fileLine = fileName && (
    <p className="text-[11px] text-muted-foreground truncate">
      {zh ? "文件：" : "File: "}
      <span className="font-mono">{fileName}</span>
    </p>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            // Cleared so choosing the same file again, once fixed, still fires.
            e.target.value = "";
            if (chosen) void choose(chosen);
          }}
        />

        {(step.kind === "pick" || step.kind === "reading") && (
          <>
            <DialogHeader>
              <DialogTitle>{zh ? "导入船长" : "Import captains"}</DialogTitle>
              <DialogDescription>
                {zh
                  ? "选择从港务衙门导出的名册文件。写入之前，你会先看到每一项变化。"
                  : "Choose a roster file exported from a Harbor Office. You will see every change before anything is written."}
              </DialogDescription>
            </DialogHeader>
            <ul className="space-y-1.5 text-xs text-muted-foreground list-disc pl-4 leading-relaxed">
              <li>
                {zh
                  ? "本服务器没有的船长名会成为新账号，并沿用原有密码登录。"
                  : "A captain name that is new here becomes a new account, signing in with its original password."}
              </li>
              <li>
                {zh
                  ? "本服务器已有的船长名，只有在密码哈希一致、证明是同一账号时，才会更新其显示名称与名望等级，否则跳过。"
                  : "For a captain name already here, the display name and Renown level are updated only if the password hash matches, which proves it is the same account. Otherwise that captain is skipped."}
              </li>
              <li>
                {zh
                  ? "只要有一条记录无效，就不会导入任何内容，并会列出所有问题。"
                  : "If any entry is invalid, nothing is imported, and every problem is listed."}
              </li>
            </ul>
            {errorBox}
            <DialogFooter>
              <Button variant="ghost" onClick={onClose} disabled={busy}>
                {zh ? "取消" : "Cancel"}
              </Button>
              <Button onClick={() => inputRef.current?.click()} disabled={busy}>
                {step.kind === "reading" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />{" "}
                    {zh ? "正在读取名册…" : "Reading the roster…"}
                  </>
                ) : (
                  <>
                    <FileUp className="h-4 w-4" />{" "}
                    {zh ? "选择文件" : "Choose a file"}
                  </>
                )}
              </Button>
            </DialogFooter>
          </>
        )}

        {step.kind === "problems" && (
          <>
            <DialogHeader>
              <DialogTitle>
                {zh ? "无法导入此文件" : "This file cannot be imported"}
              </DialogTitle>
              <DialogDescription>
                {zh
                  ? "没有做任何改动。请修正以下问题，再重新选择文件。"
                  : "Nothing was changed. Fix the problems below, then choose the file again."}
              </DialogDescription>
            </DialogHeader>
            {fileLine}
            <ul
              data-import-problems
              className="max-h-64 overflow-y-auto space-y-1.5 rounded-lg bg-rose-500/[0.06] px-3 py-2 text-xs leading-relaxed"
            >
              {step.problems.map((p, i) => (
                <li key={i}>{describeProblem(p, locale)}</li>
              ))}
            </ul>
            {step.problemCount > step.problems.length && (
              <p className="text-[11px] text-muted-foreground">
                {(() => {
                  const more = step.problemCount - step.problems.length;
                  return zh
                    ? `……另有 ${more} 个问题。`
                    : `…and ${more} more ${more === 1 ? "problem" : "problems"}.`;
                })()}
              </p>
            )}
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>
                {zh ? "取消" : "Cancel"}
              </Button>
              <Button onClick={() => inputRef.current?.click()}>
                <FileUp className="h-4 w-4" />{" "}
                {zh ? "另选文件" : "Choose another file"}
              </Button>
            </DialogFooter>
          </>
        )}

        {step.kind === "preview" && (
          <Preview
            report={step.report}
            fileLine={fileLine}
            errorBox={errorBox}
            applying={applying}
            onCancel={onClose}
            onImport={() => void apply(step.file)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Preview({
  report,
  fileLine,
  errorBox,
  applying,
  onCancel,
  onImport,
}: {
  report: ImportReport;
  fileLine: ReactNode;
  errorBox: ReactNode;
  applying: boolean;
  onCancel: () => void;
  onImport: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const writes = report.created.length + report.updated.length;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{zh ? "确认导入" : "Review the import"}</DialogTitle>
        <DialogDescription>
          {zh
            ? "目前尚未写入任何内容。请核对以下变化，再执行导入。"
            : "Nothing has been written yet. Check the changes below, then import."}
        </DialogDescription>
      </DialogHeader>
      {fileLine}

      <div className="grid grid-cols-4 gap-2 text-center">
        {tallies(report, zh).map((t) => (
          <div
            key={t.label}
            className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] px-2 py-2"
          >
            <div className="text-lg font-semibold leading-tight">{t.value}</div>
            <div className="text-[11px] text-muted-foreground">{t.label}</div>
          </div>
        ))}
      </div>

      {(report.created.length > 0 ||
        report.updated.length > 0 ||
        report.skipped.length > 0) && (
        <div className="max-h-64 overflow-y-auto space-y-3 text-xs leading-relaxed">
          {report.created.length > 0 && (
            <section>
              <h4 className="font-semibold mb-1">
                {zh ? "新建的船长" : "New captains"}
              </h4>
              <ul className="space-y-0.5">
                {report.created.map((c) => (
                  <li key={c.username}>
                    <span className="font-medium">{c.displayName}</span>{" "}
                    <span className="text-muted-foreground">@{c.username}</span>
                    {" · "}
                    {zh ? "名望" : "Renown"} {c.renownLevel}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.updated.length > 0 && (
            <section>
              <h4 className="font-semibold mb-1">
                {zh ? "更新的船长" : "Updated captains"}
              </h4>
              <ul className="space-y-0.5">
                {report.updated.map((u) => (
                  <li key={u.username}>
                    <span className="font-medium">{u.displayName}</span>{" "}
                    <span className="text-muted-foreground">@{u.username}</span>
                    {u.before.displayName !== u.displayName && (
                      <>
                        {" · "}
                        {zh
                          ? `显示名称「${u.before.displayName}」→「${u.displayName}」`
                          : `display name "${u.before.displayName}" → "${u.displayName}"`}
                      </>
                    )}
                    {u.before.renownLevel !== u.renownLevel && (
                      <>
                        {" · "}
                        {/* A lower level costs the captain progress, so it is
                            the change worth catching before confirming. */}
                        <span
                          className={cn(
                            u.renownLevel < u.before.renownLevel &&
                              "text-rose-600 dark:text-rose-300 font-medium",
                          )}
                        >
                          {zh ? "名望" : "Renown"} {u.before.renownLevel} →{" "}
                          {u.renownLevel}
                        </span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.skipped.length > 0 && (
            <section>
              <h4 className="font-semibold mb-0.5">
                {zh ? "跳过的船长" : "Skipped captains"}
              </h4>
              <p className="text-muted-foreground mb-1">
                {zh
                  ? "这些船长名在本服务器上已属于密码不同的账号，这些账号将保持原样。"
                  : "These captain names already belong to accounts here with a different password, so those accounts stay exactly as they are."}
              </p>
              <ul className="space-y-0.5">
                {report.skipped.map((s) => (
                  <li key={s.username}>
                    <span className="text-muted-foreground">@{s.username}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">
        {zh
          ? "导入不会更改任何职衔或封禁。新船长以普通船长身份加入，并沿用原有密码登录。"
          : "An import never changes roles or bans. New captains join as ordinary captains and sign in with the password they already had."}
      </p>

      {errorBox}

      <DialogFooter>
        {writes === 0 ? (
          <>
            <p className="text-xs text-muted-foreground sm:mr-auto self-center">
              {zh
                ? "没有需要导入的内容。文件中的船长不是未变，就是已跳过。"
                : "Nothing to import. Every captain in this file is either unchanged or skipped."}
            </p>
            <Button variant="ghost" onClick={onCancel}>
              {zh ? "关闭" : "Close"}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onCancel} disabled={applying}>
              {zh ? "取消" : "Cancel"}
            </Button>
            <Button onClick={onImport} disabled={applying}>
              {applying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : zh ? (
                `导入 ${captainCount(writes, zh)}`
              ) : (
                `Import ${captainCount(writes, zh)}`
              )}
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  );
}

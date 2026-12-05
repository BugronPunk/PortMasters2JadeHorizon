"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Anchor,
  ArrowLeft,
  Ban,
  Download,
  Loader2,
  LogOut,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Trash2,
  Undo2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api, apiErrorText, type SelfUser } from "@/lib/api";
import type { AdminPlayer, ModerationLogEntry } from "@/lib/admin/actions";
import {
  bulkEligibility,
  canModerate,
  isStaff,
  PLAYER_PAGE_SIZE,
  type BulkAction,
  type Role,
} from "@/lib/admin/rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n";
import { Avatar, Pill } from "../shared";
import { LocaleToggle } from "../LocaleToggle";
import { PlayerRow } from "./PlayerRow";
import { ModerationLog } from "./ModerationLog";
import { PlayerActionDialog, type PendingAction } from "./PlayerActionDialog";
import { BulkActionDialog } from "./BulkActionDialog";
import { ImportCaptainsDialog } from "./ImportCaptainsDialog";

const SEARCH_DEBOUNCE_MS = 250;

function roleLabel(role: Role, locale: "en" | "zh"): string {
  if (locale === "zh") {
    return role === "admin" ? "管理员" : role === "moderator" ? "版主" : "船长";
  }
  return role === "admin"
    ? "Admin"
    : role === "moderator"
      ? "Moderator"
      : "Captain";
}

export function AdminConsole({
  me,
  onSignOut,
  onRoleChanged,
}: {
  me: SelfUser;
  onSignOut: () => void;
  // Called if the server says this account no longer holds a staff role,
  // which happens to a moderator the admin dismissed while their console
  // was still open. The admin seat itself never moves, so it never fires
  // for the admin.
  onRoleChanged: (role: Role) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [players, setPlayers] = useState<AdminPlayer[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingPlayers, setLoadingPlayers] = useState(true);
  const [entries, setEntries] = useState<ModerationLogEntry[]>([]);
  const [loadingLog, setLoadingLog] = useState(true);
  const [pending, setPending] = useState<PendingAction | null>(null);

  // The selection is kept as a map of id to the captain as last seen, so it
  // survives a page change or a search and the bulk dialog can still name
  // everyone in it.
  const [selected, setSelected] = useState<Map<string, AdminPlayer>>(
    () => new Map(),
  );
  const [bulk, setBulk] = useState<BulkAction | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  // A 403 from any console route means this account's authority changed
  // while the console was open; ask the server rather than guessing from
  // the message.
  const recheckRole = useCallback(async () => {
    try {
      const status = await api.admin.status();
      if (!isStaff(status.role)) onRoleChanged(status.role);
    } catch {
      /* the next action will ask again */
    }
  }, [onRoleChanged]);

  const loadPlayers = useCallback(async () => {
    setLoadingPlayers(true);
    try {
      const res = await api.admin.players(search, page);
      setPlayers(res.players);
      setTotal(res.total);
      // Refresh matching captains and drop anyone deleted from this page.
      setSelected((prev) => {
        if (prev.size === 0) return prev;
        const onPage = new Map(res.players.map((p) => [p.id, p]));
        const next = new Map(prev);
        for (const [id, p] of onPage) {
          if (next.has(id)) next.set(id, p);
        }
        // Only remove IDs that could reasonably belong to the current unfiltered view;
        // on search or paginated views a captain can belong on another page.
        if (!search && res.total <= PLAYER_PAGE_SIZE) {
          for (const id of Array.from(next.keys())) {
            if (!onPage.has(id)) next.delete(id);
          }
        }
        return next;
      });
    } catch (err) {
      toast.error(zh ? "无法载入船长名册" : "Could not load the roster", {
        description: apiErrorText(
          err,
          locale,
          "Something went wrong",
          "出了点问题",
        ),
      });
      void recheckRole();
    } finally {
      setLoadingPlayers(false);
    }
  }, [search, page, recheckRole, locale, zh]);

  const loadLog = useCallback(async () => {
    setLoadingLog(true);
    try {
      const res = await api.admin.log();
      setEntries(res.entries);
    } catch {
      /* the roster error already said the office is unreachable */
    } finally {
      setLoadingLog(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    // Kicked off on a timer so the first setLoadingPlayers(true) is not a
    // synchronous setState inside the effect body.
    const t = setTimeout(loadPlayers, 0);
    return () => clearTimeout(t);
  }, [loadPlayers]);

  useEffect(() => {
    const t = setTimeout(loadLog, 0);
    return () => clearTimeout(t);
  }, [loadLog]);

  const refresh = useCallback(() => {
    void loadPlayers();
    void loadLog();
  }, [loadPlayers, loadLog]);

  // Saves the roster as a file named for the day it was taken. The export
  // is logged on the server, so the log is read again afterwards.
  async function exportRoster() {
    setExporting(true);
    try {
      const file = await api.admin.exportCaptains();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(file, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      // A compact date (20261204), so the name carries no dash.
      link.download = `portmasters_captains_${file.exportedAt.slice(0, 10).replace(/-/g, "")}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Released a moment later, since some browsers still read the link
      // after the click returns.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const n = file.captains.length;
      toast.success(
        zh
          ? `已导出 ${n} 位船长`
          : `Exported ${n} ${n === 1 ? "captain" : "captains"}`,
        {
          description: zh
            ? "文件中含有每位船长的密码哈希，请妥善保管，切勿外传。"
            : "The file holds every captain's password hash. Keep it private.",
        },
      );
      void loadLog();
    } catch (err) {
      toast.error(zh ? "无法导出船长名册" : "Could not export the roster", {
        description: apiErrorText(
          err,
          locale,
          "Something went wrong",
          "出了点问题",
        ),
      });
      void recheckRole();
    } finally {
      setExporting(false);
    }
  }

  const toggle = useCallback(
    (id: string) => {
      setSelected((prev) => {
        const next = new Map(prev);
        if (next.has(id)) next.delete(id);
        else {
          const p = players.find((x) => x.id === id);
          if (p) next.set(id, p);
        }
        return next;
      });
    },
    [players],
  );

  const actor = useMemo(() => ({ id: me.id, role: me.role }), [me.id, me.role]);
  const selectableOnPage = useMemo(
    () =>
      players.filter(
        (p) => canModerate(actor, "ban", { id: p.id, role: p.role }).ok,
      ),
    [players, actor],
  );
  const allOnPageSelected =
    selectableOnPage.length > 0 &&
    selectableOnPage.every((p) => selected.has(p.id));

  function toggleAllOnPage() {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allOnPageSelected)
        for (const p of selectableOnPage) next.delete(p.id);
      else for (const p of selectableOnPage) next.set(p.id, p);
      return next;
    });
  }

  const selection = useMemo(() => [...selected.values()], [selected]);
  const reach = (action: BulkAction) =>
    bulkEligibility(actor, action, selection).eligible.length;

  const pageCount = Math.max(1, Math.ceil(total / PLAYER_PAGE_SIZE));

  return (
    <div className="pm-canvas min-h-screen w-full">
      <header className="sticky top-0 z-30 px-4 sm:px-6 py-3">
        <div className="pm-glass rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 max-w-7xl mx-auto">
          <div className="flex items-center gap-3 min-w-0">
            <div className="pm-grad-primary h-9 w-9 rounded-xl flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold leading-tight tracking-tight text-sm">
                {zh ? "港务衙门" : "Harbor Office"}
              </h1>
              <p className="text-[11px] text-muted-foreground leading-tight">
                {zh
                  ? "封禁、职衔与审核日志"
                  : "Bans, roles and the moderation log"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <LocaleToggle />
            <Link href="/" className="pm-pressable">
              <Pill tone="sea">
                <ArrowLeft className="h-3 w-3" />{" "}
                <span className="hidden sm:inline">
                  {zh ? "返回大厅" : "Back to the Lobby"}
                </span>
                <span className="sm:hidden">{zh ? "大厅" : "Lobby"}</span>
              </Pill>
            </Link>
            <div className="flex items-center gap-2 pl-2 border-l border-black/5 dark:border-white/10">
              <Avatar hue={me.avatarHue} name={me.displayName} size={32} ring />
              <div className="hidden sm:block leading-tight">
                <div className="text-sm font-medium">{me.displayName}</div>
                <div className="text-[10px] text-muted-foreground">
                  {roleLabel(me.role, locale)}
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full"
                onClick={onSignOut}
                title={zh ? "登出" : "Sign out"}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="px-4 sm:px-6 pb-10 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4 mt-2">
          <section className="pm-glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Users className="h-5 w-5 text-teal-600 dark:text-teal-400" />{" "}
                  {zh ? "船长" : "Captains"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {total === 1
                    ? zh
                      ? "已注册一个账号。"
                      : "One registered account."
                    : zh
                      ? `已注册 ${total} 个账号。`
                      : `${total} registered accounts.`}{" "}
                  {me.role === "admin"
                    ? zh
                      ? "你可以封禁、任命版主、删除账号，可逐个处理，也可勾选批量处理；还可以导出或导入整份船长名册。"
                      : "You can ban, appoint moderators, and delete accounts, one at a time or as a selection, and export or import the whole roster."
                    : zh
                      ? "你可以封禁和解封船长，可逐个处理，也可勾选批量处理。职衔与删除由管理员处理。"
                      : "You can ban and unban captains, one at a time or as a selection. The admin handles roles and deletions."}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {me.role === "admin" && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-lg"
                      onClick={exportRoster}
                      disabled={exporting}
                      title={
                        zh
                          ? "将所有船长的账号下载为名册文件"
                          : "Download every captain's account as a roster file"
                      }
                    >
                      {exporting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span className="hidden sm:inline">
                        {zh ? "导出" : "Export"}
                      </span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-lg"
                      onClick={() => setImporting(true)}
                      title={
                        zh
                          ? "从名册文件新增或更新船长"
                          : "Add or update captains from a roster file"
                      }
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">
                        {zh ? "导入" : "Import"}
                      </span>
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  onClick={refresh}
                  disabled={loadingPlayers}
                  title={zh ? "刷新" : "Refresh"}
                >
                  <RefreshCw
                    className={cn("h-4 w-4", loadingPlayers && "animate-spin")}
                  />
                </Button>
              </div>
            </div>

            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  zh
                    ? "按账号名或显示名搜索"
                    : "Search by captain name or display name"
                }
                className="h-10 pl-9"
              />
            </div>

            <div className="flex items-center justify-between gap-3 mb-3 min-h-9">
              <label
                className={cn(
                  "flex items-center gap-2 text-xs text-muted-foreground select-none",
                  selectableOnPage.length
                    ? "cursor-pointer"
                    : "opacity-40 cursor-not-allowed",
                )}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-teal-600"
                  checked={allOnPageSelected}
                  disabled={selectableOnPage.length === 0}
                  onChange={toggleAllOnPage}
                  aria-label={
                    zh
                      ? "选中本页所有船长"
                      : "Select every captain on this page"
                  }
                />
                {allOnPageSelected
                  ? zh
                    ? "取消本页选择"
                    : "Clear this page"
                  : zh
                    ? "选中本页所有船长"
                    : "Select everyone on this page"}
              </label>
              {selection.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  <Pill tone="sea">
                    {zh
                      ? `已选 ${selection.length} 人`
                      : `${selection.length} selected`}
                  </Pill>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-lg text-rose-600 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/10"
                    disabled={reach("ban") === 0}
                    onClick={() => setBulk("ban")}
                  >
                    <Ban className="h-3.5 w-3.5" /> {zh ? "封禁" : "Ban"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-lg"
                    disabled={reach("unban") === 0}
                    onClick={() => setBulk("unban")}
                  >
                    <Undo2 className="h-3.5 w-3.5" />{" "}
                    {zh ? "解除封禁" : "Lift bans"}
                  </Button>
                  {me.role === "admin" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-lg text-rose-600 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/10"
                      disabled={reach("delete") === 0}
                      onClick={() => setBulk("delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />{" "}
                      {zh ? "删除" : "Delete"}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="rounded-lg"
                    onClick={() => setSelected(new Map())}
                    title={zh ? "清除选择" : "Clear the selection"}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              {loadingPlayers && players.length === 0 ? (
                <div className="py-10 flex items-center justify-center text-muted-foreground text-sm">
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />{" "}
                  {zh ? "正在翻阅船员名册…" : "Reading the crew manifest…"}
                </div>
              ) : players.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  {search
                    ? zh
                      ? "没有船长符合该搜索。"
                      : "No captain matches that search."
                    : zh
                      ? "尚无注册账号。"
                      : "No accounts registered yet."}
                </div>
              ) : (
                players.map((p) => (
                  <PlayerRow
                    key={p.id}
                    me={me}
                    player={p}
                    selected={selected.has(p.id)}
                    onToggle={toggle}
                    onAction={setPending}
                  />
                ))
              )}
            </div>

            {pageCount > 1 && (
              <div className="flex items-center justify-between mt-4 text-xs text-muted-foreground">
                <span>
                  {zh
                    ? `第 ${page} 页，共 ${pageCount} 页`
                    : `Page ${page} of ${pageCount}`}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1 || loadingPlayers}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    {zh ? "上一页" : "Previous"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= pageCount || loadingPlayers}
                    onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                  >
                    {zh ? "下一页" : "Next"}
                  </Button>
                </div>
              </div>
            )}
          </section>

          <aside className="pm-glass rounded-2xl p-4 flex flex-col min-h-[420px] lg:max-h-[calc(100vh-7rem)] lg:sticky lg:top-20">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ScrollText className="h-4 w-4 text-amber-600 dark:text-amber-400" />{" "}
                {zh ? "审核日志" : "Moderation log"}
              </h3>
              <Pill tone="amber">{entries.length}</Pill>
            </div>
            <ModerationLog
              entries={entries}
              loading={loadingLog}
              canClear={me.role === "admin"}
              onCleared={loadLog}
            />
          </aside>
        </div>

        <p className="mt-6 text-center text-[11px] text-muted-foreground/80 flex items-center justify-center gap-1.5">
          <Anchor className="h-3 w-3" />{" "}
          {zh
            ? "此处的每一项操作都会记录在日志中，并署上你的名字。"
            : "Every action here is written to the log with your name on it."}
        </p>
      </main>

      {pending && (
        <PlayerActionDialog
          key={`${pending.kind}:${pending.player.id}`}
          pending={pending}
          onClose={() => setPending(null)}
          onDone={() => {
            setPending(null);
            refresh();
          }}
          onForbidden={recheckRole}
        />
      )}

      {importing && (
        <ImportCaptainsDialog
          onClose={() => setImporting(false)}
          onDone={() => {
            setImporting(false);
            refresh();
          }}
          onFailed={recheckRole}
        />
      )}

      {bulk && (
        <BulkActionDialog
          key={bulk}
          me={me}
          action={bulk}
          players={selection}
          onClose={() => setBulk(null)}
          onDone={() => {
            setBulk(null);
            setSelected(new Map());
            refresh();
          }}
          onForbidden={recheckRole}
        />
      )}
    </div>
  );
}

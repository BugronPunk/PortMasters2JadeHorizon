"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  ChevronLeft,
  ChevronRight,
  Download,
  EllipsisVertical,
  Languages,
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
import { Menu, MenuItem } from "@/components/ui/menu";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n";
import { trackHudHeight } from "@/lib/hudHeight";
import { useLayoutMode } from "@/lib/useLayoutMode";
import { Avatar, EmptyState, PanelHeading, Pill } from "../shared";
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
  const { locale, setLocale } = useLocale();
  const zh = locale === "zh";
  const layout = useLayoutMode();
  const rail = layout === "rail";
  // The roster and the log sit side by side where both fit, and behind two
  // tabs where they do not.
  const paired = layout === "wide" || layout === "split";
  const [panel, setPanel] = useState<"roster" | "log">("roster");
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

  const tabs = [
    { id: "roster" as const, label: zh ? "船长" : "Captains", icon: Users },
    { id: "log" as const, label: zh ? "日志" : "Log", icon: ScrollText },
  ];

  return (
    <div className="pm-canvas pm-frame" data-layout={layout}>
      <header ref={trackHudHeight} className="pm-hud pm-hud-plain">
        <div className="pm-hud-id">
          <span
            className={cn("pm-icon", rail ? "size-7" : "size-9")}
            data-tone="gold"
            aria-hidden
          >
            <ShieldCheck />
          </span>
          <div className="min-w-0">
            <h1 className="pm-serif truncate text-xl leading-tight font-semibold">
              {zh ? "港务衙门" : "Harbor Office"}
            </h1>
            {!rail && layout !== "stack" && (
              <p className="pm-kicker truncate">
                {zh
                  ? "封禁、职衔与审核日志"
                  : "Bans, roles and the moderation log"}
              </p>
            )}
          </div>
        </div>

        <div className="pm-hud-tools">
          <Button asChild variant="ghost" size={rail ? "sm" : "default"}>
            <Link href="/">
              <ArrowLeft />
              {paired
                ? zh
                  ? "返回大厅"
                  : "Back to the Lobby"
                : zh
                  ? "大厅"
                  : "Lobby"}
            </Link>
          </Button>
          {paired ? (
            <>
              <LocaleToggle />
              <span className="mx-1.5 flex min-w-0 items-center gap-2 border-l border-border pl-3">
                <Avatar hue={me.avatarHue} name={me.displayName} size={32} />
                <span className="min-w-0 leading-tight">
                  <span className="block max-w-36 truncate text-sm font-bold">
                    {me.displayName}
                  </span>
                  <span className="block max-w-36 truncate text-xs text-muted-foreground">
                    {roleLabel(me.role, locale)}
                  </span>
                </span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={onSignOut}
                title={zh ? "登出" : "Sign out"}
                aria-label={zh ? "登出" : "Sign out"}
              >
                <LogOut />
              </Button>
            </>
          ) : (
            <Menu
              label={zh ? "更多" : "More"}
              icon={<EllipsisVertical />}
              className="shrink-0"
            >
              <div className="flex items-center gap-2.5 px-2.5 py-1.5">
                <Avatar hue={me.avatarHue} name={me.displayName} size={30} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">
                    {me.displayName}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {roleLabel(me.role, locale)}
                  </div>
                </div>
              </div>
              <MenuItem
                icon={<Languages />}
                onClick={() => setLocale(zh ? "en" : "zh")}
              >
                {zh ? "Switch to English" : "切换到中文"}
              </MenuItem>
              <MenuItem icon={<LogOut />} onClick={onSignOut}>
                {zh ? "登出" : "Sign out"}
              </MenuItem>
            </Menu>
          )}
        </div>
      </header>

      <main className="pm-office">
        {!paired && (
          <nav
            className="pm-nav"
            aria-label={zh ? "衙门面板" : "Office panels"}
          >
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className="pm-nav-item"
                aria-current={panel === id ? "page" : undefined}
                onClick={() => setPanel(id)}
              >
                <Icon aria-hidden />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        )}

        <section
          data-slot-name="roster"
          hidden={!paired && panel !== "roster"}
          className="pm-panel pm-side"
          aria-label={zh ? "船长" : "Captains"}
        >
          <div className="pm-side-head pm-office-head">
            <PanelHeading
              icon={Users}
              title={
                <>
                  {zh ? "船长" : "Captains"}{" "}
                  <span className="pm-num font-sans text-sm font-bold text-muted-foreground">
                    {total}
                  </span>
                </>
              }
              subtitle={
                me.role === "admin"
                  ? zh
                    ? "封禁、任命版主或删除账号，可逐个处理，也可勾选批量处理；还可以导出或导入整份名册。"
                    : "Ban, appoint moderators or delete accounts, one at a time or as a selection, and export or import the whole roster."
                  : zh
                    ? "封禁或解封船长，可逐个处理，也可勾选批量处理。职衔与删除由管理员处理。"
                    : "Ban and unban captains, one at a time or as a selection. The admin handles roles and deletions."
              }
              className="flex-nowrap"
            />
            <div className="pm-office-search">
              <Search aria-hidden />
              <Input
                type="search"
                className="pl-9"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={zh ? "搜索船长" : "Search the captains"}
                placeholder={
                  zh
                    ? "按账号名或显示名搜索"
                    : "Search by captain name or display name"
                }
              />
            </div>
            <div className="pm-office-tools">
              {me.role === "admin" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exportRoster}
                    disabled={exporting}
                    title={
                      zh
                        ? "将所有船长的账号下载为名册文件"
                        : "Download every captain's account as a roster file"
                    }
                  >
                    {exporting ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Download />
                    )}
                    <span className="pm-office-word">
                      {zh ? "导出" : "Export"}
                    </span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setImporting(true)}
                    title={
                      zh
                        ? "从名册文件新增或更新船长"
                        : "Add or update captains from a roster file"
                    }
                  >
                    <Upload />
                    <span className="pm-office-word">
                      {zh ? "导入" : "Import"}
                    </span>
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={refresh}
                disabled={loadingPlayers}
                title={zh ? "刷新" : "Refresh"}
                aria-label={zh ? "刷新" : "Refresh"}
              >
                <RefreshCw className={cn(loadingPlayers && "animate-spin")} />
              </Button>
            </div>
          </div>

          {/* What to do with the selection, and the way to the next page. The
              bar is always there and always one line, so choosing captains
              never moves the row under the pointer. */}
          {players.length > 0 && (
            <div
              className={cn(
                "pm-office-bar",
                selection.length > 0 && "pm-office-bar-active",
              )}
            >
              <label
                className={cn(
                  "pm-tick-all",
                  selectableOnPage.length
                    ? "cursor-pointer"
                    : "cursor-not-allowed opacity-45",
                )}
              >
                <span className="pm-tick">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    disabled={selectableOnPage.length === 0}
                    onChange={toggleAllOnPage}
                    aria-label={
                      zh ? "选中本页所有船长" : "Select everyone on this page"
                    }
                  />
                </span>
                {selection.length > 0 ? (
                  <Pill tone="gold" className="pm-num">
                    {zh
                      ? `已选 ${selection.length} 人`
                      : `${selection.length} selected`}
                  </Pill>
                ) : (
                  <span className="text-muted-foreground">
                    {zh ? "选中本页所有船长" : "Select everyone on this page"}
                  </span>
                )}
              </label>
              {selection.length > 0 && (
                <div
                  className="flex min-w-0 items-center gap-1.5"
                  role="group"
                  aria-label={zh ? "处理所选船长" : "Act on the selection"}
                >
                  <SelectionAction
                    icon={<Ban />}
                    label={zh ? "封禁" : "Ban"}
                    danger
                    disabled={reach("ban") === 0}
                    onClick={() => setBulk("ban")}
                  />
                  <SelectionAction
                    icon={<Undo2 />}
                    label={zh ? "解除封禁" : "Lift bans"}
                    disabled={reach("unban") === 0}
                    onClick={() => setBulk("unban")}
                  />
                  {me.role === "admin" && (
                    <SelectionAction
                      icon={<Trash2 />}
                      label={zh ? "删除" : "Delete"}
                      danger
                      disabled={reach("delete") === 0}
                      onClick={() => setBulk("delete")}
                    />
                  )}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => setSelected(new Map())}
                    title={zh ? "清除选择" : "Clear the selection"}
                    aria-label={zh ? "清除选择" : "Clear the selection"}
                  >
                    <X />
                  </Button>
                </div>
              )}
              {pageCount > 1 && (
                <nav
                  className="ml-auto flex shrink-0 items-center gap-1"
                  aria-label={zh ? "名册分页" : "Roster pages"}
                >
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={page <= 1 || loadingPlayers}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    title={zh ? "上一页" : "Previous"}
                    aria-label={zh ? "上一页" : "Previous"}
                  >
                    <ChevronLeft />
                  </Button>
                  <span
                    className="pm-num text-xs font-semibold text-muted-foreground"
                    title={
                      zh
                        ? `第 ${page} 页，共 ${pageCount} 页`
                        : `Page ${page} of ${pageCount}`
                    }
                  >
                    {page} / {pageCount}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={page >= pageCount || loadingPlayers}
                    onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                    title={zh ? "下一页" : "Next"}
                    aria-label={zh ? "下一页" : "Next"}
                  >
                    <ChevronRight />
                  </Button>
                </nav>
              )}
            </div>
          )}

          <div className="pm-side-body pm-scroll">
            {players.length === 0 ? (
              loadingPlayers ? (
                <p className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  {zh ? "正在翻阅船员名册…" : "Reading the crew manifest…"}
                </p>
              ) : (
                <EmptyState
                  icon={Users}
                  className="h-full"
                  title={
                    search
                      ? zh
                        ? "没有船长符合该搜索。"
                        : "No captain matches that search."
                      : zh
                        ? "尚无注册账号。"
                        : "No accounts registered yet."
                  }
                />
              )
            ) : (
              <ul className="grid gap-1.5">
                {players.map((p) => (
                  <PlayerRow
                    key={p.id}
                    me={me}
                    player={p}
                    selected={selected.has(p.id)}
                    onToggle={toggle}
                    onAction={setPending}
                  />
                ))}
              </ul>
            )}
          </div>
        </section>

        <ModerationLog
          entries={entries}
          loading={loadingLog}
          canClear={me.role === "admin"}
          hidden={!paired && panel !== "log"}
          onCleared={loadLog}
        />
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

// One thing to do to everyone selected. A narrow roster shows the icon alone,
// so the name is always on the button for a screen reader and as its title.
function SelectionAction({
  icon,
  label,
  danger,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      size="sm"
      variant="outline"
      className={cn(danger && "text-vermilion-ink")}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {icon} <span className="pm-office-word">{label}</span>
    </Button>
  );
}

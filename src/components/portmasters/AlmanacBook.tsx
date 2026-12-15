"use client";

import { useEffect, useState } from "react";
import {
  api,
  apiErrorText,
  type AlmanacPageEntry,
  type AlmanacResponse,
  type AlmanacVoyage,
} from "@/lib/api";
import {
  ALMANAC_HINT,
  ALMANAC_HINT_ZH,
  ALMANAC_TYPE_LABEL,
  ALMANAC_TYPE_LABEL_ZH,
  ALMANAC_TYPE_ORDER,
  type AlmanacType,
} from "@/lib/game/almanac";
import {
  BOONS,
  CURIOS,
  MODULES,
  ORIGINS,
  PORT_NAMES_ZH,
} from "@/lib/game/constants";
import { TIDINGS, tidingText, tidingTitle } from "@/lib/game/tidings";
// [FLEET 11] The Fleet pages are a reference the book shows while Fleet is
// switched on; they never enter the discovery counts beside them.
import {
  FLEET_ALMANAC_GROUPS,
  FLEET_ALMANAC_PAGES,
  type FleetAlmanacPage,
} from "@/lib/game/fleet/almanac";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "@/lib/game/difficulty";
import { sealByLevel, sealName } from "@/lib/game/seals";
import { useLocale, tn, localeName, type Locale } from "@/lib/i18n";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BookOpen, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

// [HORIZON 09] The Almanac: the Captain's Legacy card's book. Renown opens
// its pages; each entry is blank until it has been offered, and carries a
// jade mark once it has actually been chosen. The voyages page lists the
// last fifty runs with their route and final build.
//
// The book reads everything from GET /api/almanac, which builds the catalogue
// from the same content tables the engine uses, so a page can never describe
// a boon that no longer exists. While it is open it fetches fresh, since the
// voyage that just ended may have added a record.

function entryBadge(entry: AlmanacPageEntry, locale: Locale) {
  const zh = locale === "zh";
  if (!entry.unlocked)
    return {
      label: zh ? `名望 ${entry.unlockLevel}` : `Renown ${entry.unlockLevel}`,
      className: "border-foreground/10 text-muted-foreground",
    };
  if (entry.used)
    return {
      label: zh ? "已用" : "Used",
      className:
        "border-teal-600/30 bg-teal-500/[0.12] text-teal-800 dark:text-teal-300",
    };
  if (entry.seen)
    return {
      label: zh ? "已见" : "Seen",
      className:
        "border-amber-600/30 bg-amber-500/[0.12] text-amber-800 dark:text-amber-300",
    };
  return {
    label: zh ? "未发现" : "Undiscovered",
    className: "border-foreground/10 text-muted-foreground",
  };
}

// [BILINGUAL] Page names and summaries come off the server in English. This
// resolves the matching content table row so the page can speak either
// tongue.
function entryText(entry: AlmanacPageEntry, locale: Locale) {
  if (locale !== "zh") return { name: entry.name, summary: entry.summary };
  switch (entry.type) {
    case "curio": {
      const c = CURIOS.find((x) => x.id === entry.id);
      if (c)
        return { name: tn(c, "name", locale), summary: tn(c, "desc", locale) };
      break;
    }
    case "boon": {
      const b = BOONS.find((x) => x.id === entry.id);
      if (b)
        return { name: tn(b, "name", locale), summary: tn(b, "desc", locale) };
      break;
    }
    case "module": {
      const m = MODULES.find((x) => x.id === entry.id);
      if (m)
        return { name: tn(m, "name", locale), summary: tn(m, "desc", locale) };
      break;
    }
    case "origin": {
      const o = ORIGINS.find((x) => x.id === entry.id);
      if (o)
        return {
          name: tn(o, "name", locale),
          summary: `${tn(o, "loadout", locale)}。${tn(o, "rule", locale)}`,
        };
      break;
    }
    case "port": {
      const name = localeName(entry.id, PORT_NAMES_ZH, locale);
      return { name, summary: entry.summaryZh ?? entry.summary };
    }
    case "tiding": {
      const t = TIDINGS.find((x) => x.id === entry.id);
      if (t)
        return { name: tidingTitle(t, locale), summary: tidingText(t, locale) };
      break;
    }
  }
  return { name: entry.name, summary: entry.summary };
}

function EntryCard({
  entry,
  type,
  locale,
}: {
  entry: AlmanacPageEntry;
  type: AlmanacType;
  locale: Locale;
}) {
  const badge = entryBadge(entry, locale);
  // A page the captain has not opened reveals nothing but its state.
  const blank = !entry.unlocked || !entry.seen;
  const text = entryText(entry, locale);
  const zh = locale === "zh";
  const hint = (zh ? ALMANAC_HINT_ZH : ALMANAC_HINT)[type];
  return (
    <div
      data-almanac-key={entry.key}
      className={cn(
        "rounded-xl border p-2.5",
        blank
          ? "border-dashed border-foreground/15 bg-card/30"
          : "border-foreground/[0.08] bg-card/55",
      )}
    >
      <div className="flex min-w-0 items-start gap-2">
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-lg border text-[14px]",
            blank
              ? "border-foreground/10 bg-card/40 opacity-45"
              : "border-teal-600/20 bg-teal-500/[0.08]",
          )}
        >
          {blank ? "🔒" : entry.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <div className="min-w-0 text-[12px] font-semibold pm-wrap">
              {blank ? (zh ? "空白页" : "A blank page") : text.name}
            </div>
            <span
              className={cn(
                "rounded-full border px-1.5 py-0.5 text-[9px] font-semibold tracking-wide uppercase",
                badge.className,
              )}
            >
              {badge.label}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground pm-wrap">
            {!entry.unlocked
              ? zh
                ? `名望 ${entry.unlockLevel} 级解锁。`
                : `Unlocks at Renown ${entry.unlockLevel}.`
              : !entry.seen
                ? hint
                : text.summary}
          </p>
        </div>
      </div>
    </div>
  );
}

// [FLEET 11] One Fleet reference page. Every page is open, so there is no
// lock and no badge: the card is the rule itself.
function FleetPageCard({
  page,
  locale,
}: {
  page: FleetAlmanacPage;
  locale: Locale;
}) {
  const zh = locale === "zh";
  return (
    <div
      data-fleet-almanac-key={page.key}
      className="rounded-xl border border-foreground/[0.08] bg-card/55 p-2.5"
    >
      <div className="flex min-w-0 items-start gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-teal-600/20 bg-teal-500/[0.08] text-[14px]">
          {page.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="min-w-0 text-[12px] font-semibold pm-wrap">
            {zh ? page.name.zh : page.name.en}
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground pm-wrap">
            {zh ? page.summary.zh : page.summary.en}
          </p>
        </div>
      </div>
    </div>
  );
}

function VoyageCard({
  voyage,
  locale,
}: {
  voyage: AlmanacVoyage;
  locale: Locale;
}) {
  const zh = locale === "zh";
  const difficulty =
    DIFFICULTIES[voyage.difficulty] ?? DIFFICULTIES[DIFFICULTY_ORDER[0]];
  const origin = voyage.origin
    ? ORIGINS.find((o) => o.id === voyage.origin)
    : undefined;
  const modules = (voyage.build.modules ?? [])
    .map((id) => {
      const m = MODULES.find((x) => x.id === id);
      return m ? tn(m, "name", locale) : id;
    })
    .join(", ");
  const curios = (voyage.build.curios ?? [])
    .map((id) => {
      const c = CURIOS.find((x) => x.id === id);
      return c ? tn(c, "name", locale) : id;
    })
    .join(", ");
  const route = voyage.route
    .map((step) => {
      const port = step.port;
      if (!port) return "";
      return localeName(port, PORT_NAMES_ZH, locale);
    })
    .filter((port): port is string => Boolean(port))
    .join(" · ");
  const outcome =
    voyage.outcome === "completed"
      ? zh
        ? "航程完成"
        : "Voyage completed"
      : voyage.outcome === "bankrupt"
        ? zh
          ? "宣告破产"
          : "Went bankrupt"
        : voyage.outcome === "defaulted"
          ? zh
            ? "借贷违约"
            : "Defaulted on a loan"
          : voyage.outcome === "impounded"
            ? zh
              ? "船只被扣"
              : "Ship impounded"
            : zh
              ? "未完航程"
              : "Unfinished";
  const date = new Date(voyage.createdAt);
  const seal = voyage.seal > 0 ? sealByLevel(voyage.seal) : null;
  const buildParts = [
    modules ? (zh ? `船只模块 ${modules}` : `modules ${modules}`) : "",
    curios ? (zh ? `珍玩 ${curios}` : `curios ${curios}`) : "",
    voyage.build.shipLevel
      ? zh
        ? `船只等级 ${voyage.build.shipLevel}`
        : `ship level ${voyage.build.shipLevel}`
      : "",
  ].filter(Boolean);
  return (
    <div className="rounded-xl border border-foreground/[0.08] bg-card/55 p-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <div className="text-[12px] font-semibold">
          {difficulty.icon} {tn(difficulty, "name", locale)}
          {seal
            ? ` · ${tn(seal, "name", locale)}`
            : voyage.seal > 0
              ? ` · ${sealName(voyage.seal)}`
              : ""}
        </div>
        <div className="text-[10px] text-muted-foreground">
          {date.toLocaleDateString(zh ? "zh-CN" : "en-US")} ·{" "}
          {voyage.mode === "horizon"
            ? zh
              ? "远洋"
              : "Horizon"
            : zh
              ? "经典"
              : "Classic"}
          {voyage.dayKey ? (zh ? " · 每日" : " · Daily") : ""}
        </div>
      </div>
      <div className="mt-1 text-[11px] leading-snug text-muted-foreground pm-wrap">
        {origin
          ? `${origin.icon} ${tn(origin, "name", locale)}`
          : zh
            ? "未记出身"
            : "No origin recorded"}
        {route ? (zh ? ` · 航线：${route}` : ` · Route: ${route}`) : ""}
      </div>
      <div className="mt-1 text-[11px] leading-snug text-muted-foreground pm-wrap">
        {buildParts.length
          ? zh
            ? `最终配置：${buildParts.join(" · ")}`
            : `Final build: ${buildParts.join(" · ")}`
          : zh
            ? "未记最终配置"
            : "No final build recorded"}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-[10px]">
        <span className="font-semibold">{outcome}</span>
        <span className="text-muted-foreground">
          {zh
            ? `通过 ${voyage.legsCleared} 个航段 · 声望 ${voyage.reputation} · 金币 ${voyage.gold}`
            : `${voyage.legsCleared} leg${voyage.legsCleared === 1 ? "" : "s"} cleared · ${voyage.reputation} Reputation · ${voyage.gold} Gold`}
        </span>
      </div>
    </div>
  );
}

export function AlmanacBook({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [book, setBook] = useState<AlmanacResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  // [FLEET 11] The Fleet tab appears only while the server has Fleet on,
  // so an ordinary book looks exactly as it did before.
  const [fleetEnabled, setFleetEnabled] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    fetch("/api/fleet", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { enabled: false }))
      .then((body: { enabled?: unknown }) => {
        if (alive) setFleetEnabled(body.enabled === true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    api.getAlmanac().then(
      (data) => {
        if (alive) {
          setError(null);
          setBook(data);
        }
      },
      (err: unknown) => {
        if (!alive) return;
        setError(err);
      },
    );
    return () => {
      alive = false;
    };
  }, [open]);

  const schedule = zh
    ? (book?.scheduleZh ?? book?.schedule ?? [])
    : (book?.schedule ?? []);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg border border-teal-600/25 bg-teal-500/[0.12] text-teal-800 dark:text-teal-300">
              <BookOpen className="h-4 w-4" />
            </span>
            {zh ? "航海宝鉴" : "The Almanac"}
          </DialogTitle>
          <DialogDescription>
            {zh
              ? "丝路为你展开的一切。名望开启书页，每一页在你初次见到和被真正选用时，都会留下印记。"
              : "Everything the Silk Road has shown you. Renown opens the pages, and each entry is marked once it has been offered and once it has actually been used."}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="rounded-xl border border-red-600/25 bg-red-500/[0.07] p-3 text-[12px] text-red-800 dark:text-red-300">
            {apiErrorText(
              error,
              locale,
              "The book would not open.",
              "书卷未能打开。",
            )}
          </div>
        ) : !book ? (
          <div className="grid place-items-center py-10 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[11px]">
              <div className="font-semibold">
                {zh
                  ? `名望 ${book.renownLevel} · 已见 ${book.counts.seen} / ${book.counts.total} 页 · 已用 ${book.counts.used}`
                  : `Renown ${book.renownLevel} · ${book.counts.seen} of ${book.counts.total} pages seen · ${book.counts.used} used`}
              </div>
            </div>
            <Tabs defaultValue="curio" className="min-h-0">
              <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
                {ALMANAC_TYPE_ORDER.map((type) => (
                  <TabsTrigger key={type} value={type} className="text-[11px]">
                    {(zh ? ALMANAC_TYPE_LABEL_ZH : ALMANAC_TYPE_LABEL)[type]}
                  </TabsTrigger>
                ))}
                {fleetEnabled && (
                  <TabsTrigger value="fleet" className="text-[11px]">
                    {zh ? "同舟航程" : "Fleet Voyage"}
                  </TabsTrigger>
                )}
                <TabsTrigger value="voyages" className="text-[11px]">
                  {zh ? "航程" : "Voyages"}
                </TabsTrigger>
              </TabsList>
              {/* A fixed height, not a cap: a short tab (Origins, Voyages)
                  would otherwise shrink the book and move it on screen. */}
              <div className="h-[46vh] overflow-y-auto pr-1">
                {ALMANAC_TYPE_ORDER.map((type) => (
                  <TabsContent key={type} value={type} className="mt-2">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {book.entries
                        .filter((e) => e.type === type)
                        .map((entry) => (
                          <EntryCard
                            key={entry.key}
                            entry={entry}
                            type={type}
                            locale={locale}
                          />
                        ))}
                    </div>
                  </TabsContent>
                ))}
                {fleetEnabled && (
                  <TabsContent value="fleet" className="mt-2">
                    <div className="space-y-3">
                      {FLEET_ALMANAC_GROUPS.map((group) => (
                        <section key={group.id}>
                          <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                            {zh ? group.name.zh : group.name.en}
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {FLEET_ALMANAC_PAGES.filter(
                              (page) => page.group === group.id,
                            ).map((page) => (
                              <FleetPageCard
                                key={page.key}
                                page={page}
                                locale={locale}
                              />
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  </TabsContent>
                )}
                <TabsContent value="voyages" className="mt-2">
                  {book.voyages.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-foreground/15 p-4 text-center text-[12px] text-muted-foreground">
                      {zh
                        ? "尚无完成的航程。书卷会记住每一段走完的路。"
                        : "No voyage has finished yet. The book remembers the ones that do."}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {book.voyages.map((voyage) => (
                        <VoyageCard
                          key={voyage.id}
                          voyage={voyage}
                          locale={locale}
                        />
                      ))}
                    </div>
                  )}
                </TabsContent>
              </div>
            </Tabs>
            <div className="border-t border-foreground/[0.06] pt-2">
              <div className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                {zh ? "名望开启之物" : "What Renown opens"}
              </div>
              <ul className="mt-1 space-y-0.5 text-[10px] leading-snug text-muted-foreground">
                {schedule.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

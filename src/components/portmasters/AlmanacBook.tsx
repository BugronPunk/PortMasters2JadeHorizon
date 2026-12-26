"use client";

import { useEffect, useRef, useState } from "react";
import {
  api,
  apiErrorText,
  type AlmanacPageEntry,
  type AlmanacResponse,
  type AlmanacVoyage,
} from "@/lib/api";
import {
  almanacKey,
  almanacText,
  ALMANAC_UNLOCK_SCHEDULE_ZH,
  ALMANAC_HINT,
  ALMANAC_HINT_ZH,
  ALMANAC_TYPE_LABEL,
  ALMANAC_TYPE_LABEL_ZH,
  ALMANAC_TYPE_ORDER,
  type AlmanacType,
} from "@/lib/game/almanac";
import { ORIGINS } from "@/lib/game/constants";
import {
  FLEET_ALMANAC_GROUPS,
  FLEET_ALMANAC_PAGES,
  type FleetAlmanacPage,
} from "@/lib/game/fleet/almanac";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "@/lib/game/difficulty";
import { sealByLevel } from "@/lib/game/seals";
import { useLocale, tn, type Locale } from "@/lib/i18n";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import { Picto } from "./Picto";
import {
  EmptyState,
  Grid,
  Notice,
  Pill,
  SectionLabel,
  type Tone,
} from "./shared";

function entryBadge(
  entry: AlmanacPageEntry,
  locale: Locale,
): { label: string; tone: Tone } {
  const zh = locale === "zh";
  if (!entry.unlocked)
    return {
      label: zh ? `名望 ${entry.unlockLevel}` : `Renown ${entry.unlockLevel}`,
      tone: "ink",
    };
  if (entry.used) return { label: zh ? "已用" : "Used", tone: "jade" };
  if (entry.seen) return { label: zh ? "已见" : "Seen", tone: "gold" };
  return { label: zh ? "未发现" : "Undiscovered", tone: "ink" };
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
  const blank = !entry.unlocked || !entry.seen;
  const text = almanacText(entry.key, locale);
  const zh = locale === "zh";
  const hint = (zh ? ALMANAC_HINT_ZH : ALMANAC_HINT)[type];
  return (
    <div
      data-almanac-key={entry.key}
      data-locked={blank}
      className="pm-page-card"
    >
      <div>
        <Picto glyph={blank ? "🔒" : entry.icon} />
        <h4>{blank ? (zh ? "空白页" : "A blank page") : text.name}</h4>
        <Pill tone={badge.tone}>{badge.label}</Pill>
      </div>
      <p>
        {!entry.unlocked
          ? zh
            ? `名望 ${entry.unlockLevel} 级解锁。`
            : `Unlocks at Renown ${entry.unlockLevel}.`
          : !entry.seen
            ? hint
            : text.summary}
      </p>
    </div>
  );
}

function FleetPageCard({
  page,
  locale,
}: {
  page: FleetAlmanacPage;
  locale: Locale;
}) {
  const zh = locale === "zh";
  return (
    <div data-fleet-almanac-key={page.key} className="pm-page-card">
      <div>
        <Picto glyph={page.icon} />
        <h4>{zh ? page.name.zh : page.name.en}</h4>
      </div>
      <p>{zh ? page.summary.zh : page.summary.en}</p>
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
  const listed = (ids: string[] | undefined, type: "module" | "curio") => {
    if (!Array.isArray(ids) || !ids.length) return "";
    const names = ids.map(
      (id) => almanacText(almanacKey(type, id), locale).name,
    );
    const label = zh
      ? type === "module"
        ? "船只模块"
        : "玉制珍玩"
      : type + (names.length === 1 ? "" : "s");
    return `${label} ${names.join(zh ? "、" : ", ")}`;
  };
  const route = voyage.route
    .filter((step) => typeof step?.port === "string" && step.port)
    .map((step) => almanacText(almanacKey("port", step.port!), locale).name)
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
    listed(voyage.build.modules, "module"),
    listed(voyage.build.curios, "curio"),
    voyage.build.shipLevel
      ? zh
        ? `船只等级 ${voyage.build.shipLevel}`
        : `ship level ${voyage.build.shipLevel}`
      : "",
  ].filter(Boolean);
  return (
    <div className="pm-card gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h4 className="pm-wrap text-sm font-bold">
          {difficulty.icon} {tn(difficulty, "name", locale)}
          {seal && ` · ${tn(seal, "name", locale)}`}
        </h4>
        <Pill tone={voyage.outcome === "completed" ? "jade" : "amber"}>
          {outcome}
        </Pill>
      </div>
      <p className="text-xs text-muted-foreground">
        {Number.isFinite(date.getTime()) &&
          `${date.toLocaleDateString(zh ? "zh-CN" : "en-US")} · `}
        {voyage.mode === "horizon"
          ? zh
            ? "远洋"
            : "Horizon"
          : zh
            ? "经典"
            : "Classic"}
        {voyage.dayKey ? (zh ? " · 每日" : " · Daily") : ""}
      </p>
      <p className="pm-num text-sm font-semibold">
        {zh
          ? `通过 ${voyage.legsCleared} 个航段 · 声望 ${voyage.reputation} · 金币 ${voyage.gold}`
          : `${voyage.legsCleared} leg${voyage.legsCleared === 1 ? "" : "s"} cleared · ${voyage.reputation} Reputation · ${voyage.gold} Gold`}
      </p>
      <p className="pm-wrap text-xs text-muted-foreground">
        {origin
          ? `${origin.icon} ${tn(origin, "name", locale)}`
          : zh
            ? "未记出身"
            : "No origin recorded"}
        {route ? (zh ? ` · 航线：${route}` : ` · Route: ${route}`) : ""}
      </p>
      <p className="pm-wrap text-xs text-muted-foreground">
        {buildParts.length
          ? zh
            ? `最终配置：${buildParts.join(" · ")}`
            : `Final build: ${buildParts.join(" · ")}`
          : zh
            ? "未记最终配置"
            : "No final build recorded"}
      </p>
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
  const [attempt, setAttempt] = useState(0);
  const pageRef = useRef<HTMLDivElement>(null);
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
  }, [open, attempt]);

  const schedule = zh
    ? (book?.scheduleZh ?? ALMANAC_UNLOCK_SCHEDULE_ZH)
    : (book?.schedule ?? []);

  const contents: { value: string; label: string; count?: string }[] = [
    ...ALMANAC_TYPE_ORDER.map((type) => {
      const pages = book?.entries.filter((e) => e.type === type);
      return {
        value: type,
        label: (zh ? ALMANAC_TYPE_LABEL_ZH : ALMANAC_TYPE_LABEL)[type],
        count: pages && `${pages.filter((e) => e.seen).length}/${pages.length}`,
      };
    }),
    ...(fleetEnabled
      ? [{ value: "fleet", label: zh ? "同舟航程" : "Fleet Voyage" }]
      : []),
    { value: "voyages", label: zh ? "航程" : "Voyages" },
    { value: "renown", label: zh ? "名望开启之物" : "What Renown opens" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className="pm-manual-dialog">
        <DialogHeader icon="📖">
          <DialogTitle>{zh ? "航海宝鉴" : "The Almanac"}</DialogTitle>
          <DialogDescription>
            {zh
              ? "丝路为你展开的一切。名望会开启更多书页。"
              : "Everything the Silk Road has shown you. Renown opens more pages."}
          </DialogDescription>
        </DialogHeader>

        <TabsPrimitive.Root
          defaultValue="curio"
          orientation="vertical"
          className="pm-dialog-body"
          onValueChange={() => pageRef.current?.scrollTo({ top: 0 })}
        >
          <TabsPrimitive.List className="pm-manual-rail pm-scroll">
            {contents.map(({ value, label, count }) => (
              <TabsPrimitive.Trigger
                key={value}
                value={value}
                className="pm-manual-tab justify-between"
              >
                {label}
                {count && (
                  <span className="pm-num text-2xs font-semibold text-muted-foreground">
                    {count}
                  </span>
                )}
              </TabsPrimitive.Trigger>
            ))}
          </TabsPrimitive.List>
          <div ref={pageRef} className="pm-manual-page pm-scroll">
            {error ? (
              <Notice
                tone="rose"
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setError(null);
                      setAttempt((n) => n + 1);
                    }}
                  >
                    {zh ? "再试一次" : "Try again"}
                  </Button>
                }
              >
                {apiErrorText(
                  error,
                  locale,
                  "The book would not open.",
                  "书卷未能打开。",
                )}
              </Notice>
            ) : !book ? (
              <div className="grid h-full place-items-center text-muted-foreground">
                <Loader2
                  className="size-6 animate-spin"
                  aria-label={zh ? "加载中…" : "Loading…"}
                />
              </div>
            ) : (
              <>
                {ALMANAC_TYPE_ORDER.map((type) => (
                  <TabsPrimitive.Content key={type} value={type}>
                    <Grid min="19rem" data-fill className="gap-2.5">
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
                    </Grid>
                  </TabsPrimitive.Content>
                ))}
                {fleetEnabled && (
                  <TabsPrimitive.Content value="fleet" className="grid gap-4">
                    {FLEET_ALMANAC_GROUPS.map((group) => (
                      <section key={group.id} className="grid gap-1.5">
                        <SectionLabel>
                          {zh ? group.name.zh : group.name.en}
                        </SectionLabel>
                        <Grid min="19rem" data-fill className="gap-2.5">
                          {FLEET_ALMANAC_PAGES.filter(
                            (page) => page.group === group.id,
                          ).map((page) => (
                            <FleetPageCard
                              key={page.key}
                              page={page}
                              locale={locale}
                            />
                          ))}
                        </Grid>
                      </section>
                    ))}
                  </TabsPrimitive.Content>
                )}
                <TabsPrimitive.Content value="voyages" className="grid gap-2">
                  {book.voyages.length === 0 ? (
                    <EmptyState
                      title={
                        zh
                          ? "尚无完成的航程。书卷会记住每一段走完的路。"
                          : "No voyage has finished yet. The book remembers the ones that do."
                      }
                    />
                  ) : (
                    book.voyages.map((voyage) => (
                      <VoyageCard
                        key={voyage.id}
                        voyage={voyage}
                        locale={locale}
                      />
                    ))
                  )}
                </TabsPrimitive.Content>
                <TabsPrimitive.Content value="renown">
                  <ul className="pm-manual-prose">
                    {schedule.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </TabsPrimitive.Content>
              </>
            )}
          </div>
        </TabsPrimitive.Root>

        <DialogFooter className="justify-between">
          <span className="pm-num min-w-0 flex-1 basis-48 text-xs font-semibold text-muted-foreground">
            {book &&
              (zh
                ? `名望 ${book.renownLevel} · 已见 ${book.counts.seen} / ${book.counts.total} 页 · 已用 ${book.counts.used}`
                : `Renown ${book.renownLevel} · ${book.counts.seen} of ${book.counts.total} pages seen · ${book.counts.used} used`)}
          </span>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {zh ? "合上" : "Close"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

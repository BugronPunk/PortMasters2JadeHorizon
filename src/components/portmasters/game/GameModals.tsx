"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scrollArea";
import { tutorialSteps } from "@/lib/game/constants";
import type { Difficulty, VoyageMode } from "@/lib/game/difficulty";
import {
  unlockedProducts,
  unlockedResources,
  unlockedWorkerTypes,
} from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
import { phaseLabelFor, rumorQuote } from "@/lib/game/engine";
import { translateLogEntry } from "@/lib/game/logText";
import { useLocale, tn, localeName } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import {
  notificationLine,
  notificationTitle,
} from "@/lib/i18n/notificationText";
import { ITEM_NAMES_ZH, MODULES, PORT_NAMES_ZH } from "@/lib/game/constants";
import type { PlayerDetailData } from "@/lib/usePlayerDetail";
import { captureSightFor, cargoBandLabel } from "@/lib/game/partialSight";
import type { PublicUser } from "@/lib/api";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
import { clockTime, cn } from "@/lib/utils";
import { itemColorResolver } from "@/lib/useColorPreference";
import { Avatar, Pill, ItemIcon } from "../shared";
import { Term } from "../Term";
import { CaptainLegacyCard } from "../CaptainLegacyCard";
import type { RivalStanding } from "@/lib/game/rivalry";
import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Coins,
  Trophy,
  Ship,
  Loader2,
  Eye,
  RotateCcw,
  Bell,
  BellOff,
} from "lucide-react";
import type { NotificationItem } from "@/lib/useNotifications";

// The Navigation Guide and the Trade Strategy Advice are the same modal
// around different text: a title, an icon, and a block of tier aware copy
// from src/lib/game/constants.ts. One component, two call sites.
export function TextModal({
  open,
  onOpenChange,
  title,
  description,
  icon,
  text,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  // Read by screen readers only; the visible content is the text itself.
  description: string;
  icon: React.ReactNode;
  text: string;
}) {
  const { locale } = useLocale();
  const footer = (
    <div className="flex justify-end">
      <Button variant="secondary" onClick={() => onOpenChange(false)}>
        {uiString("close", locale)}
      </Button>
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="pm-manual-dialog sm:max-w-none" footer={footer}>
        <DialogHeader>
          <DialogTitle className="flex items-center justify-center gap-2 sm:justify-start">
            {icon}
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {description}
          </DialogDescription>
        </DialogHeader>
        <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed bg-muted/40 rounded-lg p-3.5">
          {text}
        </pre>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The notification button's "expand" target: every ledger digest, harbor
 * chat message, and direct message that's arrived this session, newest
 * first. Only one ever shows as a floating bubble at a time (see
 * NotificationCenter.tsx); this is where the rest still are. A Dialog
 * here instead of a dropdown anchored to the button reuses the same
 * open/close pattern every other modal in this file already has, rather
 * than inventing click outside/positioning logic from scratch.
 */
export function NotificationHistoryModal({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  items: NotificationItem[];
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            {uiString("notifications", locale)}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {zh
              ? "本次航行以来的每一条日志、港口消息与私信"
              : "Every ledger update, harbor message, and direct message this session"}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh]">
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 text-muted-foreground text-sm py-10">
              <BellOff className="h-6 w-6" />{" "}
              {zh ? "本次航行尚无消息。" : "Nothing yet this voyage."}
            </div>
          ) : (
            <div className="space-y-2 pr-2">
              {items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    n.onActivate?.();
                    onOpenChange(false);
                  }}
                  className={cn(
                    "w-full text-left rounded-xl px-3.5 py-2.5 border border-black/5 dark:border-white/10 bg-background/50 transition-colors",
                    n.onActivate && "hover:border-teal-500/40 cursor-pointer",
                  )}
                >
                  <div className="text-sm font-semibold mb-1 flex items-center gap-1.5">
                    <span className="text-base">{n.icon}</span>{" "}
                    {notificationTitle(n.title, locale)}
                    <span className="ml-auto text-[10px] text-muted-foreground font-normal">
                      {clockTime(n.at, locale)}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {n.lines.map((line, i) => (
                      <div
                        key={i}
                        className="text-[12.5px] text-foreground/80 leading-snug break-words"
                      >
                        {notificationLine(line, locale, n.kind)}
                      </div>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {uiString("close", locale)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RumorBoardModal({
  open,
  onOpenChange,
  game,
  onBuy,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  game: GameState;
  onBuy: () => void;
}) {
  // What one press really buys: Broker's Network makes it two paid rumors and
  // Ocean Interpreter adds a free one, so the label names the count and the
  // full price instead of the price of a single rumor.
  const { locale } = useLocale();
  const zh = locale === "zh";
  const rumor = rumorQuote(game);
  const rumorCount = rumor.paid + rumor.free;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            {zh ? "牙行密语榜" : "Broker's Whisper Board"}
          </DialogTitle>
          <DialogDescription>
            {zh
              ? "花费金币，提前探知第二阶段的需求密语！"
              : "Spend Gold to reveal Phase 2 demand rumors!"}
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-center my-2">
          <Button
            className="pm-grad-gold text-amber-950 rounded-xl"
            onClick={onBuy}
          >
            🔮{" "}
            {zh
              ? `购得${rumorCount}条密语`
              : rumorCount === 1
                ? "Buy Rumor"
                : `Buy ${rumorCount} Rumors`}{" "}
            ({rumor.cost}💰)
          </Button>
        </div>
        <div className="rounded-lg border border-teal-500/15 bg-teal-500/[0.04] p-3.5 min-h-[110px]">
          {game.revealedIntel.length ? (
            <>
              <div className="font-semibold text-teal-700 dark:text-teal-300 text-sm mb-1.5">
                {zh ? "📜 已探明的内情：" : "📜 Revealed Intel:"}
              </div>
              {game.revealedIntel.map((i, idx) => (
                <div key={idx} className="text-[13px] py-0.5">
                  • 🗣️{" "}
                  {zh
                    ? `「${localeName(i.port, PORT_NAMES_ZH, locale)}求购${localeName(i.item, ITEM_NAMES_ZH, locale)}」`
                    : `'${i.port} wants ${i.item}'`}
                </div>
              ))}
            </>
          ) : (
            <div className="text-muted-foreground text-center py-5 text-sm">
              {zh
                ? "✨ 尚未有密语揭晓……花费金币，听听牙行的低语。"
                : "✨ No rumors revealed yet... Spend Gold to listen to the Broker's whispers."}
            </div>
          )}
        </div>
        <div className="flex justify-end mt-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {zh ? "关闭" : "Close Board"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Host only confirmation before a restart goes out over the wire. A
 * restart resets every captain currently in the harbor back to round one,
 * not just whoever clicks the button, and reopens the room to new joins,
 * so it's worth one extra click to make sure that's actually intended.
 */
export function RestartConfirmModal({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-rose-600 dark:text-rose-400" />{" "}
            {zh ? "重新开始这段航程？" : "Restart the voyage?"}
          </DialogTitle>
          <DialogDescription>
            {zh
              ? "港内所有船长都将回到第一回合：金币、货物、匠人与船坞升级全部重置。港口同时重新开放，新船长可以再度登船。此操作无法撤销。"
              : "Every captain currently in this harbor goes back to round one: Gold, cargo, artisans, and ship upgrades all reset. The harbor also reopens, so new captains can join again. This can't be undone."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2 mt-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {uiString("cancel", locale)}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            {zh ? "为所有人重新开始" : "Restart for Everyone"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function TutorialModal({
  open,
  onOpenChange,
  difficulty,
  mode,
  solo,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  difficulty: Difficulty;
  // [HORIZON 01] A Horizon Voyage (and especially a solo one) explains
  // different systems: Assessments, curios, and no harbor to trade with.
  mode?: VoyageMode;
  solo?: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [step, setStep] = useState(0);
  const steps = useMemo(
    () => tutorialSteps(difficulty, mode, solo, locale),
    [difficulty, mode, solo, locale],
  );
  const total = steps.length;
  const s = steps[step];
  const pct = Math.round(((step + 1) / total) * 100);
  const isLast = step === total - 1;
  // Only the area above the footer scrolls, so each page opens at its top
  // rather than at the scroll position the previous page was left in.
  const bodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (bodyRef.current?.parentElement) {
      bodyRef.current.parentElement.scrollTop = 0;
    }
  }, [step]);

  function close() {
    setStep(0);
    onOpenChange(false);
  }

  // Pinned under the text rather than placed inside it, so Back, the counter,
  // Continue, and Skip stay in reach on a short landscape screen while the
  // text above scrolls.
  const footer = (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start [@media(max-width:360px)]:px-2.5"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" /> {uiString("back", locale)}
        </Button>
        <span className="justify-self-center whitespace-nowrap text-[11px] text-muted-foreground">
          {zh ? `${step + 1} / ${total}` : `${step + 1} of ${total}`}
        </span>
        {isLast ? (
          <Button
            size="sm"
            className="justify-self-end pm-grad-primary text-white [@media(max-width:360px)]:px-2.5"
            onClick={close}
          >
            🚢 {zh ? "扬帆出海！" : "Set Sail!"}
          </Button>
        ) : (
          <Button
            size="sm"
            className="justify-self-end pm-grad-primary text-white [@media(max-width:360px)]:px-2.5"
            onClick={() => setStep((s) => s + 1)}
          >
            {uiString("continue", locale)}{" "}
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      <div className="pm-manual-skip text-center mt-2">
        <button
          onClick={close}
          className="text-[11px] text-muted-foreground/70 hover:text-muted-foreground underline underline-offset-2"
        >
          {zh ? "跳过教程" : "Skip tutorial"}
        </button>
      </div>
    </>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setStep(0);
        onOpenChange(v);
      }}
    >
      <DialogContent
        className="pm-manual-dialog pm-tutorial-dialog sm:max-w-none"
        footer={footer}
      >
        <DialogHeader>
          <DialogTitle className="text-base leading-tight pr-0 sm:pr-6">
            {s.title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {zh
              ? `教程第 ${step + 1} 步，共 ${total} 步`
              : `Tutorial step ${step + 1} of ${total}`}
          </DialogDescription>
        </DialogHeader>
        <Progress value={pct} className="h-1.5" />
        <div
          ref={bodyRef}
          className="text-[13.5px] leading-relaxed text-foreground/90 [&_p]:mb-2 [&_div]:mb-1"
          dangerouslySetInnerHTML={{ __html: s.content }}
        />
      </DialogContent>
    </Dialog>
  );
}

// One stat, its own tile instead of a pill sharing a row with three
// others. Reused for every number the profile leads with (Gold,
// Reputation, Ship Level), so a future stat is one more tile, not a
// rework of a cramped row.
function ProfileStatTile({
  icon,
  value,
  label,
  toneClassName,
}: {
  icon: React.ReactNode;
  value: string | number;
  label: string;
  toneClassName: string;
}) {
  return (
    <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.05] py-2 text-center">
      <div
        className={cn(
          "text-sm font-semibold flex items-center justify-center gap-1",
          toneClassName,
        )}
      >
        {icon} {value}
      </div>
      <div className="text-[10px] text-muted-foreground mt-0.5">{label}</div>
    </div>
  );
}

function CargoColumn({
  title,
  items,
  inventory,
  colorFor,
  locale,
  valueFor,
}: {
  title: string;
  items: string[];
  inventory: Record<string, number>;
  colorFor: (item: string) => string | undefined;
  locale: "en" | "zh";
  // [MANIFEST 06: Partial Sight] Renders each count as a banded label when
  // showing another captain's hold during an ongoing voyage.
  valueFor?: (count: number) => string;
}) {
  return (
    <div>
      <div className="text-[10px] font-medium text-muted-foreground mb-1">
        {title}
      </div>
      {items.map((item) => (
        <div key={item} className="flex items-center text-[12px] py-0.5">
          <ItemIcon item={item} className="mr-1.5 h-3.5 w-3.5" />
          <span className="flex-1" style={{ color: colorFor(item) }}>
            <Term term={item}>{localeName(item, ITEM_NAMES_ZH, locale)}</Term>
          </span>
          <b style={{ color: colorFor(item) }}>
            {valueFor ? valueFor(inventory[item] || 0) : inventory[item] || 0}
          </b>
        </div>
      ))}
    </div>
  );
}

/**
 * The "click a collapsed roster bar, see everything" popup. Doubles as a
 * bankrupt captain's spectator window. There's no separate read only
 * board, watching the rest of the room just means opening their popups.
 *
 * Laid out as a profile: an identity header, a headline stat row, Renown
 * underneath it, then cargo/workers and modules/log side by side. The
 * previous version stacked seven separate boxes in one narrow column
 * inside a wide dialog, tightly packed text top to bottom while using
 * barely half the available width; this uses the width instead.
 */
export function PlayerDetailModal({
  open,
  onOpenChange,
  player,
  isMe,
  detail,
  loading,
  legacy,
  rival,
  difficulty,
  mode,
  colorFor,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  player: PublicUser | null;
  isMe: boolean;
  detail: PlayerDetailData | null | undefined;
  loading: boolean;
  legacy: CaptainLegacySummary | null | undefined;
  // [MANIFEST 11: Captain's Rival] Viewer's head to head line with this
  // captain, only present while both share this harbor.
  rival?: RivalStanding | null;
  // The viewer's own tier and voyage mode. Both are room wide, so they
  // correctly describe any captain in the harbor without adding either to
  // the payload; [HORIZON 01] the mode is what opens a Horizon Voyage's
  // pools on its own leg schedule rather than the classic one.
  difficulty: Difficulty;
  mode: VoyageMode;
  // [MANIFEST 16: Colorblind Safe Palette] Optional, falls back to the
  // plain COLORS lookup when a caller hasn't wired useColorPreference in.
  colorFor?: (item: string) => string | undefined;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const resolveColor = itemColorResolver(colorFor);
  const voyageKey = { difficulty, mode };
  // Only artisans this voyage has actually unlocked, and each group reports
  // how many are trained. Difficulty is a room property so the viewer's own
  // tier is authoritative for everyone; the round comes from the subject's own
  // payload, so a captain a checkpoint behind is still described correctly.
  const workerGroups = detail
    ? unlockedWorkerTypes(voyageKey, detail.round).map((w) => {
        const list = detail.workers?.[w.id] ?? [];
        return {
          icon: w.icon,
          name: tn(w, "plural", locale),
          list,
          skilled: list.filter((x) => x.isSkilled).length,
        };
      })
    : [];

  // [MANIFEST 06: Partial Sight] The request already only reaches a captain
  // in the same room. While their voyage is ongoing another member sees
  // banded cargo instead of exact counts, and the artisan, module and log
  // detail stays private until the voyage ends or they go bankrupt.
  const sight = captureSightFor({
    isSelf: isMe,
    sameRoom: true,
    phase: detail?.phase,
  });
  const partial = sight === "partial";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {player && (
                <Avatar
                  hue={player.avatarHue}
                  name={player.displayName}
                  size={44}
                />
              )}
              <div>
                <DialogTitle className="flex items-center gap-2 text-base">
                  {player?.displayName ?? (zh ? "船长" : "Captain")}
                  {isMe && (
                    <span className="text-xs text-muted-foreground font-normal">
                      {zh ? "（你）" : "(you)"}
                    </span>
                  )}
                </DialogTitle>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {detail
                    ? phaseLabelFor(
                        {
                          phase: detail.phase as GameState["phase"],
                          currentRound: detail.round,
                        },
                        locale,
                      )
                    : loading
                      ? zh
                        ? "正在读取…"
                        : "Loading…"
                      : zh
                        ? "暂不可用"
                        : "Unavailable"}
                </div>
              </div>
            </div>
            {partial && (
              <Pill tone="sea" className="shrink-0">
                <Eye className="h-3 w-3" /> {zh ? "局部视野" : "Partial Sight"}
              </Pill>
            )}
            {detail?.phase === "bankruptcy" && (
              <Pill tone="rose" className="shrink-0">
                {zh ? "💥 破产观战" : "💥 Bankrupt, spectating"}
              </Pill>
            )}
            {detail?.phase === "endgame" && (
              <Pill tone="amber" className="shrink-0">
                {zh ? "🏁 航程结束" : "🏁 Voyage complete"}
              </Pill>
            )}
          </div>
          <DialogDescription className="sr-only">
            {zh ? "详细的航程状态" : "Detailed voyage status"}
          </DialogDescription>
        </DialogHeader>

        {!detail ? (
          <div className="flex items-center justify-center gap-2 text-muted-foreground text-sm py-10">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />{" "}
                {zh ? "正在向港务官问询…" : "Asking the harbor master…"}
              </>
            ) : zh ? (
              "暂时无从得知，也许船长已暂离。"
            ) : (
              "Not available right now, they may have stepped away."
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Headline: this voyage's numbers, each in its own tile
                instead of a row of pills competing for space. */}
            <div className="grid grid-cols-3 gap-2">
              <ProfileStatTile
                icon={<Coins className="h-3.5 w-3.5" />}
                value={detail.money}
                label={zh ? "金币" : "Gold"}
                toneClassName="text-emerald-600 dark:text-emerald-400"
              />
              <ProfileStatTile
                icon={<Trophy className="h-3.5 w-3.5" />}
                value={detail.score}
                label={zh ? "声望" : "Reputation"}
                toneClassName="text-amber-600 dark:text-amber-400"
              />
              <ProfileStatTile
                icon={<Ship className="h-3.5 w-3.5" />}
                value={detail.shipLevel}
                label={zh ? "船只等级" : "Ship Level"}
                toneClassName="text-teal-600 dark:text-teal-400"
              />
            </div>

            {/* Renown is server side, account wide data (see
                src/lib/game/legacy.ts), so it's shown independently of
                the live cargo/workers/log below, which relies on that
                captain's own client relaying it back and can be
                unavailable if they've stepped away. */}
            {legacy && (
              <CaptainLegacyCard legacy={legacy} compact rival={rival} />
            )}

            {/* Body: cargo and workers on the left, modules and the log
                on the right, instead of four boxes stacked one under
                the other in a single narrow column. */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div className="space-y-3.5">
                <div className="rounded-xl border border-teal-500/15 bg-teal-500/[0.03] p-3.5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-muted-foreground">
                      {zh ? "📦 货物" : "📦 Cargo"}
                    </h4>
                    {partial && (
                      <span className="text-[10px] font-medium text-teal-700 dark:text-teal-300">
                        {zh ? "区间估算" : "Banded estimates"}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-x-4">
                    <CargoColumn
                      title={zh ? "主材" : "Raw Materials"}
                      items={unlockedResources(voyageKey, detail.round)}
                      inventory={detail.inventory}
                      colorFor={resolveColor}
                      locale={locale}
                      valueFor={partial ? cargoBandLabel : undefined}
                    />
                    <CargoColumn
                      title={zh ? "成品" : "Finished Goods"}
                      items={unlockedProducts(voyageKey, detail.round)}
                      inventory={detail.inventory}
                      colorFor={resolveColor}
                      locale={locale}
                      valueFor={partial ? cargoBandLabel : undefined}
                    />
                  </div>
                </div>

                {!partial && (
                  <div className="rounded-xl border border-black/10 dark:border-white/10 p-3.5">
                    <h4 className="text-xs font-semibold text-muted-foreground mb-2">
                      {zh ? "👥 匠人" : "👥 Artisans"}
                    </h4>
                    {workerGroups.every((g) => g.list.length === 0) ? (
                      <p className="text-xs text-muted-foreground">
                        {zh ? "尚未雇佣匠人。" : "No artisans hired yet."}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {workerGroups
                          .filter((g) => g.list.length > 0)
                          .map((g) => (
                            <div key={g.name}>
                              <div className="text-[11px] font-semibold mb-1">
                                {g.icon} {g.name} ({g.list.length})
                              </div>
                              {g.list.map((w, i) => (
                                <div
                                  key={i}
                                  className="text-[11px] text-muted-foreground"
                                >
                                  {w.task
                                    ? zh
                                      ? `正在制作：${localeName(w.task, ITEM_NAMES_ZH, locale)}${w.isSkilled ? " ⭐" : ""}`
                                      : `Working: ${w.task}${w.isSkilled ? " ⭐" : ""}`
                                    : zh
                                      ? `空闲${w.isSkilled ? " ⭐" : ""}`
                                      : `Idle${w.isSkilled ? " ⭐" : ""}`}
                                </div>
                              ))}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3.5">
                {partial ? (
                  <div
                    data-partial-sight
                    className="rounded-xl border border-teal-500/20 bg-teal-500/[0.05] p-3.5"
                  >
                    <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300">
                      <Eye className="h-3.5 w-3.5" />{" "}
                      {zh ? "局部视野" : "Partial Sight"}
                    </h4>
                    <p className="text-[12px] leading-relaxed text-muted-foreground">
                      {zh
                        ? "这艘船的航程仍在继续，你只能看到货舱的大致区间，无法看到精确数量。匠人、船只模块与近况日志暂不公开；待对方航程结束或破产后可见全貌。"
                        : "This voyage is still underway. You can see banded ranges for their cargo, never the exact counts. Artisans, equipped modules and the recent log stay private until their voyage ends or they go bankrupt."}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl border border-black/10 dark:border-white/10 p-3.5">
                      <h4 className="text-xs font-semibold text-muted-foreground mb-2">
                        {zh ? "🔧 已装配船只模块" : "🔧 Equipped Modules"}
                      </h4>
                      {detail.equippedModules.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {zh ? "尚未装配船只模块。" : "No modules installed."}
                        </p>
                      ) : (
                        <div className="space-y-1">
                          {detail.equippedModules.map((m) => {
                            const row = MODULES.find((x) => x.id === m.id);
                            const name = row ? tn(row, "name", locale) : m.name;
                            const desc = row ? tn(row, "desc", locale) : m.desc;
                            return (
                              <div key={m.id} className="text-[12px]">
                                {m.icon}{" "}
                                <strong>
                                  <Term term={m.name}>{name}</Term>
                                </strong>
                                {zh ? "：" : ": "}
                                {desc}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-black/10 dark:border-white/10 p-3.5">
                      <h4 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
                        <Eye className="h-3.5 w-3.5" />{" "}
                        {zh ? "近况日志" : "Recent Log"}
                      </h4>
                      <ScrollArea className="h-40 pr-2">
                        {detail.logs.length === 0 ? (
                          <p className="text-xs text-muted-foreground/70 italic">
                            {zh ? "尚无日志。" : "Nothing logged yet."}
                          </p>
                        ) : (
                          <div className="space-y-0.5 font-mono text-[11px] leading-relaxed">
                            {detail.logs.map((l, i) => (
                              <div
                                key={i}
                                className="whitespace-pre-wrap break-words"
                              >
                                {translateLogEntry(l, locale)}
                              </div>
                            ))}
                          </div>
                        )}
                      </ScrollArea>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {uiString("close", locale)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

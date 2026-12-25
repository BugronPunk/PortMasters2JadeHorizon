"use client";

import { useMemo } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { tutorialSteps } from "@/lib/game/manual";
import type { Difficulty, VoyageMode } from "@/lib/game/difficulty";
import {
  unlockedProducts,
  unlockedResources,
  unlockedWorkerTypes,
} from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
import {
  canPay,
  phaseLabelFor,
  rumorQuote,
  rumorUnitCost,
} from "@/lib/game/engine";
import { renderShared } from "@/lib/game/logEntry";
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
import { clockTime } from "@/lib/utils";
import {
  Avatar,
  EmptyState,
  Grid,
  GoodTile,
  ItemIcon,
  Notice,
  Pill,
  SectionLabel,
  StatTile,
} from "../shared";
import { Term } from "../Term";
import { CaptainLegacyCard } from "../CaptainLegacyCard";
import { ManualDialog, manualFromText, splitIcon } from "../ManualDialog";
import type { RivalStanding } from "@/lib/game/rivalry";
import {
  Bell,
  BellOff,
  BookOpen,
  CloudOff,
  Coins,
  Eye,
  Hourglass,
  LogOut,
  RotateCcw,
  Ship,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { NotificationItem } from "@/lib/useNotifications";

// The Navigation Guide and the Trade Strategy Advice are the same book
// around different text: tier aware copy from src/lib/game/constants.ts,
// one page per section. One component, two call sites.
export function TextModal({
  open,
  onOpenChange,
  title,
  icon,
  text,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  icon: React.ReactNode;
  text: string;
}) {
  const { lead, pages } = useMemo(() => manualFromText(text), [text]);
  return (
    <ManualDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={icon}
      title={title}
      lead={lead}
      pages={pages}
    />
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
      <DialogContent>
        <DialogHeader icon={<Bell />}>
          <DialogTitle>{uiString("notifications", locale)}</DialogTitle>
          <DialogDescription>
            {zh
              ? "本次航程以来的每一条日志、港口消息与私信"
              : "Every ledger update, harbor message, and direct message this session"}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {items.length === 0 ? (
            <EmptyState
              icon={BellOff}
              title={zh ? "本次航程尚无消息。" : "Nothing yet this voyage."}
            />
          ) : (
            <ul className="grid gap-2">
              {items.map((n) => {
                const body = (
                  <>
                    <span className="flex items-baseline gap-2">
                      <strong className="min-w-0 flex-1 text-sm">
                        <span aria-hidden>{n.icon}</span>{" "}
                        {n.title && notificationTitle(n.title, locale)}
                      </strong>
                      <span className="pm-num text-xs text-muted-foreground">
                        {clockTime(n.at, locale)}
                      </span>
                    </span>
                    <span className="block space-y-0.5 text-sm leading-snug text-foreground/85">
                      {n.lines.map((line, i) => (
                        <span key={i} className="pm-wrap block">
                          {notificationLine(line, locale)}
                        </span>
                      ))}
                    </span>
                  </>
                );
                const card = "pm-card w-full gap-1 px-3 py-2";
                // Only a message that leads somewhere is a button.
                return (
                  <li key={n.id}>
                    {n.onActivate ? (
                      <button
                        type="button"
                        className={card}
                        onClick={() => {
                          n.onActivate?.();
                          onOpenChange(false);
                        }}
                      >
                        {body}
                      </button>
                    ) : (
                      <div className={card}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {uiString("close", locale)}
          </Button>
        </DialogFooter>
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
  const unit = rumorUnitCost(game);
  // The Celadon Lantern's free rumor shows as a price below the full one, and
  // needs no Gold at all.
  const broke = !canPay(game, unit) && rumor.cost === rumor.paid * unit;
  // This window covers the slot where the voyage reports a refusal, so the
  // reason stands here, before the press rather than after it.
  const refusal =
    game.phase2DemandTags.length === 0
      ? zh
        ? "牙行本回合已无更多密语。"
        : "The Broker has nothing more to tell this round."
      : broke
        ? zh
          ? "金币不足，买不起密语。"
          : "You do not have the Gold for a rumor."
        : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon="🔮">
          <DialogTitle>
            {zh ? "牙行密语榜" : "Broker's Whisper Board"}
          </DialogTitle>
          <DialogDescription>
            {zh
              ? "花费金币，提前探知交易阶段的需求密语！"
              : "Spend Gold to learn what the orders will ask for."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {game.revealedIntel.length ? (
            <section className="grid gap-1.5">
              <SectionLabel trailing={game.revealedIntel.length}>
                {zh ? "已探明的密语" : "Revealed Rumors"}
              </SectionLabel>
              <ul className="pm-inset divide-y divide-border">
                {game.revealedIntel.map((i, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 px-3 py-2 text-sm"
                  >
                    <span aria-hidden>🗣️</span>
                    <span>
                      {zh ? (
                        `「${localeName(i.port, PORT_NAMES_ZH, locale)}求购${localeName(i.item, ITEM_NAMES_ZH, locale)}」`
                      ) : (
                        <>
                          {i.port} wants <ItemIcon item={i.item} /> {i.item}
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <EmptyState
              icon={Sparkles}
              title={zh ? "尚未有密语揭晓" : "No rumors revealed yet"}
              hint={
                zh
                  ? "花费金币，听听牙行的低语。"
                  : "Spend Gold to listen to the Broker's whispers."
              }
            />
          )}
        </DialogBody>
        <DialogFooter>
          {refusal && (
            <p
              role="status"
              className="min-w-0 flex-[1_1_12rem] text-xs text-muted-foreground"
            >
              {refusal}
            </p>
          )}
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {uiString("close", locale)}
          </Button>
          <Button variant="gold" disabled={refusal !== null} onClick={onBuy}>
            🔮{" "}
            {zh
              ? `购得${rumorCount}条密语，${rumor.cost}金币`
              : `Buy ${rumorCount === 1 ? "a rumor" : `${rumorCount} rumors`}, ${rumor.cost} Gold`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Host only confirmation before a restart goes out over the wire. A
 * restart resets every captain currently in the harbor back to round one,
 * not just whoever presses the button, and reopens the room to new joins,
 * so it's worth one extra press to make sure that's actually intended.
 */
export function RestartConfirmModal({
  open,
  solo,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  solo: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon={<RotateCcw />} data-tone="rose">
          <DialogTitle>
            {zh ? "重新开始这段航程？" : "Restart the voyage?"}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription className="mt-0 text-foreground">
            {solo
              ? zh
                ? "你将回到第一回合：金币、货物、匠人与船坞升级全部重置。此操作无法撤销。"
                : "You go back to round one: Gold, cargo, artisans, and ship upgrades all reset. This can't be undone."
              : zh
                ? "港内所有船长都将回到第一回合：金币、货物、匠人与船坞升级全部重置。港口同时重新开放，新船长可以再度登船。此操作无法撤销。"
                : "Every captain currently in this harbor goes back to round one: Gold, cargo, artisans, and ship upgrades all reset. The harbor also reopens, so new captains can join again. This can't be undone."}
          </DialogDescription>
        </DialogBody>
        <DialogFooter>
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
            {solo
              ? uiString("restart", locale)
              : zh
                ? "为所有人重新开始"
                : "Restart for Everyone"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Asked before a captain walks off a voyage under way. Leaving a solo voyage
 * deletes it, and a crew that has set sail takes nobody back, while the
 * button sits right beside the ones a captain presses every round.
 */
export function LeaveConfirmModal({
  open,
  solo,
  daily,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  solo: boolean;
  daily: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon={<LogOut />} data-tone="rose">
          <DialogTitle>
            {zh ? "离开这段航程？" : "Leave this voyage?"}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription className="mt-0 text-foreground">
            {solo
              ? daily
                ? zh
                  ? "今日航程只有一次机会，离开后便到此为止。若只想歇一歇，关闭页面即可，航程会为你保留。"
                  : "Today's voyage is a single attempt, and leaving ends it. To take a break, just close this page: the voyage waits for you."
                : zh
                  ? "离开后，这段航程便到此为止。若只想歇一歇，关闭页面即可，航程会为你保留。"
                  : "Leaving ends this voyage for good. To take a break, just close this page: the voyage waits for you."
              : zh
                ? "船队已经启航，离开后便无法再登船。其他船长会继续航行。"
                : "This crew has set sail, so you can't come back aboard once you leave. The others sail on without you."}
          </DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {zh ? "留在船上" : "Stay aboard"}
          </Button>
          <Button
            variant="destructive"
            data-leave-confirm
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            {zh ? "离开航程" : "Leave the voyage"}
          </Button>
        </DialogFooter>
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
  const pages = useMemo(
    () =>
      tutorialSteps(difficulty, mode, solo, locale).map((step, i) => {
        const { icon, label } = splitIcon(step.title);
        return {
          id: `${i}`,
          icon,
          title: label,
          body: (
            <div
              className="pm-manual-prose"
              dangerouslySetInnerHTML={{ __html: step.content }}
            />
          ),
        };
      }),
    [difficulty, mode, solo, locale],
  );
  return (
    <ManualDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={<BookOpen />}
      title={uiString("new_player_tutorial", locale)}
      srDescription={
        zh
          ? `新手教程，共 ${pages.length} 页`
          : `The new player tutorial, ${pages.length} pages`
      }
      pages={pages}
      progress
      nextLabel={uiString("continue", locale)}
      finishLabel={<>🚢 {zh ? "扬帆出海！" : "Set Sail!"}</>}
      footerNote={(close) => (
        <Button variant="link" size="sm" className="px-1" onClick={close}>
          {zh ? "跳过教程" : "Skip tutorial"}
        </Button>
      )}
    />
  );
}

function CargoColumn({
  title,
  items,
  inventory,
  valueFor,
}: {
  title: string;
  items: string[];
  inventory: Record<string, number>;
  // [MANIFEST 06: Partial Sight] Renders each count as a banded label when
  // showing another captain's hold during an ongoing voyage.
  valueFor?: (count: number) => string;
}) {
  const { locale } = useLocale();
  return (
    <div className="min-w-0">
      <SectionLabel>{title}</SectionLabel>
      {items.map((item) => (
        <div key={item} className="pm-kv">
          <span className="flex items-center gap-2">
            <GoodTile item={item} size={24} />
            <Term term={item}>{localeName(item, ITEM_NAMES_ZH, locale)}</Term>
          </span>
          <span className="pm-num">
            {valueFor ? valueFor(inventory[item] || 0) : inventory[item] || 0}
          </span>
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
 * Laid out as a profile: an identity header, a headline stat row, then
 * Renown, cargo, artisans, modules and the log as cards that take as many
 * columns as the window has room for.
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
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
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

  const status = detail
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
        : "Unavailable";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <div className="flex min-w-0 items-center gap-3">
            {player && (
              <Avatar
                hue={player.avatarHue}
                name={player.displayName}
                size={42}
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <DialogTitle>
                  {player?.displayName ?? (zh ? "船长" : "Captain")}
                </DialogTitle>
                {isMe && <Pill tone="jade">{zh ? "你" : "you"}</Pill>}
                {partial && (
                  <Pill tone="tide">
                    <Eye aria-hidden /> {zh ? "局部视野" : "Partial Sight"}
                  </Pill>
                )}
                {detail?.phase === "bankruptcy" && (
                  <Pill tone="rose">
                    {zh ? "💥 破产观战" : "💥 Bankrupt, spectating"}
                  </Pill>
                )}
                {detail?.phase === "endgame" && (
                  <Pill tone="amber">
                    {zh ? "🏁 航程结束" : "🏁 Voyage complete"}
                  </Pill>
                )}
              </div>
              <DialogDescription>{status}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody>
          {!detail ? (
            <EmptyState
              icon={loading ? Hourglass : CloudOff}
              title={
                loading
                  ? zh
                    ? "正在向港务官问询…"
                    : "Asking the harbor master…"
                  : zh
                    ? "暂时无从得知"
                    : "Not available right now"
              }
              hint={
                loading
                  ? undefined
                  : zh
                    ? "也许船长已暂离。"
                    : "They may have stepped away."
              }
            />
          ) : (
            <>
              {/* Headline: this voyage's numbers, each in its own tile. */}
              <Grid min="7rem" className="gap-2">
                <StatTile
                  tone="gold"
                  icon={<Coins />}
                  value={detail.money}
                  label={zh ? "金币" : "Gold"}
                />
                <StatTile
                  tone="jade"
                  icon={<Trophy />}
                  value={detail.score}
                  label={zh ? "声望" : "Reputation"}
                />
                <StatTile
                  tone="teal"
                  icon={<Ship />}
                  value={detail.shipLevel}
                  label={zh ? "船只等级" : "Ship Level"}
                />
              </Grid>

              <Grid min="18rem" className="items-start">
                {/* Renown is server side, account wide data (see
                    src/lib/game/legacy.ts), so it's shown independently of
                    the live cargo/workers/log below, which relies on that
                    captain's own client relaying it back and can be
                    unavailable if they've stepped away. */}
                {legacy && (
                  <CaptainLegacyCard legacy={legacy} compact rival={rival} />
                )}

                <section className="pm-card">
                  <h3 className="flex flex-wrap items-baseline justify-between gap-2 text-base font-bold">
                    {zh ? "📦 货物" : "📦 Cargo"}
                    {partial && (
                      <span className="text-xs font-semibold text-tide-ink">
                        {zh ? "区间估算" : "Banded estimates"}
                      </span>
                    )}
                  </h3>
                  <Grid min="8rem" className="gap-x-5">
                    <CargoColumn
                      title={zh ? "原材料" : "Raw Materials"}
                      items={unlockedResources(voyageKey, detail.round)}
                      inventory={detail.inventory}
                      valueFor={
                        partial
                          ? (count: number) => cargoBandLabel(count, locale)
                          : undefined
                      }
                    />
                    <CargoColumn
                      title={zh ? "成品" : "Finished Goods"}
                      items={unlockedProducts(voyageKey, detail.round)}
                      inventory={detail.inventory}
                      valueFor={
                        partial
                          ? (count: number) => cargoBandLabel(count, locale)
                          : undefined
                      }
                    />
                  </Grid>
                </section>

                {partial ? (
                  <Notice
                    data-partial-sight
                    tone="tide"
                    icon={<Eye />}
                    title={zh ? "局部视野" : "Partial Sight"}
                  >
                    {zh
                      ? "这艘船的航程仍在继续，你只能看到货舱的大致区间，无法看到精确数量。匠人、船只模块与近况日志暂不公开；待对方航程结束或破产后可见全貌。"
                      : "This voyage is still underway. You can see banded ranges for their cargo, never the exact counts. Artisans, equipped modules and the recent log stay private until their voyage ends or they go bankrupt."}
                  </Notice>
                ) : (
                  <>
                    <section className="pm-card">
                      <h3 className="text-base font-bold">
                        {zh ? "👥 匠人" : "👥 Artisans"}
                      </h3>
                      {workerGroups.every((g) => g.list.length === 0) ? (
                        <p className="text-sm text-muted-foreground">
                          {zh ? "尚未雇佣匠人。" : "No artisans hired yet."}
                        </p>
                      ) : (
                        <Grid min="8rem" className="gap-3">
                          {workerGroups
                            .filter((g) => g.list.length > 0)
                            .map((g) => (
                              <div key={g.name}>
                                <div className="text-sm font-bold">
                                  {g.icon} {g.name} ({g.list.length})
                                </div>
                                {g.list.map((w, i) => (
                                  <div
                                    key={i}
                                    className="text-xs text-muted-foreground"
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
                        </Grid>
                      )}
                    </section>

                    <section className="pm-card">
                      <h3 className="text-base font-bold">
                        {zh ? "🔧 已装配船只模块" : "🔧 Equipped Modules"}
                      </h3>
                      {detail.equippedModules.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          {zh ? "尚未装配船只模块。" : "No modules installed."}
                        </p>
                      ) : (
                        <ul className="grid gap-1.5">
                          {detail.equippedModules.map((m) => {
                            const row = MODULES.find((x) => x.id === m.id);
                            const name = row ? tn(row, "name", locale) : m.name;
                            const desc = row ? tn(row, "desc", locale) : m.desc;
                            return (
                              <li key={m.id} className="pm-wrap text-sm">
                                {m.icon}{" "}
                                <strong>
                                  <Term term={m.name}>{name}</Term>
                                </strong>
                                {zh ? "：" : ": "}
                                <span className="text-muted-foreground">
                                  {desc}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </section>

                    <section className="pm-card">
                      <h3 className="text-base font-bold">
                        {zh ? "📜 近况日志" : "📜 Recent Log"}
                      </h3>
                      {detail.logs.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          {zh ? "尚无日志。" : "Nothing logged yet."}
                        </p>
                      ) : (
                        <ol className="pm-scroll max-h-[14rem] divide-y divide-border overflow-y-auto">
                          {detail.logs.map((l, i) => (
                            <li
                              key={i}
                              className="py-1 text-xs leading-relaxed break-words whitespace-pre-wrap"
                            >
                              {renderShared(l, detail.entries?.[i], locale)}
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>
                  </>
                )}
              </Grid>
            </>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {uiString("close", locale)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

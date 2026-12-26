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
import { guideText, tipsText, tutorialSteps } from "@/lib/game/manual";
import type { Difficulty, VoyageMode } from "@/lib/game/difficulty";
import {
  unlockedProducts,
  unlockedResources,
  unlockedWorkerTypes,
} from "@/lib/game/pools";
import type { GameState } from "@/lib/game/types";
import { canPay, phaseLabelFor, rumorQuote } from "@/lib/game/engine";
import { renderShared } from "@/lib/game/logEntry";
import { useLocale, tn, localeName, type Locale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { ITEM_NAMES_ZH, MODULES, PORT_NAMES_ZH } from "@/lib/game/constants";
import type { PlayerDetailData } from "@/lib/usePlayerDetail";
import { captureSightFor, cargoBandLabel } from "@/lib/game/partialSight";
import type { PublicUser } from "@/lib/api";
import type { CaptainLegacySummary } from "@/lib/game/legacy";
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
import { Picto } from "../Picto";
import { LOG_RULE, LogWords } from "./GameLogPanel";
import type { RivalStanding } from "@/lib/game/rivalry";
import { BookOpen, CloudOff, Eye, Hourglass, Sparkles } from "lucide-react";

export function TextModal({
  open,
  onOpenChange,
  voyage: { difficulty, mode, solo },
  tips = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  voyage: Pick<GameState, "difficulty" | "mode" | "solo">;
  tips?: boolean;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const { lead, pages } = useMemo(
    () =>
      manualFromText(
        (tips ? tipsText : guideText)(difficulty, mode, solo, locale),
      ),
    [tips, difficulty, mode, solo, locale],
  );
  return (
    <ManualDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={tips ? "💡" : "📜"}
      title={
        tips
          ? zh
            ? "交易策略建议"
            : "Trade Strategy Advice"
          : zh
            ? "航海指南"
            : "Navigation Guide"
      }
      lead={lead}
      pages={pages}
    />
  );
}

export function rumorOffer(game: GameState, locale: Locale) {
  if (!game.phase2DemandTags.length) return null;
  const { paid, free, cost } = rumorQuote(game);
  const count = paid + free;
  return {
    cost,
    label:
      locale === "zh"
        ? `购得${count}条密语，${cost}金币`
        : `Buy ${count === 1 ? "a rumor" : `${count} rumors`}, ${cost} Gold`,
  };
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
  const { locale } = useLocale();
  const zh = locale === "zh";
  const offer = rumorOffer(game, locale);
  const refusal = !offer
    ? zh
      ? "牙行本回合已无更多密语。"
      : "The Broker has nothing more to tell this round."
    : !canPay(game, offer.cost)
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
              ? "每条密语都保证交易阶段有一笔相应的订单，货物和港口与密语一致。"
              : "Each rumor guarantees an order for the named good at the named port."}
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
                  ? "向牙行打听交易阶段的需求。"
                  : "Ask the Broker about demand at Trade Transaction."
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
          {offer && (
            <Button variant="gold" disabled={refusal !== null} onClick={onBuy}>
              🔮 {offer.label}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RestartConfirmModal({
  open,
  solo,
  rewardsPending,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  solo: boolean;
  rewardsPending: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon="🔄">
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
            {rewardsPending && (
              <strong className="mt-2 block text-vermilion">
                {zh
                  ? "请等最终排名公布后再重新开始。现在重开，所有尚未入账的名望经验和功绩都可能丢失。"
                  : "Wait for the final standings before restarting. Any Renown XP and merits still pending could be lost."}
              </strong>
            )}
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

export function LeaveConfirmModal({
  open,
  solo,
  daily,
  rewardsPending,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  solo: boolean;
  daily: boolean;
  rewardsPending: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon="🚪">
          <DialogTitle>
            {zh ? "离开这段航程？" : "Leave this voyage?"}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription className="mt-0 text-foreground">
            {rewardsPending
              ? zh
                ? "请等最终排名公布后再离开。现在离开便无法返回，还可能失去尚未入账的名望经验和功绩。"
                : "Wait for the final standings before leaving. If you leave now, you cannot return and may lose unrecorded Renown XP and merits."
              : solo
                ? daily
                  ? zh
                    ? "今日航程只有一次机会，离开后便到此为止。若只想歇一歇，请先保存，再关闭页面。"
                    : "Today's voyage is a single attempt, and leaving ends it. To take a break, save your progress and close this page."
                  : zh
                    ? "离开后，这段航程便到此为止。若只想歇一歇，请先保存，再关闭页面。"
                    : "Leaving ends this voyage for good. To take a break, save your progress and close this page."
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
  valueFor?: (count: number) => string;
}) {
  const { locale } = useLocale();
  return (
    <div className="min-w-0">
      <SectionLabel>{title}</SectionLabel>
      {items.map((item) => (
        <div key={item} className="pm-kv items-center">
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
  rival?: RivalStanding | null;
  difficulty: Difficulty;
  mode: VoyageMode;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const voyageKey = { difficulty, mode };
  const workerGroups = detail
    ? unlockedWorkerTypes(voyageKey, detail.round).map((w) => {
        const list = detail.workers?.[w.id] ?? [];
        return {
          icon: w.icon,
          name: tn(w, list.length === 1 ? "label" : "plural", locale),
          list,
        };
      })
    : [];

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
              <Grid min="7rem" className="gap-2">
                <StatTile
                  tone="gold"
                  icon={<Picto glyph="💰" />}
                  value={detail.money}
                  label={zh ? "金币" : "Gold"}
                />
                <StatTile
                  tone="jade"
                  icon={<Picto glyph="reputation" />}
                  value={detail.score}
                  label={zh ? "声望" : "Reputation"}
                />
                <StatTile
                  tone="teal"
                  icon={<Picto glyph="⛵" />}
                  value={detail.shipLevel}
                  label={zh ? "船只等级" : "Ship Level"}
                />
              </Grid>

              <div className="pm-flow">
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
                      ? "航程进行中，非空货物仅显示数量区间。对方航程结束或破产后，可查看精确数量、匠人、船只模块与近况日志。"
                      : "During the voyage, positive cargo counts appear as ranges. Exact counts, artisans, modules and the recent log become visible when this captain finishes or goes bankrupt."}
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
                                    {!w.task
                                      ? zh
                                        ? "空闲"
                                        : "Idle"
                                      : Object.hasOwn(ITEM_NAMES_ZH, w.task)
                                        ? zh
                                          ? `正在制作：${ITEM_NAMES_ZH[w.task]}`
                                          : `Working: ${w.task}`
                                        : zh
                                          ? "制作中"
                                          : "Working"}
                                    {w.isSkilled && " ⭐"}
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
                          {detail.equippedModules.map((m, index) => {
                            const row = MODULES.find((x) => x.id === m?.id);
                            if (!row)
                              return (
                                <li key={index}>
                                  {zh
                                    ? "无法识别此船只模块。"
                                    : "Unrecognized ship module."}
                                </li>
                              );
                            return (
                              <li key={row.id} className="pm-wrap text-sm">
                                {row.icon}{" "}
                                <strong>
                                  <Term term={row.name}>
                                    {tn(row, "name", locale)}
                                  </Term>
                                </strong>
                                {zh ? "：" : ": "}
                                <span className="text-muted-foreground">
                                  {tn(row, "desc", locale)}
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
                          {detail.logs.map((l, i) =>
                            typeof l === "string" && LOG_RULE.test(l) ? null : (
                              <li
                                key={i}
                                className="py-1 text-xs leading-relaxed break-words whitespace-pre-wrap"
                              >
                                <LogWords
                                  line={renderShared(
                                    l,
                                    detail.entries?.[i],
                                    locale,
                                  )}
                                />
                              </li>
                            ),
                          )}
                        </ol>
                      )}
                    </section>
                  </>
                )}
              </div>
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

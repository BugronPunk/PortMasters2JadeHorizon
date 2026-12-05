"use client";

import { Button } from "@/components/ui/button";
import type { GameState } from "@/lib/game/types";
import { phaseLabelFor } from "@/lib/game/engine";
import { cn } from "@/lib/utils";
import {
  BookOpen,
  Save,
  RotateCcw,
  Play,
  ChevronRight,
  Loader2,
  Cloud,
} from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";

export function GameControlPanel({
  game,
  saving,
  lastSavedAt,
  isHost,
  onSetSail,
  onNextPhase,
  onGuide,
  onSave,
  onRestart,
  canRestart = true,
  waiting,
  readyCount,
  requiredCount,
  onCancelReady,
}: {
  game: GameState;
  saving: boolean;
  lastSavedAt?: number | null;
  isHost: boolean;
  onSetSail: () => void;
  onNextPhase: () => void;
  onGuide: () => void;
  onSave: () => void;
  onRestart: () => void;
  canRestart?: boolean;
  waiting: boolean;
  readyCount: number;
  requiredCount: number;
  onCancelReady: () => void;
}) {
  const { locale } = useLocale();
  const t = (k: string) => uiString(k, locale);
  const zh = locale === "zh";

  let startText = `🚢 ${t("set_sail")}`;
  let startDisabled = true;
  let nextText = `⏭️ ${t("continue")}`;
  let nextDisabled = true;

  if (game.gameOver) {
    startText = zh ? "⚠️ 航程结束" : "⚠️ Voyage Ended";
    startDisabled = true;
    nextDisabled = true;
  } else if (game.phase === 0) {
    if (!isHost) {
      startText = zh ? "⏳ 等待房主…" : "⏳ Waiting for host…";
      startDisabled = true;
    } else if (!game.solo && requiredCount < 2) {
      startText = zh
        ? `至少需要2位船长 (${requiredCount}/2)`
        : `Need 2 captains (${requiredCount}/2)`;
      startDisabled = true;
    } else {
      startText = t("start_voyage");
      startDisabled = false;
    }
    nextDisabled = true;
  } else if (game.phase === "chart") {
    startText = zh ? "🧭 规划航路中..." : "🧭 Charting the Course...";
    startDisabled = true;
    nextDisabled = true;
  } else if (game.phase === 5) {
    startText = zh ? "🧭 抽选福缘中..." : "🧭 Drafting Boon...";
    startDisabled = true;
    nextDisabled = true;
  } else if ([1, 2, 3, 4, "barter", "worker_mgmt"].includes(game.phase)) {
    startText = zh ? "🚢 航行中..." : "🚢 On Voyage...";
    startDisabled = true;
    nextText = zh ? "⏭️ 下一阶段" : "⏭️ Next Phase";
    nextDisabled = false;
  } else {
    startText = zh ? "🚢 航行中..." : "🚢 On Voyage...";
    startDisabled = true;
    nextDisabled = true;
  }

  if (waiting) {
    nextText = zh
      ? `⏳ 等待中… (${readyCount}/${requiredCount} ${t("ready")})`
      : `⏳ Waiting… (${readyCount}/${requiredCount} ready)`;
    nextDisabled = false;
  }

  return (
    <div className="pm-glass flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2.5 [@media(max-height:520px)]:py-1.5">
      <Button
        className={cn(
          "min-w-[124px] rounded-lg [@media(max-height:520px)]:h-8",
          !startDisabled && "pm-grad-primary text-white",
        )}
        variant={startDisabled ? "secondary" : "default"}
        disabled={startDisabled}
        onClick={onSetSail}
      >
        <Play className="mr-1.5 h-4 w-4" /> {startText}
      </Button>
      <Button
        className={cn(
          "min-w-[116px] rounded-lg [@media(max-height:520px)]:h-8",
          !nextDisabled && !waiting && "pm-grad-emerald text-white",
        )}
        variant={nextDisabled ? "secondary" : waiting ? "secondary" : "default"}
        disabled={nextDisabled}
        onClick={waiting ? onCancelReady : onNextPhase}
      >
        {nextText} <ChevronRight className="ml-1 h-4 w-4" />
      </Button>

      <div className="flex-1" />

      <div className="flex items-center gap-2">
        <span
          className="hidden items-center gap-1.5 px-2 text-[11px] text-muted-foreground md:inline-flex"
          aria-live="polite"
          title={
            lastSavedAt
              ? `${zh ? "上次保存" : "Last saved"} ${new Date(lastSavedAt).toLocaleTimeString()}`
              : undefined
          }
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Cloud className="h-3.5 w-3.5 text-emerald-500" />
          )}
          {saving ? (zh ? "保存中…" : "Saving…") : zh ? "已保存" : "Saved"}
          <span className="text-muted-foreground/60">
            · {phaseLabelFor(game, locale)}
          </span>
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-lg"
          onClick={onGuide}
          title={zh ? "航海指南" : "Navigation Guide"}
        >
          <BookOpen className="mr-1.5 h-4 w-4" /> {zh ? "指南" : "Guide"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-lg"
          onClick={onSave}
          title={zh ? "保存航程" : "Save voyage"}
        >
          <Save className="mr-1.5 h-4 w-4" /> {zh ? "保存" : "Save"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-lg"
          disabled={!isHost || !canRestart}
          title={
            !canRestart
              ? zh
                ? "每日航程只有一次机会，不可重来"
                : "A Daily Voyage is one attempt and cannot be restarted"
              : isHost
                ? zh
                  ? "为港内所有船长重新开始航程"
                  : "Restart the voyage for everyone in the harbor"
                : zh
                  ? "只有房主可以重新开始航程"
                  : "Only the host can restart the voyage"
          }
          onClick={onRestart}
        >
          <RotateCcw className="mr-1.5 h-4 w-4" /> {t("restart")}
        </Button>
      </div>
    </div>
  );
}

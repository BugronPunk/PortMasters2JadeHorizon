"use client";

import type { LogLine } from "@/lib/game/logEntry";
import { Button } from "@/components/ui/button";
import { ITEM_NAMES_ZH, STARTING_STOCK } from "@/lib/game/constants";
import { difficultyConfig } from "@/lib/game/difficulty";
import { originGoldDelta } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { Ship, BookOpen } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import { useLocale, localeName } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { bracketed, colon, uiString } from "@/lib/i18n/strings";
import { Avatar } from "../../shared";
import { OriginPicker } from "../../OriginPicker";
import type { PhaseSync } from "./PhaseShared";

// The pre voyage lobby roster: just avatars and a headcount, no ready/not
// ready state since there's nothing to ready up for yet. Separate from
// ReadyBar (used everywhere else) on purpose, since reusing its check
// marks here would imply a vote that doesn't exist for this screen.
function HarborRoster({
  members,
  ids,
  locale,
}: {
  members: PublicUser[];
  ids: string[];
  locale: "en" | "zh";
}) {
  if (ids.length === 0) return null;
  const byId = new Map(members.map((m) => [m.id, m]));
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex items-center gap-1.5">
        {ids.map((id) => {
          const m = byId.get(id);
          return m ? (
            <Avatar
              key={id}
              hue={m.avatarHue}
              name={m.displayName}
              size={28}
              ring
            />
          ) : null;
        })}
      </div>
      <div className="text-xs text-muted-foreground">
        {locale === "zh"
          ? `${ids.length} 位${uiString("captain", locale)}在港内`
          : `${ids.length} captain${ids.length !== 1 ? "s" : ""} in the harbor`}
      </div>
    </div>
  );
}

function InfoCard({
  tone,
  title,
  rows,
}: {
  tone: "emerald" | "amber" | "sea" | "rose";
  title: string;
  rows: string[];
}) {
  const tones: Record<string, string> = {
    emerald: "bg-emerald-500/[0.06] border-emerald-500/20",
    amber: "bg-amber-500/[0.06] border-amber-500/20",
    sea: "bg-teal-500/[0.06] border-teal-500/20",
    rose: "bg-rose-500/[0.06] border-rose-500/20",
  };
  return (
    <div className={cn("rounded-lg border p-3", tones[tone])}>
      <div className="font-semibold text-sm mb-1">{title}</div>
      {rows.map((r, i) => (
        <div key={i} className="text-xs">
          {r}
        </div>
      ))}
    </div>
  );
}

export function Welcome({
  game,
  act,
  phaseSync,
  members,
  isHost,
  onShowTutorial,
}: {
  game: GameState;
  act: (fn: (g: GameState, logs: LogLine[]) => void) => void;
  phaseSync: PhaseSync;
  members: PublicUser[];
  isHost: boolean;
  onShowTutorial: () => void;
}) {
  const { locale } = useLocale();
  const harborIds = phaseSync.ready?.requiredUserIds ?? [];
  // [HORIZON 01] A solo voyage needs only its one captain; the two captain
  // floor is a harbor rule. The room also starts itself, so this button is
  // mostly the fallback if that automatic start ever fails.
  const canStart = game.solo || harborIds.length >= 2;
  // Read from the room's own tier rather than written in, so Open Waters and
  // Monsoon Season no longer greet captains with Fair Winds numbers.
  const cfg = difficultyConfig(game.difficulty);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const [firstRaid, laterRaid] = cfg.pirateChance;
  // Base tier odds only: the Smuggler origin and Jade Seal V each add to the
  // chance once the voyage begins, so the card names what it is quoting.
  const raidLine =
    locale === "zh"
      ? laterRaid === undefined || laterRaid === firstRaid
        ? `基础概率：每回合有${pct(firstRaid)}概率失去全部金币`
        : `基础概率：每回合有${pct(firstRaid)}概率失去全部金币，后半段升至${pct(laterRaid)}`
      : laterRaid === undefined || laterRaid === firstRaid
        ? `Base chance: ${pct(firstRaid)} of losing all Gold each round`
        : `Base chance: ${pct(firstRaid)} of losing all Gold each round, ${pct(laterRaid)} past the midpoint`;
  // [HORIZON 07] The card previews the purse and the hold the voyage will
  // actually open with, so a selected origin's Gold cost and its extra Silk
  // are never a surprise after the first round. A solo voyage picks its
  // origin in the Sail Alone dialog, so the stored origin is previewed here
  // too, while a Horizon harbor updates this live as each captain picks.
  const originId =
    game.mode === "horizon" && !game.originApplied
      ? (game.origin ?? "free_trader")
      : null;
  const previewMoney = game.money + (originId ? originGoldDelta(originId) : 0);
  const stock = Object.entries(STARTING_STOCK)
    .map(([item, qty]) => {
      const held =
        originId === "silk_heiress" && item === "Silk" ? qty + 6 : qty;
      return `${localeName(item, ITEM_NAMES_ZH, locale)}×${held}`;
    })
    .join(", ");
  // A Chinese sentence ends in a full stop of its own, so the hardcoded
  // English period after the round count does not leak into Chinese copy.
  const stop = locale === "zh" ? "。" : ".";
  return (
    <div className="max-w-3xl mx-auto text-center py-4">
      <div className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-1">
        <span className="pm-text-sea">
          ⚓ {uiString("app_name", locale)} 🚢
        </span>
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        {game.mode === "horizon"
          ? game.solo
            ? `🌊 ${cfg.rounds} ${uiString("rounds_await", locale)}${stop} ${uiString("clear_assessments", locale)}`
            : `🌊 ${cfg.rounds} ${uiString("rounds_await", locale)}${stop} ${uiString("clear_assessments_harbor", locale)}`
          : `🌊 ${cfg.rounds} ${uiString("rounds_await", locale)}${stop} ${uiString("become_sea_master", locale)}`}
      </p>
      <div className="flex flex-col items-center gap-3 mb-6">
        <HarborRoster members={members} ids={harborIds} locale={locale} />
        {isHost ? (
          <>
            <Button
              size="lg"
              className={cn(
                "rounded-xl h-12 px-8 text-base",
                canStart && "pm-grad-primary text-white",
              )}
              variant={canStart ? "default" : "secondary"}
              disabled={!canStart}
              onClick={() => phaseSync.startGame()}
            >
              <Ship className="h-5 w-5 mr-2" />
              {canStart
                ? uiString("start_voyage", locale)
                : `${uiString("need_captains", locale)}${bracketed(`${harborIds.length}/2`, locale)}`}
            </Button>
            {phaseSync.startError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                {localizeServerText(phaseSync.startError, locale)}
              </p>
            )}
          </>
        ) : (
          <div className="text-sm text-muted-foreground">
            ⏳ {uiString("waiting_for_host", locale)}
            {bracketed(harborIds.length, locale)}
          </div>
        )}
        <Button variant="ghost" className="rounded-xl" onClick={onShowTutorial}>
          <BookOpen className="h-4 w-4 mr-2" />
          {uiString("new_player_tutorial", locale)}
        </Button>
      </div>
      {/* [HORIZON 07] Every captain in a Horizon room picks their own
          origin before the host weighs anchor. The choice is theirs alone,
          stored in their game state and applied once the voyage begins. */}
      {game.mode === "horizon" && !game.solo && (
        <OriginPicker
          className="max-w-2xl mx-auto mb-3"
          selected={game.origin}
          onSelect={(id) =>
            act((g) => {
              if (g.phase !== 0) return;
              g.origin = id;
            })
          }
          renownLevel={game.renownLevel}
          funds={game.money}
        />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left max-w-2xl mx-auto">
        <InfoCard
          tone="emerald"
          title={`🚀 ${uiString("starting_resources", locale)}`}
          rows={[
            `📦 ${stock}`,
            `💰 ${previewMoney} ${uiString("gold", locale)}`,
          ]}
        />
        <InfoCard
          tone="amber"
          title={`⏱️ ${uiString("production_delay", locale)}`}
          rows={[
            uiString("production_delay_line1", locale),
            uiString("production_delay_line2", locale),
          ]}
        />
        <InfoCard
          tone="sea"
          title={`💸 ${uiString("round_end_costs", locale)}`}
          rows={[
            `🔧 ${uiString("maintenance", locale)}${colon(locale)}${game.fixedCost} ${uiString("gold", locale)}`,
            `👥 ${uiString("wages_at_phase3", locale)}`,
          ]}
        />
        <InfoCard
          tone="rose"
          title={`🧾 ${uiString("taxes_explained", locale)}`}
          rows={[
            uiString("vat_explained", locale),
            uiString("income_tax_explained", locale),
          ]}
        />
        <InfoCard
          tone="amber"
          title={`🏴‍☠️ ${uiString("pirates_info", locale)}`}
          rows={[
            raidLine,
            game.solo
              ? uiString("solo_pirate_tip", locale)
              : uiString("hire_escort_or_loan", locale),
          ]}
        />
        {game.mode === "horizon" && (
          <InfoCard
            tone="sea"
            title={`⚖️ ${uiString("assessments_info", locale)}`}
            rows={[
              uiString("assessment_line1", locale),
              uiString("assessment_line2", locale),
            ]}
          />
        )}
      </div>
      <div className="max-w-2xl mx-auto mt-3 space-y-2">
        <div className="rounded-lg bg-teal-500/[0.06] border border-teal-500/15 px-3.5 py-2.5 text-xs">
          <strong>
            🔄 {uiString("phases_per_round", locale)}
            {colon(locale)}
          </strong>
          {locale === "zh"
            ? `🌿 福缘抽取 → 1️⃣ 港口采购${game.solo ? "" : "（+ 🤝 易物）"} → 👥 匠人管理 → 2️⃣ 交易阶段 → 3️⃣ 结算 → 4️⃣ 船坞`
            : `🌿 Boon Draft → 1️⃣ Port Purchase${game.solo ? "" : " (+ 🤝 Barter)"} → 👥 Artisan Management → 2️⃣ Trade Transaction → 3️⃣ Settlement → 4️⃣ Shipyard`}
        </div>
        <div className="rounded-lg bg-amber-500/[0.06] border border-amber-500/15 px-3.5 py-2.5 text-xs">
          <strong>
            💡 {uiString("new_captain_tip", locale)}
            {colon(locale)}
          </strong>
          {uiString("new_captain_tip_body", locale)}
        </div>
      </div>
    </div>
  );
}

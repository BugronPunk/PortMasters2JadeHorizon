"use client";

import type { Act } from "@/lib/useGameSession";
import { Button } from "@/components/ui/button";
import { ITEM_NAMES_ZH, STARTING_STOCK } from "@/lib/game/constants";
import { difficultyConfig } from "@/lib/game/difficulty";
import { originGoldDelta } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import { BookOpen, ChevronRight, Hourglass, Ship } from "lucide-react";
import type { PublicUser } from "@/lib/api";
import { useLocale, localeName } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { bracketed, colon, uiString } from "@/lib/i18n/strings";
import {
  Avatar,
  GoodTile,
  Grid,
  Notice,
  Pill,
  SectionLabel,
  type Tone,
} from "../../shared";
import { OriginPicker } from "../../OriginPicker";
import { ActionBar, PhaseHeader, type PhaseSync } from "./PhaseShared";

// The pre voyage lobby roster: just avatars and a headcount, no ready/not
// ready state since there's nothing to ready up for yet. Separate from
// ReadyBar (used everywhere else) on purpose, since reusing its check
// marks here would imply a vote that doesn't exist for this screen.
function HarborRoster({
  members,
  ids,
}: {
  members: PublicUser[];
  ids: string[];
}) {
  const { locale } = useLocale();
  if (ids.length === 0) return null;
  const byId = new Map(members.map((m) => [m.id, m]));
  return (
    <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
      <div className="flex flex-wrap items-center">
        {ids.map((id) => {
          const m = byId.get(id);
          return m ? (
            <Avatar
              key={id}
              hue={m.avatarHue}
              name={m.displayName}
              size={30}
              ring
              className="not-first:-ml-1.5"
            />
          ) : null;
        })}
      </div>
      <span className="text-xs font-semibold text-muted-foreground short:sr-only">
        {locale === "zh"
          ? `${ids.length} 位${uiString("captain", locale)}在港内`
          : `${ids.length} captain${ids.length !== 1 ? "s" : ""} in the harbor`}
      </span>
    </div>
  );
}

function InfoCard({
  tone,
  icon,
  title,
  rows,
}: {
  tone: Tone;
  icon: string;
  title: string;
  rows: React.ReactNode[];
}) {
  return (
    <section className="pm-card gap-1.5" data-tone={tone}>
      <h3 className="flex items-center gap-2 text-sm font-bold">
        <span className="pm-icon size-[1.9rem] text-base" aria-hidden>
          {icon}
        </span>
        {title}
      </h3>
      <ul className="space-y-0.5">
        {rows.map((r, i) => (
          <li key={i} className="pm-wrap text-xs text-muted-foreground">
            {r}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Welcome({
  game,
  act,
  phaseSync,
  members,
  isHost,
  fleet,
  onShowTutorial,
}: {
  game: GameState;
  act: Act;
  phaseSync: PhaseSync;
  members: PublicUser[];
  isHost: boolean;
  // Whether this harbor may still sail as a fleet.
  fleet: boolean;
  onShowTutorial: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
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
  const stock = Object.entries(STARTING_STOCK).map(([item, qty]) => ({
    item,
    held: originId === "silk_heiress" && item === "Silk" ? qty + 6 : qty,
  }));
  // A Chinese sentence ends in a full stop of its own, so the hardcoded
  // English period after the round count does not leak into Chinese copy.
  const stop = locale === "zh" ? "。" : ".";
  // The order of a round, as a captain will meet it.
  const horizon = game.mode === "horizon";
  const steps = zh
    ? [
        ...(horizon ? ["🧭 海图"] : []),
        "🌿 福缘抽取",
        game.solo ? "⚓ 港口采购" : "⚓ 港口采购 + 🤝 易物",
        "👥 匠人管理",
        "💰 交易阶段",
        "🔧 结算",
        "🚢 船坞",
      ]
    : [
        ...(horizon ? ["🧭 Sea Chart"] : []),
        "🌿 Boon Draft",
        game.solo ? "⚓ Port Purchase" : "⚓ Port Purchase + 🤝 Barter",
        "👥 Artisan Management",
        "💰 Trade Transaction",
        "🔧 Settlement",
        "🚢 Shipyard",
      ];
  return (
    <div className="pm-phase">
      <PhaseHeader
        icon="⚓"
        tone="gold"
        title={uiString("app_name", locale)}
        hint={
          game.mode === "horizon"
            ? `🌊 ${cfg.rounds} ${uiString("rounds_await", locale)}${stop} ${uiString(game.solo ? "clear_assessments" : "clear_assessments_harbor", locale)}`
            : `🌊 ${cfg.rounds} ${uiString("rounds_await", locale)}${stop} ${uiString("become_sea_master", locale)}`
        }
      >
        <Button variant="secondary" size="sm" onClick={onShowTutorial}>
          <BookOpen />
          {uiString("new_player_tutorial", locale)}
        </Button>
      </PhaseHeader>
      {/* [HORIZON 07] Every captain in a Horizon room picks their own
          origin before the host weighs anchor. The choice is theirs alone,
          stored in their game state and applied once the voyage begins. */}
      {game.mode === "horizon" && !game.solo && (
        <OriginPicker
          selected={game.origin}
          onSelect={(id) =>
            act((g) => {
              if (g.phase !== 0) return;
              g.origin = id;
            })
          }
          renownLevel={game.renownLevel}
          funds={game.money}
          fleet={fleet}
        />
      )}
      <Grid min="15rem" className="gap-2.5" data-flow>
        <InfoCard
          tone="jade"
          icon="🚀"
          title={uiString("starting_resources", locale)}
          rows={[
            <span key="stock" className="flex flex-wrap gap-x-3 gap-y-1">
              {stock.map(({ item, held }) => (
                <span key={item} className="flex items-center gap-1.5">
                  <GoodTile item={item} size={20} />
                  <span>
                    {localeName(item, ITEM_NAMES_ZH, locale)}{" "}
                    <b className="pm-num text-foreground">{held}</b>
                  </span>
                </span>
              ))}
            </span>,
            `💰 ${previewMoney} ${uiString("gold", locale)}`,
          ]}
        />
        <InfoCard
          tone="amber"
          icon="⏱️"
          title={uiString("production_delay", locale)}
          rows={[
            uiString("production_delay_line1", locale),
            uiString("production_delay_line2", locale),
          ]}
        />
        <InfoCard
          tone="teal"
          icon="💸"
          title={uiString("round_end_costs", locale)}
          rows={[
            `🔧 ${uiString("maintenance", locale)}${colon(locale)}${game.fixedCost} ${uiString("gold", locale)}`,
            `👥 ${uiString("wages_at_phase3", locale)}`,
          ]}
        />
        <InfoCard
          tone="violet"
          icon="🧾"
          title={uiString("taxes_explained", locale)}
          rows={[
            uiString("vat_explained", locale),
            uiString("income_tax_explained", locale),
          ]}
        />
        <InfoCard
          tone="rose"
          icon="🏴‍☠️"
          title={uiString("pirates_info", locale)}
          rows={[
            raidLine,
            game.solo
              ? uiString("solo_pirate_tip", locale)
              : uiString("hire_escort_or_loan", locale),
          ]}
        />
        {game.mode === "horizon" && (
          <InfoCard
            tone="gold"
            icon="⚖️"
            title={uiString("assessments_info", locale)}
            rows={[
              uiString("assessment_line1", locale),
              uiString("assessment_line2", locale),
            ]}
          />
        )}
      </Grid>
      <section className="grid gap-1.5">
        <SectionLabel>{uiString("phases_per_round", locale)}</SectionLabel>
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
          {steps.map((step, i) => (
            <li key={step} className="flex items-center gap-1.5">
              <Pill className="text-xs">{step}</Pill>
              {/* The arrow stays with the step it leaves, so a second line
                  never begins with one. */}
              {i < steps.length - 1 && (
                <ChevronRight
                  aria-hidden
                  className="size-[1em] text-muted-foreground"
                />
              )}
            </li>
          ))}
        </ol>
      </section>
      <Notice tone="gold" title={uiString("new_captain_tip", locale)}>
        {uiString("new_captain_tip_body", locale)}
      </Notice>

      <ActionBar>
        <HarborRoster members={members} ids={harborIds} />
        {isHost ? (
          <Button
            size="lg"
            variant={canStart ? "default" : "secondary"}
            disabled={!canStart}
            onClick={() => phaseSync.startGame()}
          >
            <Ship />
            {canStart
              ? uiString("start_voyage", locale)
              : `${uiString("need_captains", locale)}${bracketed(`${harborIds.length}/2`, locale)}`}
          </Button>
        ) : (
          <Button size="lg" variant="secondary" disabled>
            <Hourglass />
            {zh ? (
              "等待房主启航…"
            ) : (
              <span>
                Waiting for host
                <span className="short:sr-only"> to set sail</span>…
              </span>
            )}
          </Button>
        )}
        {phaseSync.startError && (
          <p
            role="alert"
            className="w-full text-end text-xs font-semibold text-vermilion-ink"
          >
            {localizeServerText(phaseSync.startError, locale)}
          </p>
        )}
      </ActionBar>
    </div>
  );
}

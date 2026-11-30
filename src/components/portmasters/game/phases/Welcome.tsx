"use client";

import { Button } from "@/components/ui/button";
import { APP_NAME, STARTING_STOCK } from "@/lib/game/constants";
import { difficultyConfig } from "@/lib/game/difficulty";
import type { GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { Ship, BookOpen } from "lucide-react";
import type { PublicUser } from "@/lib/api";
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
}: {
  members: PublicUser[];
  ids: string[];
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
        {ids.length} captain{ids.length !== 1 ? "s" : ""} in the harbor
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
  act: (fn: (g: GameState, logs: string[]) => void) => void;
  phaseSync: PhaseSync;
  members: PublicUser[];
  isHost: boolean;
  onShowTutorial: () => void;
}) {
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
  const raidLine =
    laterRaid === undefined || laterRaid === firstRaid
      ? `${pct(firstRaid)} chance of losing all Gold each round`
      : `${pct(firstRaid)} chance of losing all Gold each round, ${pct(laterRaid)} past the midpoint`;
  const stock = Object.entries(STARTING_STOCK)
    .map(([item, qty]) => `${item}×${qty}`)
    .join(", ");
  return (
    <div className="max-w-3xl mx-auto text-center py-4">
      <div className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-1">
        <span className="pm-text-sea">⚓ {APP_NAME} 🚢</span>
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        {game.mode === "horizon"
          ? game.solo
            ? `🌊 ${cfg.rounds} rounds await. Clear the Emperor's Assessments and finish the voyage.`
            : `🌊 ${cfg.rounds} rounds await. Clear the Emperor's Assessments.`
          : `🌊 ${cfg.rounds} rounds await. Become the Sea Master!`}
      </p>
      <div className="flex flex-col items-center gap-3 mb-6">
        <HarborRoster members={members} ids={harborIds} />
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
                ? "Start the Voyage"
                : `Need at least 2 captains (${harborIds.length}/2)`}
            </Button>
            {phaseSync.startError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                {phaseSync.startError}
              </p>
            )}
          </>
        ) : (
          <div className="text-sm text-muted-foreground">
            ⏳ Waiting for the host to start the voyage… ({harborIds.length} in
            harbor)
          </div>
        )}
        <Button variant="ghost" className="rounded-xl" onClick={onShowTutorial}>
          <BookOpen className="h-4 w-4 mr-2" />
          New Player Tutorial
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
          title="🚀 Starting Resources"
          rows={[`📦 ${stock}`, `💰 ${game.money} Gold starting funds`]}
        />
        <InfoCard
          tone="amber"
          title="⏱️ Production Delay"
          rows={[
            "Assign task now → item arrives at Phase 3",
            "Artisans don't produce instantly!",
          ]}
        />
        <InfoCard
          tone="sea"
          title="💸 Round End Costs"
          rows={[
            `🔧 Maintenance: ${cfg.maintenance} Gold (fixed each round)`,
            "👥 Wages settled at Phase 3, not on hire",
          ]}
        />
        <InfoCard
          tone="rose"
          title="🧾 Taxes Explained"
          rows={[
            "VAT: 5% of finished good profit margin",
            "Income Tax: 10% of round net profit",
          ]}
        />
        <InfoCard
          tone="amber"
          title="🏴‍☠️ Pirates"
          rows={[
            raidLine,
            game.solo
              ? "Hire an escort to blunt a raid. A lone captain has no harbor to borrow from."
              : "Hire an escort, or ask the harbor for a loan",
          ]}
        />
        {game.mode === "horizon" && (
          <InfoCard
            tone="sea"
            title="⚖️ Imperial Assessments"
            rows={[
              "Due on the last round of each leg, after wages and maintenance",
              "Tribute, Levy, or Feat. Clear the final one for +25 Reputation",
            ]}
          />
        )}
      </div>
      <div className="max-w-2xl mx-auto mt-3 space-y-2">
        <div className="rounded-lg bg-teal-500/[0.06] border border-teal-500/15 px-3.5 py-2.5 text-xs">
          <strong>🔄 4 Phases per Round:</strong> 1️⃣ Buy at Ports
          {game.solo ? "" : " (+ 🤝 Barter)"} → 2️⃣ Fill Trade Orders → 3️⃣
          Pirates, Wages & Maintenance → 4️⃣ Upgrade Ship
        </div>
        <div className="rounded-lg bg-amber-500/[0.06] border border-amber-500/15 px-3.5 py-2.5 text-xs">
          <strong>💡 New Captain Tip:</strong> Rely on raw material orders
          early. Hire artisans only when you can sustain at least 2 rounds of
          wages. Always keep funds &gt; Maintenance + All Wages.
        </div>
      </div>
    </div>
  );
}

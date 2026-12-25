"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import {
  ORIGINS,
  originById,
  originUnlocked,
  type OriginId,
} from "@/lib/game/constants";
import { originGoldDelta } from "@/lib/game/engine";
import { useLocale, tn } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";
import { OneOf, Pick, Picks } from "./Picks";
import { Pill } from "./shared";
import { Term } from "./Term";
import { Picto } from "./Picto";

// The Captain Origins shown before a voyage begins: on the
// Welcome screen in a room, and in the Sail Alone window. One card tells the
// story of one captain, and the tray under it holds them all by name. Pressing
// an origin the captain's Renown has not reached opens its card without
// choosing it, so what Renown leads to can still be read. The purse on the
// card is the one the voyage will actually open with, so an origin that costs
// or lends Gold is never a surprise after the first round.
export function OriginPicker({
  selected,
  onSelect,
  renownLevel,
  funds,
  fleet = false,
  className,
}: {
  selected: OriginId | null;
  onSelect: (id: OriginId) => void;
  renownLevel: number;
  // The captain's starting Gold before the origin's own adjustment.
  funds: number;
  // Whether this harbor may sail as a fleet, where a few rules read
  // differently. Never true while the server has Fleet switched off.
  fleet?: boolean;
  className?: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const current = selected ?? "free_trader";
  // A locked origin being read. The chosen one stays chosen.
  const [reading, setReading] = useState<OriginId | null>(null);
  const shown = reading ?? current;
  const chosenName = tn(originById(current)!, "name", locale);
  return (
    <div
      data-origin-selected={current}
      data-origin-funds={funds + originGoldDelta(current)}
      className={cn("pm-origins", className)}
    >
      <h3 className="text-sm font-bold">
        <Term term="Captain Origin">{uiString("select_origin", locale)}</Term>
      </h3>
      <OneOf
        shown={ORIGINS.findIndex((o) => o.id === shown)}
        className="pm-origin"
      >
        {ORIGINS.map((o) => {
          const locked = !originUnlocked(o.id, renownLevel);
          const delta = originGoldDelta(o.id);
          return (
            <div key={o.id} className="pm-origin-card">
              <span className="pm-icon" data-tone="gold" aria-hidden>
                <Picto glyph={o.icon} />
              </span>
              <div className="min-w-0">
                <strong className="pm-serif pm-wrap block text-lg leading-tight font-semibold">
                  {tn(o, "name", locale)}
                </strong>
                <span className="pm-wrap block text-xs text-muted-foreground">
                  {tn(o, "loadout", locale)}
                </span>
              </div>
              <span className="pm-origin-purse">
                <strong className="pm-num">{funds + delta}</strong>
                <span>{uiString("gold", locale)}</span>
              </span>
              <p className="pm-wrap col-span-full text-sm leading-snug">
                {tn(o, "rule", locale)}
              </p>
              {fleet && o.fleetRule && (
                <p className="pm-wrap col-span-full text-xs text-muted-foreground">
                  {zh ? "同舟航程中：" : "In a Fleet Voyage: "}
                  {tn(o, "fleetRule", locale)}
                </p>
              )}
              {locked && (
                <p className="col-span-full flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <Pill tone="amber">
                    <Lock aria-hidden />
                    {zh
                      ? `名望 ${o.unlockLevel} 级解锁`
                      : `Unlocks at Renown ${o.unlockLevel}`}
                  </Pill>
                  {zh
                    ? `你仍以「${chosenName}」出航。`
                    : `You still sail as ${chosenName}.`}
                </p>
              )}
            </div>
          );
        })}
      </OneOf>
      <Picks kind="captains">
        {ORIGINS.map((o) => {
          const locked = !originUnlocked(o.id, renownLevel);
          return (
            <Pick
              key={o.id}
              icon={o.icon}
              // The card says the full name. "The" twelve times over is noise.
              name={tn(o, "name", locale).replace(/^The /, "")}
              detail={
                locked && (
                  <>
                    <Lock aria-hidden />
                    {o.unlockLevel}
                    <span className="sr-only">
                      {zh ? "级名望解锁" : " Renown to unlock"}
                    </span>
                  </>
                )
              }
              chosen={current === o.id}
              data-origin-id={o.id}
              data-origin-locked={locked ? "true" : undefined}
              data-reading={reading === o.id || undefined}
              aria-disabled={locked || undefined}
              onClick={() => {
                setReading(locked ? o.id : null);
                if (!locked) onSelect(o.id);
              }}
            />
          );
        })}
      </Picks>
    </div>
  );
}

"use client";

import {
  Anchor,
  Coins,
  Crown,
  Trophy,
  Gem,
  HandCoins,
  HeartHandshake,
  Shield,
  Medal,
  Ship,
  Swords,
  Waves,
  CloudLightning,
  Eye,
  type LucideIcon,
} from "lucide-react";
import type { MeritId } from "@/lib/game/merits";
import { ICONS } from "@/lib/game/constants";
import { cn } from "@/lib/utils";

// A circular gradient avatar keyed off the user's avatarHue.
export function Avatar({
  hue,
  name,
  size = 36,
  className,
  ring,
}: {
  hue: number;
  name: string;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  // Array.from keeps a name that opens with an emoji whole, where charAt(0)
  // would take only half of its surrogate pair and draw a broken glyph.
  const initial = (Array.from((name || "?").trim())[0] ?? "?").toUpperCase();
  const c1 = `oklch(0.53 0.125 ${hue}deg)`;
  const c2 = `oklch(0.44 0.115 ${(hue + 38) % 360}deg)`;
  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white select-none",
        "shadow-[0_2px_7px_-4px_oklch(0.2_0.03_225/0.42)]",
        ring && "ring-2 ring-card",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        backgroundImage: `linear-gradient(135deg, ${c1}, ${c2})`,
      }}
      aria-hidden
    >
      {/* A capital sits above the line box center, since the descent below
          the baseline is empty. The nudge puts the ink itself at the center
          of the circle rather than the line box that carries it. */}
      <span className="inline-block translate-y-[0.04em]">{initial}</span>
    </div>
  );
}

export function OnlineDot({
  online,
  size = 10,
  className,
}: {
  online: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-block shrink-0 rounded-full",
        online
          ? "bg-[oklch(0.64_0.14_158)]"
          : "bg-[oklch(0.62_0.02_210_/_0.5)]",
        className,
      )}
      style={{
        width: size,
        height: size,
        boxShadow: online
          ? "0 0 0 1px oklch(0.98 0.01 88 / 0.7), 0 0 8px 1px oklch(0.7 0.15 158 / 0.5)"
          : "none",
      }}
      aria-hidden
    />
  );
}

// A quiet pill badge, tuned for the paper surface rather than a dark panel.
export function Pill({
  children,
  tone = "default",
  className,
}: {
  children: React.ReactNode;
  tone?: "default" | "gold" | "sea" | "emerald" | "rose" | "amber";
  className?: string;
}) {
  const tones: Record<string, string> = {
    default: "border-foreground/12 bg-foreground/[0.05] text-foreground/78",
    gold: "border-amber-700/22 bg-amber-500/[0.13] text-amber-900 dark:text-amber-300",
    sea: "border-teal-700/22 bg-teal-600/[0.1] text-teal-900 dark:text-teal-300",
    emerald:
      "border-emerald-700/22 bg-emerald-600/[0.1] text-emerald-900 dark:text-emerald-300",
    rose: "border-rose-700/22 bg-rose-500/[0.09] text-rose-800 dark:text-rose-300",
    amber:
      "border-orange-700/22 bg-orange-500/[0.1] text-orange-900 dark:text-orange-300",
  };
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border px-2.5 py-[0.22rem] text-[11px] leading-none font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

// A small caption above a list, used by the lobby's room list.
export function SectionLabel({
  children,
  className,
  trailing,
}: {
  children: React.ReactNode;
  className?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center justify-between gap-2",
        className,
      )}
    >
      <span className="pm-kicker min-w-0 pm-wrap">{children}</span>
      {trailing && (
        <span className="shrink-0 text-[11.5px] font-medium text-muted-foreground">
          {trailing}
        </span>
      )}
    </div>
  );
}

// The shared masthead for every paper panel in the lobby and the session.
export function PanelHeading({
  icon: Icon,
  title,
  subtitle,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-start justify-between gap-3",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl border border-primary/15 bg-primary/[0.08] text-primary">
            <Icon className="size-4" strokeWidth={2} aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="pm-serif flex min-w-0 items-center gap-2 text-[1.15rem] leading-tight font-semibold tracking-tight">
            <span className="min-w-0 pm-wrap">{title}</span>
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground pm-wrap">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

// A quiet placeholder for empty lists and empty conversations.
export function EmptyState({
  icon: Icon = Anchor,
  title,
  hint,
  className,
}: {
  icon?: LucideIcon;
  title: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-col items-center justify-center px-5 py-6 text-center",
        className,
      )}
    >
      <span className="mb-2 grid size-9 place-items-center rounded-full border border-foreground/10 bg-primary/[0.05] text-muted-foreground">
        <Icon className="size-4" strokeWidth={1.8} />
      </span>
      <p className="text-[12.5px] leading-relaxed text-muted-foreground pm-wrap">
        <span className="font-semibold text-foreground/80">{title}</span>
        {hint && (
          <>
            <br />
            {hint}
          </>
        )}
      </p>
    </div>
  );
}

// The harbor mark used on the lobby masthead and the session header. The warm
// marigold tile is the one shape carried straight from the PortMasters 2
// account card, so the whole app opens with the same welcome.
export function HarborCrest({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "pm-grad-gold grid shrink-0 place-items-center rounded-xl border border-[oklch(0.63_0.09_78/0.22)] text-[oklch(0.27_0.05_72)] shadow-[0_3px_9px_-5px_oklch(0.37_0.075_75/0.32)]",
        className,
      )}
      aria-hidden
    >
      <Anchor className="size-[55%]" strokeWidth={2.2} />
    </span>
  );
}

// Which lucide-react icon represents each Captain's Merit (see
// src/lib/game/merits.ts, which deliberately carries no icon of its own
// since it's shared with the server). Kept here rather than duplicated at
// each call site, since a trophy case, an Endgame banner, and a toast all
// need the same mapping.
const MERIT_ICONS: Record<MeritId, LucideIcon> = {
  first_voyage: Anchor,
  first_crown: Crown,
  king_of_silk_road: Trophy,
  renown_legend: Gem,
  iron_hull: Shield,
  century_club: Medal,
  open_water_captain: Waves,
  storm_sovereign: CloudLightning,
  eye_of_the_storm: Eye,
  // [FLEET 11] Fleet Voyage merits.
  one_boat: Ship,
  pillar_of_the_coffers: Coins,
  four_seas_trader: HandCoins,
  red_sails_struck: Swords,
  lifeline: HeartHandshake,
};

export function MeritIcon({
  id,
  className,
}: {
  id: MeritId;
  className?: string;
}) {
  const Icon = MERIT_ICONS[id];
  return <Icon className={className} aria-hidden />;
}

// Hemp, Silk, and Tea have real cropped artwork (see public/icons, sourced
// from the modern UI pass); every other good still falls back to its own
// emoji from ICONS, exactly as before. The source images are a big circle
// already, so this only ever needs a plain circular clip, no separate
// masking: the black square corners the source files ship with are already
// cropped out ahead of time, this just fits the remaining circle into the
// surrounding text.
const ITEM_IMAGES: Record<string, string> = {
  Hemp: "/icons/hemp.png",
  Silk: "/icons/silk.png",
  Tea: "/icons/tea.png",
};

export function ItemIcon({
  item,
  className,
}: {
  item: string;
  className?: string;
}) {
  const src = ITEM_IMAGES[item];
  if (!src) {
    return (
      <span className={className} aria-hidden>
        {ICONS[item] ?? ""}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      className={cn(
        "inline-block h-4 w-4 shrink-0 rounded-full object-cover align-[-3px]",
        className,
      )}
      aria-hidden
    />
  );
}

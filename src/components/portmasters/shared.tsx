"use client";

import {
  Anchor,
  CircleAlert,
  CircleCheck,
  Coins,
  Crown,
  Info,
  Sparkles,
  TriangleAlert,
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
import { COLORS, COLORS_COLORBLIND_SAFE, ICONS } from "@/lib/game/constants";
import { usePreferences } from "@/lib/usePreferences";
import { cn } from "@/lib/utils";
import { Picto } from "./Picto";

// The accents a chip, a notice, a card or a meter can wear. Each one is a
// data-tone value defined in styles/surfaces.css.
export type Tone =
  "jade" | "gold" | "amber" | "rose" | "tide" | "violet" | "teal" | "ink";

// A round avatar in one flat hue keyed off the user's avatarHue. The size is
// given in design pixels and drawn in rem, so it scales with the screen.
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
  // Many captains sign with their title, and a crew of four "C"s tells nobody
  // apart, so the letter comes from the name after it. Array.from keeps a name
  // that opens with an emoji whole, where charAt(0) would take only half of
  // its surrogate pair and draw a broken glyph.
  const bare = (name || "?").trim().replace(/^(captain|capt\.?|船长)\s*/i, "");
  const initial = (Array.from(bare || name.trim())[0] ?? "?").toUpperCase();
  const rem = size / 16;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-[#fbfdf8] select-none",
        ring && "ring-2 ring-card",
        className,
      )}
      style={{
        width: `${rem}rem`,
        height: `${rem}rem`,
        fontSize: `max(${rem * 0.43}rem, 12px)`,
        backgroundColor: `oklch(0.52 0.075 ${hue}deg)`,
      }}
      aria-hidden
    >
      {/* A capital sits above the line box center, since the descent below
          the baseline is empty. The nudge puts the ink itself at the center
          of the circle rather than the line box that carries it. */}
      <span className="inline-block translate-y-[0.04em] leading-none">
        {initial}
      </span>
    </span>
  );
}

export function OnlineDot({
  online,
  className,
}: {
  online: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full",
        online ? "bg-jade" : "bg-muted-foreground/60",
        className,
      )}
      aria-hidden
    />
  );
}

// A small label for a state, a count or a kind.
export function Pill({
  children,
  tone = "ink",
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  children: React.ReactNode;
  tone?: Tone;
}) {
  return (
    <span data-tone={tone} className={cn("pm-chip", className)} {...props}>
      {children}
    </span>
  );
}

// A small caption above a list, with room for a count or an action beside it.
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
        "flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1",
        className,
      )}
    >
      <h3 className="pm-kicker pm-wrap min-w-0">{children}</h3>
      {trailing && (
        <span className="text-xs font-semibold text-muted-foreground">
          {trailing}
        </span>
      )}
    </div>
  );
}

// The masthead every panel shares, in the lobby, the voyage and the office.
export function PanelHeading({
  icon: Icon,
  title,
  subtitle,
  action,
  tone = "jade",
  className,
}: {
  icon?: LucideIcon;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2",
        className,
      )}
    >
      {Icon && (
        <span className="pm-icon" data-tone={tone} aria-hidden>
          <Icon />
        </span>
      )}
      <div className="min-w-0 flex-1 basis-32">
        <h2 className="pm-serif pm-wrap text-xl leading-tight font-semibold">
          {title}
        </h2>
        {subtitle && (
          <p className="pm-wrap text-xs text-muted-foreground short:hidden">
            {subtitle}
          </p>
        )}
      </div>
      {action && (
        <div className="flex flex-wrap items-center gap-2">{action}</div>
      )}
    </div>
  );
}

const NOTICE_ICONS: Record<Tone, LucideIcon> = {
  jade: CircleCheck,
  gold: Sparkles,
  amber: TriangleAlert,
  rose: CircleAlert,
  tide: Info,
  violet: Sparkles,
  teal: Info,
  ink: Info,
};

// The one box for a message set into a page: what went wrong, what to watch
// for, or what something means. A rose notice is an error, so it is announced
// to a screen reader as soon as it appears.
export function Notice({
  tone = "tide",
  icon,
  title,
  action,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  tone?: Tone;
  icon?: React.ReactNode;
  title?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const Icon = NOTICE_ICONS[tone];
  return (
    <div
      role={tone === "rose" ? "alert" : undefined}
      data-tone={tone}
      className={cn("pm-notice", className)}
      {...props}
    >
      <span className="pm-notice-icon" aria-hidden>
        {icon ?? <Icon strokeWidth={2.2} />}
      </span>
      <div className="min-w-0">
        {title && <div className="pm-notice-title">{title}</div>}
        {children}
      </div>
      {action && <div className="pm-notice-action">{action}</div>}
    </div>
  );
}

// The ref of a form's error notice. On a short screen the notice opens below
// the edge, and the captain would see nothing happen. The margin brings the
// button under it along.
export function showNotice(el: HTMLElement | null) {
  if (!el) return;
  el.style.scrollMarginBlock = "1rem 5.5rem";
  el.scrollIntoView({ block: "nearest" });
}

// Columns that decide their own number from the room they are given, never
// from the size of the screen. `min` is the narrowest a child may become
// before the row breaks.
export function Grid({
  min,
  className,
  style,
  ...props
}: React.ComponentProps<"div"> & { min?: string }) {
  return (
    <div
      className={cn("pm-grid", className)}
      style={min ? ({ "--min": min, ...style } as typeof style) : style}
      {...props}
    />
  );
}

// A label over a figure. Several of them share a row inside a Grid.
export function StatTile({
  label,
  value,
  tone,
  icon,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  label: React.ReactNode;
  value: React.ReactNode;
  tone?: Tone;
  icon?: React.ReactNode;
}) {
  return (
    <div data-tone={tone} className={cn("pm-tile", className)} {...props}>
      <span className="pm-tile-label">
        {icon}
        <span className="min-w-0">{label}</span>
      </span>
      <span className="pm-tile-value">{value}</span>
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
        "pm-empty flex min-h-0 flex-col items-center justify-center gap-1 px-4 py-6 text-center",
        className,
      )}
    >
      <span className="pm-icon mb-1.5" data-tone="ink" aria-hidden>
        <Icon strokeWidth={1.9} />
      </span>
      <p className="pm-wrap pm-balance text-sm font-bold text-foreground/85">
        {title}
      </p>
      {hint && (
        <p className="pm-wrap pm-balance max-w-[28rem] text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

// The mark of the game: a medallion of carved jade in a gold setting, with a
// junk under sail inlaid before the peaks (see scripts/drawings).
export function HarborCrest({ className }: { className?: string }) {
  return <span className={cn("pm-crest", className)} aria-hidden />;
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
  // Fleet Voyage merits.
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

// A good as something to look for: its picture on a tile of its own color. Names
// stay in ink, so a list reads as text and the tile alone says which good it
// is. The colors come from the palette this captain chose in Settings, and
// `safe` shows one of the two whatever was chosen.
export function GoodTile({
  item,
  size,
  safe,
  className,
}: {
  item: string;
  // The side of the tile in design pixels, drawn in rem like an avatar.
  size?: number;
  safe?: boolean;
  className?: string;
}) {
  const { safePalette } = usePreferences();
  const palette = (safe ?? safePalette) ? COLORS_COLORBLIND_SAFE : COLORS;
  return (
    <span
      aria-hidden
      data-good={item}
      data-safe={safe}
      className={cn("pm-good", className)}
      style={
        {
          "--hue": palette[item],
          "--tile": size ? `${size / 16}rem` : undefined,
        } as React.CSSProperties
      }
    >
      <Picto glyph={ICONS[item] ?? "📦"} />
    </span>
  );
}

// A good's own mark, drawn in the ink of the words around it by the Harbor
// Glyphs face (see globals.css), so all sixteen goods read as one set.
export function ItemIcon({
  item,
  className,
}: {
  item: string;
  className?: string;
}) {
  return (
    <span className={className} aria-hidden>
      {ICONS[item] ?? ""}
    </span>
  );
}

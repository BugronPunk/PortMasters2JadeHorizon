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

export type Tone =
  "jade" | "gold" | "amber" | "rose" | "tide" | "violet" | "teal" | "ink";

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

// Scroll the current form error into view on short screens.
export function showNotice(el: HTMLElement | null) {
  if (!el) return;
  el.style.scrollMarginBlock = "1rem 5.5rem";
  el.scrollIntoView({ block: "nearest" });
}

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

export function HarborCrest({ className }: { className?: string }) {
  return <span className={cn("pm-crest", className)} aria-hidden />;
}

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

export function GoodTile({
  item,
  size,
  safe,
  className,
}: {
  item: string;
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

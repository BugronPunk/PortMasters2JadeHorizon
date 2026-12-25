"use client";

import { motion } from "framer-motion";
import { ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicUser } from "@/lib/api";
import type { usePhaseSync } from "@/lib/usePhaseSync";
import type { useBarter } from "@/lib/useBarter";
import type { useAid } from "@/lib/useAid";
import type { useBacking } from "@/lib/useBacking";
import type { IntelItem } from "@/lib/game/types";
import { ITEM_NAMES_ZH, PORT_NAMES_ZH } from "@/lib/game/constants";
import { useLocale, localeName } from "@/lib/i18n";
import { ReadyBar } from "../ReadyBar";
import { ItemIcon, Notice, type Tone } from "../../shared";
import { Term } from "../../Term";

// Shared types and components used across multiple phase screens (see the
// phases/ folder). Split out of GamePhasePanel.tsx, which used to hold every
// phase's component in one 2500+ line file.
export type PhaseSync = ReturnType<typeof usePhaseSync>;
export type Barter = ReturnType<typeof useBarter>;
export type Aid = ReturnType<typeof useAid>;
export type Backing = ReturnType<typeof useBacking>;

// The heading every phase screen opens with: its mark and name, a short line
// on where the captain stands, and on the right whatever belongs to the phase
// as a whole. A full sentence of advice goes in the hint, which leaves the
// heading and scrolls with the cards on a sideways phone.
export function PhaseHeader({
  icon,
  title,
  lead,
  hint,
  tone,
  hero,
  plain,
  children,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  lead?: React.ReactNode;
  hint?: React.ReactNode;
  tone?: Tone;
  // The end of a voyage: the heading stands large in the middle of the stage
  // wherever there is height for it.
  hero?: boolean;
  // Leaves out the painting behind the heading, for a phase that brings a
  // larger one of its own.
  plain?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      className="pm-phase-head"
      data-tone={tone}
      data-hero={hero || undefined}
      data-plain={plain || undefined}
    >
      <div className="pm-phase-heading">
        <h2 className="pm-phase-title">
          <span className="pm-icon" aria-hidden>
            {icon}
          </span>{" "}
          <span className="pm-wrap min-w-0">{title}</span>
        </h2>
        {lead && <p className="pm-phase-lead">{lead}</p>}
      </div>
      {children && <div className="pm-phase-meta">{children}</div>}
      {hint && <p className="pm-phase-lead pm-phase-hint">{hint}</p>}
    </div>
  );
}

// The bar that holds what moves the round forward, with that button always at
// its right end. It is the last child of a .pm-phase and stays at the bottom
// of the stage while the rest of the screen scrolls behind it. On a sideways
// phone it shares the heading's line instead (styles/game.css).
export function ActionBar({
  note,
  children,
}: {
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="pm-action">
      {note && <p className="pm-action-note">{note}</p>}
      {children}
    </div>
  );
}

// The Broker's Whisper summary shown on both boards. The hint differs
// because the market points ahead to the guaranteed order and trade points
// at the badge on the card itself.
export function RumorBanner({
  intel,
  hint,
}: {
  intel: readonly IntelItem[];
  hint: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (intel.length === 0) return null;
  return (
    <Notice tone="violet" icon="🗣️">
      <strong>{zh ? "牙行密语：" : "Broker's Whisper:"}</strong>{" "}
      {intel.map((i, idx) => (
        <span key={idx}>
          {idx > 0 && (zh ? "、" : ", ")}
          <ItemIcon item={i.item} />{" "}
          <Term term={i.item}>{localeName(i.item, ITEM_NAMES_ZH, locale)}</Term>
          {zh ? "（" : " ("}
          {localeName(i.port, PORT_NAMES_ZH, locale)}
          {zh ? "）" : ")"}
        </span>
      ))}
      {zh ? "。" : ". "}
      <span className="text-muted-foreground">{hint}</span>
    </Notice>
  );
}

// What went wrong on one of the harbor's boards, with a way to put it away.
export function BoardError({
  text,
  onClear,
}: {
  text: string;
  onClear: () => void;
}) {
  const { locale } = useLocale();
  return (
    <Notice tone="rose">
      <span className="flex items-start gap-2">
        <span className="min-w-0 flex-1">{text}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="-my-1"
          onClick={onClear}
          aria-label={locale === "zh" ? "关闭提示" : "Dismiss error"}
        >
          <X />
        </Button>
      </span>
    </Notice>
  );
}

// A hand of cards to choose from: the Sea Chart's ports, a boon, a module, a
// curio. Any number of them shares the row out evenly, so a batch of two,
// three or four never leaves a hole at the end of one.
export function ChoiceRow({
  min,
  children,
}: {
  // The narrowest a card may get before the row breaks.
  min?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.ul
      className="pm-choices"
      style={min ? ({ "--min": min } as React.CSSProperties) : undefined}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.05 } },
      }}
    >
      {children}
    </motion.ul>
  );
}

export function ChoiceCard({
  icon,
  title,
  badge,
  tone = "gold",
  selected,
  action,
  children,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  badge?: React.ReactNode;
  tone?: Tone;
  selected?: boolean;
  action: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <motion.li
      variants={{
        hidden: { opacity: 0, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.22, ease: "easeOut" },
        },
      }}
      className="pm-card"
      data-tone={tone}
      data-selected={selected || undefined}
    >
      <div className="pm-choice-head">
        <span className="pm-icon" aria-hidden>
          {icon}
        </span>
        <div className="grid min-w-0 flex-1 justify-items-start gap-1">
          <h3 className="pm-wrap text-base leading-snug font-bold">{title}</h3>
          {badge}
        </div>
      </div>
      <div className="pm-wrap flex-1 space-y-1.5 text-sm leading-relaxed text-muted-foreground short:leading-snug">
        {children}
      </div>
      {action}
    </motion.li>
  );
}

// A centered heading for a moment that has the whole stage to itself: a wait
// for the crew, a raid, the end of a voyage.
export function PhaseMark({
  icon,
  title,
  lead,
  tone = "gold",
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  lead?: React.ReactNode;
  tone?: Tone;
}) {
  return (
    <div className="grid justify-items-center gap-1.5" data-tone={tone}>
      <h2 className="pm-phase-mark">
        <span className="pm-icon" aria-hidden>
          {icon}
        </span>{" "}
        <span className="pm-wrap pm-balance">{title}</span>
      </h2>
      {lead && <p className="pm-phase-lead">{lead}</p>}
    </div>
  );
}

// The quiet screen a captain waits on once their own part of a checkpoint is
// done. It takes the place of the choices, which no longer do anything.
export function PhaseWaiting({
  icon,
  title,
  lead,
  phaseSync,
  members,
  backLabel,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  lead: React.ReactNode;
  phaseSync: PhaseSync;
  members: PublicUser[];
  backLabel: React.ReactNode;
}) {
  return (
    <div className="pm-phase pm-phase-center">
      <PhaseMark icon={icon} title={title} lead={lead} />
      <ReadyBar ready={phaseSync.ready} members={members} />
      <Button variant="secondary" onClick={phaseSync.cancelReady}>
        {backLabel}
      </Button>
    </div>
  );
}

// ========== Shared "ready" footer ==========
// Every phase component takes its data as explicit props rather than
// closing over a parent's scope, and lives as a module level export rather
// than a nested function component. Nested function components used to be
// declared inside GamePhasePanel's body, which meant React saw a brand new
// component type for e.g. BarterPhase on every rerender of GamePhasePanel
// (any player's move replaces the `game` object, see useGameSession.ts's
// APPLY reducer). A new type forces React to unmount and remount the whole
// subtree, silently resetting any local useState in whatever phase is
// currently showing back to its initial value, this is what caused the
// barter form to snap back to Hemp mid selection during a live multiplayer
// session. Module level components have a stable identity across renders,
// so React just rerenders them in place and their local state survives.
// That guarantee only depends on staying a top level export, not on which
// file it lives in, which is what makes splitting this file safe.
export function ReadyFooter({
  phaseSync,
  members,
  idleLabel,
  onConfirm,
  idleVariant = "default",
  note,
  forecast,
}: {
  phaseSync: PhaseSync;
  members: PublicUser[];
  idleLabel: React.ReactNode;
  onConfirm: () => void;
  idleVariant?: "default" | "gold";
  note?: React.ReactNode;
  // What moving on now would leave the captain with (see Forecast).
  forecast?: React.ReactNode;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (phaseSync.waiting) {
    return (
      <ActionBar
        note={
          <span className="font-semibold text-amber-ink">
            {zh ? "正在等待其他船员…" : "Waiting for the rest of the crew…"}
          </span>
        }
      >
        <ReadyBar ready={phaseSync.ready} members={members} />
        <Button variant="secondary" onClick={phaseSync.cancelReady}>
          {zh ? "暂未就绪" : "Not ready yet"}
        </Button>
      </ActionBar>
    );
  }
  return (
    <ActionBar note={note}>
      {forecast}
      <ReadyBar ready={phaseSync.ready} members={members} />
      <ForwardButton
        variant={idleVariant}
        onClick={onConfirm}
        aria-keyshortcuts="Control+Enter"
      >
        {idleLabel}
      </ForwardButton>
    </ActionBar>
  );
}

// The one button that moves the voyage on. It ends in an arrow in every phase.
// The keys that press it are in its tooltip, and in the list in Settings.
export function ForwardButton({
  children,
  "aria-keyshortcuts": keys,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size">) {
  return (
    <Button
      size="lg"
      className="pm-forward"
      aria-keyshortcuts={keys}
      title={keys && "Ctrl Enter"}
      {...props}
    >
      <span>{children}</span>
      <ArrowRight aria-hidden />
    </Button>
  );
}

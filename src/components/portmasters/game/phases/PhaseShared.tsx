"use client";

import { createContext, use } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { ArrowRight, Check, Lightbulb, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicUser } from "@/lib/api";
import type { usePhaseSync } from "@/lib/usePhaseSync";
import type { useBarter } from "@/lib/useBarter";
import type { useAid } from "@/lib/useAid";
import type { useBacking } from "@/lib/useBacking";
import type { IntelItem } from "@/lib/game/types";
import { ITEM_NAMES_ZH, PORT_NAMES_ZH } from "@/lib/game/constants";
import { useLocale, localeName } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useQuay } from "../quayContext";
import { ReadyBar } from "../ReadyBar";
import { ItemIcon, Notice, type Tone } from "../../shared";
import { Mark, Picto } from "../../Picto";
import { Term } from "../../Term";

// Shared types and components used across multiple phase screens (see the
// phases/ folder).
export type PhaseSync = ReturnType<typeof usePhaseSync>;
export type Barter = ReturnType<typeof useBarter>;
export type Aid = ReturnType<typeof useAid>;
export type Backing = ReturnType<typeof useBacking>;

// The heading every step opens with, written straight on the painting: its
// name, a short line on where the captain stands, and on the right whatever
// belongs to the step as a whole. Its picture is in the masthead.
export function PhaseHeader({
  title,
  lead,
  children,
}: {
  title: React.ReactNode;
  lead?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="pm-phase-head">
      <div className="pm-phase-heading">
        <h2 className="pm-phase-title pm-wrap" data-sea-block="open">
          {title}
        </h2>
        {lead && (
          <p className="pm-phase-lead" data-sea-block="open">
            {lead}
          </p>
        )}
      </div>
      {children && (
        <div className="pm-phase-meta" data-sea-block="open">
          {children}
        </div>
      )}
    </div>
  );
}

// Why the way onward is still closed, for the button that opens it.
const NoteContext = createContext<React.ReactNode>(undefined);

// What moves the round forward. A step draws it, and it stands in the dock at
// the bottom of the voyage (Quay.tsx), always in the same corner. A note takes
// the second line of its button.
export function ActionBar({
  note,
  children,
}: {
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { slot } = useQuay();
  if (!slot) return null;
  return createPortal(
    <NoteContext value={note}>
      <div className="pm-action">{children}</div>
    </NoteContext>,
    slot,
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

// A hand of cards to choose one from: a boon, a module, a curio. Picking one
// only marks it. The button in the dock takes it, so a captain can weigh all
// of them, and a slip of the finger costs nothing.
export function DraftRow({ children }: { children: React.ReactNode }) {
  return (
    <motion.ul
      className="pm-drafts"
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

export function DraftCard({
  icon,
  title,
  figure,
  badge,
  selected,
  disabled,
  onSelect,
  children,
  ...data
}: {
  icon: string;
  title: React.ReactNode;
  // What it costs or how likely it is, where that is the whole question.
  figure?: React.ReactNode;
  badge?: React.ReactNode;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children: React.ReactNode;
} & { [key: `data-${string}`]: string | undefined }) {
  const { locale } = useLocale();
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
    >
      <button
        type="button"
        className="pm-draft"
        data-draft
        aria-pressed={selected}
        disabled={disabled}
        {...data}
        onClick={(e) => {
          // A tap that opened a word's explanation is spent.
          if (!e.defaultPrevented) onSelect();
        }}
      >
        {selected && (
          <span className="pm-draft-chosen" aria-hidden>
            <Check />
            <span>{locale === "zh" ? "已选" : "Chosen"}</span>
          </span>
        )}
        <span className="pm-draft-mark" aria-hidden>
          <Picto glyph={icon} eager />
        </span>
        <strong className="pm-serif pm-draft-name pm-wrap">{title}</strong>
        {figure && <span className="pm-draft-figure pm-num">{figure}</span>}
        <span className="pm-draft-does pm-wrap">{children}</span>
        {badge && <span className="pm-draft-line">{badge}</span>}
      </button>
    </motion.li>
  );
}

// One line of a sum, down to the figure it comes to. A cost has a true minus
// sign.
export function Sum({
  label,
  value,
  total,
}: {
  label: React.ReactNode;
  value: number;
  total?: boolean;
}) {
  return (
    <div
      className="pm-sum"
      data-total={total || undefined}
      data-short={(total && value < 0) || undefined}
    >
      <dt>{label}</dt>
      <dd className="pm-num">{value < 0 ? `−${-value}` : value}</dd>
    </div>
  );
}

// One of the figures a voyage ends with.
export function FinalFigure({
  mark,
  label,
  value,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  mark: string;
  label: React.ReactNode;
  value: React.ReactNode;
}) {
  return (
    <div className={cn("pm-final-figure", className)} {...props}>
      <Picto glyph={mark} />
      <span>{label}</span>
      <strong className="pm-num">{value}</strong>
    </div>
  );
}

// What a captain could do better next time, offered beside the way onward
// once a voyage is over.
export function AdviceButton({ onClick }: { onClick: () => void }) {
  const { locale } = useLocale();
  return (
    <Button
      variant="secondary"
      size="lg"
      className="pm-advice min-w-0 shrink whitespace-normal"
      onClick={onClick}
    >
      <Lightbulb />
      {locale === "zh" ? "交易策略建议" : "Trade Strategy Advice"}
    </Button>
  );
}

// Small print under a hand of cards: what it can deal, and what it costs.
export function StageNote({ children }: { children: React.ReactNode }) {
  return <div className="pm-stage-note pm-wrap">{children}</div>;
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
          <Mark of={icon} />
        </span>{" "}
        <span className="pm-wrap pm-balance">{title}</span>
      </h2>
      {lead && <p className="pm-phase-lead">{lead}</p>}
    </div>
  );
}

// A step with nothing to choose this time: one sheet that says why, and the
// way onward in the dock.
export function PhaseMoment({
  icon,
  title,
  lead,
  children,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  lead: React.ReactNode;
  // The way onward.
  children: React.ReactNode;
}) {
  return (
    <div className="pm-phase pm-phase-center">
      <div className="pm-sheet pm-waiting">
        <PhaseMark icon={icon} title={title} lead={lead} />
      </div>
      <ActionBar>{children}</ActionBar>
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
      <div className="pm-sheet pm-waiting">
        <PhaseMark icon={icon} title={title} lead={lead} />
        <ReadyBar ready={phaseSync.ready} members={members} faces />
      </div>
      <ActionBar>
        <ReadyBar ready={phaseSync.ready} members={members} />
        <WaitingButton onClick={phaseSync.cancelReady}>
          {backLabel}
        </WaitingButton>
      </ActionBar>
    </div>
  );
}

// Shared "ready" footer.
// Every phase component takes its data as explicit props rather than closing
// over a parent's scope, and stays a module level export: a component
// declared inside another component gets a new type on every rerender, which
// makes React unmount and remount the subtree and reset its local state.
export function ReadyFooter({
  phaseSync,
  members,
  idleLabel,
  onConfirm,
  next,
  note,
}: {
  phaseSync: PhaseSync;
  members: PublicUser[];
  idleLabel: React.ReactNode;
  onConfirm: () => void;
  next?: string | null;
  note?: React.ReactNode;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  if (phaseSync.waiting) {
    return (
      <ActionBar>
        <ReadyBar ready={phaseSync.ready} members={members} />
        <WaitingButton onClick={phaseSync.cancelReady}>
          {zh ? "暂未就绪" : "Not ready yet"}
        </WaitingButton>
      </ActionBar>
    );
  }
  return (
    <ActionBar note={note}>
      <ReadyBar ready={phaseSync.ready} members={members} />
      <ForwardButton
        next={next}
        onClick={onConfirm}
        aria-keyshortcuts="Control+Enter"
      >
        {idleLabel}
      </ForwardButton>
    </ActionBar>
  );
}

// Takes a captain's vote back while the crew is still deciding.
function WaitingButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  const { locale } = useLocale();
  return (
    <Button size="dock" variant="secondary" onClick={onClick}>
      <span>
        <strong>{children}</strong>
        <small>
          {locale === "zh"
            ? "正在等待其他船员…"
            : "Waiting for the rest of the crew…"}
        </small>
      </span>
    </Button>
  );
}

// The one button that moves the voyage on. It ends in an arrow in every phase.
// The keys that press it are in its tooltip, and in the list in Settings.
export function ForwardButton({
  children,
  next,
  variant = "gold",
  "aria-keyshortcuts": keys,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size"> & {
  // Where it leads, where that is not simply the next step of the round.
  next?: string | null;
}) {
  const quay = useQuay();
  const note = use(NoteContext);
  const second = note ?? (next === undefined ? quay.next : next);
  return (
    <Button
      size="dock"
      variant={variant}
      aria-keyshortcuts={keys}
      title={keys && "Ctrl Enter"}
      {...props}
    >
      <span>
        <strong>{children}</strong>
        {second && <small>{second}</small>}
      </span>
      <ArrowRight aria-hidden />
    </Button>
  );
}

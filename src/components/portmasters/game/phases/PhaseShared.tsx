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

export type PhaseSync = ReturnType<typeof usePhaseSync>;
export type Barter = ReturnType<typeof useBarter>;
export type Aid = ReturnType<typeof useAid>;
export type Backing = ReturnType<typeof useBacking>;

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

const NoteContext = createContext<React.ReactNode>(undefined);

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

export function StageNote({ children }: { children: React.ReactNode }) {
  return <div className="pm-stage-note pm-wrap">{children}</div>;
}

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

export function PhaseMoment({
  icon,
  title,
  lead,
  children,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  lead: React.ReactNode;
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

export function ForwardButton({
  children,
  next,
  variant = "gold",
  "aria-keyshortcuts": keys,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size"> & {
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

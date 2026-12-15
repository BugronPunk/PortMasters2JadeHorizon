"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";

// One book for every manual: the tutorial, the Navigation Guide, the Trade
// Strategy Advice and the Fleet guide. The frame has one fixed size per
// screen class (see .pm-manual-dialog in globals.css) rather than growing
// with each page, so moving between pages never shifts the header, the
// contents or the footer. Only the page itself scrolls.

type ManualPage = {
  id: string;
  title: string;
  // A leading emoji, kept in its own column so every contents row lines up.
  icon?: string;
  body: React.ReactNode;
};

// "⚓ Welcome aboard" → { icon: "⚓", label: "Welcome aboard" }. The first
// word is an icon when it holds no letter or digit.
export function splitIcon(text: string): { icon?: string; label: string } {
  const m = text.match(/^([^\p{L}\p{N}\s]+)\s+(.+)$/u);
  return m ? { icon: m[1], label: m[2] } : { label: text };
}

// The rules and advice texts are plain blocks separated by blank lines: a
// one line title, sections that open with a heading line, and a one line
// sign off. Each section becomes a page, and each line keeps its own mark
// (a bullet, a step number, or a ↳ aside) as a hanging indent.
export function manualFromText(text: string): {
  lead?: string;
  pages: ManualPage[];
} {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.replace(/^\n+|\s+$/g, ""))
    .filter((b) => b.trim());
  const oneLine = (b: string | undefined) =>
    b !== undefined && !b.includes("\n");
  const lead = oneLine(blocks[0])
    ? splitIcon(blocks.shift()!.trim()).label.replace(/[:：]$/, "")
    : undefined;
  const closing = oneLine(blocks.at(-1)) ? blocks.pop()!.trim() : undefined;
  const pages = blocks.map((block, i): ManualPage => {
    const [heading, ...lines] = block.split("\n");
    const { icon, label } = splitIcon(heading.trim());
    // "These Waters: 🌤️ Fair Winds" names its value on the heading line.
    const named = label.match(/^(.*?)[:：]\s*(.*)$/);
    const name = named ? named[1] : label;
    const value = named ? named[2] : "";
    const rows = value ? [value, ...lines] : lines;
    return {
      id: `${i}`,
      icon,
      title: name,
      body: (
        <div className="pm-manual-prose">
          {rows.map((line, j) => {
            const bullet = line.match(/^\s*•\s*(.*)$/);
            const step = line.match(/^\s*(\d+\.)\s+(.*)$/);
            const aside = line.match(/^\s*↳\s*(.*)$/);
            if (bullet)
              return (
                <p key={j} data-mark="•">
                  {bullet[1]}
                </p>
              );
            if (step)
              return (
                <p key={j} data-mark={step[1]} data-kind="step">
                  {step[2]}
                </p>
              );
            if (aside)
              return (
                <p key={j} data-mark="↳" data-kind="aside">
                  {aside[1]}
                </p>
              );
            return (
              <p key={j} className={cn(value && j === 0 && "font-semibold")}>
                {line.trim()}
              </p>
            );
          })}
          {closing && i === blocks.length - 1 && (
            <p className="pm-manual-closing">{closing}</p>
          )}
        </div>
      ),
    };
  });
  return { lead, pages };
}

export function ManualDialog({
  open,
  onOpenChange,
  icon,
  title,
  lead,
  srDescription,
  pages,
  progress = false,
  nextLabel,
  finishLabel,
  footerNote,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  icon: React.ReactNode;
  title: string;
  // A visible line under the title. Without one, srDescription is read to
  // screen readers instead.
  lead?: string;
  srDescription?: string;
  pages: ManualPage[];
  // The tutorial shows how far along the reader is.
  progress?: boolean;
  nextLabel?: string;
  // The last page's forward button. Closes the book.
  finishLabel?: React.ReactNode;
  // Under the footer row, handed the book's own close so the page resets.
  footerNote?: (close: () => void) => React.ReactNode;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [index, setIndex] = useState(0);
  const total = pages.length;
  const at = Math.min(index, Math.max(0, total - 1));
  const page = pages[at];
  const isLast = at >= total - 1;
  const pageRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLElement>(null);

  // Each page opens at its top, and the contents keep the current entry in
  // view. Scrolled by hand rather than with scrollIntoView, which would also
  // move the dialog's own clipped wrapper.
  useLayoutEffect(() => {
    if (pageRef.current) pageRef.current.scrollTop = 0;
    const rail = railRef.current;
    const item = rail?.querySelector<HTMLElement>("[aria-current]");
    if (!rail || !item) return;
    const r = rail.getBoundingClientRect();
    const b = item.getBoundingClientRect();
    if (b.top < r.top) rail.scrollTop += b.top - r.top;
    else if (b.bottom > r.bottom) rail.scrollTop += b.bottom - r.bottom;
    if (b.left < r.left) rail.scrollLeft += b.left - r.left;
    else if (b.right > r.right) rail.scrollLeft += b.right - r.right;
  }, [at, open]);

  const setOpen = (v: boolean) => {
    if (!v) setIndex(0);
    onOpenChange(v);
  };

  if (!page) return null;

  const footer = (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={at === 0}
          onClick={() => setIndex(at - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5" /> {uiString("back", locale)}
        </Button>
        <span className="justify-self-center text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
          {zh ? `${at + 1} / ${total}` : `${at + 1} of ${total}`}
        </span>
        {isLast ? (
          <Button
            size="sm"
            className="justify-self-end"
            onClick={() => setOpen(false)}
          >
            {finishLabel ?? uiString("close", locale)}
          </Button>
        ) : (
          <Button
            size="sm"
            className="justify-self-end"
            onClick={() => setIndex(at + 1)}
          >
            {nextLabel ?? uiString("next_page", locale)}
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      {footerNote?.(() => setOpen(false))}
    </>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="pm-manual-dialog sm:max-w-none" footer={footer}>
        <DialogHeader className="pm-manual-header">
          <DialogTitle className="flex items-center gap-2">
            {icon}
            {title}
          </DialogTitle>
          <DialogDescription className={cn(!lead && "sr-only")}>
            {lead ?? srDescription}
          </DialogDescription>
          {progress && (
            <Progress value={((at + 1) / total) * 100} className="h-1.5" />
          )}
        </DialogHeader>
        <div className="pm-manual-body">
          <nav
            ref={railRef}
            aria-label={uiString("manual_contents", locale)}
            className="pm-manual-rail"
          >
            {pages.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-current={i === at ? "page" : undefined}
                onClick={() => setIndex(i)}
                className="pm-manual-tab"
              >
                {p.icon && (
                  <span aria-hidden className="pm-manual-tab-icon">
                    {p.icon}
                  </span>
                )}
                <span className="min-w-0">{p.title}</span>
              </button>
            ))}
          </nav>
          <article
            ref={pageRef}
            className="pm-manual-page"
            aria-labelledby={`pm-manual-page-${at}`}
          >
            <h3 id={`pm-manual-page-${at}`} className="pm-manual-heading">
              {page.icon && <span aria-hidden>{page.icon}</span>}
              {page.title}
            </h3>
            {page.body}
          </article>
        </div>
      </DialogContent>
    </Dialog>
  );
}

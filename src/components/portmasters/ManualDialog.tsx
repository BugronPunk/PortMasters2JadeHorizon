"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { cn } from "@/lib/utils";
import { Mark } from "./Picto";

type ManualPage = {
  id: string;
  title: string;
  icon?: string;
  body: React.ReactNode;
};

export function splitIcon(text: string): { icon?: string; label: string } {
  const m = text.match(/^([^\p{L}\p{N}\s]+)\s+(.+)$/u);
  return m ? { icon: m[1], label: m[2] } : { label: text };
}

// Blank lines separate sections. Each section starts with its heading.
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
  lead?: string;
  srDescription?: string;
  pages: ManualPage[];
  progress?: boolean;
  nextLabel?: string;
  finishLabel?: React.ReactNode;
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

  // Avoid scrollIntoView because it also moves the clipped dialog wrapper.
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="pm-manual-dialog">
        <DialogHeader icon={icon}>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={cn(!lead && "sr-only")}>
            {lead ?? srDescription}
          </DialogDescription>
          {progress && (
            <Progress
              value={((at + 1) / total) * 100}
              data-tone="gold"
              className="mt-2 h-1"
            />
          )}
        </DialogHeader>
        <DialogBody>
          <nav
            ref={railRef}
            aria-label={uiString("manual_contents", locale)}
            className="pm-manual-rail pm-scroll"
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
                    <Mark of={p.icon} />
                  </span>
                )}
                <span className="min-w-0">{p.title}</span>
              </button>
            ))}
          </nav>
          <article
            ref={pageRef}
            className="pm-manual-page pm-scroll"
            aria-labelledby={`pm-manual-page-${at}`}
          >
            <h3 id={`pm-manual-page-${at}`} className="pm-manual-heading">
              {page.icon && (
                <span aria-hidden>
                  <Mark of={page.icon} />
                </span>
              )}
              {page.title}
            </h3>
            {page.body}
          </article>
        </DialogBody>
        <DialogFooter className="justify-between">
          <Button
            variant="outline"
            size="sm"
            disabled={at === 0}
            onClick={() => setIndex(at - 1)}
          >
            <ChevronLeft /> {uiString("back", locale)}
          </Button>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-4">
            <span className="pm-num text-xs font-semibold whitespace-nowrap text-muted-foreground">
              {zh ? `${at + 1} / ${total}` : `${at + 1} of ${total}`}
            </span>
            {footerNote?.(() => setOpen(false))}
          </div>
          {isLast ? (
            <Button size="sm" onClick={() => setOpen(false)}>
              {finishLabel ?? uiString("close", locale)}
            </Button>
          ) : (
            <Button size="sm" onClick={() => setIndex(at + 1)}>
              {nextLabel ?? uiString("next_page", locale)}
              <ChevronRight />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

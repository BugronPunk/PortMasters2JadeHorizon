"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { GLOSSARY } from "@/lib/game/glossary";
import { GLOSSARY_ZH } from "@/lib/game/glossary.zh";
import { useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// A Chinese name has no spaces, so without break-keep a line may end in the
// middle of it.
export const TERM_LINE =
  "break-keep underline decoration-muted-foreground/60 decoration-dotted underline-offset-[0.2em]";

/**
 * Wraps a label with a tooltip explaining what it means, opened by a hover or
 * by a tap (see components/ui/tooltip.tsx). Looks the description up in the
 * glossary by the visible label unless `content` is given explicitly (used
 * for anything dynamic, like a price breakdown).
 * [BILINGUAL] Picks the Chinese glossary when the captain's locale is zh.
 *
 * `whole` hands the tooltip to the one element inside instead of a span
 * around the words, for a figure whose label is not always on screen.
 */
export function Term({
  children,
  term,
  content,
  className,
  whole = false,
}: {
  children: React.ReactNode;
  term?: string;
  content?: React.ReactNode;
  className?: string;
  whole?: boolean;
}) {
  const { locale } = useLocale();
  const dict = locale === "zh" ? GLOSSARY_ZH : GLOSSARY;
  const body =
    content ??
    (term ? dict[term] : undefined) ??
    (typeof children === "string" ? dict[children] : undefined);
  if (!body) return <>{children}</>;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {whole ? (
          children
        ) : (
          <span className={cn("cursor-help", TERM_LINE, className)}>
            {children}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>{body}</TooltipContent>
    </Tooltip>
  );
}

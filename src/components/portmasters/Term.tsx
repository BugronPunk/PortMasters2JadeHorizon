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

/**
 * Wraps a label with a hover tooltip explaining what it means. Looks the
 * description up in the glossary by the visible label unless `content` is
 * given explicitly (used for anything dynamic, like a price breakdown).
 * [BILINGUAL] Picks the Chinese glossary when the captain's locale is zh.
 */
export function Term({
  children,
  term,
  content,
  className,
}: {
  children: React.ReactNode;
  term?: string;
  content?: React.ReactNode;
  className?: string;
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
        <span
          className={cn(
            "underline decoration-dotted decoration-muted-foreground/50 underline-offset-2 cursor-help",
            className,
          )}
        >
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{body}</TooltipContent>
    </Tooltip>
  );
}

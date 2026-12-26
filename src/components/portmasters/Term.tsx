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

export const TERM_LINE = "pm-term";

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

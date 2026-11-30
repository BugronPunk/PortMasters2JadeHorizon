// [BILINGUAL] A small toggle that switches between English and Chinese.
// Placed in the AuthScreen, Lobby header, and GameRoom header so a captain
// can switch at any time without leaving the current screen. It shows only
// the language it will switch to, since a globe icon beside two characters
// read as a cramped icon button rather than a quiet text choice.
"use client";

import { useLocale, type Locale } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LABEL: Record<Locale, string> = { en: "中文", zh: "EN" };
const TITLE: Record<Locale, string> = {
  en: "Switch to Chinese",
  zh: "切换到英文",
};

export function LocaleToggle({ className }: { className?: string }) {
  const { locale, setLocale } = useLocale();
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn(
        "h-7 rounded-full px-2 text-[10.5px] font-semibold tracking-[0.04em] text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
        className,
      )}
      onClick={() => setLocale(locale === "en" ? "zh" : "en")}
      title={TITLE[locale]}
      aria-label={TITLE[locale]}
    >
      {LABEL[locale]}
    </Button>
  );
}

// [BILINGUAL] A small toggle that switches between English and Chinese.
// Placed on the sign in card and in every screen's header, so a captain can
// switch at any time without leaving the current screen. It shows only the
// language it will switch to, in that language, so whoever needs it can
// read it.
"use client";

import { Languages } from "lucide-react";
import { useLocale, type Locale } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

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
      className={className}
      onClick={() => setLocale(locale === "en" ? "zh" : "en")}
      title={TITLE[locale]}
      aria-label={TITLE[locale]}
    >
      <Languages aria-hidden />
      {LABEL[locale]}
    </Button>
  );
}

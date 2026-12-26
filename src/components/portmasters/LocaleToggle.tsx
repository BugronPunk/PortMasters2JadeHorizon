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

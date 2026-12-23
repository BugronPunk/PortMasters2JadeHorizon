"use client";

import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusScreen } from "@/components/portmasters/StatusScreen";
import { useLocale } from "@/lib/i18n";

export default function NotFound() {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <StatusScreen
      icon={Compass}
      title={zh ? "找不到这个页面" : "Page not found"}
      detail={
        zh
          ? "这个页面不存在，或者已经搬走了。"
          : "This page does not exist, or it has moved."
      }
      actions={
        <Button asChild>
          <Link href="/">{zh ? "返回港口" : "Back to the harbor"}</Link>
        </Button>
      }
    />
  );
}

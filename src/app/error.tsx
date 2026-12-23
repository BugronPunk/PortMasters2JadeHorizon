"use client";

import { useEffect } from "react";
import { LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusScreen } from "@/components/portmasters/StatusScreen";
import { useLocale } from "@/lib/i18n";

// Shown when a screen crashes while drawing. The voyage itself is saved on
// the server after every move, so trying again or reloading loses nothing
// that had already been saved.
export default function ErrorScreen({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusScreen
      icon={LifeBuoy}
      tone="amber"
      title={zh ? "这个画面出了点问题" : "Something went wrong"}
      detail={
        zh
          ? "你的航程保存在服务器上。再试一次，或重新载入页面继续。"
          : "Your voyage is saved on the server. Try again, or reload the page to pick it up."
      }
      actions={
        <>
          <Button onClick={reset}>{zh ? "再试一次" : "Try again"}</Button>
          <Button variant="outline" onClick={() => window.location.reload()}>
            {zh ? "重新载入" : "Reload the page"}
          </Button>
        </>
      }
    />
  );
}

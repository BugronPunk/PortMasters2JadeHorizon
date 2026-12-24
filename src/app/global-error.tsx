"use client";

import "./globals.css";
import { LifeBuoy } from "lucide-react";
import { StatusScreen } from "@/components/portmasters/StatusScreen";
import { Button } from "@/components/ui/button";
import { currentLocale } from "@/lib/i18n";

// The last resort, for a crash in the root layout itself. It replaces the
// whole document, providers included, so it reads the stored language on its
// own instead of through useLocale.
export default function GlobalError({ reset }: { reset: () => void }) {
  const zh = currentLocale() === "zh";
  return (
    <html lang={zh ? "zh-CN" : "en"}>
      <body>
        <StatusScreen
          icon={LifeBuoy}
          tone="amber"
          title={zh ? "海上丝路 2 未能启航" : "PortMasters 2 could not start"}
          detail={
            zh
              ? "你的航程保存在服务器上。请再试一次。"
              : "Your voyage is saved on the server. Please try again."
          }
          actions={
            <Button onClick={reset}>{zh ? "再试一次" : "Try again"}</Button>
          }
        />
      </body>
    </html>
  );
}

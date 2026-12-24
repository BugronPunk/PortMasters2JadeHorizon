import { Anchor, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { HarborScene } from "./HarborScene";

// One message on a card over the harbor: a slow start, a voyage that could
// not be fetched, a page that does not exist, or a crash. While `busy` there
// is only the anchor over the horizon, sending out a slow ripple, and the page
// is announced as busy. It shares its view with the sign in screen, so the
// one gives way to the other without a flash.
export function StatusScreen({
  icon: Icon = Anchor,
  busy = false,
  tone = "primary",
  title,
  detail,
  actions,
}: {
  icon?: LucideIcon;
  busy?: boolean;
  tone?: "primary" | "amber";
  title?: React.ReactNode;
  detail?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <main className="pm-auth pm-auth-single" aria-busy={busy || undefined}>
      <HarborScene />
      <div
        className={cn("pm-status", busy ? "pm-status-busy" : "pm-auth-card")}
      >
        <div
          className="pm-status-mark"
          data-tone={tone === "amber" ? "amber" : undefined}
        >
          <Icon strokeWidth={1.7} aria-hidden />
        </div>
        {title && (
          <h1 className="pm-serif pm-balance text-2xl font-semibold">
            {title}
          </h1>
        )}
        {detail && (
          <p className="pm-balance text-sm text-muted-foreground">{detail}</p>
        )}
        {actions && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </main>
  );
}

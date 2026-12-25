import { Anchor, type LucideIcon } from "lucide-react";
import { Gate } from "./Gate";

// One message on a sheet over the harbor: a slow start, a voyage that could
// not be fetched, a page that does not exist, or a crash. While `busy` there
// is only the anchor over the water, sending out a slow ripple, and the page
// is announced as busy.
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
    <Gate aria-busy={busy || undefined}>
      <div
        className={busy ? "pm-status" : "pm-status pm-sheet pm-gate-card"}
        data-sea-block
      >
        <div
          className="pm-status-mark"
          data-tone={tone === "amber" ? "amber" : undefined}
        >
          <Icon strokeWidth={1.7} aria-hidden />
        </div>
        {title && <h1 className="pm-serif pm-gate-title">{title}</h1>}
        {detail && <p className="pm-gate-hint">{detail}</p>}
        {actions && <div className="pm-status-acts">{actions}</div>}
      </div>
    </Gate>
  );
}

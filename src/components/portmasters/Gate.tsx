"use client";

import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { skyOver } from "@/lib/seaView";
import { useLayoutMode, useUprightPhone } from "@/lib/useLayoutMode";
import { SeaView } from "./game/SeaView";

// The name of the game as it stands in the harbor's sky, with the painter's
// seal pressed at its end: the Chinese name beside the English one, and the
// name of the series beside the Chinese one.
export function GameName() {
  const { locale } = useLocale();
  const t = (k: string) => uiString(k, locale);
  const seal = locale === "zh" ? "海上丝路" : "翡翠天际";
  return (
    <>
      <span className="pm-home-series">{t("app_name")}</span>{" "}
      <span className="pm-name pm-home-edition">
        {t("app_edition")}
        <span className="pm-home-seal" lang="zh" aria-hidden>
          {[...seal].map((sign) => (
            <span key={sign}>{sign}</span>
          ))}
        </span>
      </span>
    </>
  );
}

/**
 * The harbor before a captain is aboard: signing in, waiting for a voyage to
 * be fetched, a page that does not exist, a crash. It is the main screen's own
 * view (styles/home.css), so the one gives way to the other without a jump.
 */
export function Gate({
  shape = "",
  children,
  ...props
}: React.ComponentProps<"main"> & {
  // Says when the sheet in front of the harbor takes another form.
  shape?: string;
}) {
  const layout = useLayoutMode();
  const phone = useUprightPhone();
  return (
    <main
      className="pm-canvas pm-home pm-gate"
      data-layout={layout}
      data-phone={phone || undefined}
      data-sky={skyOver("lobby")}
      {...props}
    >
      <SeaView place="lobby" step="gate" shape={`${layout}${phone}${shape}`} />
      {children}
    </main>
  );
}

"use client";

import { useLocale } from "@/lib/i18n";
import { translate } from "@/lib/i18n/strings";
import { skyOver } from "@/lib/seaView";
import { useLayoutMode, useUprightPhone } from "@/lib/useLayoutMode";
import { SeaView } from "./game/SeaView";

export function GameName() {
  const { locale } = useLocale();
  const t = translate(locale);
  const seal = locale === "zh" ? "海上丝路" : "JADE";
  return (
    <>
      <span className="pm-home-series">{t("app_name")}</span>{" "}
      <span className="pm-name pm-home-edition">
        {t("app_edition")}
        <span className="pm-home-seal" lang={locale} aria-hidden>
          {[...seal].map((sign) => (
            <span key={sign}>{sign}</span>
          ))}
        </span>
      </span>
    </>
  );
}

export function Gate({
  shape = "",
  children,
  ...props
}: React.ComponentProps<"main"> & {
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

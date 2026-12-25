"use client";

import { Copy } from "lucide-react";
import type { RoomSummary } from "@/lib/api";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { normalizeRoomName } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Picto } from "../Picto";

/**
 * The harbor while its crew comes aboard, in the corner where the Assessment
 * will stand: its name, who is there, and the code that brings a friend.
 */
export function HarborCard({
  room,
  aboard,
  onCopy,
}: {
  room: RoomSummary;
  aboard: number;
  onCopy: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  return (
    <aside
      className="pm-tracker pm-ink pm-scroll pm-fades"
      data-sea-block
      aria-label={zh ? "本港口" : "This harbor"}
    >
      <div className="pm-assessment">
        <div className="pm-assessment-head">
          <Picto glyph="🚩" />
          <div className="min-w-0">
            <h2 className="pm-serif pm-wrap">
              {localizeServerText(normalizeRoomName(room.name), locale)}
            </h2>
            <p>
              {zh
                ? `${aboard} 位船长已登船`
                : `${aboard} ${aboard === 1 ? "captain" : "captains"} aboard`}
            </p>
          </div>
        </div>
        {!room.solo && (
          <div className="pm-harbor-code">
            <span>
              {uiString("harbor_code", locale)}
              <strong>{room.code}</strong>
            </span>
            <Button size="sm" variant="secondary" onClick={onCopy}>
              <Copy aria-hidden />
              <span>{zh ? "复制" : "Copy"}</span>
            </Button>
          </div>
        )}
        {room.mode === "horizon" && (
          <p className="pm-assessment-edict">
            <Picto glyph="assessment" />
            <span>
              {zh
                ? "启航时宣读朝廷考核。"
                : "The Assessment is read out when you set sail."}
            </span>
          </p>
        )}
      </div>
    </aside>
  );
}

/** The same on one line, for a phone held upright. */
export function HarborLine({
  room,
  onCopy,
}: {
  room: RoomSummary;
  onCopy: () => void;
}) {
  const { locale } = useLocale();
  if (room.solo) return null;
  return (
    <button
      type="button"
      className="pm-bearing pm-pressable"
      data-sea-block
      title={uiString("copy_harbor_code", locale)}
      onClick={onCopy}
    >
      <Picto glyph="🚩" />
      <span className="pm-bearing-when">{uiString("harbor_code", locale)}</span>
      <strong className="pm-harbor-letters">{room.code}</strong>
      <Copy aria-hidden />
    </button>
  );
}

"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { SelfUser } from "@/lib/api";
import { useLocale } from "@/lib/i18n";
import { Tool } from "./game/VoyageHud";
import { SettingsDialog } from "./SettingsDialog";
import { Avatar } from "./shared";

// The end of a header that is not a voyage's: the settings, which also hold
// the way out, and who is signed in. A narrow header keeps only the captain's
// crest, and the name stays there for a screen reader.
export function AccountControls({
  me,
  caption,
  onCaptain,
  captainLabel,
  onSignOut,
}: {
  me: SelfUser;
  // The line under the captain's name.
  caption: string;
  // What pressing the name opens, and what that is called.
  onCaptain?: () => void;
  captainLabel?: string;
  onSignOut: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [settingsOpen, setSettingsOpen] = useState(false);
  const captain = (
    <>
      <Avatar hue={me.avatarHue} name={me.displayName} size={36} />
      <span className="pm-captain-name">
        <span>{me.displayName}</span>
        <span>{caption}</span>
      </span>
    </>
  );
  return (
    <>
      <Tool
        icon={SlidersHorizontal}
        label={zh ? "设置" : "Settings"}
        title={
          zh
            ? "明暗、文字、语言与登出"
            : "Light, text, language and signing out"
        }
        onClick={() => setSettingsOpen(true)}
      />
      {onCaptain ? (
        <button
          type="button"
          className="pm-captain pm-pressable"
          title={captainLabel}
          aria-label={`${captainLabel}: ${me.displayName}, ${caption}`}
          onClick={onCaptain}
        >
          {captain}
        </button>
      ) : (
        <span className="pm-captain">{captain}</span>
      )}
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        account={{ username: me.username, onSignOut }}
      />
    </>
  );
}

"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { SelfUser } from "@/lib/api";
import { useLocale } from "@/lib/i18n";
import { Tool } from "./Tool";
import { SettingsDialog } from "./SettingsDialog";
import { Avatar } from "./shared";

// The end of the Harbor Office's header: the settings, which also hold the way
// out, and who is signed in. A narrow header keeps only the captain's crest,
// and the name stays there for a screen reader.
export function AccountControls({
  me,
  caption,
  onSignOut,
}: {
  me: SelfUser;
  // The line under the captain's name.
  caption: string;
  onSignOut: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [settingsOpen, setSettingsOpen] = useState(false);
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
      <span className="pm-captain">
        <Avatar hue={me.avatarHue} name={me.displayName} size={36} />
        <span className="pm-captain-name">
          <span>{me.displayName}</span>
          <span>{caption}</span>
        </span>
      </span>
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        account={{ username: me.username, onSignOut }}
      />
    </>
  );
}

"use client";

import { EllipsisVertical, Languages, LogOut } from "lucide-react";
import type { SelfUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";
import { useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { LocaleToggle } from "./LocaleToggle";
import { Avatar } from "./shared";

// Who is signed in, the language and the way out, at the end of a header that
// is not a voyage's: laid out in a row where there is width for it, and folded
// into a menu where there is not.
export function AccountControls({
  me,
  caption,
  spread,
  named,
  onSignOut,
}: {
  me: SelfUser;
  // The line under the captain's name.
  caption: string;
  spread: boolean;
  // Whether the row has room for the name beside the crest.
  named: boolean;
  onSignOut: () => void;
}) {
  const { locale, setLocale } = useLocale();
  const zh = locale === "zh";
  const signOut = uiString("sign_out", locale);
  if (!spread)
    return (
      <Menu
        label={zh ? "更多" : "More"}
        icon={<EllipsisVertical />}
        className="shrink-0"
      >
        <div className="flex items-center gap-2.5 px-2.5 py-1.5">
          <Avatar hue={me.avatarHue} name={me.displayName} size={30} />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold">{me.displayName}</div>
            <div className="truncate text-xs text-muted-foreground">
              {caption}
            </div>
          </div>
        </div>
        <MenuItem
          icon={<Languages />}
          onClick={() => setLocale(zh ? "en" : "zh")}
        >
          {zh ? "Switch to English" : "切换到中文"}
        </MenuItem>
        <MenuItem icon={<LogOut />} onClick={onSignOut}>
          {signOut}
        </MenuItem>
      </Menu>
    );
  return (
    <>
      <LocaleToggle />
      <span className="mx-1.5 flex min-w-0 items-center gap-2 border-l border-border pl-3">
        <Avatar hue={me.avatarHue} name={me.displayName} size={32} />
        {named && (
          <span className="min-w-0 leading-tight">
            <span className="block max-w-36 truncate text-sm font-bold">
              {me.displayName}
            </span>
            <span className="block max-w-36 truncate text-xs text-muted-foreground">
              {caption}
            </span>
          </span>
        )}
      </span>
      <Button
        variant="ghost"
        size="icon"
        onClick={onSignOut}
        title={signOut}
        aria-label={signOut}
      >
        <LogOut />
      </Button>
    </>
  );
}

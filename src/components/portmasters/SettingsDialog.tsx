"use client";

import { useTheme } from "next-themes";
import { LogOut, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import {
  ITEM_NAMES_ZH,
  PRODUCTS_TIER0,
  RESOURCES_TIER0,
} from "@/lib/game/constants";
import { localeName, useLocale } from "@/lib/i18n";
import { uiString } from "@/lib/i18n/strings";
import { setPreference, usePreferences } from "@/lib/usePreferences";
import { GoodTile } from "./shared";

const SAMPLE = [...RESOURCES_TIER0, ...PRODUCTS_TIER0];

type VoyageSettings = {
  onSave: () => void;
  // When the voyage was last written to the server, in words.
  savedHint: string;
  onRestart: () => void;
  canRestart: boolean;
  restartHint: string;
};

/**
 * Everything a captain can set for themselves, in one window, opened from the
 * same button in the lobby and at sea. Each choice takes effect as it is made
 * and stays in this browser. A voyage adds what belongs to it: saving, and
 * starting over.
 */
export function SettingsDialog({
  open,
  onOpenChange,
  voyage,
  account,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  voyage?: VoyageSettings;
  // Ashore, where a captain can sign out without leaving a crew behind.
  account?: { username: string; onSignOut: () => void };
}) {
  const { locale, setLocale } = useLocale();
  const zh = locale === "zh";
  const { theme = "light", setTheme } = useTheme();
  const { textSize, safePalette, still } = usePreferences();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" aria-describedby={undefined}>
        <DialogHeader icon="⚙️">
          <DialogTitle>{zh ? "设置" : "Settings"}</DialogTitle>
        </DialogHeader>
        <DialogBody className="pm-settings">
          {voyage && (
            <Row
              title={zh ? "本次航程" : "This voyage"}
              note={voyage.savedHint}
            >
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={voyage.onSave}
                >
                  <Save /> {zh ? "立即保存" : "Save now"}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={!voyage.canRestart}
                  onClick={() => {
                    // One window at a time: the question of starting over
                    // takes this one's place.
                    onOpenChange(false);
                    voyage.onRestart();
                  }}
                >
                  <RotateCcw /> {zh ? "重新开始" : "Restart"}
                </Button>
              </div>
              {!voyage.canRestart && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {voyage.restartHint}
                </p>
              )}
            </Row>
          )}
          <Row
            title={zh ? "明暗" : "Light"}
            note={zh ? "“自动”跟随你的设备。" : "Auto follows your device."}
          >
            <Segmented
              label={zh ? "明暗" : "Light"}
              value={theme}
              onChange={setTheme}
              options={[
                { value: "light", label: zh ? "白昼" : "Day" },
                { value: "dark", label: zh ? "夜晚" : "Night" },
                { value: "system", label: zh ? "自动" : "Auto" },
              ]}
            />
          </Row>
          <Row
            title={zh ? "货物颜色" : "Goods colors"}
            note={
              zh
                ? "第二套颜色为难以分辨红绿的船长而设。"
                : "The second set stays apart for captains who confuse red and green."
            }
          >
            <Segmented
              label={zh ? "货物颜色" : "Goods colors"}
              value={safePalette ? "safe" : "natural"}
              onChange={(v) => setPreference("safePalette", v === "safe")}
              options={[
                { value: "natural", label: zh ? "本色" : "Natural" },
                { value: "safe", label: zh ? "色觉友好" : "Colorblind safe" },
              ]}
            />
          </Row>
          <ul
            className="pm-settings-goods"
            aria-label={zh ? "货物的样子" : "How goods look"}
          >
            {SAMPLE.map((item) => (
              <li key={item}>
                <GoodTile item={item} />
                {localeName(item, ITEM_NAMES_ZH, locale)}
              </li>
            ))}
          </ul>
          <Row
            title={zh ? "文字大小" : "Text size"}
            note={
              zh ? "看看上面的货物有何变化。" : "Try it on the goods above."
            }
          >
            <Segmented
              label={zh ? "文字大小" : "Text size"}
              value={textSize}
              onChange={(v) => setPreference("textSize", v)}
              options={[
                { value: "normal", label: zh ? "标准" : "Normal" },
                { value: "large", label: zh ? "大" : "Large" },
                { value: "largest", label: zh ? "最大" : "Largest" },
              ]}
            />
          </Row>
          <Row
            title={zh ? "语言" : "Language"}
            note={zh ? "Language" : <span lang="zh">语言</span>}
          >
            <Segmented
              label={zh ? "语言" : "Language"}
              value={locale}
              onChange={setLocale}
              options={[
                { value: "en", label: "English", lang: "en" },
                { value: "zh", label: "中文", lang: "zh" },
              ]}
            />
          </Row>
          <Row
            title={zh ? "动态" : "Movement"}
            note={
              zh ? "“静止”会停下所有动画。" : "Still stops every animation."
            }
          >
            <Segmented
              label={zh ? "动态" : "Movement"}
              value={still ? "still" : "gentle"}
              onChange={(v) => setPreference("still", v === "still")}
              options={[
                { value: "gentle", label: zh ? "柔和" : "Gentle" },
                { value: "still", label: zh ? "静止" : "Still" },
              ]}
            />
          </Row>
          {account && (
            <Row title={zh ? "账号" : "Account"} note={`@${account.username}`}>
              <Button
                variant="outline"
                className="w-full"
                onClick={account.onSignOut}
              >
                <LogOut /> {uiString("sign_out", locale)}
              </Button>
            </Row>
          )}
          {voyage && (
            <section className="pm-settings-keys">
              <h3>{zh ? "快捷键" : "Shortcuts"}</h3>
              <dl>
                <Keys does={zh ? "下一步" : "Next step"} keys="Ctrl Enter" />
                <Keys does={zh ? "保存" : "Save"} keys="Ctrl S" />
                <Keys does={zh ? "重新开始" : "Restart"} keys="Ctrl R" />
                <Keys does={zh ? "指南" : "Guide"} keys="F1" />
              </dl>
            </section>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

// What a setting is and what it does, beside the control that changes it.
function Row({
  title,
  note,
  children,
}: {
  title: string;
  note: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="pm-setting">
      <div>
        <h3>{title}</h3>
        <p>{note}</p>
      </div>
      <div>{children}</div>
    </section>
  );
}

function Keys({ does, keys }: { does: string; keys: string }) {
  return (
    <div>
      <dt>{does}</dt>
      <dd>
        {keys.split(" ").map((key) => (
          <kbd key={key} className="pm-key">
            {key}
          </kbd>
        ))}
      </dd>
    </div>
  );
}

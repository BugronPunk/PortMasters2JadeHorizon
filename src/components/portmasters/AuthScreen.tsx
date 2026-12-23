"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { api, apiErrorText, type SelfUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Eye, EyeOff, Loader2, Ship, Sparkles, Waves } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { useMediaQuery } from "@/lib/useLayoutMode";
import { HarborScene } from "./HarborScene";
import { LocaleToggle } from "./LocaleToggle";
import { HarborCrest, Notice } from "./shared";

export function AuthScreen({
  onAuthed,
  notice,
}: {
  onAuthed: (u: SelfUser) => void;
  // A line explaining why the captain is looking at this screen when they
  // did not sign out themselves (see signOutNotice in src/app/page.tsx).
  notice?: string | null;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const t = (k: string) => uiString(k, locale);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  // Register only.
  const [displayName, setDisplayName] = useState("");

  // Taking focus opens the keyboard on a touch screen, which would cover
  // half of a sideways phone before the captain has seen the form.
  const autoFocus = !useMediaQuery("(pointer: coarse)");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { user } =
        mode === "login"
          ? await api.login({ username: username.trim(), password })
          : await api.register({
              username: username.trim(),
              password,
              displayName: displayName.trim() || undefined,
            });
      onAuthed(user);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  const isRegister = mode === "register";

  return (
    <main className="pm-auth">
      <HarborScene />

      <div className="pm-auth-top">
        <div className="pm-auth-house">
          <HarborCrest className="size-11 short:size-8" />
          <div className="min-w-0">
            <p className="pm-kicker max-sm:hidden short:hidden">
              {t("captains_registry")}
            </p>
            <p className="pm-serif pm-auth-name">
              {t("app_name")}
              <span className="pm-seal">{t("app_edition")}</span>
            </p>
          </div>
        </div>
        <LocaleToggle />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="pm-auth-page"
      >
        <div className="pm-auth-hero">
          <p className="pm-hand pm-auth-tide">{t("auth_tide_fair")}</p>
          <p className="pm-serif pm-auth-hero-title">{t("auth_hero")}</p>
        </div>

        <section className="pm-auth-card">
          <header className="pm-auth-heading">
            <h1 className="pm-serif pm-auth-title pm-balance">
              {isRegister ? t("auth_register_title") : t("auth_login_title")}
            </h1>
            <p className="pm-auth-hint">
              {isRegister ? t("auth_register_hint") : t("auth_login_hint")}
            </p>
          </header>

          <Tabs
            value={mode}
            onValueChange={(v) => {
              setMode(v as "login" | "register");
              setError(null);
            }}
            className="gap-0"
          >
            <TabsList>
              <TabsTrigger value="login">{t("sign_in")}</TabsTrigger>
              <TabsTrigger value="register">{t("register")}</TabsTrigger>
            </TabsList>

            <form onSubmit={submit} className="pm-auth-form">
              {notice && (
                <Notice tone="amber">
                  {localizeServerText(notice, locale)}
                </Notice>
              )}

              <TabsContent value="login">
                <div className="pm-auth-fields" data-mode="login">
                  <Field label={t("captain_name")}>
                    <Input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={t("captain_name")}
                      autoFocus={autoFocus}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                  </Field>
                  <Field label={t("password")}>
                    <PasswordInput
                      value={password}
                      onChange={setPassword}
                      placeholder={t("enter_password")}
                      autoComplete="current-password"
                    />
                  </Field>
                </div>
              </TabsContent>

              <TabsContent value="register">
                <div className="pm-auth-fields" data-mode="register">
                  <Field
                    label={t("captain_name")}
                    hint={t("captain_name_hint")}
                  >
                    <Input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={t("captain_name")}
                      autoFocus={autoFocus}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                  </Field>
                  <Field label={t("display_name")} hint={t("shown_to_sailors")}>
                    <Input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={zh ? "例如 梅船长" : "e.g. Captain Mei"}
                      autoComplete="nickname"
                      maxLength={24}
                    />
                  </Field>
                  <Field label={t("password")} hint={t("at_least_6")}>
                    <PasswordInput
                      value={password}
                      onChange={setPassword}
                      placeholder={t("choose_password")}
                      autoComplete="new-password"
                    />
                  </Field>
                </div>
              </TabsContent>

              {error != null && (
                <Notice tone="rose">
                  {apiErrorText(
                    error,
                    locale,
                    "Something went wrong. Please try again.",
                    "出了点问题，请再试一次。",
                  )}
                </Notice>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={loading || !username.trim() || !password}
                className="w-full"
              >
                {loading ? (
                  <Loader2 className="animate-spin" />
                ) : isRegister ? (
                  <>
                    <Sparkles /> {t("register")}
                  </>
                ) : (
                  <>
                    <Ship /> {t("sign_in")}
                  </>
                )}
              </Button>
            </form>
          </Tabs>

          <div className="pm-auth-quiet">
            <Waves aria-hidden />
            <p className="pm-hand">{t("auth_bottom")}</p>
          </div>
        </section>
      </motion.div>

      <aside className="pm-note pm-auth-note">
        <p className="pm-hand pm-auth-quote">
          {zh ? `「${t("auth_quote")}」` : `“${t("auth_quote")}”`}
        </p>
        <p className="pm-kicker">{t("auth_quote_by")}</p>
      </aside>
    </main>
  );
}

// A password field with a button to read back what was typed, which spares a
// captain on a phone keyboard from guessing at a typo. The extra props are
// the id and the hint link that Field hands to its control.
function PasswordInput({
  value,
  onChange,
  ...props
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  id?: string;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [shown, setShown] = useState(false);
  const label = shown
    ? zh
      ? "隐藏密码"
      : "Hide password"
    : zh
      ? "显示密码"
      : "Show password";
  return (
    <div className="relative">
      <Input
        type={shown ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pr-(--control-h)"
        {...props}
      />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={label}
        aria-pressed={shown}
        title={label}
        className="pm-pressable absolute inset-y-0 right-0 grid w-(--control-h) place-items-center rounded-full text-muted-foreground hover:text-foreground"
      >
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

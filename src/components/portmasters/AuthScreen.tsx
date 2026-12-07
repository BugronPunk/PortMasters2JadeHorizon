"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api, apiErrorText, type SelfUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Anchor,
  Loader2,
  Ship,
  ShieldAlert,
  Waves,
  Sparkles,
} from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { localizeServerText } from "@/lib/i18n/serverText";
import { uiString } from "@/lib/i18n/strings";
import { HarborBackdrop } from "./HarborBackdrop";
import { LocaleToggle } from "./LocaleToggle";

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
  const t = (k: string) => uiString(k, locale);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  // Register only.
  const [displayName, setDisplayName] = useState("");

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
    <div className="pm-canvas pm-auth-page relative flex w-full items-center justify-center overflow-x-hidden">
      <HarborBackdrop />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.995 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="pm-glass-strong pm-auth-card relative z-10"
      >
        {/* The story half. It keeps the harbor's atmosphere beside the form
            on wide screens and steps aside wherever height is precious. */}
        <aside className="pm-auth-art">
          <div aria-hidden className="pm-auth-scene">
            <div className="pm-auth-scene-sun" />
            <div className="pm-auth-scene-range-far" />
            <div className="pm-auth-scene-range-near" />
            <div className="pm-auth-scene-ridge" />
            <div className="pm-auth-scene-sea" />
          </div>

          <div className="pm-auth-identity">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="pm-auth-mark pm-grad-primary grid shrink-0 place-items-center text-primary-foreground">
                <Anchor className="size-5" strokeWidth={2.4} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="pm-kicker">{t("captains_registry")}</p>
                <div className="pm-auth-title-row">
                  <p className="pm-serif pm-auth-wordmark">{t("app_name")}</p>
                  <span className="pm-seal pm-auth-identity-seal">
                    {t("app_edition")}
                  </span>
                </div>
              </div>
            </div>
            <LocaleToggle className="pm-auth-locale ml-auto shrink-0" />
          </div>

          <div className="pm-auth-hero">
            <p className="pm-hand pm-auth-tide">{t("auth_tide_fair")}</p>
            <h2 className="pm-serif pm-auth-hero-title pm-balance">
              {t("auth_hero")}
            </h2>
            <p className="pm-auth-hero-desc">{t("auth_desc")}</p>
          </div>

          <div className="pm-note pm-auth-note">
            <p className="pm-hand pm-auth-quote">
              {locale === "zh" ? (
                `「${t("auth_quote")}」`
              ) : (
                <>&ldquo;{t("auth_quote")}&rdquo;</>
              )}
            </p>
            <div className="pm-auth-note-foot">
              <span className="pm-auth-quote-by">{t("auth_quote_by")}</span>
            </div>
          </div>
        </aside>

        {/* The form half. The card itself never changes size between modes;
            only the fields inside it do. */}
        <section className="pm-auth-panel pm-scroll">
          <div className="pm-auth-body">
            <div className="pm-auth-brandbar">
              <span className="pm-auth-mark pm-auth-mark-sm pm-grad-primary grid shrink-0 place-items-center text-primary-foreground">
                <Anchor className="size-4" strokeWidth={2.4} aria-hidden />
              </span>
              <div className="min-w-0">
                <div className="pm-auth-brand-line">
                  <p className="pm-serif pm-auth-brand-name">{t("app_name")}</p>
                  <span className="pm-seal pm-auth-brand-seal">
                    {t("app_edition")}
                  </span>
                </div>
                <p className="pm-auth-brand-tag">{t("app_tagline")}</p>
              </div>
              <LocaleToggle className="ml-auto shrink-0" />
            </div>

            <div className="pm-auth-main">
              <div className="pm-auth-intro">
                <header className="pm-auth-heading">
                  <h1 className="pm-serif pm-auth-title pm-balance">
                    {isRegister
                      ? t("auth_register_title")
                      : t("auth_login_title")}
                  </h1>
                  <p className="pm-auth-sub pm-balance">
                    {isRegister
                      ? t("auth_register_hint")
                      : t("auth_login_hint")}
                  </p>
                </header>

                {notice && (
                  <div className="pm-auth-notice flex items-start gap-2.5 rounded-xl border border-amber-700/25 bg-amber-500/[0.13] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-amber-950 dark:text-amber-200">
                    <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                    <span className="pm-wrap">
                      {localizeServerText(notice, locale)}
                    </span>
                  </div>
                )}
              </div>

              <Tabs
                value={mode}
                onValueChange={(v) => {
                  setMode(v as "login" | "register");
                  setError(null);
                }}
                className="pm-auth-tabs-root"
              >
                <TabsList className="pm-auth-tabs">
                  <TabsTrigger value="login">{t("sign_in")}</TabsTrigger>
                  <TabsTrigger value="register">{t("register")}</TabsTrigger>
                </TabsList>

                <form onSubmit={submit} className="pm-auth-form">
                  <TabsContent value="login">
                    <div className="pm-auth-fields">
                      <Field label={t("captain_name")}>
                        <Input
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder={t("captain_name")}
                          autoFocus
                          autoComplete="username"
                          className="pm-auth-input"
                        />
                      </Field>
                      <Field label={t("password")}>
                        <Input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={t("enter_password")}
                          autoComplete="current-password"
                          className="pm-auth-input"
                        />
                      </Field>
                    </div>
                  </TabsContent>

                  <TabsContent value="register">
                    <div className="pm-auth-fields">
                      <Field
                        label={t("captain_name")}
                        hint={t("captain_name_hint")}
                      >
                        <Input
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder={t("captain_name")}
                          autoFocus
                          autoComplete="username"
                          className="pm-auth-input"
                        />
                      </Field>
                      <Field
                        label={t("display_name")}
                        hint={t("shown_to_sailors")}
                      >
                        <Input
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder={
                            locale === "zh" ? "例如 梅船长" : "e.g. Captain Mei"
                          }
                          maxLength={24}
                          className="pm-auth-input"
                        />
                      </Field>
                      <Field label={t("password")} hint={t("at_least_6")}>
                        <Input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={t("choose_password")}
                          autoComplete="new-password"
                          className="pm-auth-input"
                        />
                      </Field>
                    </div>
                  </TabsContent>

                  <AnimatePresence initial={false}>
                    {error != null && (
                      <motion.div
                        initial={{ opacity: 0, height: 0, marginTop: 0 }}
                        animate={{ opacity: 1, height: "auto", marginTop: 12 }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-rose-700 dark:text-rose-300 pm-wrap">
                          {apiErrorText(
                            error,
                            locale,
                            "Something went wrong. Please try again.",
                            "出了点问题，请再试一次。",
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <Button
                    type="submit"
                    disabled={loading || !username.trim() || !password}
                    className="pm-auth-submit w-full"
                  >
                    {loading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : isRegister ? (
                      <>
                        <Sparkles className="size-4" /> {t("register")}
                      </>
                    ) : (
                      <>
                        <Ship className="size-4" /> {t("sign_in")}
                      </>
                    )}
                  </Button>
                </form>
              </Tabs>
            </div>

            <div className="pm-auth-quiet">
              <Waves className="mt-0.5 size-3.5 shrink-0 text-primary/70" />
              <p className="pm-hand">{t("auth_bottom")}</p>
            </div>
          </div>
        </section>
      </motion.div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="pm-auth-field min-w-0">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <Label className="pm-auth-label">{label}</Label>
        {hint && <span className="pm-auth-hint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

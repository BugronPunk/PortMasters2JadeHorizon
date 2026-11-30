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
    <div className="pm-canvas relative flex min-h-[100dvh] w-full items-center justify-center overflow-x-hidden px-3 py-2 sm:px-5 sm:py-3">
      <HarborBackdrop />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="pm-glass-strong pm-auth-card relative z-10 grid max-h-[calc(100dvh-1rem)] w-full max-w-[1000px] grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-[1.55rem] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
      >
        {/* The illustrated half. It steps aside on phones and on very short
            landscape screens, where the form itself needs every pixel. */}
        <aside className="pm-auth-art relative hidden min-h-0 flex-col justify-between overflow-hidden border-r border-[oklch(0.42_0.035_80/0.14)] p-7 text-foreground lg:flex xl:p-8">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(95% 74% at 8% 2%, oklch(0.94 0.055 86 / 0.72), transparent 64%), radial-gradient(110% 92% at 100% 102%, oklch(0.83 0.045 174 / 0.32), transparent 62%), linear-gradient(155deg, oklch(0.972 0.028 90), oklch(0.955 0.03 132) 58%, oklch(0.935 0.035 174))",
            }}
          />
          <div aria-hidden className="pm-auth-scene">
            <div className="pm-auth-scene-sun" />
            <div className="pm-auth-scene-range-far" />
            <div className="pm-auth-scene-range-near" />
            <div className="pm-auth-scene-ridge" />
            <div className="pm-auth-scene-sea" />
          </div>

          <div className="relative flex items-center gap-3">
            <span className="pm-grad-primary grid size-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-[0_3px_10px_-5px_oklch(0.33_0.07_168/0.4)]">
              <Anchor className="size-5" strokeWidth={2.4} />
            </span>
            <div className="min-w-0">
              <p className="pm-kicker">{t("captains_registry")}</p>
              <p className="pm-serif text-lg leading-tight font-semibold text-foreground">
                {t("app_name")}
              </p>
            </div>
            <span className="pm-seal shrink-0 rounded-md px-2 py-1 text-[9px]">
              {t("app_edition")}
            </span>
            <LocaleToggle className="ml-auto" />
          </div>

          <div className="relative mt-5">
            <p className="pm-hand text-[1.55rem] leading-none text-[oklch(0.44_0.085_72)]">
              {t("auth_tide_fair")}
            </p>
            <h2 className="pm-serif mt-2.5 max-w-[16rem] text-[2rem] leading-[1.08] font-semibold tracking-tight text-foreground xl:text-[2.2rem]">
              {t("auth_hero")}
            </h2>
            <p className="mt-3 max-w-[19rem] text-[13px] leading-relaxed text-[oklch(0.38_0.032_238)]">
              {t("auth_desc")}
            </p>
          </div>

          <div className="pm-note pm-auth-note relative mt-5 rounded-2xl px-4 py-3">
            <p className="pm-hand text-[1.2rem] leading-snug text-[oklch(0.34_0.055_72)]">
              {locale === "zh" ? (
                `「${t("auth_quote")}」`
              ) : (
                <>&ldquo;{t("auth_quote")}&rdquo;</>
              )}
            </p>
            <p className="mt-0.5 text-right text-[10.5px] font-semibold tracking-[0.13em] text-[oklch(0.43_0.07_70)] uppercase">
              {t("auth_quote_by")}
            </p>
          </div>
        </aside>

        {/* The form half. It scrolls inside the card only if a very short
            screen cannot hold the register form, so no control or line of
            copy is ever clipped. */}
        <section className="pm-auth-panel pm-auth-form pm-scroll relative flex min-h-0 min-w-0 flex-col justify-center overflow-x-hidden overflow-y-auto p-5 sm:p-7 lg:p-9">
          <div className="mx-auto w-full max-w-[400px]">
            <div className="pm-auth-brandbar mb-4 flex items-center gap-2.5 lg:hidden">
              <span className="pm-grad-primary grid size-9 shrink-0 place-items-center rounded-xl text-primary-foreground shadow-[0_2px_7px_-4px_oklch(0.33_0.07_168/0.4)]">
                <Anchor className="size-4" strokeWidth={2.4} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="pm-serif truncate text-[15px] leading-tight font-semibold">
                  {t("app_name")}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {t("app_tagline")}
                </p>
              </div>
              <span className="pm-seal shrink-0 rounded px-1.5 py-0.5 text-[8px]">
                {t("app_edition")}
              </span>
              <LocaleToggle />
            </div>

            <div className="pm-auth-heading mb-4">
              <p className="pm-kicker hidden lg:block">{t("auth_kicker")}</p>
              <h1 className="pm-auth-title pm-serif mt-1 text-[1.7rem] leading-tight font-semibold tracking-tight sm:text-[1.9rem]">
                {isRegister ? t("auth_register_title") : t("auth_login_title")}
              </h1>
              <p className="pm-auth-sub mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground pm-balance">
                {isRegister ? t("auth_register_hint") : t("auth_login_hint")}
              </p>
            </div>

            {notice && (
              <div className="pm-auth-notice mb-3.5 flex items-start gap-2.5 rounded-xl border border-amber-700/25 bg-amber-500/[0.13] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-amber-950 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <span className="pm-wrap">
                  {localizeServerText(notice, locale)}
                </span>
              </div>
            )}

            <Tabs
              value={mode}
              onValueChange={(v) => {
                setMode(v as "login" | "register");
                setError(null);
              }}
            >
              <TabsList className="pm-auth-tabs mb-3.5 grid h-11 w-full grid-cols-2">
                <TabsTrigger value="login">{t("sign_in")}</TabsTrigger>
                <TabsTrigger value="register">{t("register")}</TabsTrigger>
              </TabsList>

              <form onSubmit={submit}>
                <TabsContent value="login">
                  <div className="pm-auth-fields space-y-3">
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
                  <div className="pm-auth-fields space-y-3">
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
                  className="pm-auth-submit mt-3.5 h-11 w-full"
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

            <div className="pm-auth-quiet mt-4 flex items-start gap-2">
              <Waves className="mt-0.5 size-3.5 shrink-0 text-primary/70" />
              <p className="pm-hand text-[1rem] leading-tight text-muted-foreground">
                {t("auth_bottom")}
              </p>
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
        <Label className="text-[12.5px] font-semibold">{label}</Label>
        {hint && (
          <span className="pm-auth-hint text-[10.5px] leading-snug text-muted-foreground">
            {hint}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

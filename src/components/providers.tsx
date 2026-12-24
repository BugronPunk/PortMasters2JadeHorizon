"use client";

import { useEffect, useSyncExternalStore } from "react";
import { MotionConfig, MotionGlobalConfig } from "framer-motion";
import { ThemeProvider } from "next-themes";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LocaleProvider } from "@/lib/i18n";
import { usePreferences, usePreferencesOnPage } from "@/lib/usePreferences";

const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

// Sonner's screen reader region is part of its server markup, and a
// hydrated copy would keep the server's language because the library
// suppresses hydration warnings on that element. Mounting the toaster
// after hydration lets it read the captain's stored language at once.
function ClientToaster() {
  const mounted = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  if (!mounted) return null;
  return <SonnerToaster />;
}

// A captain who asked for stillness, here or in their system's settings, sees
// every change at once. The stylesheet does the same for its own transitions.
function Motion({ children }: { children: React.ReactNode }) {
  const { still } = usePreferences();
  useEffect(() => {
    MotionGlobalConfig.skipAnimations = still;
  }, [still]);
  return (
    <MotionConfig reducedMotion={still ? "always" : "user"}>
      {children}
    </MotionConfig>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  usePreferencesOnPage();
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <LocaleProvider>
        <TooltipProvider>
          <Motion>{children}</Motion>
          <ClientToaster />
        </TooltipProvider>
      </LocaleProvider>
    </ThemeProvider>
  );
}

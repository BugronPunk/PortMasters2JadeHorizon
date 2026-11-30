"use client";

import { useSyncExternalStore } from "react";
import { ThemeProvider } from "next-themes";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LocaleProvider } from "@/lib/i18n";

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
  return <SonnerToaster position="bottom-right" richColors closeButton />;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <LocaleProvider>
        <TooltipProvider>
          {children}
          <ClientToaster />
        </TooltipProvider>
      </LocaleProvider>
    </ThemeProvider>
  );
}

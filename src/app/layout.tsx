import type { Metadata, Viewport } from "next";
import "@fontsource/alegreya-sans/400.css";
import "@fontsource/alegreya-sans/500.css";
import "@fontsource/alegreya-sans/700.css";
import "@fontsource/alegreya-sans/800.css";
import "@fontsource-variable/alegreya";
import "@fontsource/fondamento";
import "@fontsource/ma-shan-zheng";
import "@fontsource-variable/noto-serif-sc";
import "./globals.css";
import { Providers } from "@/components/providers";
import { BOOT_SCRIPT } from "@/lib/preferences";
import { APP_EDITION, APP_NAME, APP_TAGLINE } from "@/lib/game/constants";

export const metadata: Metadata = {
  title: `${APP_NAME}: ${APP_TAGLINE} (${APP_EDITION})`,
  description:
    "A multiplayer maritime trade game. Register, set sail in shared harbors, trade the Silk Road, and race rival captains through a voyage everyone plays in lockstep.",
  keywords: [
    APP_NAME,
    APP_EDITION,
    "multiplayer game",
    "Silk Road",
    "maritime trade",
    "Next.js",
  ],
  authors: [{ name: "Joe Zhou" }, { name: "Aaron Zhu" }],
};

// viewportFit lets the header color run under a phone's notch, with the
// controls kept clear of it by the --safe variables in globals.css.
// interactiveWidget shrinks the page when the keyboard opens, so the chat
// box stays above it.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#f4f7f2",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* The captain's own text size has to be known before anything is
            drawn, or the first screen is laid out twice. */}
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

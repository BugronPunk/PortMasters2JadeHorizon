import type { Metadata } from "next";
import "@fontsource-variable/nunito";
import "@fontsource-variable/noto-serif-sc";
import "@fontsource-variable/caveat";
import "@fontsource/ma-shan-zheng";
import "./globals.css";
import { Providers } from "@/components/providers";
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-full bg-background text-foreground antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/600.css";
import "@fontsource/noto-sans-bengali/400.css";
import "@fontsource/noto-sans-kannada/400.css";
import "@fontsource/mukta/700.css";
import "./globals.css";
import "./lang-mode.css";
import { NetworkStatus } from "@/components/NetworkStatus";
import { SpeakingBar } from "@/components/SpeakingBar";
import { uiLang } from "@/lib/ui-lang-server";

export const metadata: Metadata = {
  title: { default: "हिसाब सुनो · HisaabSuno", template: "%s · हिसाब सुनो" },
  description: "Voice-first meeting book for self-help groups. Speak the entry, hear it read back, confirm.",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icons/icon-192.png" },
  appleWebApp: { capable: true, title: "हिसाब सुनो", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1d5a3a",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const ui = await uiLang();
  return (
    <html lang={ui} data-ui={ui}>
      <body className="min-h-dvh antialiased">
        <NetworkStatus />
        <SpeakingBar />
        {children}
      </body>
    </html>
  );
}
